import crypto from "node:crypto";
import type { UserRole } from "../src/types/hms.ts";

const EPHEMERAL_SESSION_KEY = crypto.randomBytes(32);
const EPHEMERAL_DATA_KEY = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) {
    return crypto.createHash("sha256").update(envSecret).digest();
  }
  return EPHEMERAL_SESSION_KEY;
}

function getDataEncryptionKey(): Buffer {
  const envKey = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (envKey) {
    return crypto.createHash("sha256").update(envKey).digest();
  }
  return EPHEMERAL_DATA_KEY;
}

// ---------------------------------------------------------------------------
// Password Hashing (scrypt + random 16-byte salt + constant-time comparison)
// ---------------------------------------------------------------------------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, originalHex] = parts;
  const original = Buffer.from(originalHex, "hex");
  const derived = crypto.scryptSync(password, salt, 64);
  if (original.length !== derived.length) {
    return false;
  }
  return crypto.timingSafeEqual(original, derived);
}

// ---------------------------------------------------------------------------
// Field-Level AES-256-GCM Encryption for Clinical Records at Rest
// ---------------------------------------------------------------------------
export function encryptField(plaintext: string): string {
  if (!plaintext) return "";
  if (plaintext.startsWith("enc:v1:")) return plaintext;

  const key = getDataEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptField(value: string): string {
  if (!value) return "";
  if (!value.startsWith("enc:v1:")) return value;

  const parts = value.split(":");
  if (parts.length !== 5) return "";
  try {
    const [, , ivB64, tagB64, dataB64] = parts;
    const key = getDataEncryptionKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    throw new Error("DECRYPT_FAILED");
  }
}

// ---------------------------------------------------------------------------
// Email Verification Code (OTP) Generation & HMAC Digest
// ---------------------------------------------------------------------------
export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(challengeId: string, email: string, code: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(`${challengeId}:${email.toLowerCase()}:${code}`)
    .digest("hex");
}

export function verifyOtpDigest(
  challengeId: string,
  email: string,
  code: string,
  expectedHex: string
): boolean {
  const candidate = Buffer.from(hashOtp(challengeId, email, code), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

// ---------------------------------------------------------------------------
// Signed Bearer Session Tokens (HMAC-SHA256)
// ---------------------------------------------------------------------------
export interface SessionClaims {
  userId: number;
  email: string;
  name: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(claims: Omit<SessionClaims, "exp">, ttlMs = 12 * 60 * 60 * 1000): string {
  const fullClaims: SessionClaims = {
    ...claims,
    exp: Date.now() + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(fullClaims), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): SessionClaims | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest();
  const actualSig = Buffer.from(sigB64, "base64url");

  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as SessionClaims;
    if (!parsed || typeof parsed.userId !== "number" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
