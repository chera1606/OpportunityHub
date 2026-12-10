import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { ServiceError } from "@/lib/http";

const TOKEN_FORMAT_VERSION = "v1";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const DEV_FALLBACK_SEED = "opportunityhub-dev-token-encryption-key-change-in-prod";
let devFallbackWarned = false;

function isProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.APP_ENV?.trim().toLowerCase() === "production"
  );
}

function resolveEncryptionKey(): Buffer {
  const configured = process.env.EMAIL_TOKEN_ENCRYPTION_KEY?.trim();
  if (configured) {
    if (/^[0-9a-fA-F]{64}$/.test(configured)) {
      return Buffer.from(configured, "hex");
    }
    const decodedBase64 = Buffer.from(configured, "base64");
    if (decodedBase64.length === KEY_BYTES) {
      return decodedBase64;
    }
    return createHash("sha256").update(configured, "utf8").digest();
  }

  if (isProductionRuntime()) {
    throw new ServiceError(
      500,
      "EMAIL_TOKEN_ENCRYPTION_KEY is required in production.",
      "EMAIL_ENCRYPTION_NOT_CONFIGURED"
    );
  }

  if (!devFallbackWarned && process.env.NODE_ENV !== "test") {
    devFallbackWarned = true;
    console.warn(
      "[security] EMAIL_TOKEN_ENCRYPTION_KEY is unset; using non-production fallback seed."
    );
  }

  return createHash("sha256").update(DEV_FALLBACK_SEED, "utf8").digest();
}

export function encryptToken(plaintext: string): string {
  if (!plaintext) {
    throw new ServiceError(400, "Cannot encrypt empty token.", "INVALID_TOKEN");
  }

  const key = resolveEncryptionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    TOKEN_FORMAT_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptToken(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== TOKEN_FORMAT_VERSION) {
    throw new ServiceError(
      500,
      "Stored token format is invalid.",
      "INVALID_ENCRYPTED_TOKEN"
    );
  }

  const [, ivPart, tagPart, cipherPart] = parts;
  const iv = Buffer.from(ivPart, "base64url");
  const tag = Buffer.from(tagPart, "base64url");
  const ciphertext = Buffer.from(cipherPart, "base64url");

  if (iv.length !== IV_BYTES || tag.length !== 16) {
    throw new ServiceError(
      500,
      "Stored token metadata is malformed.",
      "INVALID_ENCRYPTED_TOKEN"
    );
  }

  try {
    const key = resolveEncryptionKey();
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    throw new ServiceError(
      500,
      "Unable to decrypt stored email token.",
      "TOKEN_DECRYPTION_FAILED"
    );
  }
}
