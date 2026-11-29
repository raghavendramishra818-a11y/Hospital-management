import fs from "node:fs";
import path from "node:path";
import type { UserRole } from "../src/types/hms.ts";

export interface EmailOtpRow {
  id: number;
  challenge_id: string;
  purpose: "register" | "login";
  user_id: number | null;
  email: string;
  name: string;
  role: UserRole;
  password_hash: string | null;
  code_hash: string;
  expires_at: number;
  last_sent_at: number;
  attempts: number;
  used: boolean;
  created_at: string;
}

interface EmailOtpTableFile {
  nextId: number;
  email_otp: EmailOtpRow[];
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const OTP_TABLE_FILE = path.resolve(DATA_DIR, "email_otp.json");

class EmailOtpTable {
  private state: EmailOtpTableFile;

  constructor() {
    this.state = this.load();
  }

  private load(): EmailOtpTableFile {
    try {
      if (fs.existsSync(OTP_TABLE_FILE)) {
        const raw = fs.readFileSync(OTP_TABLE_FILE, "utf8");
        const parsed = JSON.parse(raw) as EmailOtpTableFile;
        if (parsed && Array.isArray(parsed.email_otp)) {
          return {
            nextId: parsed.nextId ?? 1,
            email_otp: parsed.email_otp,
          };
        }
      }
    } catch {
      // Initialize fresh table if unreadable
    }
    const fresh: EmailOtpTableFile = { nextId: 1, email_otp: [] };
    this.state = fresh;
    this.persist();
    return fresh;
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(OTP_TABLE_FILE, JSON.stringify(this.state, null, 2), "utf8");
    } catch {
      // Keep in-memory table active if disk is read-only
    }
  }

  public pruneExpired(): void {
    const now = Date.now();
    const before = this.state.email_otp.length;
    this.state.email_otp = this.state.email_otp.filter(
      (row) => !row.used && row.expires_at > now
    );
    if (this.state.email_otp.length !== before) {
      this.persist();
    }
  }

  public createChallenge(input: {
    challenge_id: string;
    purpose: "register" | "login";
    user_id: number | null;
    email: string;
    name: string;
    role: UserRole;
    password_hash: string | null;
    code_hash: string;
    ttlMs?: number;
  }): EmailOtpRow {
    this.pruneExpired();
    const normalizedEmail = input.email.trim().toLowerCase();

    // Invalidate any prior unused temporary codes for the same email + role + purpose
    this.state.email_otp = this.state.email_otp.filter(
      (row) =>
        !(
          row.email === normalizedEmail &&
          row.role === input.role &&
          row.purpose === input.purpose
        )
    );

    const now = Date.now();
    const row: EmailOtpRow = {
      id: this.state.nextId++,
      challenge_id: input.challenge_id,
      purpose: input.purpose,
      user_id: input.user_id,
      email: normalizedEmail,
      name: input.name.trim(),
      role: input.role,
      password_hash: input.password_hash,
      code_hash: input.code_hash,
      expires_at: now + (input.ttlMs ?? 10 * 60 * 1000),
      last_sent_at: now,
      attempts: 0,
      used: false,
      created_at: new Date(now).toISOString(),
    };

    this.state.email_otp.push(row);
    this.persist();
    return row;
  }

  public findByChallengeId(challengeId: string): EmailOtpRow | undefined {
    this.pruneExpired();
    return this.state.email_otp.find((row) => row.challenge_id === challengeId && !row.used);
  }

  public incrementAttempts(challengeId: string): number {
    const row = this.state.email_otp.find((r) => r.challenge_id === challengeId);
    if (!row) return 0;
    row.attempts += 1;
    this.persist();
    return row.attempts;
  }

  public refreshCode(challengeId: string, newCodeHash: string, ttlMs = 10 * 60 * 1000): EmailOtpRow | null {
    const row = this.findByChallengeId(challengeId);
    if (!row) return null;
    const now = Date.now();
    row.code_hash = newCodeHash;
    row.expires_at = now + ttlMs;
    row.last_sent_at = now;
    row.attempts = 0;
    this.persist();
    return row;
  }

  public consumeChallenge(challengeId: string): void {
    const row = this.state.email_otp.find((r) => r.challenge_id === challengeId);
    if (row) {
      row.used = true;
    }
    this.state.email_otp = this.state.email_otp.filter(
      (r) => r.challenge_id !== challengeId && !r.used
    );
    this.persist();
  }
}

export const emailOtpTable = new EmailOtpTable();
