import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bot, Send, Sparkles, X } from "lucide-react";
import type { AIAction, AIChatMessage, UserRole } from "../types/hms";

interface AIAssistantPanelProps {
  role: UserRole;
  isOpen: boolean;
  onClose: () => void;
  messages: AIChatMessage[];
  isLoading: boolean;
  error: string | null;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
}

const ROLE_PROMPTS: Record<UserRole, string[]> = {
  patient: [
    "Give me the name and post of all doctors and staff",
    "Who is the cardiologist on duty?",
    "Book an appointment for Neha Gupta with Dr. Kabir Mehta tomorrow at 11:00",
  ],
  doctor: [
    "Give me all info of patient Aarav Sharma",
    "Show all patients with their diagnosis and vitals",
    "Open appointments for today",
  ],
  admin: [
    "Show all doctors and staff names and posts",
    "Give me all info of patient Vikram Patel",
    "Go to staff directory",
  ],
};

export function AIAssistantPanel({
  role,
  isOpen,
  onClose,
  messages,
  isLoading,
  error,
  onSendMessage,
  onClearChat,
}: AIAssistantPanelProps) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput("");
    onSendMessage(trimmed);
  };

  const roleDescription =
    role === "patient"
      ? "Patient Mode · Doctor & staff posts, navigation, and appointment booking"
      : role === "doctor"
        ? "Doctor Mode · Full patient care dossiers, updates, and auto-navigation"
        : "Admin Mode · Full hospital access across patients, doctors, staff, and schedule";

  return (
    <aside
      aria-label="CarePoint AI Assistant"
      className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-slate-200 bg-white sm:w-[390px] xl:static xl:z-auto xl:h-full xl:shrink-0"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 shrink-0 text-teal-700" />
            <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
              CarePoint Assistant
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 truncate">{roleDescription}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onClearChat}
            className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 xl:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
        <p className="mb-1.5 text-[11px] font-medium text-slate-500">Suggested prompts</p>
        <div className="flex flex-col gap-1.5">
          {ROLE_PROMPTS[role].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => onSendMessage(prompt)}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs text-slate-700 transition-colors hover:border-teal-600/40 hover:text-slate-950 disabled:opacity-50"
            >
              <span className="truncate">{prompt}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </button>
          ))}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            <div className="mb-1.5 flex items-center gap-1.5 font-medium text-slate-900">
              <Sparkles className="h-3.5 w-3.5 text-teal-700" />
              Autonomous Navigation & Care Access
            </div>
            Ask in plain language to open any module, inspect doctor and staff posts in Patient mode, or retrieve complete patient clinical dossiers in Doctor mode.
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
          >
            <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400">
              <span>{msg.sender === "user" ? "You" : "Assistant"}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{msg.role}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{msg.timestamp}</span>
            </div>
            <div
              className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                msg.sender === "user"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              {msg.text}
            </div>
            {msg.actions && msg.actions.length > 0 && (
              <div className="mt-1.5 flex flex-col gap-1 max-w-[92%]">
                {msg.actions.map((act: AIAction, idx: number) => (
                  <div
                    key={`${msg.id}-act-${idx}`}
                    className="flex items-center gap-1.5 text-[11px] font-medium text-teal-700"
                  >
                    <ArrowUpRight className="h-3 w-3 shrink-0" />
                    <span>{act.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-start">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
              Executing request and updating workspace...
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            {error}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-slate-200 p-3 bg-white">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              role === "patient"
                ? "Ask about doctor posts or book appointment..."
                : "Ask about a patient, staff, or screen..."
            }
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white transition-colors hover:bg-teal-800 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
}
