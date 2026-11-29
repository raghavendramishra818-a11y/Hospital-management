import type { IntroScene } from "../data/introScenes";

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function getActiveCaption(narrationText: string, progress: number): string {
  const sentences = narrationText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return "";
  const totalChars = sentences.reduce((acc, s) => acc + s.length, 0);
  const targetChar = Math.min(totalChars - 1, Math.max(0, Math.floor(progress * totalChars)));
  let cursor = 0;
  for (const s of sentences) {
    cursor += s.length;
    if (targetChar < cursor) {
      return s;
    }
  }
  return sentences[sentences.length - 1];
}

function drawSceneVisual(
  ctx: CanvasRenderingContext2D,
  scene: IntroScene,
  progress: number,
  timeMs: number
) {
  const pulse = 0.5 + 0.5 * Math.sin(timeMs / 420);

  if (scene.visualType === "overview" || scene.visualType === "quickstart") {
    // 3 Feature Cards across middle stage
    const cardW = 356;
    const cardH = 264;
    const gap = 30;
    const startX = 76;
    const startY = 198;
    const activeIdx = Math.min(2, Math.floor(progress * 3));

    scene.uiCallouts.forEach((card, idx) => {
      const x = startX + idx * (cardW + gap);
      const isFocused = idx === activeIdx;
      const lift = isFocused ? -6 : 0;

      ctx.save();
      roundRect(ctx, x, startY + lift, cardW, cardH, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = isFocused ? 2.5 : 1.5;
      ctx.strokeStyle = isFocused ? "#0f766e" : "#cbd5e1";
      ctx.stroke();

      // Top accent strip
      roundRect(ctx, x + 22, startY + lift + 24, 98, 26, 6);
      ctx.fillStyle = isFocused ? "#ccfbf1" : "#f1f5f9";
      ctx.fill();
      ctx.fillStyle = isFocused ? "#0f766e" : "#475569";
      ctx.font = "600 12px 'DM Sans', sans-serif";
      ctx.fillText(card.tag || `0${idx + 1}`, x + 32, startY + lift + 41);

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
      const titleLines = wrapText(ctx, card.label, cardW - 44);
      titleLines.slice(0, 2).forEach((line, li) => {
        ctx.fillText(line, x + 22, startY + lift + 86 + li * 26);
      });

      ctx.fillStyle = "#475569";
      ctx.font = "400 15px 'DM Sans', sans-serif";
      const detailLines = wrapText(ctx, card.detail, cardW - 44);
      detailLines.slice(0, 4).forEach((line, li) => {
        ctx.fillText(line, x + 22, startY + lift + 148 + li * 22);
      });
      ctx.restore();
    });
    return;
  }

  if (scene.visualType === "auth") {
    // Left: Password Auth card; Arrow; Right: EmailOTP 6-digit verification card
    roundRect(ctx, 80, 196, 480, 310, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = progress < 0.45 ? "#0f766e" : "#cbd5e1";
    ctx.stroke();

    ctx.fillStyle = "#0f766e";
    ctx.font = "600 13px 'DM Sans', sans-serif";
    ctx.fillText("STEP 1 OF 2 · AUTHGATE", 108, 232);
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("Select Portal & Verify Password", 108, 266);

    const fields = [
      "Portal: Patient / Doctor / Admin",
      "Email: ananya.doctor@carepoint.org",
      "Password: •••••••••••• (scrypt verified)",
    ];
    fields.forEach((f, idx) => {
      roundRect(ctx, 108, 294 + idx * 54, 424, 40, 8);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.stroke();
      ctx.fillStyle = "#334155";
      ctx.font = "500 14px 'JetBrains Mono', monospace";
      ctx.fillText(f, 124, 319 + idx * 54);
    });

    // Connector arrow
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(576, 350);
    ctx.lineTo(664, 350);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(652, 340);
    ctx.lineTo(668, 350);
    ctx.lineTo(652, 360);
    ctx.fillStyle = "#0f766e";
    ctx.fill();

    // Right: EmailOTP card
    roundRect(ctx, 684, 196, 516, 310, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = progress >= 0.45 ? 2.5 : 1.5;
    ctx.strokeStyle = progress >= 0.45 ? "#0f766e" : "#cbd5e1";
    ctx.stroke();

    ctx.fillStyle = "#0f766e";
    ctx.font = "600 13px 'DM Sans', sans-serif";
    ctx.fillText("STEP 2 OF 2 · EMAILOTP (NODEMAILER)", 712, 232);
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("6-Digit Verification Code", 712, 266);

    const digits = ["4", "8", "2", "9", "1", "5"];
    const revealed = Math.min(6, Math.max(1, Math.floor(((progress - 0.25) / 0.5) * 6) + 1));
    digits.forEach((d, idx) => {
      const dx = 712 + idx * 74;
      roundRect(ctx, dx, 296, 62, 74, 10);
      ctx.fillStyle = idx < revealed ? "#f0fdfa" : "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = idx < revealed ? "#0f766e" : "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 30px 'JetBrains Mono', monospace";
      ctx.fillText(idx < revealed ? d : "•", dx + 22, 344);
    });

    roundRect(ctx, 712, 396, 460, 42, 8);
    ctx.fillStyle = "#0f766e";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 15px 'DM Sans', sans-serif";
    ctx.fillText("Verify & Open Portal · Single-use HMAC-SHA256 Token", 760, 422);

    ctx.fillStyle = "#64748b";
    ctx.font = "500 13px 'DM Sans', sans-serif";
    ctx.fillText("Stored in data/email_otp.json · 10:00 countdown · Preview fallback if SMTP unset", 712, 468);
    return;
  }

  if (scene.visualType === "patient" || scene.visualType === "doctor") {
    const isDoctor = scene.visualType === "doctor";
    // Simulated Left Workspace Table + Right Detail Inspector
    roundRect(ctx, 78, 196, 590, 316, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#cbd5e1";
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 18px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(
      isDoctor ? "Decrypted Patient Care Registry (AES-256-GCM)" : "Doctors & Hospital Staff Directory",
      104,
      232
    );

    const rows = isDoctor
      ? [
          "Arjun Verma · 54y M · O+ · Cardiology-A · Admitted",
          "Priya Nair · 39y F · A+ · Neurology-B · Outpatient",
          "Rohan Kulkarni · 62y M · B+ · ICU-2 · Critical Care",
          "Meera Iyer · 29y F · AB+ · Maternity · Observation",
        ]
      : [
          "Dr. Ananya Rao · Chief Cardiologist · Cardiology · Morning",
          "Dr. Vikram Sethi · Senior Neurologist · Neurology · Evening",
          "Kavita Menon · Senior ICU Nurse · Critical Care · Night",
          "Suresh Nair · Front Desk Receptionist · Main Lobby · Morning",
        ];

    const activeRow = Math.min(rows.length - 1, Math.floor(progress * rows.length));
    rows.forEach((row, idx) => {
      const ry = 256 + idx * 58;
      const active = idx === activeRow;
      roundRect(ctx, 104, ry, 538, 46, 10);
      ctx.fillStyle = active ? "#f0fdfa" : "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = active ? "#0f766e" : "#e2e8f0";
      ctx.lineWidth = active ? 2 : 1;
      ctx.stroke();
      ctx.fillStyle = active ? "#0f172a" : "#475569";
      ctx.font = active ? "600 14px 'DM Sans', sans-serif" : "400 14px 'DM Sans', sans-serif";
      ctx.fillText(row, 122, ry + 28);
    });

    // Right inspector
    roundRect(ctx, 696, 196, 506, 316, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0f766e";
    ctx.stroke();

    ctx.fillStyle = "#0f766e";
    ctx.font = "600 13px 'DM Sans', sans-serif";
    ctx.fillText(
      isDoctor ? "CLINICAL DOSSIER · FULL ACCESS" : "PATIENT PORTAL · PRIVACY GUARD",
      724,
      232
    );

    scene.uiCallouts.forEach((c, idx) => {
      const cy = 256 + idx * 78;
      roundRect(ctx, 724, cy, 450, 64, 10);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 15px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(c.label, 742, cy + 25);
      ctx.fillStyle = "#475569";
      ctx.font = "400 13px 'DM Sans', sans-serif";
      ctx.fillText(c.detail.slice(0, 58) + (c.detail.length > 58 ? "..." : ""), 742, cy + 47);
    });
    return;
  }

  if (scene.visualType === "admin") {
    // Admin governance 2x2 grid + action bar
    const cards = [
      { title: "Doctors Management", body: "Add / remove specialists, posts, departments, rooms & shifts" },
      { title: "Hospital Staff Posts", body: "Manage Nursing, Lab Tech, Pharmacy & Front Desk teams" },
      { title: "Users & Role Provisioning", body: "Create verified Doctor, Admin & Patient logins + Fill Sample Values" },
      { title: "Appointments & Admissions", body: "Full hospital scheduling, ward assignment & care oversight" },
    ];
    const active = Math.min(3, Math.floor(progress * 4));
    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 80 + col * 572;
      const y = 198 + row * 158;
      const isFocused = idx === active;
      roundRect(ctx, x, y, 548, 138, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = isFocused ? 2.5 : 1.5;
      ctx.strokeStyle = isFocused ? "#0f766e" : "#cbd5e1";
      ctx.stroke();

      ctx.fillStyle = isFocused ? "#0f766e" : "#64748b";
      ctx.font = "600 12px 'JetBrains Mono', monospace";
      ctx.fillText(`ADMIN MODULE 0${idx + 1}`, x + 24, y + 32);

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(c.title, x + 24, y + 66);

      ctx.fillStyle = "#475569";
      ctx.font = "400 15px 'DM Sans', sans-serif";
      ctx.fillText(c.body, x + 24, y + 100);
    });
    return;
  }

  // "ai" mode: Workspace left + Autonomous Gemini AI Drawer right
  roundRect(ctx, 78, 196, 650, 316, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#cbd5e1";
  ctx.stroke();

  const navItems = ["Dashboard", "Patients", "Doctors", "Staff", "Appointments"];
  const activeNav = Math.min(4, Math.floor(progress * 5));
  navItems.forEach((nav, idx) => {
    const nx = 100 + idx * 122;
    const active = idx === activeNav;
    roundRect(ctx, nx, 218, 114, 34, 8);
    ctx.fillStyle = active ? "#0f766e" : "#f1f5f9";
    ctx.fill();
    ctx.fillStyle = active ? "#ffffff" : "#475569";
    ctx.font = "600 13px 'DM Sans', sans-serif";
    ctx.fillText(nav, nx + 14, 240);
  });

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 19px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(`Autonomous Target Screen: ${navItems[activeNav]}`, 104, 294);
  ctx.fillStyle = "#475569";
  ctx.font = "400 15px 'DM Sans', sans-serif";
  ctx.fillText(
    "Gemini function calls automatically switch routes, apply search filters, and refresh data.",
    104,
    324
  );

  // Action log pills inside left stage
  const tools = [
    "navigate_to({ screen: 'patients', patient_name: 'Arjun Verma' })",
    "get_doctors_and_staff_info({ query: 'Cardiologist' })",
    "book_appointment({ doctor_name: 'Dr. Ananya Rao', time: '10:30' })",
  ];
  tools.forEach((t, idx) => {
    const ty = 352 + idx * 48;
    roundRect(ctx, 104, ty, 598, 38, 8);
    ctx.fillStyle = idx === Math.min(2, Math.floor(progress * 3)) ? "#f0fdfa" : "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = idx === Math.min(2, Math.floor(progress * 3)) ? "#0f766e" : "#e2e8f0";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.font = "500 13px 'JetBrains Mono', monospace";
    ctx.fillText(t, 120, ty + 24);
  });

  // Right AI Drawer
  roundRect(ctx, 754, 196, 448, 316, 16);
  ctx.fillStyle = "#0f172a";
  ctx.fill();

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 12px 'JetBrains Mono', monospace";
  ctx.fillText(`GEMINI AI ASSISTANT · LIVE (${Math.round(pulse * 100)}% SYNC)`, 780, 230);

  const prompts = scene.sampleCommands || [];
  prompts.forEach((p, idx) => {
    const py = 256 + idx * 78;
    roundRect(ctx, 780, py, 396, 62, 10);
    ctx.fillStyle = "#1e293b";
    ctx.fill();
    ctx.strokeStyle = idx === Math.min(2, Math.floor(progress * 3)) ? "#14b8a6" : "#334155";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "500 14px 'DM Sans', sans-serif";
    const lines = wrapText(ctx, `"${p}"`, 366);
    lines.slice(0, 2).forEach((line, li) => {
      ctx.fillText(line, 796, py + 26 + li * 20);
    });
  });
}

export function renderIntroVideoFrame(
  ctx: CanvasRenderingContext2D,
  scene: IntroScene,
  sceneIndex: number,
  totalScenes: number,
  progress: number,
  timeMs: number
) {
  const W = 1280;
  const H = 720;

  // Clean medical slate canvas background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid
  ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  // Top studio header bar
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, 68);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 68);
  ctx.lineTo(W, 68);
  ctx.stroke();

  // Brand + Chapter badge
  ctx.fillStyle = "#0f766e";
  roundRect(ctx, 48, 18, 12, 32, 4);
  ctx.fill();

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("CarePoint HMS", 72, 42);

  ctx.fillStyle = "#64748b";
  ctx.font = "500 14px 'DM Sans', sans-serif";
  ctx.fillText("Interactive AI Product Walkthrough", 248, 41);

  roundRect(ctx, W - 260, 18, 212, 32, 8);
  ctx.fillStyle = "#f0fdfa";
  ctx.fill();
  ctx.strokeStyle = "#99f6e4";
  ctx.stroke();
  ctx.fillStyle = "#0f766e";
  ctx.font = "600 13px 'JetBrains Mono', monospace";
  ctx.fillText(`CHAPTER ${scene.chapter} OF 0${totalScenes}`, W - 238, 39);

  // Scene Heading
  ctx.fillStyle = "#0f766e";
  ctx.font = "700 14px 'JetBrains Mono', monospace";
  ctx.fillText(`SECTION ${scene.chapter} · ${scene.id.toUpperCase()}`, 78, 112);

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 34px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(scene.title, 78, 150);

  ctx.fillStyle = "#475569";
  ctx.font = "400 17px 'DM Sans', sans-serif";
  ctx.fillText(scene.subtitle, 78, 178);

  // Main dynamic scene illustration
  drawSceneVisual(ctx, scene, progress, timeMs);

  // Synchronized AI Narration Caption Bar
  roundRect(ctx, 48, H - 150, W - 96, 108, 14);
  ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
  ctx.fill();

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 11px 'JetBrains Mono', monospace";
  ctx.fillText("AI NARRATION CAPTIONS", 76, H - 122);

  const activeCaption = getActiveCaption(scene.narrationText, progress);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "500 20px 'DM Sans', sans-serif";
  const captionLines = wrapText(ctx, activeCaption, W - 156);
  captionLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, 76, H - 90 + idx * 28);
  });

  // Bottom timeline bar
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(0, H - 10, W, 10);
  const overallProgress = (sceneIndex + progress) / totalScenes;
  ctx.fillStyle = "#0f766e";
  ctx.fillRect(0, H - 10, Math.round(W * overallProgress), 10);
}
