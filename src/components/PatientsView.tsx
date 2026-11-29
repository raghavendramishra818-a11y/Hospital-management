import { useEffect, useState } from "react";
import { Activity, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  Appointment,
  Doctor,
  Patient,
  ScreenId,
  UserRole,
  VitalReading,
} from "../types/hms";

function fallbackParseVitals(vitalsText: string): VitalReading[] {
  const bpMatch = vitalsText.match(/bp\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i);
  const pulseMatch = vitalsText.match(/(?:pulse|hr|heart\s*rate)\s*[:=]?\s*(\d{2,3})/i);
  return [
    {
      recordedAt: new Date().toISOString(),
      label: "Latest",
      systolic: bpMatch ? Number(bpMatch[1]) : 120,
      diastolic: bpMatch ? Number(bpMatch[2]) : 80,
      pulse: pulseMatch ? Number(pulseMatch[1]) : 74,
      raw: vitalsText,
    },
  ];
}

interface PatientsViewProps {
  role: UserRole;
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  searchQuery: string;
  selectedPatientId: number | null;
  onSelectPatient: (id: number | null) => void;
  onAddPatient: (payload: {
    name: string;
    age: number;
    gender: "Male" | "Female" | "Other";
    phone: string;
    address: string;
    bloodGroup: string;
    diagnosis: string;
    vitals: string;
    medications: string;
    careNotes: string;
    assignedDoctorId: number | null;
    ward: string;
    admissionStatus: Patient["admissionStatus"];
  }) => Promise<void>;
  onUpdateCare: (
    id: number,
    updates: {
      diagnosis: string;
      vitals: string;
      medications: string;
      careNotes: string;
      bloodGroup: string;
      ward: string;
      admissionStatus: Patient["admissionStatus"];
      assignedDoctorId: number | null;
    }
  ) => Promise<void>;
  onDeletePatient: (id: number) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function PatientsView({
  role,
  patients,
  doctors,
  appointments,
  searchQuery,
  selectedPatientId,
  onSelectPatient,
  onAddPatient,
  onUpdateCare,
  onDeletePatient,
  onNavigate,
}: PatientsViewProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCare, setEditingCare] = useState(false);

  const [newForm, setNewForm] = useState({
    name: "",
    age: "34",
    gender: "Male" as "Male" | "Female" | "Other",
    phone: "",
    address: "",
    bloodGroup: "O+",
    diagnosis: "",
    vitals: "BP 120/80 mmHg, Pulse 74 bpm",
    medications: "",
    careNotes: "",
    assignedDoctorId: doctors[0]?.id ? String(doctors[0].id) : "",
    ward: "OPD Intake",
    admissionStatus: "Outpatient" as Patient["admissionStatus"],
  });

  const selectedPatient =
    patients.find((p) => p.id === selectedPatientId) ?? patients[0] ?? null;

  const [careDraft, setCareDraft] = useState({
    diagnosis: "",
    vitals: "",
    medications: "",
    careNotes: "",
    bloodGroup: "",
    ward: "",
    admissionStatus: "Outpatient" as Patient["admissionStatus"],
    assignedDoctorId: "",
  });

  useEffect(() => {
    if (selectedPatient) {
      setCareDraft({
        diagnosis: selectedPatient.diagnosis,
        vitals: selectedPatient.vitals,
        medications: selectedPatient.medications,
        careNotes: selectedPatient.careNotes,
        bloodGroup: selectedPatient.bloodGroup,
        ward: selectedPatient.ward,
        admissionStatus: selectedPatient.admissionStatus,
        assignedDoctorId: selectedPatient.assignedDoctorId
          ? String(selectedPatient.assignedDoctorId)
          : "",
      });
      setEditingCare(false);
    }
  }, [selectedPatient]);

  if (role === "patient") {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
          Patient Medical Records Protected
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          Complete patient dossiers, vitals, diagnoses, and medications are accessible only in Doctor or Admin mode. In Patient mode, you can browse all doctor and staff posts or schedule an appointment.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate("doctors")}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
          >
            View Doctors &amp; Posts
          </button>
          <button
            type="button"
            onClick={() => onNavigate("staff")}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            View Hospital Staff
          </button>
        </div>
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = !q
    ? patients
    : patients.filter((p) => {
        const doc = doctors.find((d) => d.id === p.assignedDoctorId);
        return (
          p.name.toLowerCase().includes(q) ||
          p.diagnosis.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.ward.toLowerCase().includes(q) ||
          (doc ? doc.name.toLowerCase().includes(q) : false)
        );
      });

  const assignedDoc = selectedPatient
    ? doctors.find((d) => d.id === selectedPatient.assignedDoctorId) ?? null
    : null;
  const patientAppts = selectedPatient
    ? appointments.filter((a) => a.patientId === selectedPatient.id)
    : [];
  const vitalsSeries: VitalReading[] = selectedPatient
    ? selectedPatient.vitalsHistory && selectedPatient.vitalsHistory.length > 0
      ? selectedPatient.vitalsHistory
      : fallbackParseVitals(selectedPatient.vitals)
    : [];
  const latestReading = vitalsSeries[vitalsSeries.length - 1];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.name.trim() || !newForm.phone.trim()) return;
    await onAddPatient({
      name: newForm.name,
      age: Number(newForm.age) || 30,
      gender: newForm.gender,
      phone: newForm.phone,
      address: newForm.address,
      bloodGroup: newForm.bloodGroup,
      diagnosis: newForm.diagnosis || "Pending evaluation",
      vitals: newForm.vitals,
      medications: newForm.medications || "None prescribed",
      careNotes: newForm.careNotes || "Initial intake recorded.",
      assignedDoctorId: newForm.assignedDoctorId ? Number(newForm.assignedDoctorId) : null,
      ward: newForm.ward,
      admissionStatus: newForm.admissionStatus,
    });
    setShowAddModal(false);
    setNewForm({
      name: "",
      age: "34",
      gender: "Male",
      phone: "",
      address: "",
      bloodGroup: "O+",
      diagnosis: "",
      vitals: "BP 120/80 mmHg, Pulse 74 bpm",
      medications: "",
      careNotes: "",
      assignedDoctorId: doctors[0]?.id ? String(doctors[0].id) : "",
      ward: "OPD Intake",
      admissionStatus: "Outpatient",
    });
  };

  const handleSaveCare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    await onUpdateCare(selectedPatient.id, {
      diagnosis: careDraft.diagnosis,
      vitals: careDraft.vitals,
      medications: careDraft.medications,
      careNotes: careDraft.careNotes,
      bloodGroup: careDraft.bloodGroup,
      ward: careDraft.ward,
      admissionStatus: careDraft.admissionStatus,
      assignedDoctorId: careDraft.assignedDoctorId ? Number(careDraft.assignedDoctorId) : null,
    });
    setEditingCare(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Patient Directory &amp; Care Dossiers
          </h2>
          <p className="text-xs text-slate-500">
            Showing {filtered.length} of {patients.length} clinical records
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Patient
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-900">No matching patients found</p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing the search query or register a new patient record.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Diagnosis &amp; Ward</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((p) => {
                    const isSelected = selectedPatient?.id === p.id;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => onSelectPatient(p.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-teal-50/60" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono-tabular text-slate-500">
                          #{p.id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="text-slate-500">
                            {p.age}y · {p.gender} · {p.bloodGroup}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-800">{p.diagnosis}</p>
                          <p className="text-slate-400">{p.ward}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.admissionStatus}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            aria-label={`Delete ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onDeletePatient(p.id);
                            }}
                            className="inline-flex rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          {!selectedPatient ? (
            <p className="text-xs text-slate-500">Select a patient to view full clinical care info.</p>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="font-mono-tabular text-xs text-slate-400">
                    Patient Dossier · #{selectedPatient.id}
                  </p>
                  <h3 className="mt-0.5 font-display text-lg font-semibold text-slate-900">
                    {selectedPatient.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedPatient.age} yrs · {selectedPatient.gender} · Blood {selectedPatient.bloodGroup} · {selectedPatient.admissionStatus}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCare((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Pencil className="h-3 w-3" />
                  {editingCare ? "Cancel" : "Edit Care"}
                </button>
              </div>

              {editingCare ? (
                <form onSubmit={handleSaveCare} className="space-y-3 text-xs">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Assigned Doctor</label>
                    <select
                      value={careDraft.assignedDoctorId}
                      onChange={(e) => setCareDraft({ ...careDraft, assignedDoctorId: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
                    >
                      <option value="">Unassigned</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.post})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-medium text-slate-700">Status</label>
                      <select
                        value={careDraft.admissionStatus}
                        onChange={(e) =>
                          setCareDraft({
                            ...careDraft,
                            admissionStatus: e.target.value as Patient["admissionStatus"],
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
                      >
                        <option value="Inpatient">Inpatient</option>
                        <option value="Observation">Observation</option>
                        <option value="Outpatient">Outpatient</option>
                        <option value="Discharged">Discharged</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-slate-700">Ward / Unit</label>
                      <input
                        type="text"
                        value={careDraft.ward}
                        onChange={(e) => setCareDraft({ ...careDraft, ward: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Diagnosis</label>
                    <input
                      type="text"
                      value={careDraft.diagnosis}
                      onChange={(e) => setCareDraft({ ...careDraft, diagnosis: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Vitals</label>
                    <input
                      type="text"
                      value={careDraft.vitals}
                      onChange={(e) => setCareDraft({ ...careDraft, vitals: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-tabular text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Medications</label>
                    <input
                      type="text"
                      value={careDraft.medications}
                      onChange={(e) => setCareDraft({ ...careDraft, medications: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Care Notes</label>
                    <textarea
                      rows={3}
                      value={careDraft.careNotes}
                      onChange={(e) => setCareDraft({ ...careDraft, careNotes: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-teal-700 py-2 text-xs font-medium text-white hover:bg-teal-800"
                  >
                    Save Clinical Record
                  </button>
                </form>
              ) : (
                <dl className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <dt className="text-slate-400">Phone</dt>
                      <dd className="mt-0.5 font-mono-tabular text-slate-900">{selectedPatient.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Ward / Location</dt>
                      <dd className="mt-0.5 text-slate-900">{selectedPatient.ward}</dd>
                    </div>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <dt className="text-slate-400">Address</dt>
                    <dd className="mt-0.5 text-slate-900">{selectedPatient.address || "Not provided"}</dd>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <dt className="text-slate-400">Assigned Doctor</dt>
                    <dd className="mt-0.5 text-slate-900">
                      {assignedDoc ? `${assignedDoc.name} · ${assignedDoc.post}` : "Unassigned"}
                    </dd>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <dt className="text-slate-400">Primary Diagnosis</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">{selectedPatient.diagnosis}</dd>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <dt className="text-slate-400">Latest Vitals</dt>
                    <dd className="mt-0.5 font-mono-tabular text-slate-900">{selectedPatient.vitals}</dd>
                  </div>
                  <div className="border-b border-slate-100 pb-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <dt className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <Activity className="h-3.5 w-3.5 text-teal-700" />
                        <span>Blood Pressure &amp; Pulse Trend</span>
                      </dt>
                      {latestReading && (
                        <span className="font-mono-tabular text-[11px] text-slate-500">
                          {latestReading.systolic}/{latestReading.diastolic} mmHg · {latestReading.pulse} bpm ({vitalsSeries.length} pts)
                        </span>
                      )}
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                      <div className="h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            data={vitalsSeries}
                            margin={{ top: 8, right: 10, left: 0, bottom: 2 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#e2e8f0"
                              vertical={false}
                            />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 10, fill: "#64748b" }}
                              tickLine={false}
                              axisLine={{ stroke: "#cbd5e1" }}
                            />
                            <YAxis
                              width={32}
                              tick={{ fontSize: 10, fill: "#64748b" }}
                              tickLine={false}
                              axisLine={false}
                              domain={["dataMin - 10", "dataMax + 10"]}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "#ffffff",
                                borderColor: "#e2e8f0",
                                borderRadius: "8px",
                                fontSize: "11px",
                                boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                              }}
                              labelStyle={{
                                fontWeight: 600,
                                color: "#0f172a",
                                marginBottom: "4px",
                              }}
                              formatter={(value, name) => {
                                if (name === "Pulse (bpm)") {
                                  return [`${value} bpm`, name];
                                }
                                return [`${value} mmHg`, name];
                              }}
                            />
                            <Legend
                              wrapperStyle={{ fontSize: "11px", paddingTop: "4px" }}
                              iconType="circle"
                              iconSize={7}
                            />
                            <Line
                              type="monotone"
                              dataKey="systolic"
                              name="Systolic BP"
                              stroke="#0f766e"
                              strokeWidth={2}
                              dot={{ r: 3, fill: "#0f766e" }}
                              activeDot={{ r: 5 }}
                            />
                            <Line
                              type="monotone"
                              dataKey="diastolic"
                              name="Diastolic BP"
                              stroke="#0284c7"
                              strokeWidth={2}
                              strokeDasharray="4 3"
                              dot={{ r: 3, fill: "#0284c7" }}
                              activeDot={{ r: 5 }}
                            />
                            <Line
                              type="monotone"
                              dataKey="pulse"
                              name="Pulse (bpm)"
                              stroke="#e11d48"
                              strokeWidth={2}
                              dot={{ r: 3, fill: "#e11d48" }}
                              activeDot={{ r: 5 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <dt className="text-slate-400">Active Medications</dt>
                    <dd className="mt-0.5 text-slate-900">{selectedPatient.medications}</dd>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <dt className="text-slate-400">Care Notes</dt>
                    <dd className="mt-0.5 leading-relaxed text-slate-700">{selectedPatient.careNotes}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Appointments ({patientAppts.length})</dt>
                    {patientAppts.length === 0 ? (
                      <dd className="mt-1 text-slate-500">No scheduled or past appointments.</dd>
                    ) : (
                      <dd className="mt-1.5 space-y-1.5">
                        {patientAppts.map((a) => (
                          <div key={a.id} className="flex items-center justify-between text-slate-700">
                            <span>
                              {a.appointmentDate} · {a.doctorName} ({a.reason})
                            </span>
                            <span className="font-medium text-slate-900">{a.status}</span>
                          </div>
                        ))}
                      </dd>
                    )}
                  </div>
                </dl>
              )}
            </div>
          )}
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Register Patient &amp; Care Intake
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setNewForm({
                      name: "Riya Deshpande",
                      age: "31",
                      gender: "Female",
                      phone: "+91 98110 44590",
                      address: "19 Karve Nagar, Pune",
                      bloodGroup: "A+",
                      diagnosis: "Acute Sinusitis",
                      vitals: "BP 118/76 mmHg, Pulse 78 bpm, Temp 99.1°F",
                      medications: "Amoxicillin 500mg TID, Saline Nasal Spray",
                      careNotes: "Review response after 5 days.",
                      assignedDoctorId: doctors[0]?.id ? String(doctors[0].id) : "",
                      ward: "OPD General",
                      admissionStatus: "Outpatient",
                    })
                  }
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Fill Sample Values
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-md p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Full Name</label>
                  <input
                    required
                    value={newForm.name}
                    onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Phone</label>
                  <input
                    required
                    value={newForm.phone}
                    onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Age</label>
                  <input
                    type="number"
                    required
                    value={newForm.age}
                    onChange={(e) => setNewForm({ ...newForm, age: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Gender</label>
                  <select
                    value={newForm.gender}
                    onChange={(e) =>
                      setNewForm({ ...newForm, gender: e.target.value as "Male" | "Female" | "Other" })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Blood Group</label>
                  <input
                    value={newForm.bloodGroup}
                    onChange={(e) => setNewForm({ ...newForm, bloodGroup: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Assigned Doctor</label>
                  <select
                    value={newForm.assignedDoctorId}
                    onChange={(e) => setNewForm({ ...newForm, assignedDoctorId: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <option value="">Unassigned</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Admission Status</label>
                  <select
                    value={newForm.admissionStatus}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        admissionStatus: e.target.value as Patient["admissionStatus"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <option value="Outpatient">Outpatient</option>
                    <option value="Inpatient">Inpatient</option>
                    <option value="Observation">Observation</option>
                    <option value="Discharged">Discharged</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Diagnosis</label>
                <input
                  value={newForm.diagnosis}
                  onChange={(e) => setNewForm({ ...newForm, diagnosis: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Vitals</label>
                <input
                  value={newForm.vitals}
                  onChange={(e) => setNewForm({ ...newForm, vitals: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-tabular"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Medications</label>
                <input
                  value={newForm.medications}
                  onChange={(e) => setNewForm({ ...newForm, medications: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800"
                >
                  Save Patient
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
