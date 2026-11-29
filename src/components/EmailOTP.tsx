import { ArrowLeft, RefreshCw, ShieldCheck } from "lucide-react";

export interface EmailOTPChallenge {
  challengeId: string;
  purpose: "register" | "login";
  maskedEmail: string;
  deliveryMode: "smtp" | "preview";
  previewCode?: string;
}

interface EmailOTPProps {
  challenge: EmailOTPChallenge;
  code: string;
  secondsLeft: number;
  loading: boolean;
  error: string | null;
  info: string | null;
  onCodeChange: (nextCode: string) => void;
  onVerify: (e: React.FormEvent) => void;
  onResend: () => void;
  onBack: () => void;
}

export function EmailOTP({
  challenge,
  code,
  secondsLeft,
  loading,
  error,
  info,
  onCodeChange,
  onVerify,
  onResend,
  onBack,
}: EmailOTPProps) {
  const formattedCountdown =
    secondsLeft > 0
      ? `Expires in ${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
          secondsLeft % 60
        ).padStart(2, "0")}`
      : "Expired — resend code";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <p className="text-[11px] font-medium text-teal-700">
            Step 2 of 2 · Email Code Verification
          </p>
          <div className="mt-0.5 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Enter Email Verification Code
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      </div>

      {info && (
        <div className="rounded-lg border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs text-teal-900">
          {info}
        </div>
      )}

      {challenge.deliveryMode === "preview" && challenge.previewCode && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div>
            <p className="font-medium">
              Preview Verification Code (SMTP Secrets not configured yet)
            </p>
            <p className="mt-1 font-mono-tabular text-xl font-bold tracking-[0.25em] text-slate-900">
              {challenge.previewCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onCodeChange(challenge.previewCode || "")}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            Use Code
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={onVerify} className="space-y-4 text-xs">
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="font-medium text-slate-700">
              6-Digit Verification Code for {challenge.maskedEmail}
            </label>
            <span className="font-mono-tabular text-slate-500">{formattedCountdown}</span>
          </div>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            placeholder="000000"
            value={code}
            onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="w-full rounded-lg border border-slate-200 px-4 py-3 text-center font-mono-tabular text-2xl font-semibold tracking-[0.35em] text-slate-900 focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={onResend}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Resend Code
          </button>
          <button
            type="submit"
            disabled={loading || code.length !== 6}
            className="flex-1 rounded-lg bg-teal-700 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
          >
            {loading ? "Verifying..." : "Verify & Open Portal"}
          </button>
        </div>
      </form>
    </div>
  );
}
