import nodemailer from "nodemailer";
import type { UserRole } from "../src/types/hms.ts";

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

function createSmtpTransporter() {
  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

export async function sendVerificationEmail(params: {
  to: string;
  name: string;
  role: UserRole;
  code: string;
  purpose: "register" | "login";
}): Promise<{ delivered: boolean; mode: "smtp" | "preview"; messageId?: string }> {
  if (!isEmailConfigured()) {
    return { delivered: false, mode: "preview" };
  }

  const transporter = createSmtpTransporter();
  const from = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim();

  const roleLabel =
    params.role === "admin"
      ? "Hospital Administrator"
      : params.role === "doctor"
        ? "Doctor"
        : "Patient";

  const actionLabel =
    params.purpose === "register" ? "Account Verification" : "Sign-In Verification";

  const subject = `CarePoint HMS ${actionLabel} Code (${roleLabel})`;
  const textBody = [
    `Hello ${params.name},`,
    "",
    `Your CarePoint HMS ${actionLabel.toLowerCase()} code for the ${roleLabel} portal is:`,
    "",
    `    ${params.code}`,
    "",
    "This verification code is unique to your request and expires in 10 minutes.",
    "If you did not request this code, please ignore this email.",
  ].join("\n");

  const safeName = params.name.replace(/[<>&]/g, "");
  const htmlBody = `
    <div style="font-family: 'DM Sans', Arial, sans-serif; color: #0f172a; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <p style="font-size: 16px; font-weight: 700; margin: 0 0 8px 0;">CarePoint HMS</p>
      <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">${actionLabel} · ${roleLabel} Portal</p>
      <p style="font-size: 14px; margin: 0 0 16px 0;">Hello ${safeName},</p>
      <p style="font-size: 14px; color: #334155; margin: 0 0 16px 0;">Enter the verification code below to complete your encrypted session sign-in:</p>
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; text-align: center; font-family: monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #0f766e;">
        ${params.code}
      </div>
      <p style="font-size: 12px; color: #64748b; margin: 16px 0 0 0;">This particular verification code expires in 10 minutes and can only be used once.</p>
    </div>
  `;

  const info = await transporter.sendMail({
    from,
    to: params.to,
    subject,
    text: textBody,
    html: htmlBody,
  });

  return { delivered: true, mode: "smtp", messageId: info.messageId };
}
