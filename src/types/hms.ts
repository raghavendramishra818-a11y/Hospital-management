export type UserRole = "patient" | "doctor" | "admin";

export type ScreenId =
  | "dashboard"
  | "patients"
  | "doctors"
  | "staff"
  | "appointments"
  | "users"
  | "audit-logs";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
  createdAt: string;
}

export interface BootstrapStatus {
  hasAdmin: boolean;
  hasDoctor: boolean;
  smtpConfigured: boolean;
}

export interface VitalReading {
  recordedAt: string;
  label: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  raw?: string;
}

export interface Patient {
  id: number;
  name: string;
  age: number;
  gender: "Male" | "Female" | "Other";
  phone: string;
  address: string;
  bloodGroup: string;
  diagnosis: string;
  vitals: string;
  vitalsHistory?: VitalReading[];
  medications: string;
  careNotes: string;
  assignedDoctorId: number | null;
  ward: string;
  admissionStatus: "Inpatient" | "Outpatient" | "Observation" | "Discharged";
  updatedAt: string;
}

export interface Doctor {
  id: number;
  name: string;
  post: string;
  specialization: string;
  department: string;
  shift: "Morning" | "Evening" | "Night";
  phone: string;
  room: string;
  availability: "On Duty" | "In Surgery" | "On Call" | "Off Duty";
}

export interface StaffMember {
  id: number;
  name: string;
  post: string;
  department: string;
  shift: "Morning" | "Evening" | "Night";
  phone: string;
  station: string;
}

export interface Appointment {
  id: number;
  patientId: number;
  patientName: string;
  doctorId: number;
  doctorName: string;
  appointmentDate: string;
  appointmentTime: string;
  reason: string;
  status: "Scheduled" | "Completed" | "Cancelled";
  ownerUserId?: number;
}

export interface HMSStatePayload {
  role: UserRole;
  patients: Patient[];
  doctors: Doctor[];
  staff: StaffMember[];
  appointments: Appointment[];
  summary: {
    totalPatients: number;
    inpatients: number;
    totalDoctors: number;
    doctorsOnDuty: number;
    totalStaff: number;
    scheduledAppointments: number;
  };
}

export interface AIAction {
  type: "navigate" | "mutate";
  screen?: ScreenId;
  searchQuery?: string;
  selectedPatientId?: number;
  label: string;
}

export interface AIChatMessage {
  id: string;
  sender: "user" | "assistant";
  role: UserRole;
  text: string;
  actions?: AIAction[];
  timestamp: string;
}

export type AuditLogCategory =
  | "auth"
  | "patient"
  | "directory"
  | "appointment"
  | "user"
  | "ai"
  | "system";

export type AuditLogStatus = "success" | "denied" | "error";

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  category: AuditLogCategory;
  action: string;
  actorName: string;
  actorEmail?: string;
  actorRole: UserRole | "anonymous" | "system";
  target: string;
  source: "ui-api" | "ai-assistant" | "auth-gate";
  status: AuditLogStatus;
  details: string;
}
