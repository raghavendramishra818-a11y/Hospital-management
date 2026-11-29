import fs from "node:fs";
import path from "node:path";
import type {
  Appointment,
  Doctor,
  HMSStatePayload,
  Patient,
  StaffMember,
  UserRole,
} from "../src/types/hms.ts";

interface StoreData {
  nextPatientId: number;
  nextDoctorId: number;
  nextStaffId: number;
  nextAppointmentId: number;
  patients: Patient[];
  doctors: Doctor[];
  staff: StaffMember[];
  appointments: (Appointment & { patientSessionCreated?: boolean })[];
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const DATA_FILE = path.resolve(DATA_DIR, "hospital-db.json");

function createInitialData(): StoreData {
  const now = new Date().toISOString();
  return {
    nextPatientId: 6,
    nextDoctorId: 5,
    nextStaffId: 7,
    nextAppointmentId: 6,
    doctors: [
      {
        id: 1,
        name: "Dr. Ananya Rao",
        post: "Senior Cardiologist & Chief of Cardiology",
        specialization: "Cardiology",
        department: "Cardiology",
        shift: "Morning",
        phone: "+91 98201 11201",
        room: "OPD-204",
        availability: "On Duty",
      },
      {
        id: 2,
        name: "Dr. Kabir Mehta",
        post: "Lead Physician, Internal Medicine",
        specialization: "General Medicine",
        department: "Internal Medicine",
        shift: "Morning",
        phone: "+91 98201 11202",
        room: "OPD-102",
        availability: "On Duty",
      },
      {
        id: 3,
        name: "Dr. Arjun Verma",
        post: "Consultant Orthopedic Surgeon",
        specialization: "Orthopedics",
        department: "Orthopedics & Trauma",
        shift: "Evening",
        phone: "+91 98201 11203",
        room: "OT-03",
        availability: "In Surgery",
      },
      {
        id: 4,
        name: "Dr. Sophia Chen",
        post: "Senior Pediatrician",
        specialization: "Pediatrics",
        department: "Pediatrics & NICU",
        shift: "Night",
        phone: "+91 98201 11204",
        room: "OPD-118",
        availability: "On Call",
      },
    ],
    staff: [
      {
        id: 1,
        name: "Sunita Nair",
        post: "Head Nurse (ICU)",
        department: "Intensive Care Unit",
        shift: "Morning",
        phone: "+91 98201 22101",
        station: "ICU Desk A",
      },
      {
        id: 2,
        name: "Rohan Kulkarni",
        post: "Senior Lab Technician",
        department: "Pathology & Diagnostics",
        shift: "Morning",
        phone: "+91 98201 22102",
        station: "Lab Wing B",
      },
      {
        id: 3,
        name: "Priya Joshi",
        post: "Front Desk Receptionist",
        department: "Patient Admissions",
        shift: "Morning",
        phone: "+91 98201 22103",
        station: "Main Lobby",
      },
      {
        id: 4,
        name: "Meera Iyer",
        post: "Chief Clinical Pharmacist",
        department: "Hospital Pharmacy",
        shift: "Evening",
        phone: "+91 98201 22104",
        station: "Pharmacy Counter 1",
      },
      {
        id: 5,
        name: "Deepak Tiwari",
        post: "Radiology & MRI Technician",
        department: "Imaging & Radiology",
        shift: "Evening",
        phone: "+91 98201 22105",
        station: "Radiology Suite 2",
      },
      {
        id: 6,
        name: "Nisha Kapoor",
        post: "Ward Coordinator",
        department: "General Ward & Care",
        shift: "Night",
        phone: "+91 98201 22106",
        station: "Ward Floor 3",
      },
    ],
    patients: [
      {
        id: 1,
        name: "Aarav Sharma",
        age: 42,
        gender: "Male",
        phone: "+91 98110 44501",
        address: "14 Kothrud Enclave, Pune",
        bloodGroup: "O+",
        diagnosis: "Stage 1 Essential Hypertension",
        vitals: "BP 138/88 mmHg, Pulse 76 bpm, SpO2 98%, Temp 98.4°F",
        medications: "Amlodipine 5mg OD, Aspirin 75mg OD",
        careNotes: "Monitor blood pressure twice daily; low-sodium cardiac diet advised.",
        assignedDoctorId: 1,
        ward: "Cardiac Care - Bed 12",
        admissionStatus: "Inpatient",
        updatedAt: now,
      },
      {
        id: 2,
        name: "Mira Desai",
        age: 35,
        gender: "Female",
        phone: "+91 98110 44502",
        address: "208 Baner Road, Pune",
        bloodGroup: "A+",
        diagnosis: "Acute Viral Pyrexia",
        vitals: "BP 118/76 mmHg, Pulse 88 bpm, SpO2 99%, Temp 100.6°F",
        medications: "Paracetamol 650mg TID, Oral Rehydration Therapy",
        careNotes: "Hydration chart active. CBC and dengue antigen panel negative.",
        assignedDoctorId: 2,
        ward: "General Ward B - Bed 04",
        admissionStatus: "Observation",
        updatedAt: now,
      },
      {
        id: 3,
        name: "Vikram Patel",
        age: 57,
        gender: "Male",
        phone: "+91 98110 44503",
        address: "77 Viman Nagar, Pune",
        bloodGroup: "B+",
        diagnosis: "Post-Op Right Knee Arthroscopy",
        vitals: "BP 126/82 mmHg, Pulse 72 bpm, SpO2 98%, Temp 98.6°F",
        medications: "Cefuroxime 500mg BD, Etoricoxib 90mg OD, Pantoprazole 40mg OD",
        careNotes: "Physiotherapy passive flexion started. Surgical dressing dry and intact.",
        assignedDoctorId: 3,
        ward: "Ortho Recovery - Bed 07",
        admissionStatus: "Inpatient",
        updatedAt: now,
      },
      {
        id: 4,
        name: "Elena Rostova",
        age: 29,
        gender: "Female",
        phone: "+91 98110 44504",
        address: "42 Koregaon Park, Pune",
        bloodGroup: "AB-",
        diagnosis: "Mild Bronchial Asthma Exacerbation",
        vitals: "BP 114/74 mmHg, Pulse 84 bpm, SpO2 97%, Temp 98.2°F",
        medications: "Budesonide/Formoterol Inhaler 200mcg BD, Montelukast 10mg HS",
        careNotes: "Peak flow improving post nebulization. Cleared for evening review.",
        assignedDoctorId: 2,
        ward: "OPD Pulmonology",
        admissionStatus: "Outpatient",
        updatedAt: now,
      },
      {
        id: 5,
        name: "Kabir Malhotra",
        age: 8,
        gender: "Male",
        phone: "+91 98110 44505",
        address: "9 Aundh Greens, Pune",
        bloodGroup: "O-",
        diagnosis: "Acute Tonsillitis",
        vitals: "BP 102/66 mmHg, Pulse 94 bpm, SpO2 99%, Temp 99.8°F",
        medications: "Amoxicillin-Clavulanate Suspension 228.5mg BD, Warm saline gargles",
        careNotes: "Parents counseled on completing 5-day antibiotic course.",
        assignedDoctorId: 4,
        ward: "Pediatric Care - OPD",
        admissionStatus: "Outpatient",
        updatedAt: now,
      },
    ],
    appointments: [
      {
        id: 1,
        patientId: 1,
        patientName: "Aarav Sharma",
        doctorId: 1,
        doctorName: "Dr. Ananya Rao",
        appointmentDate: "2026-11-29",
        appointmentTime: "10:30",
        reason: "ECG & Blood Pressure Review",
        status: "Scheduled",
      },
      {
        id: 2,
        patientId: 2,
        patientName: "Mira Desai",
        doctorId: 2,
        doctorName: "Dr. Kabir Mehta",
        appointmentDate: "2026-11-29",
        appointmentTime: "11:45",
        reason: "Fever Follow-up & Lab Panel",
        status: "Scheduled",
      },
      {
        id: 3,
        patientId: 3,
        patientName: "Vikram Patel",
        doctorId: 3,
        doctorName: "Dr. Arjun Verma",
        appointmentDate: "2026-11-29",
        appointmentTime: "14:00",
        reason: "Post-Op Orthopedic Check",
        status: "Scheduled",
      },
      {
        id: 4,
        patientId: 4,
        patientName: "Elena Rostova",
        doctorId: 2,
        doctorName: "Dr. Kabir Mehta",
        appointmentDate: "2026-11-28",
        appointmentTime: "16:15",
        reason: "Spirometry & Inhaler Adjustment",
        status: "Completed",
      },
      {
        id: 5,
        patientId: 5,
        patientName: "Kabir Malhotra",
        doctorId: 4,
        doctorName: "Dr. Sophia Chen",
        appointmentDate: "2026-11-30",
        appointmentTime: "09:30",
        reason: "Pediatric Throat Re-evaluation",
        status: "Scheduled",
      },
    ],
  };
}

class HMSStore {
  private data: StoreData;

  constructor() {
    this.data = this.load();
  }

  private load(): StoreData {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, "utf8");
        const parsed = JSON.parse(raw) as StoreData;
        if (parsed && Array.isArray(parsed.patients) && Array.isArray(parsed.doctors)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed data if file is missing or corrupt
    }
    const seeded = createInitialData();
    this.persist(seeded);
    return seeded;
  }

  private persist(snapshot: StoreData = this.data): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(snapshot, null, 2), "utf8");
    } catch {
      // Ignore write errors in read-only filesystems while keeping in-memory state intact
    }
  }

  public getStateForRole(role: UserRole): HMSStatePayload {
    const isPatient = role === "patient";

    const visiblePatients = isPatient ? [] : this.data.patients;
    const visibleAppointments = isPatient
      ? this.data.appointments
          .filter((a) => a.patientSessionCreated)
          .map(({ patientSessionCreated: _, ...rest }) => rest)
      : this.data.appointments.map(({ patientSessionCreated: _, ...rest }) => rest);

    return {
      role,
      patients: visiblePatients,
      doctors: this.data.doctors,
      staff: this.data.staff,
      appointments: visibleAppointments,
      summary: {
        totalPatients: isPatient ? 0 : this.data.patients.length,
        inpatients: isPatient
          ? 0
          : this.data.patients.filter((p) => p.admissionStatus === "Inpatient" || p.admissionStatus === "Observation").length,
        totalDoctors: this.data.doctors.length,
        doctorsOnDuty: this.data.doctors.filter((d) => d.availability === "On Duty").length,
        totalStaff: this.data.staff.length,
        scheduledAppointments: isPatient
          ? visibleAppointments.filter((a) => a.status === "Scheduled").length
          : this.data.appointments.filter((a) => a.status === "Scheduled").length,
      },
    };
  }

  public getDoctorsAndStaff(query = ""): { doctors: Doctor[]; staff: StaffMember[] } {
    const q = query.trim().toLowerCase();
    if (!q) {
      return { doctors: this.data.doctors, staff: this.data.staff };
    }
    return {
      doctors: this.data.doctors.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.post.toLowerCase().includes(q) ||
          d.specialization.toLowerCase().includes(q) ||
          d.department.toLowerCase().includes(q) ||
          d.shift.toLowerCase().includes(q)
      ),
      staff: this.data.staff.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.post.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q) ||
          s.shift.toLowerCase().includes(q)
      ),
    };
  }

  public getPatientsDetailed(query = "") {
    const q = query.trim().toLowerCase();
    const matched = !q
      ? this.data.patients
      : this.data.patients.filter((p) => {
          const doc = this.data.doctors.find((d) => d.id === p.assignedDoctorId);
          return (
            p.name.toLowerCase().includes(q) ||
            p.diagnosis.toLowerCase().includes(q) ||
            p.bloodGroup.toLowerCase().includes(q) ||
            p.ward.toLowerCase().includes(q) ||
            p.phone.toLowerCase().includes(q) ||
            (doc ? doc.name.toLowerCase().includes(q) : false)
          );
        });

    return matched.map((p) => {
      const assignedDoctor = this.data.doctors.find((d) => d.id === p.assignedDoctorId) ?? null;
      const appointments = this.data.appointments
        .filter((a) => a.patientId === p.id)
        .map(({ patientSessionCreated: _, ...rest }) => rest);
      return {
        ...p,
        assignedDoctor: assignedDoctor
          ? {
              id: assignedDoctor.id,
              name: assignedDoctor.name,
              post: assignedDoctor.post,
              department: assignedDoctor.department,
              phone: assignedDoctor.phone,
            }
          : null,
        appointments,
      };
    });
  }

  public addPatient(input: {
    name: string;
    age: number;
    gender: "Male" | "Female" | "Other";
    phone: string;
    address?: string;
    bloodGroup?: string;
    diagnosis?: string;
    vitals?: string;
    medications?: string;
    careNotes?: string;
    assignedDoctorId?: number | null;
    assignedDoctorName?: string;
    ward?: string;
    admissionStatus?: Patient["admissionStatus"];
  }): Patient {
    let doctorId = input.assignedDoctorId ?? null;
    if (!doctorId && input.assignedDoctorName) {
      const doc = this.findDoctorByName(input.assignedDoctorName);
      if (doc) doctorId = doc.id;
    }

    const newPatient: Patient = {
      id: this.data.nextPatientId++,
      name: input.name.trim(),
      age: Number(input.age) || 30,
      gender: input.gender || "Other",
      phone: input.phone.trim(),
      address: (input.address ?? "").trim(),
      bloodGroup: (input.bloodGroup ?? "O+").trim(),
      diagnosis: (input.diagnosis ?? "Pending evaluation").trim(),
      vitals: (input.vitals ?? "BP 120/80 mmHg, Pulse 74 bpm").trim(),
      medications: (input.medications ?? "None prescribed").trim(),
      careNotes: (input.careNotes ?? "Initial intake completed.").trim(),
      assignedDoctorId: doctorId,
      ward: (input.ward ?? "OPD Intake").trim(),
      admissionStatus: input.admissionStatus ?? "Outpatient",
      updatedAt: new Date().toISOString(),
    };
    this.data.patients.unshift(newPatient);
    this.persist();
    return newPatient;
  }

  public updatePatientCare(
    identifier: { id?: number; name?: string },
    updates: {
      diagnosis?: string;
      vitals?: string;
      medications?: string;
      careNotes?: string;
      bloodGroup?: string;
      ward?: string;
      admissionStatus?: Patient["admissionStatus"];
      assignedDoctorId?: number | null;
      assignedDoctorName?: string;
    }
  ): Patient | null {
    const patient =
      typeof identifier.id === "number"
        ? this.data.patients.find((p) => p.id === identifier.id)
        : identifier.name
          ? this.data.patients.find((p) =>
              p.name.toLowerCase().includes(identifier.name!.trim().toLowerCase())
            )
          : undefined;

    if (!patient) return null;

    if (updates.assignedDoctorName) {
      const doc = this.findDoctorByName(updates.assignedDoctorName);
      if (doc) patient.assignedDoctorId = doc.id;
    } else if (updates.assignedDoctorId !== undefined) {
      patient.assignedDoctorId = updates.assignedDoctorId;
    }

    if (updates.diagnosis !== undefined && updates.diagnosis.trim()) patient.diagnosis = updates.diagnosis.trim();
    if (updates.vitals !== undefined && updates.vitals.trim()) patient.vitals = updates.vitals.trim();
    if (updates.medications !== undefined && updates.medications.trim()) patient.medications = updates.medications.trim();
    if (updates.careNotes !== undefined && updates.careNotes.trim()) patient.careNotes = updates.careNotes.trim();
    if (updates.bloodGroup !== undefined && updates.bloodGroup.trim()) patient.bloodGroup = updates.bloodGroup.trim();
    if (updates.ward !== undefined && updates.ward.trim()) patient.ward = updates.ward.trim();
    if (updates.admissionStatus !== undefined) patient.admissionStatus = updates.admissionStatus;

    patient.updatedAt = new Date().toISOString();
    this.persist();
    return patient;
  }

  public deletePatient(id: number): boolean {
    const before = this.data.patients.length;
    this.data.patients = this.data.patients.filter((p) => p.id !== id);
    this.data.appointments = this.data.appointments.filter((a) => a.patientId !== id);
    if (this.data.patients.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public addDoctor(input: {
    name: string;
    post: string;
    specialization: string;
    department: string;
    shift?: Doctor["shift"];
    phone?: string;
    room?: string;
    availability?: Doctor["availability"];
  }): Doctor {
    const doc: Doctor = {
      id: this.data.nextDoctorId++,
      name: input.name.trim(),
      post: input.post.trim(),
      specialization: input.specialization.trim(),
      department: input.department.trim(),
      shift: input.shift ?? "Morning",
      phone: (input.phone ?? "").trim(),
      room: (input.room ?? "OPD-101").trim(),
      availability: input.availability ?? "On Duty",
    };
    this.data.doctors.unshift(doc);
    this.persist();
    return doc;
  }

  public deleteDoctor(id: number): boolean {
    const before = this.data.doctors.length;
    this.data.doctors = this.data.doctors.filter((d) => d.id !== id);
    if (this.data.doctors.length !== before) {
      for (const p of this.data.patients) {
        if (p.assignedDoctorId === id) p.assignedDoctorId = null;
      }
      this.persist();
      return true;
    }
    return false;
  }

  public addStaff(input: {
    name: string;
    post: string;
    department: string;
    shift?: StaffMember["shift"];
    phone?: string;
    station?: string;
  }): StaffMember {
    const member: StaffMember = {
      id: this.data.nextStaffId++,
      name: input.name.trim(),
      post: input.post.trim(),
      department: input.department.trim(),
      shift: input.shift ?? "Morning",
      phone: (input.phone ?? "").trim(),
      station: (input.station ?? "Main Desk").trim(),
    };
    this.data.staff.unshift(member);
    this.persist();
    return member;
  }

  public deleteStaff(id: number): boolean {
    const before = this.data.staff.length;
    this.data.staff = this.data.staff.filter((s) => s.id !== id);
    if (this.data.staff.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public findDoctorByName(nameQuery: string): Doctor | undefined {
    const q = nameQuery.trim().toLowerCase().replace(/^dr\.?\s+/i, "");
    return this.data.doctors.find(
      (d) =>
        d.name.toLowerCase().includes(nameQuery.trim().toLowerCase()) ||
        d.name.toLowerCase().replace(/^dr\.?\s+/i, "").includes(q)
    );
  }

  public bookAppointment(input: {
    patientId?: number;
    patientName?: string;
    doctorId?: number;
    doctorName?: string;
    appointmentDate: string;
    appointmentTime?: string;
    reason?: string;
    createdByPatientRole?: boolean;
  }): { appointment?: Appointment; error?: string } {
    const doctor =
      typeof input.doctorId === "number"
        ? this.data.doctors.find((d) => d.id === input.doctorId)
        : input.doctorName
          ? this.findDoctorByName(input.doctorName)
          : undefined;

    if (!doctor) {
      return { error: `Doctor '${input.doctorName ?? input.doctorId ?? ""}' not found.` };
    }

    let patient =
      typeof input.patientId === "number"
        ? this.data.patients.find((p) => p.id === input.patientId)
        : input.patientName
          ? this.data.patients.find((p) =>
              p.name.toLowerCase().includes(input.patientName!.trim().toLowerCase())
            )
          : undefined;

    if (!patient) {
      if (input.patientName && input.patientName.trim()) {
        // Register walk-in patient minimally for appointment scheduling
        patient = this.addPatient({
          name: input.patientName.trim(),
          age: 30,
          gender: "Other",
          phone: "Pending",
          assignedDoctorId: doctor.id,
          diagnosis: input.reason || "Outpatient consultation",
          admissionStatus: "Outpatient",
        });
      } else {
        return { error: "Patient name or ID is required to book an appointment." };
      }
    }

    const appt: Appointment & { patientSessionCreated?: boolean } = {
      id: this.data.nextAppointmentId++,
      patientId: patient.id,
      patientName: patient.name,
      doctorId: doctor.id,
      doctorName: doctor.name,
      appointmentDate: input.appointmentDate.trim() || new Date().toISOString().slice(0, 10),
      appointmentTime: (input.appointmentTime ?? "10:00").trim(),
      reason: (input.reason ?? "General Consultation").trim(),
      status: "Scheduled",
      patientSessionCreated: Boolean(input.createdByPatientRole),
    };

    this.data.appointments.unshift(appt);
    this.persist();
    const { patientSessionCreated: _, ...cleanAppt } = appt;
    return { appointment: cleanAppt };
  }

  public updateAppointmentStatus(
    identifier: { id?: number; patientName?: string },
    status: Appointment["status"]
  ): Appointment | null {
    const appt =
      typeof identifier.id === "number"
        ? this.data.appointments.find((a) => a.id === identifier.id)
        : identifier.patientName
          ? this.data.appointments.find((a) =>
              a.patientName.toLowerCase().includes(identifier.patientName!.trim().toLowerCase())
            )
          : undefined;

    if (!appt) return null;
    appt.status = status;
    this.persist();
    const { patientSessionCreated: _, ...cleanAppt } = appt;
    return cleanAppt;
  }

  public deleteAppointment(id: number): boolean {
    const before = this.data.appointments.length;
    this.data.appointments = this.data.appointments.filter((a) => a.id !== id);
    if (this.data.appointments.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }
}

export const hmsStore = new HMSStore();
