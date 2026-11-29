import "dotenv/config";
import crypto from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import type { UserRole } from "./src/types/hms.ts";
import { runHospitalAssistant } from "./server/ai.ts";
import {
  generateOtpCode,
  hashOtp,
  hashPassword,
  type SessionClaims,
  signSessionToken,
  verifyOtpDigest,
  verifyPassword,
  verifySessionToken,
} from "./server/crypto.ts";
import { auditLogStore } from "./server/auditLog.ts";
import { generateIntroSceneAudio, isAllowedVoice } from "./server/introVideo.ts";
import { isEmailConfigured, sendVerificationEmail } from "./server/mailer.ts";
import { emailOtpTable } from "./server/otpTable.ts";
import { hmsStore } from "./server/store.ts";

interface AuthenticatedRequest extends Request {
  auth?: SessionClaims;
}

function parseRole(raw: unknown): UserRole | null {
  if (raw === "patient" || raw === "doctor" || raw === "admin") {
    return raw;
  }
  return null;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function getBearerAuth(req: Request): SessionClaims | null {
  const header = req.header("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const claims = verifySessionToken(token);
  if (!claims) return null;
  const user = hmsStore.findUserById(claims.userId);
  if (!user || user.role !== claims.role) return null;
  return claims;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const claims = getBearerAuth(req);
  if (!claims) {
    auditLogStore.record({
      category: "auth",
      action: "UNAUTHORIZED_ACCESS",
      actorName: "Unauthenticated Client",
      actorRole: "anonymous",
      target: `${req.method} ${req.path}`,
      source: "ui-api",
      status: "denied",
      details: "Rejected request missing valid Bearer session token.",
    });
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  req.auth = claims;
  next();
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "1mb" }));

  // Health endpoint
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Authentication & Email Verification Code Endpoints
  // -------------------------------------------------------------------------
  app.get("/api/auth/bootstrap-status", (_req: Request, res: Response) => {
    res.json({
      hasAdmin: hmsStore.hasRoleAccount("admin"),
      hasDoctor: hmsStore.hasRoleAccount("doctor"),
      smtpConfigured: isEmailConfigured(),
    });
  });

  app.post("/api/intro/narrate", async (req: Request, res: Response) => {
    try {
      const sceneId = typeof req.body?.sceneId === "string" ? req.body.sceneId.trim() : "";
      const voiceName = isAllowedVoice(req.body?.voiceName) ? req.body.voiceName : "Kore";

      if (!sceneId) {
        res.status(400).json({ error: "A valid sceneId is required." });
        return;
      }

      const result = await generateIntroSceneAudio({ sceneId, voiceName });
      res.json(result);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Failed to generate AI narration.";
      const status =
        errMsg.includes("GEMINI_API_KEY") ||
        errMsg.includes("API_KEY_INVALID") ||
        errMsg.includes("PERMISSION_DENIED")
          ? 503
          : errMsg.includes("Unknown introductory")
            ? 400
            : 500;
      res.status(status).json({ error: errMsg });
    }
  });

  app.get("/api/auth/me", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = hmsStore.findUserById(req.auth!.userId);
    if (!user) {
      res.status(401).json({ error: "Session no longer valid." });
      return;
    }
    const { passwordHash: _, ...safeUser } = user;
    res.json({ user: safeUser });
  });

  app.post("/api/auth/register/request-code", async (req: Request, res: Response) => {
    try {
      emailOtpTable.pruneExpired();
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const role = parseRole(req.body?.role);

      if (!role) {
        res.status(400).json({ error: "Please select Patient, Doctor, or Admin role." });
        return;
      }
      if (!name || name.length < 2) {
        res.status(400).json({ error: "Full name is required (at least 2 characters)." });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: "Password must be at least 8 characters long." });
        return;
      }

      // Enforce role provisioning policy
      const caller = getBearerAuth(req);
      const callerIsAdmin = caller?.role === "admin";
      if (role === "admin" && hmsStore.hasRoleAccount("admin") && !callerIsAdmin) {
        res.status(403).json({
          error: "An Admin account is already claimed. Ask an existing Admin to create additional Admin accounts.",
        });
        return;
      }
      if (role === "doctor" && hmsStore.hasRoleAccount("doctor") && !callerIsAdmin) {
        res.status(403).json({
          error: "Doctor registration is managed by Hospital Admins after initial setup. Ask an Admin to provision your Doctor account.",
        });
        return;
      }

      if (hmsStore.findUserByEmailAndRole(email, role)) {
        res.status(409).json({
          error: `An account with this email already exists for the ${role} portal. Please sign in instead.`,
        });
        return;
      }

      const challengeId = crypto.randomUUID();
      const code = generateOtpCode();
      const passwordHash = hashPassword(password);

      emailOtpTable.createChallenge({
        challenge_id: challengeId,
        purpose: "register",
        user_id: null,
        email,
        name,
        role,
        password_hash: passwordHash,
        code_hash: hashOtp(challengeId, email, code),
      });

      const delivery = await sendVerificationEmail({
        to: email,
        name,
        role,
        code,
        purpose: "register",
      });

      auditLogStore.record({
        category: "auth",
        action: "REGISTER_CODE_SENT",
        actorName: name,
        actorEmail: email,
        actorRole: role,
        target: `${role} portal registration`,
        source: "auth-gate",
        status: "success",
        details: `Issued 6-digit registration OTP via ${delivery.mode}.`,
      });

      res.json({
        challengeId,
        maskedEmail: maskEmail(email),
        expiresInSeconds: 600,
        deliveryMode: delivery.mode,
        ...(delivery.mode === "preview" ? { previewCode: code } : {}),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Failed to send verification code.";
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/auth/register/verify", (req: Request, res: Response) => {
    const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";

    const challenge = emailOtpTable.findByChallengeId(challengeId);
    if (!challenge || challenge.purpose !== "register" || !challenge.password_hash) {
      res.status(400).json({ error: "Verification session expired or invalid. Please request a new code." });
      return;
    }
    if (Date.now() > challenge.expires_at) {
      emailOtpTable.consumeChallenge(challengeId);
      res.status(400).json({ error: "Verification code expired. Please request a new code." });
      return;
    }
    if (challenge.attempts >= 5) {
      emailOtpTable.consumeChallenge(challengeId);
      res.status(429).json({ error: "Too many invalid attempts. Please restart registration." });
      return;
    }

    const attempts = emailOtpTable.incrementAttempts(challengeId);
    if (!verifyOtpDigest(challenge.challenge_id, challenge.email, code, challenge.code_hash)) {
      auditLogStore.record({
        category: "auth",
        action: "REGISTER_OTP_FAILED",
        actorName: challenge.name,
        actorEmail: challenge.email,
        actorRole: challenge.role,
        target: `${challenge.role} portal registration`,
        source: "auth-gate",
        status: "denied",
        details: `Invalid registration OTP attempt (${attempts}/5).`,
      });
      res.status(401).json({
        error: `Invalid verification code. ${Math.max(0, 5 - attempts)} attempts remaining.`,
      });
      return;
    }

    emailOtpTable.consumeChallenge(challengeId);

    // Re-check uniqueness and role bootstrap lock atomically before creation
    if (hmsStore.findUserByEmailAndRole(challenge.email, challenge.role)) {
      res.status(409).json({ error: "Account already exists." });
      return;
    }
    const caller = getBearerAuth(req);
    const callerIsAdmin = caller?.role === "admin";
    if (challenge.role === "admin" && hmsStore.hasRoleAccount("admin") && !callerIsAdmin) {
      res.status(403).json({ error: "Admin account already claimed." });
      return;
    }
    if (challenge.role === "doctor" && hmsStore.hasRoleAccount("doctor") && !callerIsAdmin) {
      res.status(403).json({ error: "Doctor registration requires Admin provisioning." });
      return;
    }

    const user = hmsStore.createUser({
      name: challenge.name,
      email: challenge.email,
      role: challenge.role,
      passwordHash: challenge.password_hash,
      emailVerified: true,
    });

    auditLogStore.record({
      category: "user",
      action: "REGISTER_VERIFIED",
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      target: `User #${user.id} (${user.email})`,
      source: "auth-gate",
      status: "success",
      details: `Verified EmailOTP and created ${user.role} account.`,
    });

    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    res.status(201).json({ token, user });
  });

  app.post("/api/auth/login/request-code", async (req: Request, res: Response) => {
    try {
      emailOtpTable.pruneExpired();
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const role = parseRole(req.body?.role);

      if (!role || !isValidEmail(email) || !password) {
        res.status(400).json({ error: "Role, email, and password are required." });
        return;
      }

      const user = hmsStore.findUserByEmailAndRole(email, role);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        auditLogStore.record({
          category: "auth",
          action: "LOGIN_PASSWORD_FAILED",
          actorName: user?.name ?? email,
          actorEmail: email,
          actorRole: role,
          target: `${role} portal login`,
          source: "auth-gate",
          status: "denied",
          details: "Invalid password or unmatched portal account.",
        });
        res.status(401).json({ error: "Invalid email, password, or portal role." });
        return;
      }

      const challengeId = crypto.randomUUID();
      const code = generateOtpCode();

      emailOtpTable.createChallenge({
        challenge_id: challengeId,
        purpose: "login",
        user_id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        password_hash: null,
        code_hash: hashOtp(challengeId, user.email, code),
      });

      const delivery = await sendVerificationEmail({
        to: user.email,
        name: user.name,
        role: user.role,
        code,
        purpose: "login",
      });

      auditLogStore.record({
        category: "auth",
        action: "LOGIN_CODE_SENT",
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        target: `${user.role} portal login`,
        source: "auth-gate",
        status: "success",
        details: `Password verified; issued EmailOTP via ${delivery.mode}.`,
      });

      res.json({
        challengeId,
        maskedEmail: maskEmail(user.email),
        expiresInSeconds: 600,
        deliveryMode: delivery.mode,
        ...(delivery.mode === "preview" ? { previewCode: code } : {}),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Failed to send login verification code.";
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/auth/login/verify", (req: Request, res: Response) => {
    const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";

    const challenge = emailOtpTable.findByChallengeId(challengeId);
    if (!challenge || challenge.purpose !== "login" || !challenge.user_id) {
      res.status(400).json({ error: "Verification session expired or invalid. Please sign in again." });
      return;
    }
    if (Date.now() > challenge.expires_at) {
      emailOtpTable.consumeChallenge(challengeId);
      res.status(400).json({ error: "Verification code expired. Please sign in again." });
      return;
    }
    if (challenge.attempts >= 5) {
      emailOtpTable.consumeChallenge(challengeId);
      res.status(429).json({ error: "Too many invalid verification attempts. Please sign in again." });
      return;
    }

    const attempts = emailOtpTable.incrementAttempts(challengeId);
    if (!verifyOtpDigest(challenge.challenge_id, challenge.email, code, challenge.code_hash)) {
      auditLogStore.record({
        category: "auth",
        action: "LOGIN_OTP_FAILED",
        actorName: challenge.name,
        actorEmail: challenge.email,
        actorRole: challenge.role,
        target: `${challenge.role} portal login`,
        source: "auth-gate",
        status: "denied",
        details: `Invalid login EmailOTP attempt (${attempts}/5).`,
      });
      res.status(401).json({
        error: `Invalid verification code. ${Math.max(0, 5 - attempts)} attempts remaining.`,
      });
      return;
    }

    emailOtpTable.consumeChallenge(challengeId);

    const userRecord = hmsStore.findUserById(challenge.user_id);
    if (!userRecord) {
      res.status(401).json({ error: "Account not found." });
      return;
    }

    const { passwordHash: _, ...user } = userRecord;
    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    auditLogStore.record({
      category: "auth",
      action: "LOGIN_VERIFIED",
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      target: `${user.role} portal session`,
      source: "auth-gate",
      status: "success",
      details: "Completed 2-step password + EmailOTP sign-in.",
    });

    res.json({ token, user });
  });

  app.post("/api/auth/resend-code", async (req: Request, res: Response) => {
    try {
      const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
      const challenge = emailOtpTable.findByChallengeId(challengeId);
      if (!challenge) {
        res.status(400).json({ error: "Verification session expired. Please start again." });
        return;
      }
      if (Date.now() - challenge.last_sent_at < 10_000) {
        res.status(429).json({ error: "Please wait a few seconds before requesting another code." });
        return;
      }

      const code = generateOtpCode();
      const updated = emailOtpTable.refreshCode(
        challenge.challenge_id,
        hashOtp(challenge.challenge_id, challenge.email, code)
      );
      if (!updated) {
        res.status(400).json({ error: "Verification session expired. Please start again." });
        return;
      }

      const delivery = await sendVerificationEmail({
        to: updated.email,
        name: updated.name,
        role: updated.role,
        code,
        purpose: updated.purpose,
      });

      auditLogStore.record({
        category: "auth",
        action: "OTP_RESENT",
        actorName: updated.name,
        actorEmail: updated.email,
        actorRole: updated.role,
        target: `${updated.purpose} verification`,
        source: "auth-gate",
        status: "success",
        details: `Re-issued fresh EmailOTP via ${delivery.mode}.`,
      });

      res.json({
        challengeId: updated.challenge_id,
        maskedEmail: maskEmail(updated.email),
        expiresInSeconds: 600,
        deliveryMode: delivery.mode,
        ...(delivery.mode === "preview" ? { previewCode: code } : {}),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Failed to resend verification code.";
      res.status(500).json({ error: msg });
    }
  });

  // -------------------------------------------------------------------------
  // Admin User Provisioning & Audit Log Endpoints (Authenticated Admin Only)
  // -------------------------------------------------------------------------
  app.get("/api/admin/audit-logs", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "system",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "GET /api/admin/audit-logs",
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin access to system Audit Logs.",
      });
      res.status(403).json({ error: "Admin privileges required." });
      return;
    }
    res.json({ logs: auditLogStore.list() });
  });

  app.get("/api/admin/users", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "user",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "GET /api/admin/users",
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin access to user directory.",
      });
      res.status(403).json({ error: "Admin privileges required." });
      return;
    }
    auditLogStore.record({
      category: "user",
      action: "ADMIN_USERS_ACCESSED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: "User Accounts Directory",
      source: "ui-api",
      status: "success",
      details: "Loaded provisioned hospital user accounts.",
    });
    res.json({ users: hmsStore.listPublicUsers() });
  });

  app.post("/api/admin/users", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "user",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "POST /api/admin/users",
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin user creation attempt.",
      });
      res.status(403).json({ error: "Admin privileges required." });
      return;
    }
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const role = parseRole(req.body?.role);

    if (!role || !name || !isValidEmail(email) || password.length < 8) {
      res.status(400).json({
        error: "Valid name, email, role, and password (8+ chars) are required.",
      });
      return;
    }
    if (hmsStore.findUserByEmailAndRole(email, role)) {
      res.status(409).json({ error: `A ${role} account with that email already exists.` });
      return;
    }
    const user = hmsStore.createUser({
      name,
      email,
      role,
      passwordHash: hashPassword(password),
      emailVerified: true,
    });
    auditLogStore.record({
      category: "user",
      action: "USER_PROVISIONED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `User #${user.id} (${user.email})`,
      source: "ui-api",
      status: "success",
      details: `Admin provisioned verified ${user.role} account for ${user.name}.`,
    });
    res.status(201).json({ user });
  });

  app.delete("/api/admin/users/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "user",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: `DELETE /api/admin/users/${req.params.id}`,
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin user deletion attempt.",
      });
      res.status(403).json({ error: "Admin privileges required." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid user ID." });
      return;
    }
    if (id === req.auth!.userId) {
      res.status(400).json({ error: "You cannot delete your own active Admin account." });
      return;
    }
    const existingUser = hmsStore.findUserById(id);
    if (!hmsStore.deleteUser(id)) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    auditLogStore.record({
      category: "user",
      action: "USER_DELETED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `User #${id} (${existingUser?.email ?? "unknown"})`,
      source: "ui-api",
      status: "success",
      details: `Removed ${existingUser?.role ?? "user"} account.`,
    });
    res.json({ deleted: true });
  });

  // -------------------------------------------------------------------------
  // Protected HMS Endpoints (Authenticated Role Derived Strictly From Token)
  // -------------------------------------------------------------------------
  app.get("/api/hms/state", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const state = hmsStore.getStateForRole(req.auth!.role, req.auth!.userId);
    auditLogStore.record({
      category: "system",
      action: "HMS_STATE_ACCESSED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `${req.auth!.role} portal state`,
      source: "ui-api",
      status: "success",
      details: `Loaded role-scoped workspace (${state.patients.length} patients, ${state.doctors.length} doctors, ${state.appointments.length} appointments).`,
    });
    res.json(state);
  });

  app.post("/api/patients", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role === "patient") {
      auditLogStore.record({
        category: "patient",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "POST /api/patients",
        source: "ui-api",
        status: "denied",
        details: "Blocked Patient-role attempt to create clinical patient record.",
      });
      res.status(403).json({ error: "Access denied. Only Doctors or Admins can add patients." });
      return;
    }
    const {
      name,
      age,
      gender,
      phone,
      address,
      bloodGroup,
      diagnosis,
      vitals,
      medications,
      careNotes,
      assignedDoctorId,
      ward,
      admissionStatus,
    } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || typeof phone !== "string" || !phone.trim()) {
      res.status(400).json({ error: "Patient name and phone are required." });
      return;
    }
    const patient = hmsStore.addPatient({
      name,
      age: Number(age) || 30,
      gender: gender === "Male" || gender === "Female" ? gender : "Other",
      phone,
      address,
      bloodGroup,
      diagnosis,
      vitals,
      medications,
      careNotes,
      assignedDoctorId: typeof assignedDoctorId === "number" ? assignedDoctorId : null,
      ward,
      admissionStatus,
    });
    auditLogStore.record({
      category: "patient",
      action: "PATIENT_CREATED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Patient #${patient.id} (${patient.name})`,
      source: "ui-api",
      status: "success",
      details: `Registered ${patient.admissionStatus} record in ${patient.ward}.`,
    });
    res.status(201).json({ patient });
  });

  app.patch("/api/patients/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role === "patient") {
      auditLogStore.record({
        category: "patient",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: `PATCH /api/patients/${req.params.id}`,
        source: "ui-api",
        status: "denied",
        details: "Blocked Patient-role attempt to modify clinical care record.",
      });
      res.status(403).json({ error: "Access denied. Only Doctors or Admins can update patient care records." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid patient ID." });
      return;
    }
    const updated = hmsStore.updatePatientCare({ id }, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "Patient not found." });
      return;
    }
    const changedFields = Object.keys(req.body ?? {}).filter((k) => req.body[k] !== undefined);
    auditLogStore.record({
      category: "patient",
      action: "PATIENT_CARE_UPDATED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Patient #${updated.id} (${updated.name})`,
      source: "ui-api",
      status: "success",
      details: `Updated clinical fields: ${changedFields.join(", ") || "care record"}.`,
    });
    res.json({ patient: updated });
  });

  app.delete("/api/patients/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role === "patient") {
      auditLogStore.record({
        category: "patient",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: `DELETE /api/patients/${req.params.id}`,
        source: "ui-api",
        status: "denied",
        details: "Blocked Patient-role attempt to delete clinical patient record.",
      });
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deletePatient(id)) {
      res.status(404).json({ error: "Patient not found." });
      return;
    }
    auditLogStore.record({
      category: "patient",
      action: "PATIENT_DELETED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Patient #${id}`,
      source: "ui-api",
      status: "success",
      details: "Removed patient record and linked appointments.",
    });
    res.json({ deleted: true });
  });

  app.post("/api/doctors", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "directory",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "POST /api/doctors",
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin attempt to add doctor.",
      });
      res.status(403).json({ error: "Access denied. Only Admins can add doctors." });
      return;
    }
    const { name, post, specialization, department, shift, phone, room, availability } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || typeof specialization !== "string" || !specialization.trim()) {
      res.status(400).json({ error: "Doctor name and specialization are required." });
      return;
    }
    const doctor = hmsStore.addDoctor({
      name,
      post: typeof post === "string" && post.trim() ? post : `${specialization} Consultant`,
      specialization,
      department: typeof department === "string" && department.trim() ? department : specialization,
      shift,
      phone,
      room,
      availability,
    });
    auditLogStore.record({
      category: "directory",
      action: "DOCTOR_ADDED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Doctor #${doctor.id} (${doctor.name})`,
      source: "ui-api",
      status: "success",
      details: `Added ${doctor.post} in ${doctor.department} (${doctor.shift} shift).`,
    });
    res.status(201).json({ doctor });
  });

  app.delete("/api/doctors/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "directory",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: `DELETE /api/doctors/${req.params.id}`,
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin attempt to remove doctor.",
      });
      res.status(403).json({ error: "Access denied. Only Admins can remove doctors." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deleteDoctor(id)) {
      res.status(404).json({ error: "Doctor not found." });
      return;
    }
    auditLogStore.record({
      category: "directory",
      action: "DOCTOR_REMOVED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Doctor #${id}`,
      source: "ui-api",
      status: "success",
      details: "Removed doctor from hospital directory.",
    });
    res.json({ deleted: true });
  });

  app.post("/api/staff", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "directory",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "POST /api/staff",
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin attempt to add staff member.",
      });
      res.status(403).json({ error: "Access denied. Only Admins can add staff members." });
      return;
    }
    const { name, post, department, shift, phone, station } = req.body ?? {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof post !== "string" ||
      !post.trim() ||
      typeof department !== "string" ||
      !department.trim()
    ) {
      res.status(400).json({ error: "Staff name, post, and department are required." });
      return;
    }
    const member = hmsStore.addStaff({ name, post, department, shift, phone, station });
    auditLogStore.record({
      category: "directory",
      action: "STAFF_ADDED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Staff #${member.id} (${member.name})`,
      source: "ui-api",
      status: "success",
      details: `Added ${member.post} in ${member.department} (${member.shift} shift).`,
    });
    res.status(201).json({ staff: member });
  });

  app.delete("/api/staff/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== "admin") {
      auditLogStore.record({
        category: "directory",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: `DELETE /api/staff/${req.params.id}`,
        source: "ui-api",
        status: "denied",
        details: "Blocked non-Admin attempt to remove staff member.",
      });
      res.status(403).json({ error: "Access denied. Only Admins can remove staff members." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deleteStaff(id)) {
      res.status(404).json({ error: "Staff member not found." });
      return;
    }
    auditLogStore.record({
      category: "directory",
      action: "STAFF_REMOVED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Staff #${id}`,
      source: "ui-api",
      status: "success",
      details: "Removed staff member from hospital directory.",
    });
    res.json({ deleted: true });
  });

  app.post("/api/appointments", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const role = req.auth!.role;
    const { patientId, patientName, doctorId, doctorName, appointmentDate, appointmentTime, reason } = req.body ?? {};
    const result = hmsStore.bookAppointment({
      patientId: typeof patientId === "number" ? patientId : undefined,
      patientName:
        role === "patient"
          ? typeof patientName === "string" && patientName.trim()
            ? patientName
            : req.auth!.name
          : typeof patientName === "string"
            ? patientName
            : undefined,
      doctorId: typeof doctorId === "number" ? doctorId : undefined,
      doctorName: typeof doctorName === "string" ? doctorName : undefined,
      appointmentDate: typeof appointmentDate === "string" ? appointmentDate : new Date().toISOString().slice(0, 10),
      appointmentTime: typeof appointmentTime === "string" ? appointmentTime : "10:30",
      reason: typeof reason === "string" ? reason : "Consultation",
      ownerUserId: role === "patient" ? req.auth!.userId : undefined,
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    auditLogStore.record({
      category: "appointment",
      action: "APPOINTMENT_BOOKED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Appointment #${result.appointment?.id ?? "?"} (${result.appointment?.patientName ?? ""})`,
      source: "ui-api",
      status: "success",
      details: `Booked with ${result.appointment?.doctorName} on ${result.appointment?.appointmentDate} ${result.appointment?.appointmentTime}.`,
    });
    res.status(201).json({ appointment: result.appointment });
  });

  app.patch("/api/appointments/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role === "patient") {
      auditLogStore.record({
        category: "appointment",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: `PATCH /api/appointments/${req.params.id}`,
        source: "ui-api",
        status: "denied",
        details: "Blocked Patient-role attempt to modify appointment status.",
      });
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!Number.isFinite(id) || !["Scheduled", "Completed", "Cancelled"].includes(status)) {
      res.status(400).json({ error: "Valid appointment ID and status are required." });
      return;
    }
    const updated = hmsStore.updateAppointmentStatus({ id }, status);
    if (!updated) {
      res.status(404).json({ error: "Appointment not found." });
      return;
    }
    auditLogStore.record({
      category: "appointment",
      action: "APPOINTMENT_STATUS_UPDATED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Appointment #${updated.id} (${updated.patientName})`,
      source: "ui-api",
      status: "success",
      details: `Updated status to ${updated.status}.`,
    });
    res.json({ appointment: updated });
  });

  app.delete("/api/appointments/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role === "patient") {
      auditLogStore.record({
        category: "appointment",
        action: "ACCESS_DENIED",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: `DELETE /api/appointments/${req.params.id}`,
        source: "ui-api",
        status: "denied",
        details: "Blocked Patient-role attempt to delete appointment.",
      });
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deleteAppointment(id)) {
      res.status(404).json({ error: "Appointment not found." });
      return;
    }
    auditLogStore.record({
      category: "appointment",
      action: "APPOINTMENT_DELETED",
      actorName: req.auth!.name,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      target: `Appointment #${id}`,
      source: "ui-api",
      status: "success",
      details: "Deleted appointment record.",
    });
    res.json({ deleted: true });
  });

  app.post("/api/ai/chat", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const role = req.auth!.role;
      const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
      const history = Array.isArray(req.body?.history)
        ? req.body.history.filter(
            (h: unknown): h is { sender: "user" | "assistant"; text: string } =>
              typeof h === "object" &&
              h !== null &&
              ((h as { sender?: unknown }).sender === "user" ||
                (h as { sender?: unknown }).sender === "assistant") &&
              typeof (h as { text?: unknown }).text === "string"
          )
        : [];

      if (!message) {
        res.status(400).json({ error: "Please enter a message for the AI assistant." });
        return;
      }

      const result = await runHospitalAssistant({
        message,
        role,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        userEmail: req.auth!.email,
        history,
      });
      auditLogStore.record({
        category: "ai",
        action: "AI_ASSISTANT_QUERY",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "CarePoint AI",
        source: "ai-assistant",
        status: "success",
        details: `Processed prompt (${result.actions.length} tool action(s) executed).`,
      });
      res.json(result);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Failed to reach AI assistant.";
      auditLogStore.record({
        category: "ai",
        action: "AI_ASSISTANT_ERROR",
        actorName: req.auth!.name,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        target: "CarePoint AI",
        source: "ai-assistant",
        status: "error",
        details: errMsg.slice(0, 180),
      });
      const status =
        errMsg.includes("GEMINI_API_KEY") || errMsg.includes("API_KEY_INVALID") || errMsg.includes("PERMISSION_DENIED")
          ? 503
          : 500;
      res.status(status).json({ error: errMsg });
    }
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CarePoint HMS server listening on http://localhost:${PORT}`);
  });
}

startServer();
