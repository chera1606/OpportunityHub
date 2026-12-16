import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/auth/password";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  authSession: {
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { loginUser, logoutByRequest, registerUser } from "@/lib/services/auth-service";

describe("auth-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers a new user, creates default profile, and issues a hashed session", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: "user_1",
      email: "student@example.com",
      name: "Student One",
    });
    mockPrisma.authSession.create.mockResolvedValue({ id: "sess_1" });

    const result = await registerUser({
      email: "  STUDENT@Example.COM ",
      password: "password123",
      name: " Student One ",
      clientType: "mobile",
    });

    expect(result.user).toEqual({
      id: "user_1",
      email: "student@example.com",
      name: "Student One",
    });
    expect(result.clientType).toBe("mobile");
    expect(result.token).toHaveLength(64);

    const createCall = mockPrisma.user.create.mock.calls[0][0];
    expect(createCall.data.email).toBe("student@example.com");
    expect(createCall.data.passwordHash).not.toBe("password123");
    expect(createCall.data.passwordHash).toContain(":");
    expect(createCall.data.profile).toEqual({ create: {} });

    const sessionCall = mockPrisma.authSession.create.mock.calls[0][0];
    expect(sessionCall.data.tokenHash).not.toBe(result.token);
    expect(sessionCall.data.tokenHash).toHaveLength(64);
    expect(sessionCall.data.clientType).toBe("mobile");
  });

  it("rejects duplicate email registration with 409 EMAIL_IN_USE", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "existing_user" });

    await expect(
      registerUser({
        email: "taken@example.com",
        password: "password123",
        name: "Taken",
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "EMAIL_IN_USE",
    });

    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("validates email format and minimum password length", async () => {
    await expect(
      registerUser({
        email: "not-an-email",
        password: "password123",
        name: "Test",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      registerUser({
        email: "valid@example.com",
        password: "short",
        name: "Test",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("logs in a user when password matches stored scrypt hash", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_2",
      email: "chera@example.com",
      name: "Chera",
      passwordHash: hashPassword("password123"),
    });
    mockPrisma.authSession.create.mockResolvedValue({ id: "sess_2" });

    const result = await loginUser({
      email: "Chera@Example.com",
      password: "password123",
    });

    expect(result.user.id).toBe("user_2");
    expect(result.clientType).toBe("web");
    expect(result.token).toHaveLength(64);
  });

  it("returns generic 401 INVALID_CREDENTIALS for missing user or wrong password", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      loginUser({ email: "ghost@example.com", password: "password123" })
    ).rejects.toMatchObject({
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid email or password.",
    });

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_2",
      email: "chera@example.com",
      name: "Chera",
      passwordHash: hashPassword("correct-password"),
    });
    await expect(
      loginUser({ email: "chera@example.com", password: "wrong-password" })
    ).rejects.toMatchObject({
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid email or password.",
    });
  });

  it("revokes session token on logout when token is present", async () => {
    mockPrisma.authSession.deleteMany.mockResolvedValue({ count: 1 });
    const req = new Request("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { authorization: "Bearer raw-secret-token" },
    });

    await logoutByRequest(req);

    expect(mockPrisma.authSession.deleteMany).toHaveBeenCalledTimes(1);
    const deleteArg = mockPrisma.authSession.deleteMany.mock.calls[0][0];
    expect(deleteArg.where.tokenHash).toHaveLength(64);
    expect(deleteArg.where.tokenHash).not.toBe("raw-secret-token");
  });

  it("rejects overly long passwords (>128 chars) before running scrypt", async () => {
    const hugePassword = "a".repeat(200);
    await expect(
      registerUser({
        email: "valid@example.com",
        password: hugePassword,
        name: "Test",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      loginUser({
        email: "valid@example.com",
        password: hugePassword,
      })
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });
});
