import { prisma } from "@/lib/prisma";
import { hashPasswordAsync, verifyPasswordAsync } from "@/lib/auth/password";
import { DEFAULT_BUILTIN_SOURCES } from "@/lib/services/source-service";
import {
    createAuthSession,
    extractTokenFromRequest,
    revokeAuthSession,
    type AuthUser,
    type ClientType,
} from "@/lib/auth/session";
import { ServiceError } from "@/lib/http";

export interface RegisterInput {
    email: string;
    password: string;
    name: string;
    clientType?: ClientType;
}

export interface LoginInput {
    email: string;
    password: string;
    clientType?: ClientType;
}

export interface AuthResult {
    user: AuthUser;
    token: string;
    expiresAt: Date;
    clientType: ClientType;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
// Dummy 16-byte salt + 64-byte scrypt hash used to equalize login timing when email is not found.
const DUMMY_PASSWORD_HASH =
    "00000000000000000000000000000000:" + "0".repeat(128);

export function parseClientType(value: unknown): ClientType {
    if (value === "mobile" || value === "telegram") {
        return value;
    }
    return "web";
}

function normalizeEmail(raw: unknown): string {
    if (typeof raw !== "string") {
        throw new ServiceError(400, "Email is required.", "VALIDATION_ERROR");
    }
    const email = raw.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email)) {
        throw new ServiceError(400, "Provide a valid email address.", "VALIDATION_ERROR");
    }
    return email;
}

const COMMON_WEAK_PASSWORDS = new Set([
    "password",
    "12345678",
    "123456789",
    "1234567890",
    "qwertyui",
    "qwerty123",
    "abcdefgh",
    "letmein1",
    "welcome1",
    "admin123",
]);

function validatePassword(raw: unknown, email?: string): string {
    if (typeof raw !== "string" || raw.length < MIN_PASSWORD_LENGTH) {
        throw new ServiceError(
            400,
            "Password must be at least 8 characters long.",
            "VALIDATION_ERROR"
        );
    }
    if (raw.length > MAX_PASSWORD_LENGTH) {
        throw new ServiceError(
            400,
            `Password must be at most ${MAX_PASSWORD_LENGTH} characters long.`,
            "VALIDATION_ERROR"
        );
    }
    const lowered = raw.toLowerCase();
    if (/^(.)\1+$/.test(raw) || COMMON_WEAK_PASSWORDS.has(lowered)) {
        throw new ServiceError(
            400,
            "Choose a stronger password that cannot be easily guessed.",
            "VALIDATION_ERROR"
        );
    }
    const localPart = email?.split("@")[0]?.trim().toLowerCase();
    if (localPart && localPart.length >= 4 && lowered.includes(localPart)) {
        throw new ServiceError(
            400,
            "Password cannot contain your email username.",
            "VALIDATION_ERROR"
        );
    }
    return raw;
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const password = validatePassword(input.password, email);
    const name = typeof input.name === "string" ? input.name.trim() : "";

    if (!name) {
        throw new ServiceError(400, "Name is required.", "VALIDATION_ERROR");
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
        throw new ServiceError(
            409,
            "An account with this email already exists.",
            "EMAIL_IN_USE"
        );
    }

    const passwordHash = await hashPasswordAsync(password);
    const user = await prisma.user.create({
        data: {
            email,
            passwordHash,
            name,
            profile: {
                create: {},
            },
            jobSources: {
                create: DEFAULT_BUILTIN_SOURCES.map((seed) => ({
                    key: seed.key,
                    name: seed.name,
                    kind: seed.kind,
                    url: seed.url,
                    enabled: true,
                })),
            },
        },
        select: {
            id: true,
            email: true,
            name: true,
        },
    });

    const clientType = parseClientType(input.clientType);
    const session = await createAuthSession(user.id, clientType);

    return {
        user,
        token: session.token,
        expiresAt: session.expiresAt,
        clientType,
    };
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const password = typeof input.password === "string" ? input.password : "";

    if (!password) {
        throw new ServiceError(400, "Password is required.", "VALIDATION_ERROR");
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
        throw new ServiceError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }

    const record = await prisma.user.findUnique({
        where: { email },
        select: {
            id: true,
            email: true,
            name: true,
            passwordHash: true,
        },
    });

    if (!record) {
        await verifyPasswordAsync(password, DUMMY_PASSWORD_HASH).catch(() => false);
        throw new ServiceError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }

    const isScryptHash = record.passwordHash.includes(":") && !record.passwordHash.startsWith("oauth:");
    if (!isScryptHash) {
        await verifyPasswordAsync(password, DUMMY_PASSWORD_HASH).catch(() => false);
        throw new ServiceError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }

    if (!(await verifyPasswordAsync(password, record.passwordHash))) {
        throw new ServiceError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }

    const clientType = parseClientType(input.clientType);
    const session = await createAuthSession(record.id, clientType);

    return {
        user: {
            id: record.id,
            email: record.email,
            name: record.name,
        },
        token: session.token,
        expiresAt: session.expiresAt,
        clientType,
    };
}

export async function logoutByRequest(request: Request): Promise<void> {
    const token = extractTokenFromRequest(request);
    if (token) {
        await revokeAuthSession(token);
    }
}