import { ArrowRight, Calendar, Stethoscope, Users, ClipboardList } from "lucide-react";
import type { HMSStatePayload, Patient, ScreenId, UserRole } from "../types/hms";

interface DashboardViewProps {
  data: HMSStatePayload;
  role: UserRole;
  onNavigate: (screen: ScreenId, searchQuery?: string) => void;
  onSelectPatient: (patient: Patient) => void;
  onAskAI: (prompt: string) => void;
}

export function DashboardView({
  data,
  role,
  onNavigate,
  onSelectPatient,
  onAskAI,
}: DashboardViewProps) {
  const isPatient = role === "patient";

  const metrics = isPatient
    ? [
        {
          label: "Active Doctors",
          value: data.summary.totalDoctors,
          subtext: `${data.summary.doctorsOnDuty} currently on duty`,
          action: () => onNavigate("doctors"),
        },
        {
          label: "Hospital Staff",
          value: data.summary.totalStaff,
          subtext: "Nursing, diagnostics & front desk",
          action: () => onNavigate("staff"),
        },
        {
          label: "My Scheduled Visits",
          value: data.summary.scheduledAppointments,
          subtext: "Session bookings",
          action: () => onNavigate("appointments"),
        },
        {
          label: "Clinical Privacy",
          value: "Protected",
          subtext: "Patient records restricted to doctors",
          action: () => onAskAI("Give me the name and post of all doctors and staff"),
        },
      ]
    : [
        {
          label: "Registered Patients",
          value: data.summary.totalPatients,
          subtext: `${data.summary.inpatients} active inpatient / observation`,
          action: () => onNavigate("patients"),
        },
        {
          label: "Active Doctors",
          value: data.summary.totalDoctors,
          subtext: `${data.summary.doctorsOnDuty} on duty right now`,
          action: () => onNavigate("doctors"),
        },
        {
          label: "Hospital Staff",
          value: data.summary.totalStaff,
          subtext: "Assigned across departments",
          action: () => onNavigate("staff"),
        },
        {
          label: "Scheduled Appointments",
          value: data.summary.scheduledAppointments,
          subtext: `${data.appointments.length} total appointments`,
          action: () => onNavigate("appointments"),
        },
      ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={m.action}
            className="group rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-teal-600/40"
          >
            <p className="text-xs font-medium text-slate-500">{m.label}</p>
            <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
              {m.value}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span className="truncate">{m.subtext}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700" />
            </div>
          </button>
        ))}
      </div>

      {isPatient ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-teal-700" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Doctors &amp; Specialists
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("doctors")}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
              >
                Full directory
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {data.doctors.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{doc.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {doc.post} · {doc.department} · {doc.room}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-medium text-slate-700">{doc.availability}</p>
                    <p className="text-xs text-slate-400">{doc.shift} shift</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-teal-700" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Hospital Staff &amp; Posts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("staff")}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
              >
                All staff
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {data.staff.map((member) => (
                <div key={member.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{member.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {member.post} · {member.department}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-medium text-slate-700">{member.station}</p>
                    <p className="text-xs text-slate-400">{member.shift} shift</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <section className="rounded-xl border border-slate-200 bg-white lg:col-span-3">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-teal-700" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Active Patient Care Dossiers
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("patients")}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
              >
                All patients
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {data.patients.slice(0, 5).map((patient) => {
                const doc = data.doctors.find((d) => d.id === patient.assignedDoctorId);
                return (
                  <button
                    key={patient.id}
                    type="button"
                    onClick={() => {
                      onSelectPatient(patient);
                      onNavigate("patients");
                    }}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {patient.name}{" "}
                        <span className="font-normal text-slate-500">
                          · {patient.age}y {patient.gender} · {patient.bloodGroup}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 truncate">
                        {patient.diagnosis}
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400 truncate">
                        {patient.vitals}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-medium text-slate-700">{patient.admissionStatus}</p>
                      <p className="text-xs text-slate-400">
                        {doc ? doc.name : "Unassigned"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-teal-700" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Upcoming Appointments
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("appointments")}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
              >
                Full schedule
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {data.appointments.slice(0, 5).map((appt) => (
                <div key={appt.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">{appt.patientName}</p>
                    <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
                      {appt.appointmentDate} · {appt.appointmentTime}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    {appt.doctorName} · {appt.reason} · {appt.status}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
