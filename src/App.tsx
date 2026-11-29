import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Calendar,
  LayoutDashboard,
  LogOut,
  Menu,
  PlayCircle,
  ScrollText,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { AIAssistantPanel } from "./components/AIAssistantPanel";
import { AppointmentsView } from "./components/AppointmentsView";
import { AuditLogsView } from "./components/AuditLogsView";
import { AuthGate } from "./components/AuthGate";
import { DashboardView } from "./components/DashboardView";
import { DirectoryView } from "./components/DirectoryView";
import { GlobalSearchModal } from "./components/GlobalSearchModal";
import { IntroVideoModal } from "./components/IntroVideoModal";
import { PatientsView } from "./components/PatientsView";
import { UsersView } from "./components/UsersView";
import type {
  AIAction,
  AIChatMessage,
  Appointment,
  AuditLogEntry,
  AuthUser,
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
  // In-memory session token & user (never persisted in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const [activeScreen, setActiveScreen] = useState<ScreenId>("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [preselectedDoctorName, setPreselectedDoctorName] = useState<string | null>(null);

  const [hmsState, setHmsState] = useState<HMSStatePayload>(EMPTY_STATE);
  const [adminUsers, setAdminUsers] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);
  const [loadingState, setLoadingState] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(true);
  const [introOpen, setIntroOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<AIChatMessage[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleSignOut = useCallback(() => {
    setAuthToken(null);
    setAuthUser(null);
    setHmsState(EMPTY_STATE);
    setAdminUsers([]);
    setAuditLogs([]);
    setChatMessages([]);
    setAiError(null);
    setBannerError(null);
    setActiveScreen("dashboard");
    setSearchQuery("");
    setSelectedPatientId(null);
    setGlobalSearchOpen(false);
  }, []);

  const fetchAuditLogs = useCallback(
    async (token: string) => {
      try {
        setAuditLogsLoading(true);
        const res = await fetch("/api/admin/audit-logs", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          handleSignOut();
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as { logs: AuditLogEntry[] };
          setAuditLogs(data.logs);
        }
      } finally {
        setAuditLogsLoading(false);
      }
    },
    [handleSignOut]
  );

  const fetchHMSState = useCallback(
    async (token: string, role: UserRole) => {
      try {
        setLoadingState(true);
        const res = await fetch("/api/hms/state", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          handleSignOut();
          return;
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || "Unable to load hospital data.");
        }
        const data = (await res.json()) as HMSStatePayload;
        setHmsState(data);
        setBannerError(null);

        if (role === "admin") {
          const [usersRes] = await Promise.all([
            fetch("/api/admin/users", {
              headers: { Authorization: `Bearer ${token}` },
            }),
            fetchAuditLogs(token),
          ]);
          if (usersRes.ok) {
            const usersData = (await usersRes.json()) as { users: AuthUser[] };
            setAdminUsers(usersData.users);
          }
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : "Failed to load hospital data.");
      } finally {
        setLoadingState(false);
      }
    },
    [fetchAuditLogs, handleSignOut]
  );

  useEffect(() => {
    if (authToken && authUser) {
      void fetchHMSState(authToken, authUser.role);
    }
  }, [authToken, authUser, fetchHMSState]);

  useEffect(() => {
    if (!authToken || !authUser) return;

    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
        return;
      }
      if (e.key === "/") {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isTyping =
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          target?.isContentEditable;
        if (!isTyping) {
          e.preventDefault();
          setGlobalSearchOpen(true);
        }
      }
    };

    window.addEventListener("keydown", handleGlobalShortcut);
    return () => window.removeEventListener("keydown", handleGlobalShortcut);
  }, [authToken, authUser]);

  if (!authToken || !authUser) {
    return (
      <AuthGate
        onAuthenticated={(token, user) => {
          setAuthToken(token);
          setAuthUser(user);
          setActiveScreen("dashboard");
          setSearchQuery("");
          setSelectedPatientId(null);
          setChatMessages([]);
          setAiError(null);
          setBannerError(null);
        }}
      />
    );
  }

  const role = authUser.role;

  const handleNavigate = (screen: ScreenId, nextSearch = "") => {
    setActiveScreen(screen);
    setSearchQuery(nextSearch);
    setMobileNavOpen(false);
    if (screen === "audit-logs" && role === "admin" && authToken) {
      void fetchAuditLogs(authToken);
    }
  };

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
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          message: text,
          history: nextHistory.map((m) => ({ sender: m.sender, text: m.text })),
        }),
      });

      if (res.status === 401) {
        handleSignOut();
        return;
      }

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
        await fetchHMSState(authToken, role);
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
        Authorization: `Bearer ${authToken}`,
      },
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
    });
    if (res.status === 401) {
      handleSignOut();
      return;
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      const msg = body.error || "Operation failed.";
      setBannerError(msg);
      throw new Error(msg);
    }
    setBannerError(null);
    await fetchHMSState(authToken, role);
  };

  const navItems: { id: ScreenId; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "patients", label: "Patients", icon: Users },
    { id: "doctors", label: "Doctors", icon: Stethoscope },
    { id: "staff", label: "Staff", icon: UserCheck },
    { id: "appointments", label: "Appointments", icon: Calendar },
    ...(role === "admin"
      ? [
          { id: "users" as ScreenId, label: "Users", icon: ShieldCheck },
          { id: "audit-logs" as ScreenId, label: "Audit Logs", icon: ScrollText },
        ]
      : []),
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
              activeScreen === "dashboard"
                ? "text-slate-950 underline underline-offset-8 decoration-teal-700"
                : ""
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => handleNavigate("patients")}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
              activeScreen === "patients"
                ? "text-slate-950 underline underline-offset-8 decoration-teal-700"
                : ""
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
              activeScreen === "appointments"
                ? "text-slate-950 underline underline-offset-8 decoration-teal-700"
                : ""
            }`}
          >
            Appointments
          </button>
          {role === "admin" && (
            <button
              type="button"
              onClick={() => handleNavigate("audit-logs")}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
                activeScreen === "audit-logs"
                  ? "text-slate-950 underline underline-offset-8 decoration-teal-700"
                  : ""
              }`}
            >
              Audit Logs
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIntroOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <PlayCircle className="h-3.5 w-3.5 text-teal-700" />
            <span>Intro Video</span>
          </button>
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
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-teal-700" : "text-slate-400"}`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-8 border-t border-slate-100 pt-4 px-3">
            <p className="text-xs font-medium text-slate-900">Verified Session</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {role === "patient"
                ? "Patient portal shows doctor & staff posts and your personal appointments while protecting other patients' records."
                : role === "doctor"
                  ? "Doctor portal unlocks encrypted patient care dossiers, vitals, diagnoses, and autonomous UI navigation."
                  : "Admin portal grants full hospital governance and encrypted account provisioning."}
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 p-6 lg:p-8 overflow-y-auto">
          {/* Workspace Toolbar: Verified Account Info + Sign Out + Search */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-xs">
                <p className="font-semibold text-slate-900">{authUser.name}</p>
                <p className="text-slate-500">
                  <span className="capitalize font-medium text-teal-700">{authUser.role}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{authUser.email}</span>
                  <span aria-hidden="true"> · </span>
                  <span>Email verified</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(true)}
                className="inline-flex flex-1 sm:flex-initial items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 transition-colors hover:border-teal-600/50 hover:text-slate-800 whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-2">
                  <Search className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                  <span>
                    {role === "patient"
                      ? "Global search (doctors, staff, visits)..."
                      : "Global search (patients, staff, doctors)..."}
                  </span>
                </span>
                <kbd className="hidden md:inline-block rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-slate-500">
                  Ctrl K
                </kbd>
              </button>

              {activeScreen !== "dashboard" && (
                <div className="relative w-full sm:w-52">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Filter ${activeScreen}...`}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear filter"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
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

              {activeScreen === "users" && role === "admin" && (
                <UsersView
                  users={adminUsers}
                  currentUserId={authUser.id}
                  searchQuery={searchQuery}
                  onCreateUser={(payload) => apiMutate("/api/admin/users", "POST", payload)}
                  onDeleteUser={(id) => apiMutate(`/api/admin/users/${id}`, "DELETE")}
                />
              )}

              {activeScreen === "audit-logs" && role === "admin" && (
                <AuditLogsView
                  role={role}
                  logs={auditLogs}
                  searchQuery={searchQuery}
                  loading={auditLogsLoading}
                  onRefresh={() => fetchAuditLogs(authToken)}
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
      <IntroVideoModal open={introOpen} onClose={() => setIntroOpen(false)} />
      <GlobalSearchModal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        role={role}
        data={hmsState}
        adminUsers={adminUsers}
        auditLogs={auditLogs}
        onSelectResult={({ screen, searchQuery: nextQuery, patientId }) => {
          if (typeof patientId === "number") {
            setSelectedPatientId(patientId);
          }
          handleNavigate(screen, nextQuery ?? "");
        }}
        onBookWithDoctor={(docName) => {
          setPreselectedDoctorName(docName);
          handleNavigate("appointments");
        }}
      />
    </div>
  );
}
