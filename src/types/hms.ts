export type UserRole = "patient" | "doctor" | "admin";

export type ScreenId = "dashboard" | "patients" | "doctors" | "staff" | "appointments";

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
