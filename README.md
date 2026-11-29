# CarePoint HMS — AI-Enabled Hospital Management System

CarePoint HMS is a full-stack Hospital Management System built with React, Vite, Tailwind CSS, and Express. It provides role-based portals for **Patients**, **Doctors**, and **Admins**, encrypted credential and clinical data handling, 2-step **Email OTP verification** powered by NodeMailer, and a server-side **Gemini AI Assistant** capable of querying hospital records and automatically navigating between modules.

---

## Key Capabilities

- **Role-Based Portals (`Patient`, `Doctor`, `Admin`)**
  - **Patient Portal**: Browse Doctors and Hospital Staff (names, posts/designations, departments, shifts, rooms, and contact info), book appointments, and view only your own scheduled appointments. Other patients' clinical records remain strictly private.
  - **Doctor Portal**: Access complete decrypted patient care dossiers (demographics, blood group, assigned doctor, ward, admission status, diagnosis, vitals, medications, care notes, and appointment history), update clinical care records, and update appointment statuses.
  - **Admin Portal**: Unrestricted hospital management including adding/removing Doctors, Staff, Patients, and Appointments, plus provisioning user accounts in the **Users** panel.
- **Encrypted Authentication & Email OTP (`AuthGate` + `EmailOTP`)**
  - Passwords hashed with salted `scrypt` and verified with constant-time comparison (`crypto.timingSafeEqual`).
  - Two-step sign-in and registration: after verifying your password, a single-use 6-digit verification code is stored as an HMAC-SHA256 digest in `data/email_otp.json` (10-minute expiry, 5-attempt limit) and delivered via NodeMailer.
  - Sensitive patient clinical fields (`diagnosis`, `vitals`, `medications`, `careNotes`, `phone`, `address`) are encrypted at rest with **AES-256-GCM**.
  - Session Bearer tokens are signed with HMAC-SHA256 and kept strictly in React memory.
- **Autonomous Gemini AI Assistant (`server/ai.ts`)**
  - Powered by `@google/genai` (`gemini-4-hydrogen`) using server-side function calling.
  - Automatically navigates the UI (`Dashboard`, `Patients`, `Doctors`, `Staff`, `Appointments`), applies filters, opens patient dossiers, books appointments, and updates care notes—strictly scoped to the authenticated user's role.
- **Introductory AI Walkthrough Video (`IntroVideoModal`)**
  - Accessible directly from the sign-in screen (**Intro AI Video**) and workspace top bar (**Intro Video**).
  - Features a 7-chapter 720p animated storyboard with Gemini AI voiceover narration (`gemini-3.8-flash-lite-tts`), synchronized captions, voice & speed selectors, and one-click **Download Video (.webm)** export.

---

## Configuration & Environment Variables

Configure these values in your `.env` file (or in **Settings > Secrets** when running in Google AI Studio):

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI) | Server-side API key for the Gemini AI Assistant. |
| `DATA_ENCRYPTION_KEY` | Recommended | Passphrase for AES-256-GCM encryption of patient clinical fields at rest. Keep constant across restarts so existing encrypted clinical records decrypt cleanly. |
| `SMTP_HOST` | Optional (Email) | SMTP server hostname for NodeMailer (e.g., `smtp.gmail.com`). |
| `SMTP_PORT` | Optional (Email) | SMTP port (defaults to `587`; port `465` enables TLS automatically). |
| `SMTP_USER` | Optional (Email) | SMTP authentication username / email address. |
| `SMTP_PASS` | Optional (Email) | SMTP password or app password. |
| `SMTP_FROM` | Optional (Email) | Sender address displayed on verification emails (defaults to `SMTP_USER`). |

> **Email Preview Fallback:** If `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are not set, CarePoint HMS runs in preview mode and displays the generated 6-digit verification code directly inside the `EmailOTP` verification card (with a **Use Code** shortcut) so you can still test the full two-step login flow.

---

## Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create a `.env` file** based on `.env.example` and add your keys.
3. **Start the development server (port 3000):**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

### Other Useful Scripts

- **Type-check (`tsc --noEmit`):**
  ```bash
  npm run lint
  ```
- **Build frontend for production:**
  ```bash
  npm run build
  ```
- **Run production server:**
  ```bash
  NODE_ENV=production npm start
  ```

---

## How to Use CarePoint HMS

### 1. First-Time Account Setup & 2-Step Email OTP Login

When you open the app, you start at the **AuthGate** portal selector:

1. **Choose a Portal (`Patient`, `Doctor`, or `Admin`)**:
   - **Patient**: Self-registration is always open. Anyone can register a Patient account and verify via Email OTP.
   - **Doctor & Admin (Initial Claim)**: On a fresh installation, the **first** Admin account and **first** Doctor account can be claimed directly on the login screen. Once claimed, self-registration closes for those roles—subsequent Doctor and Admin accounts must be created by an authenticated Admin inside the **Users** screen.
2. **Enter Details (Step 1 of 2)**:
   - Use **Fill Sample Values** on the registration tab to populate realistic sample names, emails, and a secure random password, or type your own details (password minimum 8 characters).
   - Click **Continue & Send Email Code**.
3. **Verify 6-Digit Code (`EmailOTP`, Step 2 of 2)**:
   - Check your inbox for the NodeMailer verification email (or copy/click **Use Code** if SMTP is not configured and preview mode is active).
   - Enter the 6-digit code before the 10-minute timer expires and click **Verify & Open Portal**.
   - Use **Resend Code** if you need a fresh code, or **Back** to adjust your login details.

### 2. Using Each Role Portal

- **Patient Portal**
  - **Dashboard**: View active doctors/staff counts and your own upcoming appointments.
  - **Doctors & Staff**: Search doctors and hospital staff by name, post/role (e.g., *Cardiologist*, *Senior ICU Nurse*, *Front Desk Receptionist*), department, shift, and contact details.
  - **Appointments**: Click **Book Appointment** (or use **Fill Sample Values** inside the modal) to schedule a consultation with a doctor. Only appointments linked to your patient profile/account are shown.

- **Doctor Portal**
  - **Patients**: Click any patient row to open their full decrypted **Clinical Dossier** (age, gender, blood group, assigned doctor, ward, admission status, diagnosis, vitals, medications, care notes, and appointment history). Use **Edit Care Record** to update clinical notes, vitals, or medications, or **Add Patient** to admit a new patient.
  - **Appointments**: Filter by status (`All`, `Scheduled`, `Completed`, `Cancelled`) and mark consultations completed or cancelled.
  - **Doctors & Staff**: View hospital team shifts, rooms, and stations.

- **Admin Portal**
  - Includes full **Doctor Portal** clinical capabilities plus:
  - **Doctors / Staff**: Add or remove doctor profiles and hospital staff records.
  - **Users**: Create verified **Patient**, **Doctor**, or **Admin** login accounts directly (with a **Fill Sample Values** helper) or delete inactive user accounts.

### 3. Using the AI Assistant

Open the **AI Clinical Assistant** drawer on the right side of the workspace (toggle via the top bar button) and type natural-language commands or click one of the role-tailored quick prompts:

- **For Patients**:
  - *"Who are the cardiologists and when are their shifts?"*
  - *"List all nurses and front desk staff with their posts."*
  - *"Open Appointments and book a checkup with Dr. Ananya Rao tomorrow at 10:30."*
- **For Doctors & Admins**:
  - *"Open Arjun Verma's patient dossier and summarize his vitals and medications."*
  - *"Go to Patients and filter for Cardiology ward."*
  - *"Update Priya Nair's vitals to BP 120/80, HR 72 bpm and add a follow-up care note."*
  - *"Navigate to Appointments and show scheduled consultations."*
- **For Admins**:
  - *"Add a new Pediatrician named Dr. Kabir Joshi in the Pediatrics department."*
  - *"Add a Morning shift Lab Technician in Diagnostics."*

The assistant executes role-permitted backend tools and automatically switches your active screen, search filter, or open dossier to match the action.

---

## Data Persistence & Project Layout

Runtime data is stored locally under `data/`:
- `data/users-db.json`: User accounts with salted `scrypt` password hashes.
- `data/email_otp.json`: Persistent `email_otp` table storing hashed temporary OTP challenges, expiry timestamps, and attempt counters.
- `data/hospital-db.json`: Seeded hospital directory (`doctors`, `staff`, `appointments`) and AES-256-GCM encrypted `patients`.

Key source directories:
- `server.ts`: Express API server, authentication/OTP routes, RBAC enforcement, and Vite integration.
- `server/crypto.ts`, `server/mailer.ts`, `server/otpTable.ts`, `server/store.ts`, `server/ai.ts`: Encryption, NodeMailer transport, OTP persistence, store, and Gemini AI agent.
- `src/components/`: `AuthGate.tsx`, `EmailOTP.tsx`, `DashboardView.tsx`, `PatientsView.tsx`, `DirectoryView.tsx`, `AppointmentsView.tsx`, `UsersView.tsx`, and `AIAssistantPanel.tsx`.
