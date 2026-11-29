export interface IntroSceneVisualCard {
  label: string;
  detail: string;
  tag?: string;
}

export interface IntroScene {
  id: string;
  chapter: string;
  title: string;
  subtitle: string;
  visualType: "overview" | "auth" | "patient" | "doctor" | "admin" | "ai" | "quickstart";
  narrationText: string;
  estimatedSeconds: number;
  uiCallouts: IntroSceneVisualCard[];
  sampleCommands?: string[];
}

export const INTRO_VOICES = [
  { id: "Kore", label: "Kore (Warm Studio)" },
  { id: "Zephyr", label: "Zephyr (Bright Clear)" },
  { id: "Charon", label: "Charon (Calm Clinical)" },
  { id: "Puck", label: "Puck (Upbeat Guide)" },
] as const;

export type IntroVoiceId = (typeof INTRO_VOICES)[number]["id"];

export const INTRO_SCENES: IntroScene[] = [
  {
    id: "overview",
    chapter: "01",
    title: "Welcome to CarePoint HMS",
    subtitle: "AI-enabled Hospital Management with three role-verified portals",
    visualType: "overview",
    estimatedSeconds: 18,
    narrationText:
      "Welcome to CarePoint H M S, an AI-enabled Hospital Management System built for modern patient care. CarePoint organizes your hospital into three dedicated portals: Patient, Doctor, and Admin, each protected by encrypted authentication and backed by an autonomous Gemini AI assistant.",
    uiCallouts: [
      {
        label: "Patient Portal",
        detail: "Explore doctors and staff posts, book visits, and track personal appointments.",
        tag: "Open Registration",
      },
      {
        label: "Doctor Portal",
        detail: "Inspect decrypted patient dossiers, vitals, medications, and clinical care notes.",
        tag: "Clinical Access",
      },
      {
        label: "Admin Portal",
        detail: "Manage doctors, staff, patients, appointments, and provision verified user accounts.",
        tag: "Full Governance",
      },
    ],
  },
  {
    id: "auth-otp",
    chapter: "02",
    title: "Encrypted Login & Email OTP Verification",
    subtitle: "Two-step AuthGate + EmailOTP security powered by scrypt & NodeMailer",
    visualType: "auth",
    estimatedSeconds: 22,
    narrationText:
      "Signing in uses a two-step security flow. First, select your portal role and enter your name, email, and password, or click Fill Sample Values to test quickly. After password verification with salted scrypt hashing, CarePoint generates a single-use six-digit code in the email OTP table and emails it via NodeMailer for step two verification.",
    uiCallouts: [
      {
        label: "Step 1 · Role & Password",
        detail: "Claim initial Admin or Doctor accounts on first launch, or register any Patient.",
        tag: "scrypt Hash",
      },
      {
        label: "Step 2 · EmailOTP Code",
        detail: "10-minute single-use 6-digit code with countdown, Resend Code, and SMTP preview fallback.",
        tag: "HMAC-SHA256",
      },
      {
        label: "In-Memory Bearer Session",
        detail: "Session tokens stay strictly in memory—never persisted in browser storage.",
        tag: "Zero Token Leak",
      },
    ],
  },
  {
    id: "patient-portal",
    chapter: "03",
    title: "Patient Portal & Staff Directory",
    subtitle: "Transparent doctor & staff information with strict clinical privacy",
    visualType: "patient",
    estimatedSeconds: 20,
    narrationText:
      "Inside the Patient portal, you can browse the full Doctors and Hospital Staff directory—including every clinician's name, official post, department, shift, room or nursing station, and phone number. Patients can schedule appointments with one click and view only their own visits, while all other patients' private dossiers stay locked.",
    uiCallouts: [
      {
        label: "Doctors Directory",
        detail: "Search by specialization, post like Chief Cardiologist, department, or availability.",
        tag: "Live Shifts",
      },
      {
        label: "Hospital Staff Posts",
        detail: "Locate Senior ICU Nurses, Lab Technicians, Pharmacists, and Receptionists.",
        tag: "Station & Phone",
      },
      {
        label: "Personal Appointments",
        detail: "Book consultations with Fill Sample Values and track Scheduled or Completed visits.",
        tag: "Privacy Locked",
      },
    ],
  },
  {
    id: "doctor-portal",
    chapter: "04",
    title: "Doctor Clinical Workspace & Dossiers",
    subtitle: "AES-256-GCM encrypted patient records decrypted for authorized clinicians",
    visualType: "doctor",
    estimatedSeconds: 22,
    narrationText:
      "Doctors gain full access to decrypted patient care dossiers. Open any patient row to inspect demographics, blood group, assigned doctor, ward, admission status, diagnosis, vitals, medications, care notes, and appointment history. Doctors can admit new patients, edit treatment plans, and mark appointments completed or cancelled.",
    uiCallouts: [
      {
        label: "Full Clinical Dossier",
        detail: "View age, blood group, ward, diagnosis, BP/HR vitals, active medications, and notes.",
        tag: "AES-256-GCM",
      },
      {
        label: "Edit Care Record",
        detail: "Update vitals, prescriptions, admission status, or reassign attending doctors inline.",
        tag: "Instant Sync",
      },
      {
        label: "Appointment Workflow",
        detail: "Filter consultations by status and complete or cancel visits in real time.",
        tag: "Clinical Queue",
      },
    ],
  },
  {
    id: "admin-portal",
    chapter: "05",
    title: "Admin Governance & User Provisioning",
    subtitle: "Full hospital control across directory staff, patients, and accounts",
    visualType: "admin",
    estimatedSeconds: 19,
    narrationText:
      "The Admin portal unlocks complete hospital governance. In addition to clinical oversight, Admins can add or remove Doctors and Staff members, manage wards and appointments, and open the Users screen to create verified Doctor, Admin, or Patient login accounts for the entire hospital team.",
    uiCallouts: [
      {
        label: "Manage Doctors & Staff",
        detail: "Add new specialists, nurses, and technicians with posts, shifts, and extensions.",
        tag: "Admin Only",
      },
      {
        label: "Users Provisioning Panel",
        detail: "Create pre-verified Doctor, Admin, or Patient accounts with Fill Sample Values.",
        tag: "RBAC Control",
      },
      {
        label: "Audit-Safe Deletion",
        detail: "Remove retired profiles or inactive accounts while protecting active Admin sessions.",
        tag: "Protected",
      },
    ],
  },
  {
    id: "ai-assistant",
    chapter: "06",
    title: "Autonomous AI Clinical & Navigation Assistant",
    subtitle: "Natural-language control across every screen and hospital function",
    visualType: "ai",
    estimatedSeconds: 22,
    narrationText:
      "CarePoint's server-side Gemini AI assistant can access hospital functions and automatically navigate the interface for you. Ask in plain English to switch tabs, filter wards, open a patient's dossier, list doctors and staff posts, book an appointment, or update vitals—all automatically filtered to respect your portal permissions.",
    uiCallouts: [
      {
        label: "Auto UI Navigation",
        detail: "Automatically jumps to Dashboard, Patients, Doctors, Staff, or Appointments with filters.",
        tag: "Function Calling",
      },
      {
        label: "Patient & Doctor Queries",
        detail: "Patients ask about doctors and staff; Doctors retrieve full patient care records.",
        tag: "Role Scoped",
      },
      {
        label: "Action Execution Log",
        detail: "Every tool invocation appears cleanly inside the AI drawer with instant state refresh.",
        tag: "gemini-4-hydrogen",
      },
    ],
    sampleCommands: [
      "Open Arjun Verma's patient dossier and summarize vitals",
      "Who are the Cardiologists and ICU Nurses on duty?",
      "Book a visit with Dr. Ananya Rao tomorrow at 10:30",
    ],
  },
  {
    id: "quickstart",
    chapter: "07",
    title: "Ready to Launch in 60 Seconds",
    subtitle: "Choose your portal, verify your email code, and start using CarePoint HMS",
    visualType: "quickstart",
    estimatedSeconds: 16,
    narrationText:
      "You are ready to begin. Select Patient, Doctor, or Admin on the sign-in screen, complete your six-digit email verification code, and explore the workspace or let the AI assistant navigate for you. You can also export this entire walkthrough as a video file anytime.",
    uiCallouts: [
      {
        label: "1. Pick Portal & Register",
        detail: "Claim initial Admin/Doctor or create a Patient account in seconds.",
        tag: "AuthGate",
      },
      {
        label: "2. Enter 6-Digit EmailOTP",
        detail: "Use your SMTP inbox code or the built-in preview code when testing locally.",
        tag: "Verified",
      },
      {
        label: "3. Drive via UI or AI",
        detail: "Use sidebar views, Fill Sample Values modals, or natural-language AI commands.",
        tag: "Ready",
      },
    ],
  },
];
