import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  PlayCircle,
  Stethoscope,
  User,
  UserCog,
} from "lucide-react";
import type { AuthUser, BootstrapStatus, UserRole } from "../types/hms";
import { EmailOTP, type EmailOTPChallenge } from "./EmailOTP";
import { IntroVideoModal } from "./IntroVideoModal";

interface AuthGateProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

const SAMPLE_PROFILES: Record<UserRole, { name: string; email: string }> = {
  patient: {
    name: "Aarav Sharma",
    email: "aarav.patient@carepoint.org",
  },
  doctor: {
    name: "Dr. Ananya Rao",
    email: "ananya.doctor@carepoint.org",
  },
  admin: {
    name: "Rajesh Deshmukh",
    email: "admin@carepoint.org",
  },
};

function generateClientPassword(): string {
  const charset = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => charset[b % charset.length]).join("");
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [role, setRole] = useState<UserRole>("patient");
  const [mode, setMode] = useState<"login" | "register">("register");
  const [bootstrap, setBootstrap] = useState<BootstrapStatus>({
    hasAdmin: false,
    hasDoctor: false,
    smtpConfigured: false,
  });

  const [name, setName] = useState(SAMPLE_PROFILES.patient.name);
  const [email, setEmail] = useState(SAMPLE_PROFILES.patient.email);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");

  const [challenge, setChallenge] = useState<EmailOTPChallenge | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [introOpen, setIntroOpen] = useState(false);

  const loadBootstrapStatus = async () => {
    try {
      const res = await fetch("/api/auth/bootstrap-status");
      if (res.ok) {
        const data = (await res.json()) as BootstrapStatus;
        setBootstrap(data);
      }
    } catch {
      // Ignore transient bootstrap fetch failure
    }
  };

  useEffect(() => {
    void loadBootstrapStatus();
  }, []);

  useEffect(() => {
    if (!challenge || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challenge, secondsLeft]);

  const handleSelectRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setChallenge(null);
    setCode("");
    setError(null);
    setInfo(null);

    const canRegisterNext =
      nextRole === "patient" ||
      (nextRole === "doctor" && !bootstrap.hasDoctor) ||
      (nextRole === "admin" && !bootstrap.hasAdmin);

    const nextMode = canRegisterNext ? "register" : "login";
    setMode(nextMode);
    setName(SAMPLE_PROFILES[nextRole].name);
    setEmail(SAMPLE_PROFILES[nextRole].email);
    setPassword("");
  };

  const canSelfRegister =
    role === "patient" ||
    (role === "doctor" && !bootstrap.hasDoctor) ||
    (role === "admin" && !bootstrap.hasAdmin);

  const handleFillSampleValues = () => {
    setName(SAMPLE_PROFILES[role].name);
    setEmail(SAMPLE_PROFILES[role].email);
    setPassword(generateClientPassword());
    setShowPassword(true);
    setError(null);
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);

    try {
      const endpoint =
        mode === "register" ? "/api/auth/register/request-code" : "/api/auth/login/request-code";
      const payload =
        mode === "register"
          ? { name, email, password, role }
          : { email, password, role };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as {
        challengeId?: string;
        maskedEmail?: string;
        expiresInSeconds?: number;
        deliveryMode?: "smtp" | "preview";
        previewCode?: string;
        error?: string;
      };

      if (!res.ok || !body.challengeId) {
        throw new Error(body.error || "Unable to send verification code.");
      }

      setChallenge({
        challengeId: body.challengeId,
        purpose: mode,
        maskedEmail: body.maskedEmail || email,
        deliveryMode: body.deliveryMode || "smtp",
        previewCode: body.previewCode,
      });
      setSecondsLeft(body.expiresInSeconds ?? 600);
      setCode("");
      setInfo(
        body.deliveryMode === "smtp"
          ? `Verification code sent to ${body.maskedEmail || email}.`
          : `Email delivery preview active for ${body.maskedEmail || email}. Configure SMTP secrets in Settings to send via email.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication request failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setLoading(true);
    setError(null);

    try {
      const endpoint =
        challenge.purpose === "register"
          ? "/api/auth/register/verify"
          : "/api/auth/login/verify";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          code: code.trim(),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !body.token || !body.user) {
        throw new Error(body.error || "Verification failed.");
      }

      onAuthenticated(body.token, body.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!challenge || loading) return;
    setLoading(true);
    setError(null);
    setInfo(null);

    try {
      const res = await fetch("/api/auth/resend-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: challenge.challengeId }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        maskedEmail?: string;
        expiresInSeconds?: number;
        deliveryMode?: "smtp" | "preview";
        previewCode?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || "Could not resend code.");
      }
      setChallenge((prev) =>
        prev
          ? {
              ...prev,
              deliveryMode: body.deliveryMode || prev.deliveryMode,
              previewCode: body.previewCode,
            }
          : null
      );
      setSecondsLeft(body.expiresInSeconds ?? 600);
      setInfo(`A fresh verification code was issued for ${body.maskedEmail || challenge.maskedEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend code.");
    } finally {
      setLoading(false);
    }
  };

  const roleMeta: Record<UserRole, { label: string; subtitle: string; icon: typeof User }> = {
    patient: {
      label: "Patient",
      subtitle: "View doctors & staff posts and manage your own appointments.",
      icon: User,
    },
    doctor: {
      label: "Doctor",
      subtitle: "Access encrypted patient care dossiers, vitals, medications, and AI tools.",
      icon: Stethoscope,
    },
    admin: {
      label: "Admin",
      subtitle: "Full hospital governance, directory provisioning, and clinical oversight.",
      icon: UserCog,
    },
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          CarePoint
        </span>
        <div className="flex items-center gap-4 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
            Encrypted Clinical Access Portal
          </span>
          <button
            type="button"
            onClick={() => setIntroOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 whitespace-nowrap shrink-0"
          >
            <PlayCircle className="h-3.5 w-3.5" />
            <span>Intro AI Video</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-10">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
          <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 lg:col-span-5">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 text-balance">
                Role-verified login with encrypted records and email verification
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Every Patient, Doctor, and Admin signs in through a dedicated portal protected by scrypt password hashing, AES-256-GCM record encryption, and a single-use 6-digit email verification code.
              </p>

              <div className="mt-8 space-y-5 border-t border-slate-100 pt-6 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">01. Patient Portal</p>
                  <p className="mt-1 text-slate-500">
                    Open registration. Browse doctor and hospital staff names and posts, book visits, and view only your own scheduled appointments.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">02. Doctor Portal</p>
                  <p className="mt-1 text-slate-500">
                    Retrieves complete decrypted patient care dossiers, vitals, medications, care notes, and autonomous AI clinical navigation.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">03. Admin Portal</p>
                  <p className="mt-1 text-slate-500">
                    Provisions Doctor and Admin accounts, manages staff posts, and oversees all hospital operations.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 space-y-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
              <div>
                Email delivery status:{" "}
                <span className="font-medium text-slate-800">
                  {bootstrap.smtpConfigured
                    ? "SMTP email delivery active"
                    : "Preview mode (configure SMTP_HOST, SMTP_USER, SMTP_PASS in Settings > Secrets for live email)"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIntroOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
              >
                <PlayCircle className="h-4 w-4 text-teal-700" />
                <span>Watch Introductory AI Video (All Features & Options)</span>
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-8 lg:col-span-7">
            <div className="mb-6">
              <p className="mb-2 text-xs font-medium text-slate-500">Select Portal</p>
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-100 p-1">
                {(["patient", "doctor", "admin"] as const).map((r) => {
                  const Icon = roleMeta[r].icon;
                  const active = role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleSelectRole(r)}
                      className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{roleMeta[r].label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-slate-500">{roleMeta[role].subtitle}</p>
            </div>

            {!challenge ? (
              <>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    {mode === "register"
                      ? role === "admin" && !bootstrap.hasAdmin
                        ? "Claim Initial Admin Account"
                        : role === "doctor" && !bootstrap.hasDoctor
                          ? "Claim Initial Doctor Account"
                          : `Create ${roleMeta[role].label} Account`
                      : `${roleMeta[role].label} Sign In`}
                  </h2>
                  <div className="flex items-center gap-3">
                    {mode === "register" && (
                      <button
                        type="button"
                        onClick={handleFillSampleValues}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Fill Sample Values
                      </button>
                    )}
                    {canSelfRegister && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode((m) => (m === "login" ? "register" : "login"));
                          setError(null);
                        }}
                        className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                      >
                        {mode === "login" ? "Need an account? Register" : "Already registered? Sign in"}
                      </button>
                    )}
                  </div>
                </div>

                {!canSelfRegister && mode === "login" && (
                  <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    New {roleMeta[role].label} accounts are provisioned by a Hospital Admin inside the Users panel.
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleRequestCode} className="space-y-4 text-xs">
                  {mode === "register" && (
                    <div>
                      <label className="mb-1 block font-medium text-slate-700">Full Name</label>
                      <input
                        type="text"
                        required
                        placeholder={SAMPLE_PROFILES[role].name}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Email Address</label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        placeholder={SAMPLE_PROFILES[role].email}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Password {mode === "register" && "(minimum 8 characters)"}
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={mode === "register" ? 8 : 1}
                        placeholder="Enter password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
                  >
                    {loading ? "Sending Verification Code..." : "Continue & Send Email Code"}
                  </button>
                </form>
              </>
            ) : (
              <EmailOTP
                challenge={challenge}
                code={code}
                secondsLeft={secondsLeft}
                loading={loading}
                error={error}
                info={info}
                onCodeChange={setCode}
                onVerify={handleVerifyCode}
                onResend={() => void handleResend()}
                onBack={() => {
                  setChallenge(null);
                  setCode("");
                  setError(null);
                  setInfo(null);
                }}
              />
            )}
          </section>
        </div>
      </main>
      <IntroVideoModal open={introOpen} onClose={() => setIntroOpen(false)} />
    </div>
  );
}
