import "dotenv/config";
import express, { type Request, type Response } from "express";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import type { UserRole } from "./src/types/hms.ts";
import { runHospitalAssistant } from "./server/ai.ts";
import { hmsStore } from "./server/store.ts";

function parseRole(raw: unknown): UserRole {
  if (raw === "patient" || raw === "doctor" || raw === "admin") {
    return raw;
  }
  return "doctor";
}

function getRequestRole(req: Request): UserRole {
  return parseRole(req.header("x-hms-role") ?? req.query.role ?? req.body?.role);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "1mb" }));

  // Health endpoint
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Get role-scoped HMS state
  app.get("/api/hms/state", (req: Request, res: Response) => {
    const role = parseRole(req.query.role ?? req.header("x-hms-role"));
    res.json(hmsStore.getStateForRole(role));
  });

  // Patients & Patient Care (Doctor & Admin only)
  app.post("/api/patients", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role === "patient") {
      res.status(403).json({ error: "Access denied. Only Doctors or Admins can add patients." });
      return;
    }
    const { name, age, gender, phone, address, bloodGroup, diagnosis, vitals, medications, careNotes, assignedDoctorId, ward, admissionStatus } =
      req.body ?? {};
    if (typeof name !== "string" || !name.trim() || typeof phone !== "string" || !phone.trim()) {
      res.status(400).json({ error: "Patient name and phone are required." });
      return;
    }
    const patient = hmsStore.addPatient({
      name,
      age: Number(age) || 30,
      gender: gender === "Male" || gender === "Female" ? gender : "Other",
      phone,
      address,
      bloodGroup,
      diagnosis,
      vitals,
      medications,
      careNotes,
      assignedDoctorId: typeof assignedDoctorId === "number" ? assignedDoctorId : null,
      ward,
      admissionStatus,
    });
    res.status(201).json({ patient });
  });

  app.patch("/api/patients/:id", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role === "patient") {
      res.status(403).json({ error: "Access denied. Only Doctors or Admins can update patient care records." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid patient ID." });
      return;
    }
    const updated = hmsStore.updatePatientCare({ id }, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "Patient not found." });
      return;
    }
    res.json({ patient: updated });
  });

  app.delete("/api/patients/:id", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role === "patient") {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deletePatient(id)) {
      res.status(404).json({ error: "Patient not found." });
      return;
    }
    res.json({ deleted: true });
  });

  // Doctors (Admin only for mutations)
  app.post("/api/doctors", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role !== "admin") {
      res.status(403).json({ error: "Access denied. Only Admins can add doctors." });
      return;
    }
    const { name, post, specialization, department, shift, phone, room, availability } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || typeof specialization !== "string" || !specialization.trim()) {
      res.status(400).json({ error: "Doctor name and specialization are required." });
      return;
    }
    const doctor = hmsStore.addDoctor({
      name,
      post: typeof post === "string" && post.trim() ? post : `${specialization} Consultant`,
      specialization,
      department: typeof department === "string" && department.trim() ? department : specialization,
      shift,
      phone,
      room,
      availability,
    });
    res.status(201).json({ doctor });
  });

  app.delete("/api/doctors/:id", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role !== "admin") {
      res.status(403).json({ error: "Access denied. Only Admins can remove doctors." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deleteDoctor(id)) {
      res.status(404).json({ error: "Doctor not found." });
      return;
    }
    res.json({ deleted: true });
  });

  // Staff (Admin only for mutations)
  app.post("/api/staff", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role !== "admin") {
      res.status(403).json({ error: "Access denied. Only Admins can add staff members." });
      return;
    }
    const { name, post, department, shift, phone, station } = req.body ?? {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof post !== "string" ||
      !post.trim() ||
      typeof department !== "string" ||
      !department.trim()
    ) {
      res.status(400).json({ error: "Staff name, post, and department are required." });
      return;
    }
    const member = hmsStore.addStaff({ name, post, department, shift, phone, station });
    res.status(201).json({ staff: member });
  });

  app.delete("/api/staff/:id", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role !== "admin") {
      res.status(403).json({ error: "Access denied. Only Admins can remove staff members." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deleteStaff(id)) {
      res.status(404).json({ error: "Staff member not found." });
      return;
    }
    res.json({ deleted: true });
  });

  // Appointments
  app.post("/api/appointments", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    const { patientId, patientName, doctorId, doctorName, appointmentDate, appointmentTime, reason } = req.body ?? {};
    const result = hmsStore.bookAppointment({
      patientId: typeof patientId === "number" ? patientId : undefined,
      patientName: typeof patientName === "string" ? patientName : undefined,
      doctorId: typeof doctorId === "number" ? doctorId : undefined,
      doctorName: typeof doctorName === "string" ? doctorName : undefined,
      appointmentDate: typeof appointmentDate === "string" ? appointmentDate : new Date().toISOString().slice(0, 10),
      appointmentTime: typeof appointmentTime === "string" ? appointmentTime : "10:30",
      reason: typeof reason === "string" ? reason : "Consultation",
      createdByPatientRole: role === "patient",
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ appointment: result.appointment });
  });

  app.patch("/api/appointments/:id", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role === "patient") {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!Number.isFinite(id) || !["Scheduled", "Completed", "Cancelled"].includes(status)) {
      res.status(400).json({ error: "Valid appointment ID and status are required." });
      return;
    }
    const updated = hmsStore.updateAppointmentStatus({ id }, status);
    if (!updated) {
      res.status(404).json({ error: "Appointment not found." });
      return;
    }
    res.json({ appointment: updated });
  });

  app.delete("/api/appointments/:id", (req: Request, res: Response) => {
    const role = getRequestRole(req);
    if (role === "patient") {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || !hmsStore.deleteAppointment(id)) {
      res.status(404).json({ error: "Appointment not found." });
      return;
    }
    res.json({ deleted: true });
  });

  // AI Assistant Endpoint
  app.post("/api/ai/chat", async (req: Request, res: Response) => {
    try {
      const role = getRequestRole(req);
      const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
      const history = Array.isArray(req.body?.history)
        ? req.body.history.filter(
            (h: unknown): h is { sender: "user" | "assistant"; text: string } =>
              typeof h === "object" &&
              h !== null &&
              ((h as { sender?: unknown }).sender === "user" ||
                (h as { sender?: unknown }).sender === "assistant") &&
              typeof (h as { text?: unknown }).text === "string"
          )
        : [];

      if (!message) {
        res.status(400).json({ error: "Please enter a message for the AI assistant." });
        return;
      }

      const result = await runHospitalAssistant({ message, role, history });
      res.json(result);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Failed to reach AI assistant.";
      const status =
        errMsg.includes("GEMINI_API_KEY") || errMsg.includes("API_KEY_INVALID") || errMsg.includes("PERMISSION_DENIED")
          ? 503
          : 500;
      res.status(status).json({ error: errMsg });
    }
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CarePoint HMS server listening on http://localhost:${PORT}`);
  });
}

startServer();
