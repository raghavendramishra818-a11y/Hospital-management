import { useMemo, useState } from "react";
import { ArrowDownUp, Lock, RefreshCw, ScrollText } from "lucide-react";
import type {
  AuditLogCategory,
  AuditLogEntry,
  AuditLogStatus,
  UserRole,
} from "../types/hms";

interface AuditLogsViewProps {
  role: UserRole;
  logs: AuditLogEntry[];
  searchQuery: string;
  loading?: boolean;
  onRefresh: () => Promise<void>;
}

const MUTATION_ACTIONS = new Set([
  "REGISTER_VERIFIED",
  "USER_PROVISIONED",
  "USER_DELETED",
  "PATIENT_CREATED",
  "PATIENT_CARE_UPDATED",
  "PATIENT_DELETED",
  "DOCTOR_ADDED",
  "DOCTOR_REMOVED",
  "STAFF_ADDED",
  "STAFF_REMOVED",
  "APPOINTMENT_BOOKED",
  "APPOINTMENT_STATUS_UPDATED",
  "APPOINTMENT_DELETED",
]);

function formatTimestamp(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date: iso.slice(0, 10), time: "" };
  }
  return {
    date: d.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }),
  };
}

export function AuditLogsView({
  role,
  logs,
  searchQuery,
  loading = false,
  onRefresh,
}: AuditLogsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<"all" | AuditLogCategory>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AuditLogStatus>("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const stats = useMemo(() => {
    let mutations = 0;
    let authAccess = 0;
    let denied = 0;
    for (const entry of logs) {
      if (MUTATION_ACTIONS.has(entry.action) && entry.status === "success") {
        mutations += 1;
      }
      if (entry.category === "auth" || entry.action === "HMS_STATE_ACCESSED" || entry.action === "PATIENT_DOSSIERS_ACCESSED" || entry.action === "ADMIN_USERS_ACCESSED") {
        authAccess += 1;
      }
      if (entry.status === "denied" || entry.status === "error") {
        denied += 1;
      }
    }
    return { total: logs.length, mutations, authAccess, denied };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = logs.filter((entry) => {
      if (categoryFilter !== "all" && entry.category !== categoryFilter) return false;
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        (entry.actorEmail?.toLowerCase().includes(q) ?? false) ||
        entry.actorRole.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q)
      );
    });

    if (sortOrder === "oldest") {
      return [...matched].reverse();
    }
    return matched;
  }, [categoryFilter, logs, searchQuery, sortOrder, statusFilter]);

  if (role !== "admin") {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
          Admin Audit Logs Restricted
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Chronological security and mutation audit logs are strictly accessible to Hospital Administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            System Audit Logs
          </h2>
          <p className="text-xs text-slate-500">
            Chronological record of all data mutations, authentication steps, and access checks
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as "all" | AuditLogCategory)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="auth">Authentication</option>
            <option value="patient">Patients &amp; Care</option>
            <option value="directory">Doctors &amp; Staff</option>
            <option value="appointment">Appointments</option>
            <option value="user">User Accounts</option>
            <option value="ai">AI Assistant</option>
            <option value="system">System Access</option>
          </select>

          <select
            aria-label="Filter by outcome"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | AuditLogStatus)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">All Outcomes</option>
            <option value="success">Success</option>
            <option value="denied">Denied</option>
            <option value="error">Error</option>
          </select>

          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === "newest" ? "oldest" : "newest"))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-slate-500" />
            <span>{sortOrder === "newest" ? "Newest First" : "Oldest First"}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Events</p>
          <p className="mt-1 font-display text-2xl font-semibold font-mono-tabular text-slate-900">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Data Mutations</p>
          <p className="mt-1 font-display text-2xl font-semibold font-mono-tabular text-teal-700">
            {stats.mutations}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Access &amp; Auth Events</p>
          <p className="mt-1 font-display text-2xl font-semibold font-mono-tabular text-slate-900">
            {stats.authAccess}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Denied / Errors</p>
          <p className="mt-1 font-display text-2xl font-semibold font-mono-tabular text-red-700">
            {stats.denied}
          </p>
        </div>
      </div>

      {/* Audit Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center">
            <ScrollText className="mx-auto h-6 w-6 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-900">No matching audit events</p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing the search query or adjusting the category/outcome filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-4 py-3 font-medium text-right">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((entry) => {
                  const { date, time } = formatTimestamp(entry.timestamp);
                  const isMutation = MUTATION_ACTIONS.has(entry.action);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="font-mono-tabular font-medium text-slate-900">
                          #{entry.id} · {time}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-400">{date}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-mono-tabular font-semibold text-slate-900">
                          {entry.action}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {entry.category}
                          {isMutation ? " · mutation" : " · access"}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-slate-900">{entry.actorName}</p>
                        <p className="text-[11px] text-slate-500">
                          <span className="capitalize">{entry.actorRole}</span>
                          {entry.actorEmail ? ` · ${entry.actorEmail}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-slate-800">{entry.target}</td>
                      <td className="px-4 py-3 align-top font-mono-tabular text-[11px] text-slate-600 whitespace-nowrap">
                        {entry.source}
                      </td>
                      <td className="px-4 py-3 align-top max-w-xs leading-relaxed text-slate-600">
                        {entry.details}
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <span
                          className={`font-medium capitalize ${
                            entry.status === "success"
                              ? "text-teal-700"
                              : entry.status === "denied"
                                ? "text-red-700"
                                : "text-amber-700"
                          }`}
                        >
                          {entry.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
