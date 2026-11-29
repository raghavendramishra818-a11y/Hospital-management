import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  type Part,
  Type,
} from "@google/genai";
import type { AIAction, ScreenId, UserRole } from "../src/types/hms.ts";
import { auditLogStore } from "./auditLog.ts";
import { hmsStore } from "./store.ts";

let aiClient: GoogleGenAI | null = null;

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add it in the Settings > Secrets panel."
    );
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

const navigateToDeclaration: FunctionDeclaration = {
  name: "navigate_to",
  description:
    "Automatically navigate the CarePoint HMS interface to any module/function (dashboard, patients, doctors, staff, or appointments) and optionally filter or open a specific patient dossier.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      screen: {
        type: Type.STRING,
        description:
          "Target screen name: 'dashboard', 'patients', 'doctors', 'staff', 'appointments', or (Admin only) 'users' / 'audit-logs'.",
      },
      search_query: {
        type: Type.STRING,
        description: "Optional search text to automatically filter the target view.",
      },
      patient_name: {
        type: Type.STRING,
        description:
          "Optional patient name to open their full clinical dossier when navigating to 'patients' (Doctor/Admin only).",
      },
    },
    required: ["screen"],
  },
};

const getDoctorsAndStaffDeclaration: FunctionDeclaration = {
  name: "get_doctors_and_staff_info",
  description:
    "Retrieve names, posts/designations, specializations, departments, shifts, rooms/stations, and phone numbers of hospital doctors and staff. Available to Patients, Doctors, and Admins.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          "Optional filter by name, post (e.g. 'Nurse', 'Cardiologist', 'Receptionist'), department, or shift.",
      },
    },
  },
};

const bookAppointmentDeclaration: FunctionDeclaration = {
  name: "book_appointment",
  description:
    "Schedule a new appointment between a patient and a doctor and automatically navigate to the Appointments view.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      patient_name: { type: Type.STRING, description: "Full name of the patient." },
      doctor_name: { type: Type.STRING, description: "Name of the doctor." },
      appointment_date: {
        type: Type.STRING,
        description: "Date in YYYY-MM-DD format (default today if unspecified).",
      },
      appointment_time: {
        type: Type.STRING,
        description: "Time in HH:MM 24h format, e.g. '10:30'.",
      },
      reason: { type: Type.STRING, description: "Reason for consultation." },
    },
    required: ["patient_name", "doctor_name"],
  },
};

const getAllPatientInfoDeclaration: FunctionDeclaration = {
  name: "get_all_patient_info",
  description:
    "Retrieve complete clinical information about one patient or all patients (demographics, age, gender, blood group, ward, admission status, assigned doctor name & post, diagnosis, vitals, medications, care notes, and appointment history). Strictly for Doctors and Admins.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      patient_query: {
        type: Type.STRING,
        description:
          "Optional patient name, diagnosis, ward, blood group, or doctor name. Leave empty to list all patients.",
      },
    },
  },
};

const updatePatientCareDeclaration: FunctionDeclaration = {
  name: "update_patient_care",
  description:
    "Update a patient's clinical care record (diagnosis, vitals, medications, care notes, ward, admission status, blood group, or assigned doctor) and navigate to their dossier.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      patient_name: { type: Type.STRING, description: "Name of the existing patient." },
      diagnosis: { type: Type.STRING },
      vitals: { type: Type.STRING },
      medications: { type: Type.STRING },
      care_notes: { type: Type.STRING },
      blood_group: { type: Type.STRING },
      ward: { type: Type.STRING },
      admission_status: {
        type: Type.STRING,
        description: "One of: 'Inpatient', 'Outpatient', 'Observation', 'Discharged'.",
      },
      assigned_doctor_name: { type: Type.STRING },
    },
    required: ["patient_name"],
  },
};

const addPatientDeclaration: FunctionDeclaration = {
  name: "add_patient",
  description:
    "Register a new patient with demographics and clinical care info, and navigate to the Patients screen.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      age: { type: Type.NUMBER },
      gender: { type: Type.STRING, description: "'Male', 'Female', or 'Other'" },
      phone: { type: Type.STRING },
      address: { type: Type.STRING },
      blood_group: { type: Type.STRING },
      diagnosis: { type: Type.STRING },
      vitals: { type: Type.STRING },
      medications: { type: Type.STRING },
      care_notes: { type: Type.STRING },
      assigned_doctor_name: { type: Type.STRING },
      ward: { type: Type.STRING },
      admission_status: {
        type: Type.STRING,
        description: "'Inpatient', 'Outpatient', 'Observation', or 'Discharged'",
      },
    },
    required: ["name", "age", "gender", "phone"],
  },
};

const updateAppointmentStatusDeclaration: FunctionDeclaration = {
  name: "update_appointment_status",
  description:
    "Update an appointment's status to 'Scheduled', 'Completed', or 'Cancelled'.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      appointment_id: { type: Type.NUMBER },
      patient_name: { type: Type.STRING },
      status: {
        type: Type.STRING,
        description: "'Scheduled', 'Completed', or 'Cancelled'.",
      },
    },
    required: ["status"],
  },
};

const addDoctorDeclaration: FunctionDeclaration = {
  name: "add_doctor",
  description: "Add a new doctor with their post, specialization, department, shift, and room.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      post: { type: Type.STRING, description: "Official post/title, e.g. 'Senior Neurologist'." },
      specialization: { type: Type.STRING },
      department: { type: Type.STRING },
      shift: { type: Type.STRING, description: "'Morning', 'Evening', or 'Night'" },
      phone: { type: Type.STRING },
      room: { type: Type.STRING },
    },
    required: ["name", "post", "specialization", "department"],
  },
};

const addStaffDeclaration: FunctionDeclaration = {
  name: "add_staff_member",
  description: "Add a new hospital staff member with their name, post/designation, department, and shift.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      post: { type: Type.STRING, description: "Staff post/designation, e.g. 'Head Nurse', 'Pharmacist'." },
      department: { type: Type.STRING },
      shift: { type: Type.STRING, description: "'Morning', 'Evening', or 'Night'" },
      phone: { type: Type.STRING },
      station: { type: Type.STRING },
    },
    required: ["name", "post", "department"],
  },
};

function getToolsForRole(role: UserRole): FunctionDeclaration[] {
  if (role === "patient") {
    return [navigateToDeclaration, getDoctorsAndStaffDeclaration, bookAppointmentDeclaration];
  }
  if (role === "doctor") {
    return [
      navigateToDeclaration,
      getDoctorsAndStaffDeclaration,
      getAllPatientInfoDeclaration,
      updatePatientCareDeclaration,
      addPatientDeclaration,
      bookAppointmentDeclaration,
      updateAppointmentStatusDeclaration,
    ];
  }
  return [
    navigateToDeclaration,
    getDoctorsAndStaffDeclaration,
    getAllPatientInfoDeclaration,
    updatePatientCareDeclaration,
    addPatientDeclaration,
    bookAppointmentDeclaration,
    updateAppointmentStatusDeclaration,
    addDoctorDeclaration,
    addStaffDeclaration,
  ];
}

function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  actor: { role: UserRole; userId: number; userName: string; userEmail?: string },
  actions: AIAction[]
): Record<string, unknown> {
  const { role, userId, userName, userEmail } = actor;
  const validScreens: ScreenId[] =
    role === "admin"
      ? ["dashboard", "patients", "doctors", "staff", "appointments", "users", "audit-logs"]
      : ["dashboard", "patients", "doctors", "staff", "appointments"];

  switch (name) {
    case "navigate_to": {
      const requested = String(args.screen ?? "dashboard").toLowerCase() as ScreenId;
      const searchQuery = typeof args.search_query === "string" ? args.search_query : "";
      const patientName = typeof args.patient_name === "string" ? args.patient_name : "";

      if (!validScreens.includes(requested)) {
        return { error: `Invalid screen '${requested}'.` };
      }
      if (role === "patient" && requested === "patients") {
        auditLogStore.record({
          category: "ai",
          action: "ACCESS_DENIED",
          actorName: userName,
          actorEmail: userEmail,
          actorRole: role,
          target: "Patients Screen",
          source: "ai-assistant",
          status: "denied",
          details: "Blocked Patient-role AI navigation attempt to private patient clinical records.",
        });
        return {
          error:
            "Patient Mode restricts browsing other patients' private clinical files. Use 'doctors', 'staff', 'appointments', or 'dashboard' instead.",
        };
      }
      let selectedPatientId: number | undefined;
      if (requested === "patients" && patientName && role !== "patient") {
        const match = hmsStore.getPatientsDetailed(patientName)[0];
        if (match) selectedPatientId = match.id;
      }

      actions.push({
        type: "navigate",
        screen: requested,
        searchQuery: searchQuery || patientName || "",
        selectedPatientId,
        label: `Opened ${requested.charAt(0).toUpperCase() + requested.slice(1)}${
          searchQuery || patientName ? ` (${searchQuery || patientName})` : ""
        }`,
      });
      return {
        status: "navigated",
        screen: requested,
        searchQuery: searchQuery || patientName,
      };
    }

    case "get_doctors_and_staff_info": {
      const query = typeof args.query === "string" ? args.query : "";
      const result = hmsStore.getDoctorsAndStaff(query);
      const targetScreen: ScreenId =
        result.staff.length > 0 && result.doctors.length === 0 ? "staff" : "doctors";
      actions.push({
        type: "navigate",
        screen: targetScreen,
        searchQuery: query,
        label: `Viewed ${targetScreen} directory${query ? ` (${query})` : ""}`,
      });
      return result;
    }

    case "book_appointment": {
      const res = hmsStore.bookAppointment({
        patientName: String(args.patient_name ?? ""),
        doctorName: String(args.doctor_name ?? ""),
        appointmentDate: String(args.appointment_date ?? new Date().toISOString().slice(0, 10)),
        appointmentTime: typeof args.appointment_time === "string" ? args.appointment_time : "10:30",
        reason: typeof args.reason === "string" ? args.reason : "Consultation",
        ownerUserId: role === "patient" ? userId : undefined,
      });
      if (res.error) return { error: res.error };
      auditLogStore.record({
        category: "appointment",
        action: "APPOINTMENT_BOOKED",
        actorName: userName,
        actorEmail: userEmail,
        actorRole: role,
        target: `Appointment #${res.appointment?.id ?? "?"} (${res.appointment?.patientName ?? ""})`,
        source: "ai-assistant",
        status: "success",
        details: `Scheduled with ${res.appointment?.doctorName} on ${res.appointment?.appointmentDate} ${res.appointment?.appointmentTime}.`,
      });
      actions.push({ type: "mutate", label: `Scheduled appointment for ${res.appointment?.patientName}` });
      actions.push({
        type: "navigate",
        screen: "appointments",
        searchQuery: res.appointment?.patientName ?? "",
        label: "Opened Appointments",
      });
      return { appointment: res.appointment };
    }

    case "get_all_patient_info": {
      if (role === "patient") {
        auditLogStore.record({
          category: "patient",
          action: "ACCESS_DENIED",
          actorName: userName,
          actorEmail: userEmail,
          actorRole: role,
          target: "Patient Dossiers",
          source: "ai-assistant",
          status: "denied",
          details: "Blocked Patient-role AI query for clinical patient records.",
        });
        return {
          error:
            "Access Denied: Patient Mode cannot access other patients' private clinical records. Switch to Doctor or Admin Mode.",
        };
      }
      const query = typeof args.patient_query === "string" ? args.patient_query : "";
      const records = hmsStore.getPatientsDetailed(query);
      auditLogStore.record({
        category: "patient",
        action: "PATIENT_DOSSIERS_ACCESSED",
        actorName: userName,
        actorEmail: userEmail,
        actorRole: role,
        target: query ? `Patients matching '${query}'` : "All Patient Dossiers",
        source: "ai-assistant",
        status: "success",
        details: `Retrieved ${records.length} decrypted clinical record(s) via AI assistant.`,
      });
      actions.push({
        type: "navigate",
        screen: "patients",
        searchQuery: query,
        selectedPatientId: records.length === 1 ? records[0].id : undefined,
        label:
          records.length === 1
            ? `Opened dossier for ${records[0].name}`
            : `Opened Patients${query ? ` (${query})` : ""}`,
      });
      return { count: records.length, patients: records };
    }

    case "update_patient_care": {
      if (role === "patient") {
        auditLogStore.record({
          category: "patient",
          action: "ACCESS_DENIED",
          actorName: userName,
          actorEmail: userEmail,
          actorRole: role,
          target: String(args.patient_name ?? "Patient"),
          source: "ai-assistant",
          status: "denied",
          details: "Blocked Patient-role AI attempt to modify clinical care record.",
        });
        return { error: "Access Denied: Only Doctors or Admins can update patient care records." };
      }
      const patientName = String(args.patient_name ?? "");
      const updated = hmsStore.updatePatientCare(
        { name: patientName },
        {
          diagnosis: typeof args.diagnosis === "string" ? args.diagnosis : undefined,
          vitals: typeof args.vitals === "string" ? args.vitals : undefined,
          medications: typeof args.medications === "string" ? args.medications : undefined,
          careNotes: typeof args.care_notes === "string" ? args.care_notes : undefined,
          bloodGroup: typeof args.blood_group === "string" ? args.blood_group : undefined,
          ward: typeof args.ward === "string" ? args.ward : undefined,
          admissionStatus:
            typeof args.admission_status === "string"
              ? (args.admission_status as "Inpatient" | "Outpatient" | "Observation" | "Discharged")
              : undefined,
          assignedDoctorName:
            typeof args.assigned_doctor_name === "string" ? args.assigned_doctor_name : undefined,
        }
      );
      if (!updated) return { error: `Patient '${patientName}' not found.` };
      auditLogStore.record({
        category: "patient",
        action: "PATIENT_CARE_UPDATED",
        actorName: userName,
        actorEmail: userEmail,
        actorRole: role,
        target: `Patient #${updated.id} (${updated.name})`,
        source: "ai-assistant",
        status: "success",
        details: `Updated clinical record fields (${Object.keys(args).filter((k) => k !== "patient_name" && args[k] !== undefined).join(", ") || "care info"}).`,
      });
      actions.push({ type: "mutate", label: `Updated care record for ${updated.name}` });
      actions.push({
        type: "navigate",
        screen: "patients",
        searchQuery: updated.name,
        selectedPatientId: updated.id,
        label: `Opened dossier for ${updated.name}`,
      });
      return { updatedPatient: updated };
    }

    case "add_patient": {
      if (role === "patient") {
        auditLogStore.record({
          category: "patient",
          action: "ACCESS_DENIED",
          actorName: userName,
          actorEmail: userEmail,
          actorRole: role,
          target: String(args.name ?? "New Patient"),
          source: "ai-assistant",
          status: "denied",
          details: "Blocked Patient-role AI attempt to register clinical patient.",
        });
        return { error: "Access Denied: Only Doctors or Admins can register clinical patients." };
      }
      const created = hmsStore.addPatient({
        name: String(args.name ?? ""),
        age: Number(args.age ?? 30),
        gender: (String(args.gender ?? "Other") as "Male" | "Female" | "Other"),
        phone: String(args.phone ?? ""),
        address: typeof args.address === "string" ? args.address : "",
        bloodGroup: typeof args.blood_group === "string" ? args.blood_group : "O+",
        diagnosis: typeof args.diagnosis === "string" ? args.diagnosis : undefined,
        vitals: typeof args.vitals === "string" ? args.vitals : undefined,
        medications: typeof args.medications === "string" ? args.medications : undefined,
        careNotes: typeof args.care_notes === "string" ? args.care_notes : undefined,
        assignedDoctorName:
          typeof args.assigned_doctor_name === "string" ? args.assigned_doctor_name : undefined,
        ward: typeof args.ward === "string" ? args.ward : undefined,
        admissionStatus:
          typeof args.admission_status === "string"
            ? (args.admission_status as "Inpatient" | "Outpatient" | "Observation" | "Discharged")
            : undefined,
      });
      auditLogStore.record({
        category: "patient",
        action: "PATIENT_CREATED",
        actorName: userName,
        actorEmail: userEmail,
        actorRole: role,
        target: `Patient #${created.id} (${created.name})`,
        source: "ai-assistant",
        status: "success",
        details: `Registered new ${created.admissionStatus} record in ${created.ward}.`,
      });
      actions.push({ type: "mutate", label: `Registered patient ${created.name}` });
      actions.push({
        type: "navigate",
        screen: "patients",
        searchQuery: created.name,
        selectedPatientId: created.id,
        label: `Opened dossier for ${created.name}`,
      });
      return { createdPatient: created };
    }

    case "update_appointment_status": {
      if (role === "patient") {
        auditLogStore.record({
          category: "appointment",
          action: "ACCESS_DENIED",
          actorName: userName,
          actorEmail: userEmail,
          actorRole: role,
          target: `Appointment #${String(args.appointment_id ?? args.patient_name ?? "")}`,
          source: "ai-assistant",
          status: "denied",
          details: "Blocked Patient-role AI attempt to modify appointment status.",
        });
        return { error: "Access Denied: Only Doctors or Admins can modify appointment status." };
      }
      const updated = hmsStore.updateAppointmentStatus(
        {
          id: typeof args.appointment_id === "number" ? args.appointment_id : undefined,
          patientName: typeof args.patient_name === "string" ? args.patient_name : undefined,
        },
        String(args.status ?? "Scheduled") as "Scheduled" | "Completed" | "Cancelled"
      );
      if (!updated) return { error: "Appointment not found." };
      auditLogStore.record({
        category: "appointment",
        action: "APPOINTMENT_STATUS_UPDATED",
        actorName: userName,
        actorEmail: userEmail,
        actorRole: role,
        target: `Appointment #${updated.id} (${updated.patientName})`,
        source: "ai-assistant",
        status: "success",
        details: `Status updated to ${updated.status}.`,
      });
      actions.push({ type: "mutate", label: `Marked appointment #${updated.id} as ${updated.status}` });
      actions.push({
        type: "navigate",
        screen: "appointments",
        searchQuery: updated.patientName,
        label: "Opened Appointments",
      });
      return { updatedAppointment: updated };
    }

    case "add_doctor": {
      if (role !== "admin") {
        auditLogStore.record({
          category: "directory",
          action: "ACCESS_DENIED",
          actorName: userName,
          actorEmail: userEmail,
          actorRole: role,
          target: String(args.name ?? "Doctor"),
          source: "ai-assistant",
          status: "denied",
          details: "Blocked non-Admin AI attempt to add a doctor.",
        });
        return { error: "Access Denied: Only Admins can add new doctors to the hospital directory." };
      }
      const doc = hmsStore.addDoctor({
        name: String(args.name ?? ""),
        post: String(args.post ?? ""),
        specialization: String(args.specialization ?? ""),
        department: String(args.department ?? ""),
        shift: (typeof args.shift === "string" ? args.shift : "Morning") as "Morning" | "Evening" | "Night",
        phone: typeof args.phone === "string" ? args.phone : "",
        room: typeof args.room === "string" ? args.room : "OPD-105",
      });
      auditLogStore.record({
        category: "directory",
        action: "DOCTOR_ADDED",
        actorName: userName,
        actorEmail: userEmail,
        actorRole: role,
        target: `Doctor #${doc.id} (${doc.name})`,
        source: "ai-assistant",
        status: "success",
        details: `Added ${doc.post} in ${doc.department} (${doc.shift} shift).`,
      });
      actions.push({ type: "mutate", label: `Added ${doc.name}` });
      actions.push({
        type: "navigate",
        screen: "doctors",
        searchQuery: doc.name,
        label: "Opened Doctors",
      });
      return { addedDoctor: doc };
    }

    case "add_staff_member": {
      if (role !== "admin") {
        auditLogStore.record({
          category: "directory",
          action: "ACCESS_DENIED",
          actorName: userName,
          actorEmail: userEmail,
          actorRole: role,
          target: String(args.name ?? "Staff"),
          source: "ai-assistant",
          status: "denied",
          details: "Blocked non-Admin AI attempt to add hospital staff.",
        });
        return { error: "Access Denied: Only Admins can add new hospital staff members." };
      }
      const member = hmsStore.addStaff({
        name: String(args.name ?? ""),
        post: String(args.post ?? ""),
        department: String(args.department ?? ""),
        shift: (typeof args.shift === "string" ? args.shift : "Morning") as "Morning" | "Evening" | "Night",
        phone: typeof args.phone === "string" ? args.phone : "",
        station: typeof args.station === "string" ? args.station : "Main Desk",
      });
      auditLogStore.record({
        category: "directory",
        action: "STAFF_ADDED",
        actorName: userName,
        actorEmail: userEmail,
        actorRole: role,
        target: `Staff #${member.id} (${member.name})`,
        source: "ai-assistant",
        status: "success",
        details: `Added ${member.post} in ${member.department} (${member.shift} shift).`,
      });
      actions.push({ type: "mutate", label: `Added ${member.name} (${member.post})` });
      actions.push({
        type: "navigate",
        screen: "staff",
        searchQuery: member.name,
        label: "Opened Staff",
      });
      return { addedStaff: member };
    }

    default:
      return { error: `Unknown tool '${name}'.` };
  }
}

export async function runHospitalAssistant(params: {
  message: string;
  role: UserRole;
  userId: number;
  userName: string;
  userEmail?: string;
  history: { sender: "user" | "assistant"; text: string }[];
}): Promise<{ reply: string; actions: AIAction[] }> {
  const ai = getAIClient();
  const tools = getToolsForRole(params.role);
  const actions: AIAction[] = [];

  const systemInstruction = [
    `You are CarePoint AI, the integrated assistant inside CarePoint Hospital Management System.`,
    `Authenticated user: ${params.userName} (Role: ${params.role.toUpperCase()}).`,
    params.role === "patient"
      ? `PATIENT MODE RULES:
- You CAN give the patient complete information about Doctors and Hospital Staff, clearly stating each person's **Name**, **Post/Designation**, **Department**, **Shift**, and **Room/Station**.
- You CAN help the patient navigate to Dashboard, Doctors, Staff, or Appointments, and book appointments with doctors.
- You MUST NEVER reveal other patients' private medical records, diagnoses, vitals, or medications. If asked about another patient's medical info, politely explain it is restricted to Doctor/Admin mode.`
      : `DOCTOR / ADMIN MODE RULES:
- You have full access to ALL patient care records (demographics, age, gender, phone, address, blood group, ward, admission status, assigned doctor, diagnosis, vitals, medications, care notes, and appointment history) as well as all Doctors, Staff, and Appointments.
- When asked about a patient or all patients, call get_all_patient_info and present every key clinical detail cleanly.
- When asked to go to a section or perform a workflow, automatically call navigate_to and/or the appropriate action tools.`,
    `Keep responses concise, well-structured with plain readable bullets, and never fabricate patient or staff records—always query the tools first.`,
  ].join("\n\n");

  const contents: Content[] = params.history.slice(-8).map((turn) => ({
    role: turn.sender === "user" ? "user" : "model",
    parts: [{ text: turn.text }],
  }));
  contents.push({
    role: "user",
    parts: [{ text: params.message }],
  });

  // Up to 4 tool-calling rounds so multi-step actions + navigation work seamlessly
  for (let step = 0; step < 4; step++) {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: tools }],
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (!functionCalls || functionCalls.length === 0) {
      return {
        reply: response.text?.trim() || "Completed.",
        actions,
      };
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const responseParts: Part[] = functionCalls.map((call) => {
      const result = executeToolCall(
        call.name ?? "",
        (call.args as Record<string, unknown>) ?? {},
        {
          role: params.role,
          userId: params.userId,
          userName: params.userName,
          userEmail: params.userEmail,
        },
        actions
      );
      return {
        functionResponse: {
          id: call.id,
          name: call.name ?? "",
          response: result,
        },
      };
    });

    contents.push({
      role: "user",
      parts: responseParts,
    });
  }

  return {
    reply: "Requested actions have been completed in the workspace.",
    actions,
  };
}
