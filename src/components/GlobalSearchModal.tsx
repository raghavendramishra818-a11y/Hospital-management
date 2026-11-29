import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Calendar,
  CalendarPlus,
  ScrollText,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type {
  Appointment,
  AuditLogEntry,
  AuthUser,
  Doctor,
  HMSStatePayload,
  Patient,
  ScreenId,
  StaffMember,
  UserRole,
} from "../types/hms";

export type SearchModule =
  | "all"
  | "patients"
  | "doctors"
  | "staff"
  | "appointments"
  | "users"
  | "audit-logs";

interface SearchResultItem {
  key: string;
  module: Exclude<SearchModule, "all">;
  moduleLabel: string;
  title: string;
  subtitle: string;
  tertiary?: string;
  score: number;
  targetScreen: ScreenId;
  patientId?: number;
  filterText?: string;
  doctorNameForBooking?: string;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  role: UserRole;
  data: HMSStatePayload;
  adminUsers: AuthUser[];
  auditLogs: AuditLogEntry[];
  onSelectResult: (action: {
    screen: ScreenId;
    searchQuery?: string;
    patientId?: number;
  }) => void;
  onBookWithDoctor: (doctorName: string) => void;
}

function tokenizeQuery(raw: string): string[] {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

function computeScore(
  terms: string[],
  primaryTitle: string,
  secondaryFields: Array<string | number | undefined | null>,
  idValue?: number
): number {
  if (terms.length === 0) return 0;

  const titleLower = primaryTitle.toLowerCase();
  const idToken = idValue !== undefined ? `#${idValue}` : "";
  const idRaw = idValue !== undefined ? String(idValue) : "";
  const haystack = [
    titleLower,
    idToken,
    idRaw,
    ...secondaryFields.map((f) => (f == null ? "" : String(f).toLowerCase())),
  ].join(" ");

  for (const term of terms) {
    if (!haystack.includes(term)) {
      return 0;
    }
  }

  let score = 10;
  const fullQuery = terms.join(" ");

  if (idToken && (fullQuery === idToken || fullQuery === idRaw)) {
    score += 100;
  }
  if (titleLower === fullQuery) {
    score += 80;
  } else if (titleLower.startsWith(fullQuery)) {
    score += 50;
  } else if (titleLower.includes(fullQuery)) {
    score += 30;
  } else {
    for (const term of terms) {
      if (titleLower.includes(term)) score += 12;
    }
  }

  return score;
}

function highlightMatch(text: string, terms: string[]): ReactNode {
  if (!terms.length || !text) return text;
  const escaped = terms
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .filter(Boolean);
  if (!escaped.length) return text;

  const regex = new RegExp(`(${escaped.join("|")})`, "ig");
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="rounded-sm bg-teal-100 px-0.5 text-teal-950">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

const MODULE_META: Record<
  Exclude<SearchModule, "all">,
  { label: string; icon: typeof Users; actionLabel: string }
> = {
  patients: { label: "Patients", icon: Users, actionLabel: "Open dossier" },
  doctors: { label: "Doctors", icon: Stethoscope, actionLabel: "View doctor" },
  staff: { label: "Staff", icon: UserCheck, actionLabel: "View staff" },
  appointments: { label: "Appointments", icon: Calendar, actionLabel: "View visit" },
  users: { label: "Users", icon: ShieldCheck, actionLabel: "View account" },
  "audit-logs": { label: "Audit Logs", icon: ScrollText, actionLabel: "Inspect log" },
};

export function GlobalSearchModal({
  open,
  onClose,
  role,
  data,
  adminUsers,
  auditLogs,
  onSelectResult,
  onBookWithDoctor,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const [activeModule, setActiveModule] = useState<SearchModule>("all");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setSelectedIndex(0);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 15);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const doctorMap = useMemo(() => {
    const map = new Map<number, Doctor>();
    for (const d of data.doctors) {
      map.set(d.id, d);
    }
    return map;
  }, [data.doctors]);

  const terms = useMemo(() => tokenizeQuery(query), [query]);

  const allResults = useMemo<SearchResultItem[]>(() => {
    const results: SearchResultItem[] = [];
    const hasQuery = terms.length > 0;

    // 1. Patients (strictly Doctor / Admin only)
    if (role !== "patient") {
      for (const p of data.patients as Patient[]) {
        const assignedDoc = p.assignedDoctorId ? doctorMap.get(p.assignedDoctorId) : undefined;
        const score = hasQuery
          ? computeScore(
              terms,
              p.name,
              [
                p.diagnosis,
                p.ward,
                p.phone,
                p.address,
                p.bloodGroup,
                p.admissionStatus,
                p.medications,
                p.careNotes,
                p.vitals,
                assignedDoc?.name,
              ],
              p.id
            )
          : 1;
        if (score > 0) {
          results.push({
            key: `patient-${p.id}`,
            module: "patients",
            moduleLabel: "Patient",
            title: p.name,
            subtitle: `#${p.id} · ${p.age}y ${p.gender} · ${p.bloodGroup} · ${p.admissionStatus} · ${p.ward}`,
            tertiary: `${p.diagnosis}${assignedDoc ? ` · ${assignedDoc.name}` : ""}`,
            score,
            targetScreen: "patients",
            patientId: p.id,
          });
        }
      }
    }

    // 2. Doctors (all roles)
    for (const d of data.doctors as Doctor[]) {
      const score = hasQuery
        ? computeScore(
            terms,
            d.name,
            [d.post, d.specialization, d.department, d.shift, d.room, d.availability, d.phone],
            d.id
          )
        : 1;
      if (score > 0) {
        results.push({
          key: `doctor-${d.id}`,
          module: "doctors",
          moduleLabel: "Doctor",
          title: d.name,
          subtitle: `${d.post} · ${d.department} · ${d.room}`,
          tertiary: `${d.shift} shift · ${d.availability} · ${d.phone}`,
          score,
          targetScreen: "doctors",
          filterText: d.name,
          doctorNameForBooking: d.name,
        });
      }
    }

    // 3. Staff (all roles)
    for (const s of data.staff as StaffMember[]) {
      const score = hasQuery
        ? computeScore(terms, s.name, [s.post, s.department, s.shift, s.station, s.phone], s.id)
        : 1;
      if (score > 0) {
        results.push({
          key: `staff-${s.id}`,
          module: "staff",
          moduleLabel: "Staff",
          title: s.name,
          subtitle: `${s.post} · ${s.department}`,
          tertiary: `${s.shift} shift · ${s.station} · ${s.phone}`,
          score,
          targetScreen: "staff",
          filterText: s.name,
        });
      }
    }

    // 4. Appointments (role-scoped from backend)
    for (const a of data.appointments as Appointment[]) {
      const score = hasQuery
        ? computeScore(
            terms,
            `${a.patientName} — ${a.doctorName}`,
            [a.reason, a.appointmentDate, a.appointmentTime, a.status],
            a.id
          )
        : 1;
      if (score > 0) {
        results.push({
          key: `appointment-${a.id}`,
          module: "appointments",
          moduleLabel: "Appointment",
          title: `${a.patientName} with ${a.doctorName}`,
          subtitle: `#${a.id} · ${a.appointmentDate} · ${a.appointmentTime} · ${a.status}`,
          tertiary: a.reason,
          score,
          targetScreen: "appointments",
          filterText: a.patientName,
        });
      }
    }

    // 5. Admin User Accounts (strictly Admin only)
    if (role === "admin") {
      for (const u of adminUsers) {
        const score = hasQuery ? computeScore(terms, u.name, [u.email, u.role], u.id) : 1;
        if (score > 0) {
          results.push({
            key: `user-${u.id}`,
            module: "users",
            moduleLabel: "Account",
            title: u.name,
            subtitle: `#${u.id} · ${u.role} · ${u.email}`,
            tertiary: u.emailVerified ? "Email verified" : "Verification pending",
            score,
            targetScreen: "users",
            filterText: u.email,
          });
        }
      }

      // 6. Audit Logs (strictly Admin only)
      for (const log of auditLogs) {
        const score = hasQuery
          ? computeScore(
              terms,
              log.action,
              [log.actorName, log.actorEmail, log.actorRole, log.target, log.details, log.category, log.status],
              log.id
            )
          : 1;
        if (score > 0) {
          results.push({
            key: `audit-${log.id}`,
            module: "audit-logs",
            moduleLabel: "Audit Log",
            title: log.action,
            subtitle: `#${log.id} · ${log.category} · ${log.actorName} · ${log.status}`,
            tertiary: `${log.target} · ${log.details}`,
            score,
            targetScreen: "audit-logs",
            filterText: log.action,
          });
        }
      }
    }

    if (hasQuery) {
      results.sort((a, b) => b.score - a.score);
    }

    return results;
  }, [terms, role, data.patients, data.doctors, data.staff, data.appointments, adminUsers, auditLogs, doctorMap]);

  const moduleCounts = useMemo(() => {
    const counts: Record<SearchModule, number> = {
      all: allResults.length,
      patients: 0,
      doctors: 0,
      staff: 0,
      appointments: 0,
      users: 0,
      "audit-logs": 0,
    };
    for (const item of allResults) {
      counts[item.module] += 1;
    }
    return counts;
  }, [allResults]);

  const availableModules = useMemo<Array<{ id: SearchModule; label: string }>>(() => {
    const tabs: Array<{ id: SearchModule; label: string }> = [{ id: "all", label: "All" }];
    if (role !== "patient") tabs.push({ id: "patients", label: "Patients" });
    tabs.push({ id: "doctors", label: "Doctors" });
    tabs.push({ id: "staff", label: "Staff" });
    tabs.push({ id: "appointments", label: "Appointments" });
    if (role === "admin") {
      tabs.push({ id: "users", label: "Users" });
      tabs.push({ id: "audit-logs", label: "Audit Logs" });
    }
    return tabs;
  }, [role]);

  const visibleResults = useMemo(() => {
    if (activeModule !== "all") {
      return allResults
        .filter((item) => item.module === activeModule)
        .slice(0, query.trim() ? 40 : 15);
    }
    if (query.trim()) {
      return allResults.slice(0, 40);
    }
    // Balanced preview across all modules before the user types a query
    const perModuleCap = 3;
    const seenPerModule = new Map<string, number>();
    const balanced: SearchResultItem[] = [];
    for (const item of allResults) {
      const count = seenPerModule.get(item.module) ?? 0;
      if (count < perModuleCap) {
        balanced.push(item);
        seenPerModule.set(item.module, count + 1);
      }
    }
    return balanced.slice(0, 15);
  }, [allResults, activeModule, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, activeModule]);

  const activateItem = (item: SearchResultItem) => {
    onSelectResult({
      screen: item.targetScreen,
      patientId: item.patientId,
      searchQuery: item.patientId ? "" : item.filterText ?? "",
    });
    onClose();
  };

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          visibleResults.length === 0 ? 0 : (prev + 1) % visibleResults.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          visibleResults.length === 0
            ? 0
            : (prev - 1 + visibleResults.length) % visibleResults.length
        );
      } else if (e.key === "Enter" && visibleResults[selectedIndex]) {
        e.preventDefault();
        activateItem(visibleResults[selectedIndex]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, visibleResults, selectedIndex, onClose]);

  if (!open) return null;

  const quickLookups =
    role === "patient"
      ? ["On Duty", "Cardiology", "Morning", "Scheduled"]
      : ["Inpatient", "On Duty", "Morning", "Cardiology", "Scheduled"];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global hospital search"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 px-4 pt-14 pb-8 sm:pt-20"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-teal-700" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              role === "patient"
                ? "Search doctors, hospital staff, posts, shifts, or your appointments..."
                : "Search patients, diagnoses, doctors, staff, shifts, appointments..."
            }
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear global search"
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Module Segmented Tabs */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-2 overflow-x-auto">
          <div className="flex items-center gap-1">
            {availableModules.map((tab) => {
              const isActive = activeModule === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveModule(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {moduleCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {!query.trim() && (
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-slate-400">Quick lookup:</span>
              {quickLookups.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQuery(term)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-teal-600/40 hover:text-teal-800 whitespace-nowrap shrink-0"
                >
                  {term}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {visibleResults.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900">
                No matching records across {activeModule === "all" ? "hospital modules" : activeModule}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try another name, department, shift, diagnosis, ward, or ID number (such as #1).
              </p>
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveModule("all");
                  }}
                  className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Reset search filters
                </button>
              )}
            </div>
          ) : (
            visibleResults.map((item, idx) => {
              const meta = MODULE_META[item.module];
              const Icon = meta.icon;
              const isHighlighted = idx === selectedIndex;

              return (
                <div
                  key={item.key}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => activateItem(item)}
                  className={`flex cursor-pointer items-center justify-between gap-4 px-4 py-3 transition-colors ${
                    isHighlighted ? "bg-teal-50/70" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        isHighlighted
                          ? "border-teal-200 bg-white text-teal-700"
                          : "border-slate-200 bg-slate-50 text-slate-500"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {highlightMatch(item.title, terms)}
                        </p>
                        <span className="text-xs text-slate-400 shrink-0">
                          · {item.moduleLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono-tabular text-xs text-slate-600">
                        {highlightMatch(item.subtitle, terms)}
                      </p>
                      {item.tertiary && (
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          {highlightMatch(item.tertiary, terms)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.doctorNameForBooking && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onBookWithDoctor(item.doctorNameForBooking!);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <CalendarPlus className="h-3.5 w-3.5 text-teal-700" />
                        Book
                      </button>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 whitespace-nowrap">
                      {meta.actionLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Keyboard Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span>Up / Down to select</span>
            <span aria-hidden="true">·</span>
            <span>Enter to open</span>
            <span aria-hidden="true">·</span>
            <span>Esc to close</span>
          </div>
          <span className="font-mono-tabular text-slate-400">
            Showing {visibleResults.length} of{" "}
            {activeModule === "all" ? allResults.length : moduleCounts[activeModule]} matches
          </span>
        </div>
      </div>
    </div>
  );
}
