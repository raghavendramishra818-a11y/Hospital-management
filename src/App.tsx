import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Calendar,
  LayoutDashboard,
  Menu,
  Search,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { AIAssistantPanel } from "./components/AIAssistantPanel";
import { AppointmentsView } from "./components/AppointmentsView";
import { DashboardView } from "./components/DashboardView";
import { DirectoryView } from "./components/DirectoryView";
import { PatientsView } from "./components/PatientsView";
import type {
  AIAction,
  AIChatMessage,
  Appointment,
  Doctor,
  HMSStatePayload,
  Patient,
  ScreenId,
  StaffMember,
  UserRole,
} from "./types/hms";

const EMPTY_STATE: HMSStatePayload = {
  role: "doctor",
  patients: [],
  doctors: [],
  staff: [],
  appointments: [],
  summary: {
    totalPatients: 0,
    inpatients: 0,
    totalDoctors: 0,
    doctorsOnDuty: 0,
    totalStaff: 0,
    scheduledAppointments: 0,
  },
};

export default function App() {
  const [role, setRole] = useState<UserRole>("doctor");
  const [activeScreen, setActiveScreen] = useState<ScreenId>("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [preselectedDoctorName, setPreselectedDoctorName] = useState<string | null>(null);

  const [hmsState, setHmsState] = useState<HMSStatePayload>(EMPTY_STATE);
  const [loadingState, setLoadingState] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(true);
  const [chatMessages, setChatMessages] = useState<AIChatMessage[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const fetchHMSState = useCallback(async (targetRole: UserRole) => {
    try {
      setLoadingState(true);
      const res = await fetch(`/api/hms/state?role=${targetRole}`, {
        headers: { "x-hms-role": targetRole },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Unable to load hospital data.");
      }
      const data = (await res.json()) as HMSStatePayload;
      setHmsState(data);
      setBannerError(null);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Failed to load hospital data.");
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    void fetchHMSState(role);
  }, [role, fetchHMSState]);

  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    setSearchQuery("");
    setSelectedPatientId(null);
    setAiError(null);
    if (nextRole === "patient" && activeScreen === "patients") {
      setActiveScreen("doctors");
    }
  };

  const handleNavigate = useCallback((screen: ScreenId, nextSearch = "") => {
    setActiveScreen(screen);
    setSearchQuery(nextSearch);
    setMobileNavOpen(false);
  }, []);

  const handleSendAI = async (text: string) => {
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg: AIChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      role,
      text,
      timestamp: nowLabel,
    };

    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setAiLoading(true);
    setAiError(null);
    if (!aiOpen) setAiOpen(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hms-role": role,
        },
        body: JSON.stringify({
          role,
          message: text,
          history: nextHistory.map((m) => ({ sender: m.sender, text: m.text })),
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        reply?: string;
        actions?: AIAction[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(body.error || "Assistant request failed.");
      }

      const actions = body.actions ?? [];
      const assistantMsg: AIChatMessage = {
        id: `a-${Date.now()}`,
        sender: "assistant",
        role,
        text: body.reply || "Done.",
        actions,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setChatMessages((prev) => [...prev, assistantMsg]);

      // Apply autonomous navigation and refresh data if mutated
      let mutated = false;
      for (const action of actions) {
        if (action.type === "mutate") {
          mutated = true;
        }
        if (action.type === "navigate" && action.screen) {
          setActiveScreen(action.screen);
          if (typeof action.searchQuery === "string") {
            setSearchQuery(action.searchQuery);
          }
          if (typeof action.selectedPatientId === "number") {
            setSelectedPatientId(action.selectedPatientId);
          }
        }
      }

      if (mutated) {
        await fetchHMSState(role);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to reach CarePoint AI.");
    } finally {
      setAiLoading(false);
    }
  };

  const apiMutate = async (url: string, method: string, payload?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-hms-role": role,
      },
      body: payload !== undefined ? JSON.stringify({ ...(payload as object), role }) : undefined,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      const msg = body.error || "Operation failed.";
      setBannerError(msg);
      throw new Error(msg);
    }
    setBannerError(null);
    await fetchHMSState(role);
  };

  const navItems: { id: ScreenId; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "patients", label: "Patients", icon: Users },
    { id: "doctors", label: "Doctors", icon: Stethoscope },
    { id: "staff", label: "Staff", icon: UserCheck },
    { id: "appointments", label: "Appointments", icon: Calendar },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <a
            href="#dashboard"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate("dashboard");
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            CarePoint
          </a>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => handleNavigate("dashboard")}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
              activeScreen === "dashboard" ? "text-slate-950 underline underline-offset-8 decoration-teal-700" : ""
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => handleNavigate("patients")}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
              activeScreen === "patients" ? "text-slate-950 underline underline-offset-8 decoration-teal-700" : ""
            }`}
          >
            Patient Care
          </button>
          <button
            type="button"
            onClick={() => handleNavigate("doctors")}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
              activeScreen === "doctors" || activeScreen === "staff"
                ? "text-slate-950 underline underline-offset-8 decoration-teal-700"
                : ""
            }`}
          >
            Directory
          </button>
          <button
            type="button"
            onClick={() => handleNavigate("appointments")}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
              activeScreen === "appointments" ? "text-slate-950 underline underline-offset-8 decoration-teal-700" : ""
            }`}
          >
            Appointments
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setAiOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{aiOpen ? "Hide Assistant" : "AI Assistant"}</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar Navigation */}
        <aside
          className={`${
            mobileNavOpen ? "fixed inset-y-0 left-0 top-16 z-30 block" : "hidden"
          } w-60 shrink-0 border-r border-slate-200 bg-white p-4 lg:block`}
        >
          <p className="px-3 pb-2 text-xs font-medium text-slate-400">Hospital Modules</p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? "bg-teal-50 text-teal-800"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-teal-700" : "text-slate-400"}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-8 border-t border-slate-100 pt-4 px-3">
            <p className="text-xs font-medium text-slate-900">Access Scope</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {role === "patient"
                ? "Patient mode shows doctor & staff names, posts, and appointment booking while protecting clinical patient records."
                : role === "doctor"
                  ? "Doctor mode grants full access to patient care dossiers, vitals, diagnoses, and autonomous UI navigation."
                  : "Admin mode provides full hospital management across patients, doctors, staff, and schedules."}
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 p-6 lg:p-8 overflow-y-auto">
          {/* Workspace Toolbar: Role Switcher + Global Search */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                {(["patient", "doctor", "admin"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleSwitch(r)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                      role === r
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {r} Mode
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500">
                {role === "patient"
                  ? "Viewing Doctors & Staff Directory"
                  : role === "doctor"
                    ? "Viewing Clinical Care & Patient Records"
                    : "Full Administrative Control"}
              </span>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter ${activeScreen}...`}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {bannerError && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
            >
              <span>{bannerError}</span>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                className="ml-4 font-medium underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingState && hmsState.doctors.length === 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white p-5" />
                ))}
              </div>
              <div className="h-72 rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : (
            <>
              {activeScreen === "dashboard" && (
                <DashboardView
                  data={hmsState}
                  role={role}
                  onNavigate={handleNavigate}
                  onSelectPatient={(p) => setSelectedPatientId(p.id)}
                  onAskAI={(prompt) => void handleSendAI(prompt)}
                />
              )}

              {activeScreen === "patients" && (
                <PatientsView
                  role={role}
                  patients={hmsState.patients}
                  doctors={hmsState.doctors}
                  appointments={hmsState.appointments}
                  searchQuery={searchQuery}
                  selectedPatientId={selectedPatientId}
                  onSelectPatient={setSelectedPatientId}
                  onAddPatient={(payload) => apiMutate("/api/patients", "POST", payload)}
                  onUpdateCare={(id, updates) => apiMutate(`/api/patients/${id}`, "PATCH", updates)}
                  onDeletePatient={(id) => apiMutate(`/api/patients/${id}`, "DELETE")}
                  onNavigate={(s) => handleNavigate(s)}
                />
              )}

              {(activeScreen === "doctors" || activeScreen === "staff") && (
                <DirectoryView
                  mode={activeScreen}
                  role={role}
                  doctors={hmsState.doctors}
                  staff={hmsState.staff}
                  searchQuery={searchQuery}
                  onAddDoctor={(payload: Omit<Doctor, "id" | "availability">) =>
                    apiMutate("/api/doctors", "POST", payload)
                  }
                  onDeleteDoctor={(id) => apiMutate(`/api/doctors/${id}`, "DELETE")}
                  onAddStaff={(payload: Omit<StaffMember, "id">) =>
                    apiMutate("/api/staff", "POST", payload)
                  }
                  onDeleteStaff={(id) => apiMutate(`/api/staff/${id}`, "DELETE")}
                  onBookWithDoctor={(docName) => {
                    setPreselectedDoctorName(docName);
                    handleNavigate("appointments");
                  }}
                />
              )}

              {activeScreen === "appointments" && (
                <AppointmentsView
                  role={role}
                  appointments={hmsState.appointments}
                  doctors={hmsState.doctors}
                  patients={hmsState.patients}
                  searchQuery={searchQuery}
                  preselectedDoctorName={preselectedDoctorName}
                  onClearPreselectedDoctor={() => setPreselectedDoctorName(null)}
                  onBookAppointment={(payload) => apiMutate("/api/appointments", "POST", payload)}
                  onUpdateStatus={(id, status: Appointment["status"]) =>
                    apiMutate(`/api/appointments/${id}`, "PATCH", { status })
                  }
                  onDeleteAppointment={(id) => apiMutate(`/api/appointments/${id}`, "DELETE")}
                />
              )}
            </>
          )}
        </main>

        {/* Right AI Assistant Panel */}
        <AIAssistantPanel
          role={role}
          isOpen={aiOpen}
          onClose={() => setAiOpen(false)}
          messages={chatMessages}
          isLoading={aiLoading}
          error={aiError}
          onSendMessage={(msg) => void handleSendAI(msg)}
          onClearChat={() => {
            setChatMessages([]);
            setAiError(null);
          }}
        />
      </div>
    </div>
  );
}
