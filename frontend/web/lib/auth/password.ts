import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const SALT_BYTES = 16;
const KEY_LENGTH = 64;

export function hashPassword(password: string): string {
    const salt = randomBytes(SALT_BYTES).toString("hex");
    const derivedKey = scryptSync(password, salt, KEY_LENGTH).toString("hex");
    return `${salt}:${derivedKey}`;
}

export async function hashPasswordAsync(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES).toString("hex");
    const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
    return `${salt}:${derivedKey.toString("hex")}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
    const parts = storedHash.split(":");
    if (parts.length !== 2) {
        return false;
    }

    const [salt, keyHex] = parts;
    if (!salt || !keyHex) {
        return false;
    }

    const expectedBuffer = Buffer.from(keyHex, "hex");
    const actualBuffer = scryptSync(password, salt, KEY_LENGTH);

    if (expectedBuffer.length !== actualBuffer.length) {
        return false;
    }

    return timingSafeEqual(expectedBuffer, actualBuffer);
}

export async function verifyPasswordAsync(
    password: string,
    storedHash: string
): Promise<boolean> {
    const parts = storedHash.split(":");
    if (parts.length !== 2) {
        return false;
    }

    const [salt, keyHex] = parts;
    if (!salt || !keyHex) {
        return false;
    }

    const expectedBuffer = Buffer.from(keyHex, "hex");
    const actualBuffer = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;

    if (expectedBuffer.length !== actualBuffer.length) {
        return false;
    }

    return timingSafeEqual(expectedBuffer, actualBuffer);
}