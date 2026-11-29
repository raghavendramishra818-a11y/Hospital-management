import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { Appointment, Doctor, Patient, UserRole } from "../types/hms";

interface AppointmentsViewProps {
  role: UserRole;
  appointments: Appointment[];
  doctors: Doctor[];
  patients: Patient[];
  searchQuery: string;
  preselectedDoctorName?: string | null;
  onClearPreselectedDoctor: () => void;
  onBookAppointment: (payload: {
    patientName: string;
    doctorId: number;
    appointmentDate: string;
    appointmentTime: string;
    reason: string;
  }) => Promise<void>;
  onUpdateStatus: (id: number, status: Appointment["status"]) => Promise<void>;
  onDeleteAppointment: (id: number) => Promise<void>;
}

export function AppointmentsView({
  role,
  appointments,
  doctors,
  patients,
  searchQuery,
  preselectedDoctorName,
  onClearPreselectedDoctor,
  onBookAppointment,
  onUpdateStatus,
  onDeleteAppointment,
}: AppointmentsViewProps) {
  const [statusFilter, setStatusFilter] = useState<"All" | Appointment["status"]>("All");
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    patientName: "",
    doctorId: doctors[0]?.id ? String(doctors[0].id) : "",
    appointmentDate: new Date().toISOString().slice(0, 10),
    appointmentTime: "10:30",
    reason: "Consultation",
  });

  useEffect(() => {
    if (preselectedDoctorName) {
      const matched = doctors.find((d) =>
        d.name.toLowerCase().includes(preselectedDoctorName.toLowerCase())
      );
      if (matched) {
        setForm((prev) => ({ ...prev, doctorId: String(matched.id) }));
      }
      setShowModal(true);
      onClearPreselectedDoctor();
    }
  }, [preselectedDoctorName, doctors, onClearPreselectedDoctor]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = appointments.filter((a) => {
    const matchesStatus = statusFilter === "All" || a.status === statusFilter;
    const matchesQuery =
      !q ||
      a.patientName.toLowerCase().includes(q) ||
      a.doctorName.toLowerCase().includes(q) ||
      a.reason.toLowerCase().includes(q) ||
      a.appointmentDate.includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientName.trim() || !form.doctorId) return;
    await onBookAppointment({
      patientName: form.patientName.trim(),
      doctorId: Number(form.doctorId),
      appointmentDate: form.appointmentDate,
      appointmentTime: form.appointmentTime,
      reason: form.reason,
    });
    setShowModal(false);
    setForm((prev) => ({ ...prev, patientName: "", reason: "Consultation" }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            {role === "patient" ? "My Scheduled Visits" : "Appointment Schedule"}
          </h2>
          <p className="text-xs text-slate-500">
            {role === "patient"
              ? "Book a consultation with any hospital doctor or ask CarePoint AI to schedule it for you."
              : `Showing ${filtered.length} of ${appointments.length} appointments`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(["All", "Scheduled", "Completed", "Cancelled"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Book Appointment
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-900">No appointments to display</p>
            <p className="mt-1 text-xs text-slate-500">
              Schedule a new visit using the Book Appointment button or the AI Assistant.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">ID</th>
                  <th className="px-5 py-3 font-medium">Patient</th>
                  <th className="px-5 py-3 font-medium">Doctor</th>
                  <th className="px-5 py-3 font-medium">Date &amp; Time</th>
                  <th className="px-5 py-3 font-medium">Reason</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  {role !== "patient" && (
                    <th className="px-5 py-3 font-medium text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-mono-tabular text-slate-500">#{a.id}</td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">{a.patientName}</td>
                    <td className="px-5 py-3.5 text-slate-800">{a.doctorName}</td>
                    <td className="px-5 py-3.5 font-mono-tabular text-slate-600">
                      {a.appointmentDate} · {a.appointmentTime}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{a.reason}</td>
                    <td className="px-5 py-3.5">
                      {role === "patient" ? (
                        <span className="font-medium text-slate-800">{a.status}</span>
                      ) : (
                        <select
                          aria-label={`Status for appointment ${a.id}`}
                          value={a.status}
                          onChange={(e) =>
                            void onUpdateStatus(a.id, e.target.value as Appointment["status"])
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                        >
                          <option value="Scheduled">Scheduled</option>
                          <option value="Completed">Completed</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      )}
                    </td>
                    {role !== "patient" && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          aria-label={`Delete appointment ${a.id}`}
                          onClick={() => void onDeleteAppointment(a.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Book Doctor Appointment
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      patientName: patients[0]?.name || "Neha Gupta",
                      doctorId: doctors[0]?.id ? String(doctors[0].id) : "",
                      appointmentDate: new Date().toISOString().slice(0, 10),
                      appointmentTime: "11:30",
                      reason: "Routine Cardiac & Vitals Consultation",
                    })
                  }
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Fill Sample Values
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-md p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <form onSubmit={handleBook} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">Patient Name</label>
                <input
                  required
                  list="patient-suggestions"
                  placeholder="Enter patient name"
                  value={form.patientName}
                  onChange={(e) => setForm({ ...form, patientName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
                {role !== "patient" && (
                  <datalist id="patient-suggestions">
                    {patients.map((p) => (
                      <option key={p.id} value={p.name} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Doctor</label>
                <select
                  required
                  value={form.doctorId}
                  onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.post}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={form.appointmentDate}
                    onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Time</label>
                  <input
                    type="time"
                    required
                    value={form.appointmentTime}
                    onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Reason</label>
                <input
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
