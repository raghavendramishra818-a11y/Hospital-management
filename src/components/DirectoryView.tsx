import { useState } from "react";
import { CalendarPlus, Plus, Trash2, X } from "lucide-react";
import type { Doctor, StaffMember, UserRole } from "../types/hms";

interface DirectoryViewProps {
  mode: "doctors" | "staff";
  role: UserRole;
  doctors: Doctor[];
  staff: StaffMember[];
  searchQuery: string;
  onAddDoctor: (payload: {
    name: string;
    post: string;
    specialization: string;
    department: string;
    shift: Doctor["shift"];
    phone: string;
    room: string;
  }) => Promise<void>;
  onDeleteDoctor: (id: number) => Promise<void>;
  onAddStaff: (payload: {
    name: string;
    post: string;
    department: string;
    shift: StaffMember["shift"];
    phone: string;
    station: string;
  }) => Promise<void>;
  onDeleteStaff: (id: number) => Promise<void>;
  onBookWithDoctor: (doctorName: string) => void;
}

export function DirectoryView({
  mode,
  role,
  doctors,
  staff,
  searchQuery,
  onAddDoctor,
  onDeleteDoctor,
  onAddStaff,
  onDeleteStaff,
  onBookWithDoctor,
}: DirectoryViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [docForm, setDocForm] = useState({
    name: "",
    post: "",
    specialization: "",
    department: "",
    shift: "Morning" as Doctor["shift"],
    phone: "",
    room: "OPD-108",
  });
  const [staffForm, setStaffForm] = useState({
    name: "",
    post: "",
    department: "",
    shift: "Morning" as StaffMember["shift"],
    phone: "",
    station: "Main Desk",
  });

  const q = searchQuery.trim().toLowerCase();

  const filteredDoctors = !q
    ? doctors
    : doctors.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.post.toLowerCase().includes(q) ||
          d.specialization.toLowerCase().includes(q) ||
          d.department.toLowerCase().includes(q) ||
          d.shift.toLowerCase().includes(q)
      );

  const filteredStaff = !q
    ? staff
    : staff.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.post.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q) ||
          s.shift.toLowerCase().includes(q)
      );

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.name.trim() || !docForm.specialization.trim()) return;
    await onAddDoctor({
      ...docForm,
      post: docForm.post || `${docForm.specialization} Consultant`,
      department: docForm.department || docForm.specialization,
    });
    setShowAdd(false);
    setDocForm({
      name: "",
      post: "",
      specialization: "",
      department: "",
      shift: "Morning",
      phone: "",
      room: "OPD-108",
    });
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.name.trim() || !staffForm.post.trim() || !staffForm.department.trim()) return;
    await onAddStaff(staffForm);
    setShowAdd(false);
    setStaffForm({
      name: "",
      post: "",
      department: "",
      shift: "Morning",
      phone: "",
      station: "Main Desk",
    });
  };

  const isDoctors = mode === "doctors";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isDoctors ? "Doctors & Medical Specialists" : "Hospital Staff & Designations"}
          </h2>
          <p className="text-xs text-slate-500">
            {isDoctors
              ? `Showing ${filteredDoctors.length} physicians with post, department, and duty shift`
              : `Showing ${filteredStaff.length} staff members with name, post, and station`}
          </p>
        </div>
        {role === "admin" && (
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {isDoctors ? "Add Doctor" : "Add Staff"}
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          {isDoctors ? (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Doctor Name</th>
                  <th className="px-5 py-3 font-medium">Post / Designation</th>
                  <th className="px-5 py-3 font-medium">Department</th>
                  <th className="px-5 py-3 font-medium">Shift &amp; Room</th>
                  <th className="px-5 py-3 font-medium">Availability</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDoctors.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{d.name}</p>
                      <p className="font-mono-tabular text-slate-400">{d.phone}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-800">{d.post}</td>
                    <td className="px-5 py-3.5 text-slate-600">{d.department}</td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {d.shift} · {d.room}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-800">{d.availability}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onBookWithDoctor(d.name)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-teal-700" />
                          Book
                        </button>
                        {role === "admin" && (
                          <button
                            type="button"
                            aria-label={`Remove ${d.name}`}
                            onClick={() => void onDeleteDoctor(d.id)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Staff Name</th>
                  <th className="px-5 py-3 font-medium">Post / Role</th>
                  <th className="px-5 py-3 font-medium">Department</th>
                  <th className="px-5 py-3 font-medium">Shift &amp; Station</th>
                  <th className="px-5 py-3 font-medium">Phone</th>
                  {role === "admin" && <th className="px-5 py-3 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStaff.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{s.name}</td>
                    <td className="px-5 py-3.5 text-slate-800">{s.post}</td>
                    <td className="px-5 py-3.5 text-slate-600">{s.department}</td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {s.shift} · {s.station}
                    </td>
                    <td className="px-5 py-3.5 font-mono-tabular text-slate-500">{s.phone}</td>
                    {role === "admin" && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          aria-label={`Remove ${s.name}`}
                          onClick={() => void onDeleteStaff(s.id)}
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
          )}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {isDoctors ? "Add Doctor" : "Add Hospital Staff Member"}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isDoctors) {
                      setDocForm({
                        name: "Dr. Siddharth Kulkarni",
                        post: "Consultant Pulmonologist",
                        specialization: "Pulmonology",
                        department: "Respiratory Medicine",
                        shift: "Evening",
                        phone: "+91 98201 11299",
                        room: "OPD-212",
                      });
                    } else {
                      setStaffForm({
                        name: "Pooja Sawant",
                        post: "Senior Dialysis Technician",
                        department: "Nephrology & Dialysis",
                        shift: "Morning",
                        phone: "+91 98201 22199",
                        station: "Dialysis Bay 2",
                      });
                    }
                  }}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Fill Sample Values
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-md p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {isDoctors ? (
              <form onSubmit={handleSaveDoctor} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Doctor Name</label>
                  <input
                    required
                    value={docForm.name}
                    onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Post / Title</label>
                  <input
                    required
                    placeholder="e.g. Senior Neurologist"
                    value={docForm.post}
                    onChange={(e) => setDocForm({ ...docForm, post: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Specialization</label>
                    <input
                      required
                      value={docForm.specialization}
                      onChange={(e) => setDocForm({ ...docForm, specialization: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Department</label>
                    <input
                      value={docForm.department}
                      onChange={(e) => setDocForm({ ...docForm, department: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Shift</label>
                    <select
                      value={docForm.shift}
                      onChange={(e) =>
                        setDocForm({ ...docForm, shift: e.target.value as Doctor["shift"] })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <option value="Morning">Morning</option>
                      <option value="Evening">Evening</option>
                      <option value="Night">Night</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Room</label>
                    <input
                      value={docForm.room}
                      onChange={(e) => setDocForm({ ...docForm, room: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Phone</label>
                    <input
                      value={docForm.phone}
                      onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAdd(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800"
                  >
                    Save Doctor
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveStaff} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Full Name</label>
                  <input
                    required
                    value={staffForm.name}
                    onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Post / Designation</label>
                  <input
                    required
                    placeholder="e.g. Head Nurse, Pharmacist"
                    value={staffForm.post}
                    onChange={(e) => setStaffForm({ ...staffForm, post: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Department</label>
                  <input
                    required
                    value={staffForm.department}
                    onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Shift</label>
                    <select
                      value={staffForm.shift}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, shift: e.target.value as StaffMember["shift"] })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <option value="Morning">Morning</option>
                      <option value="Evening">Evening</option>
                      <option value="Night">Night</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Station</label>
                    <input
                      value={staffForm.station}
                      onChange={(e) => setStaffForm({ ...staffForm, station: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Phone</label>
                    <input
                      value={staffForm.phone}
                      onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAdd(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800"
                  >
                    Save Staff
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
