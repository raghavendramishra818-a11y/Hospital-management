import fs from "node:fs";
import path from "node:path";
import type {
  AuditLogCategory,
  AuditLogEntry,
  AuditLogStatus,
  UserRole,
} from "../src/types/hms.ts";

interface AuditLogStoreData {
  nextId: number;
  logs: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const AUDIT_LOG_FILE = path.resolve(DATA_DIR, "audit-logs.json");
const MAX_AUDIT_ENTRIES = 500;

class AuditLogStore {
  private state: AuditLogStoreData;

  constructor() {
    this.state = this.load();
  }

  private load(): AuditLogStoreData {
    try {
      if (fs.existsSync(AUDIT_LOG_FILE)) {
        const raw = fs.readFileSync(AUDIT_LOG_FILE, "utf8");
        const parsed = JSON.parse(raw) as AuditLogStoreData;
        if (parsed && Array.isArray(parsed.logs)) {
          return {
            nextId: parsed.nextId ?? parsed.logs.length + 1,
            logs: parsed.logs,
          };
        }
      }
    } catch {
      // Initialize fresh audit log store on parse error
    }
    const initial: AuditLogStoreData = {
      nextId: 2,
      logs: [
        {
          id: 1,
          timestamp: new Date().toISOString(),
          category: "system",
          action: "AUDIT_SERVICE_INITIALIZED",
          actorName: "CarePoint HMS",
          actorRole: "system",
          target: "data/audit-logs.json",
          source: "ui-api",
          status: "success",
          details: "Chronological security & mutation audit trail initialized.",
        },
      ],
    };
    this.persist(initial);
    return initial;
  }

  private persist(snapshot: AuditLogStoreData = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(AUDIT_LOG_FILE, JSON.stringify(snapshot, null, 2), "utf8");
    } catch {
      // Keep in-memory audit log active if filesystem is read-only
    }
  }

  public record(input: {
    category: AuditLogCategory;
    action: string;
    actorName: string;
    actorEmail?: string;
    actorRole: UserRole | "anonymous" | "system";
    target: string;
    source: "ui-api" | "ai-assistant" | "auth-gate";
    status: AuditLogStatus;
    details: string;
  }): AuditLogEntry {
    const entry: AuditLogEntry = {
      id: this.state.nextId++,
      timestamp: new Date().toISOString(),
      category: input.category,
      action: input.action,
      actorName: input.actorName || "Unknown",
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      target: input.target,
      source: input.source,
      status: input.status,
      details: input.details,
    };
    this.state.logs.unshift(entry);
    if (this.state.logs.length > MAX_AUDIT_ENTRIES) {
      this.state.logs = this.state.logs.slice(0, MAX_AUDIT_ENTRIES);
    }
    this.persist();
    return entry;
  }

  public list(): AuditLogEntry[] {
    return this.state.logs;
  }
}

export const auditLogStore = new AuditLogStore();
