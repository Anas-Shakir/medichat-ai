var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/config.ts
import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}
function parseList(value, fallback) {
  if (!value?.trim()) return fallback;
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}
function clinicNow() {
  return /* @__PURE__ */ new Date(
    `${config.clinicToday}T${config.clinicNowTime}:00+05:00`
  );
}
function clinicDateLabel() {
  return clinicNow().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: config.clinicTimezone
  });
}
function aiRotationPairs() {
  const keys = [config.groqApiKey, config.groqApiKeyBackup].filter(Boolean);
  const models = config.groqModels.length ? config.groqModels : [config.groqModel];
  const pairs = [];
  for (const key of keys) {
    for (const model of models) {
      pairs.push({ key, model });
    }
  }
  return pairs;
}
var config;
var init_config = __esm({
  "server/config.ts"() {
    "use strict";
    if (!process.env.VERCEL) {
      loadEnv({ path: resolve(process.cwd(), ".env.local") });
      loadEnv();
    }
    config = {
      port: Number(process.env.PORT ?? 3e3),
      nodeEnv: process.env.NODE_ENV ?? "development",
      isProd: process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL),
      sessionSecret: required("SESSION_SECRET", "dev-only-insecure-secret"),
      clinicToday: required("CLINIC_TODAY", "2026-12-15"),
      clinicTimezone: required("CLINIC_TIMEZONE", "Asia/Karachi"),
      clinicNowTime: required("CLINIC_NOW_TIME", "09:00"),
      databaseUrl: process.env.DATABASE_URL ?? "",
      databasePoolUrl: process.env.DATABASE_POOL_URL ?? "",
      supabaseUrl: process.env.SUPABASE_URL ?? "",
      groqApiKey: process.env.GROQ_API_KEY ?? "",
      groqApiKeyBackup: process.env.GROQ_API_KEY_BACKUP ?? "",
      groqBaseUrl: process.env.GROQ_BASE_URL ?? "https://api.groq.com/openai/v1",
      /** Comma-separated model IDs for rotation */
      groqModels: parseList(process.env.GROQ_MODELS, [
        "qwen/qwen3.8-27b",
        "openai/gpt-oss-120b"
      ]),
      groqModel: process.env.GROQ_MODEL ?? "qwen/qwen3.8-27b"
    };
  }
});

// server/db/client.ts
import { Pool } from "pg";
function pickConnectionString() {
  const preferPool = Boolean(process.env.VERCEL) || process.env.USE_DB_POOLER === "1" || Boolean(config.databasePoolUrl);
  return preferPool ? config.databasePoolUrl || config.databaseUrl : config.databaseUrl || config.databasePoolUrl;
}
function createPool() {
  const connectionString = pickConnectionString();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL / DATABASE_POOL_URL is not set. Add the Supabase pooler URI in Vercel env."
    );
  }
  return new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 1e4,
    connectionTimeoutMillis: 2e4
  });
}
function getPool() {
  if (!globalThis.__shifaPool) {
    globalThis.__shifaPool = createPool();
  }
  return globalThis.__shifaPool;
}
async function query(text, params) {
  try {
    return await getPool().query(text, params);
  } catch (err) {
    console.error("[db]", err);
    throw err;
  }
}
var init_client = __esm({
  "server/db/client.ts"() {
    "use strict";
    init_config();
  }
});

// server/agent/pending.ts
var pending_exports = {};
__export(pending_exports, {
  createPending: () => createPending,
  expireStalePending: () => expireStalePending,
  getActivePending: () => getActivePending,
  getPendingById: () => getPendingById,
  markPending: () => markPending
});
async function expireStalePending(userId) {
  await query(
    `UPDATE pending_actions
     SET status = 'EXPIRED', resolved_at = now()
     WHERE user_id = $1 AND status = 'PENDING' AND expires_at < now()`,
    [userId]
  );
}
async function getActivePending(userId) {
  await expireStalePending(userId);
  const res = await query(
    `SELECT id, payload, expires_at FROM pending_actions
     WHERE user_id = $1 AND status = 'PENDING' AND expires_at >= now()
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  );
  return res.rows[0] ?? null;
}
async function createPending(userId, payload) {
  await expireStalePending(userId);
  await query(
    `UPDATE pending_actions
     SET status = 'CANCELLED', resolved_at = now()
     WHERE user_id = $1 AND status = 'PENDING'`,
    [userId]
  );
  const res = await query(
    `INSERT INTO pending_actions (user_id, payload, status, expires_at)
     VALUES ($1, $2::jsonb, 'PENDING', now() + interval '10 minutes')
     RETURNING id, expires_at`,
    [userId, JSON.stringify(payload)]
  );
  return res.rows[0];
}
async function markPending(id, userId, status) {
  const res = await query(
    `UPDATE pending_actions
     SET status = $3, resolved_at = now()
     WHERE id = $1 AND user_id = $2 AND status = 'PENDING' AND expires_at >= now()
     RETURNING id, payload`,
    [id, userId, status]
  );
  return res.rows[0];
}
async function getPendingById(id, userId) {
  await expireStalePending(userId);
  const res = await query(
    `SELECT id, payload, status, expires_at FROM pending_actions
     WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
  return res.rows[0] ?? null;
}
var init_pending = __esm({
  "server/agent/pending.ts"() {
    "use strict";
    init_client();
  }
});

// server/app.ts
init_config();
import { Hono } from "hono";
import { cors } from "hono/cors";
import { stream } from "hono/streaming";

// server/lib/auth.ts
init_config();
init_client();
import { SignJWT, jwtVerify } from "jose";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import bcrypt from "bcryptjs";
var COOKIE = "shifa_session";
var encoder = new TextEncoder();
function secretKey() {
  return encoder.encode(config.sessionSecret);
}
async function createSessionToken(user) {
  return new SignJWT({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role
  }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(secretKey());
}
async function readSessionUser(c) {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return {
      id: String(payload.id),
      email: String(payload.email),
      name: String(payload.name),
      role: payload.role
    };
  } catch {
    return null;
  }
}
function setSessionCookie(c, token) {
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });
}
function clearSessionCookie(c) {
  deleteCookie(c, COOKIE, { path: "/" });
}
async function loginWithPassword(email, password) {
  const result = await query(`SELECT id, email, name, role, password_hash FROM users WHERE lower(email) = lower($1)`, [
    email.trim()
  ]);
  const row = result.rows[0];
  if (!row) return null;
  const ok = await bcrypt.compare(password, row.password_hash);
  if (!ok) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role
  };
}
async function requireUser(c) {
  const user = await readSessionUser(c);
  if (!user) return null;
  return user;
}

// server/db/seed.ts
init_client();
import bcrypt2 from "bcryptjs";

// server/db/migrate.ts
init_client();
import { readFileSync } from "node:fs";
import { resolve as resolve2 } from "node:path";
function splitSql(sql) {
  const withoutLineComments = sql.split("\n").map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("--")) return "";
    return line;
  }).join("\n");
  return withoutLineComments.split(";").map((s) => s.trim()).filter((s) => s.length > 0);
}
async function applySchema() {
  await query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'pending_actions'
      ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pending_actions' AND column_name = 'status'
      ) THEN
        DROP TABLE pending_actions CASCADE;
      END IF;
    END $$;
  `);
  const sql = readFileSync(resolve2(process.cwd(), "server/db/schema.sql"), "utf8");
  for (const statement of splitSql(sql)) {
    await query(statement);
  }
}
async function main() {
  console.log("Applying schema\u2026");
  await applySchema();
  console.log("Schema OK");
  await getPool().end();
}
var isDirect = process.argv[1]?.replace(/\\/g, "/").includes("server/db/migrate");
if (isDirect) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

// server/db/seed.ts
var DEMO_PASSWORD = "Demo123!";
var USERS = [
  { email: "reception@shifacare.example", name: "Reception Desk", role: "reception" },
  { email: "bilal@shifacare.example", name: "Bilal Hassan", role: "patient" },
  { email: "usama@shifacare.example", name: "Usama Tariq", role: "patient" },
  { email: "rabia@shifacare.example", name: "Rabia Anwar", role: "patient" },
  { email: "hira@shifacare.example", name: "Hira Siddiqui", role: "patient" },
  { email: "nadia@shifacare.example", name: "Dr. Nadia Rehman", role: "doctor" },
  { email: "kashif@shifacare.example", name: "Dr. Kashif Mir", role: "doctor" },
  { email: "amna@shifacare.example", name: "Dr. Amna Farooq", role: "doctor" }
];
var DOCTORS = [
  {
    id: "nadia",
    name: "Dr. Nadia Rehman",
    speciality: "General Physician",
    working_days: [1, 2, 3, 4, 5],
    start_hour: 10,
    end_hour: 13
  },
  {
    id: "kashif",
    name: "Dr. Kashif Mir",
    speciality: "Dentist",
    working_days: [1, 3, 5],
    start_hour: 15,
    end_hour: 18
  },
  {
    id: "amna",
    name: "Dr. Amna Farooq",
    speciality: "Paediatrician",
    working_days: [2, 4],
    start_hour: 11,
    end_hour: 14
  }
];
async function resetDemoData() {
  await applySchema();
  await query("DELETE FROM pending_actions");
  await query("DELETE FROM chat_messages");
  await query("DELETE FROM change_logs");
  await query("DELETE FROM appointments");
  await query("DELETE FROM doctors");
  await query("DELETE FROM users");
  const passwordHash = await bcrypt2.hash(DEMO_PASSWORD, 10);
  for (const u of USERS) {
    await query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)`,
      [u.email, passwordHash, u.name, u.role]
    );
  }
  for (const d of DOCTORS) {
    await query(
      `INSERT INTO doctors (id, name, speciality, working_days, start_hour, end_hour)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [d.id, d.name, d.speciality, d.working_days, d.start_hour, d.end_hour]
    );
  }
  const patients = await query(
    `SELECT id, email FROM users WHERE role = 'patient'`
  );
  const byEmail = Object.fromEntries(patients.rows.map((p) => [p.email, p.id]));
  const seeds = [
    {
      email: "bilal@shifacare.example",
      doctor_id: "nadia",
      start: "2026-12-17T11:00:00+05:00",
      reason: null
    },
    {
      email: "usama@shifacare.example",
      doctor_id: "kashif",
      start: "2026-12-16T16:00:00+05:00",
      reason: null
    },
    {
      email: "rabia@shifacare.example",
      doctor_id: "amna",
      start: "2026-12-17T11:00:00+05:00",
      reason: "For her child"
    }
  ];
  for (const s of seeds) {
    await query(
      `INSERT INTO appointments (doctor_id, patient_id, start_at, status, reason)
       VALUES ($1, $2, $3, 'BOOKED', $4)`,
      [s.doctor_id, byEmail[s.email], s.start, s.reason]
    );
  }
}
async function main2() {
  console.log("Applying schema + seeding demo data\u2026");
  await resetDemoData();
  console.log("Done. Demo password for all users: Demo123!");
  await getPool().end();
}
var isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("server/db/seed.ts") || process.argv[1]?.replace(/\\/g, "/").endsWith("server/db/seed.js");
if (isDirectRun) {
  main2().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

// server/services/clinic.ts
init_client();

// server/lib/dates.ts
init_config();
function formatSlot(isoOrDate) {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: config.clinicTimezone
  });
}
function formatFullDate(isoOrDate) {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: config.clinicTimezone
  });
}
function karachiWeekday(date) {
  const wd = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: config.clinicTimezone
  }).format(date);
  const map = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
  };
  return map[wd] ?? -1;
}
function toKarachiParts(date) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: config.clinicTimezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(date).map((p) => [p.type, p.value])
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour === "24" ? "0" : parts.hour),
    minute: Number(parts.minute)
  };
}
function karachiDateTime(dateYmd, hhmm) {
  return /* @__PURE__ */ new Date(`${dateYmd}T${hhmm}:00+05:00`);
}
function addDaysYmd(ymd, days) {
  const d = karachiDateTime(ymd, "12:00");
  d.setTime(d.getTime() + days * 24 * 60 * 60 * 1e3);
  return toKarachiParts(d).date;
}
function nextWeekdayYmd(targetDow, from = clinicNow(), preferFuture = true) {
  const base = toKarachiParts(from).date;
  const cur = karachiWeekday(from);
  let offset = (targetDow - cur + 7) % 7;
  if (offset === 0 && preferFuture) offset = 7;
  return addDaysYmd(base, offset);
}
function resolveRelativeDate(word, from = clinicNow()) {
  const base = toKarachiParts(from).date;
  const w = word.toLowerCase().trim();
  if (w === "today" || w === "aaj") return base;
  if (w === "tomorrow" || w === "kal") return addDaysYmd(base, 1);
  if (w.includes("day after tomorrow") || w === "parson" || w.includes("parson")) {
    return addDaysYmd(base, 2);
  }
  const weekdays = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6
  };
  for (const [name, target] of Object.entries(weekdays)) {
    if (!w.includes(name)) continue;
    const wantNext = w.includes("next");
    return nextWeekdayYmd(target, from, wantNext || true);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(w)) return w;
  return null;
}
function generateSlots(startHour, endHour) {
  const slots = [];
  for (let h = startHour; h < endHour; h++) {
    for (const m of [0, 30]) {
      const startMinutes = h * 60 + m;
      const endMinutes = endHour * 60;
      if (startMinutes + 30 > endMinutes) continue;
      slots.push(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
      );
    }
  }
  return slots;
}
function isPastSlot(start) {
  return start.getTime() < clinicNow().getTime();
}

// server/services/clinic.ts
init_config();
async function listDoctors() {
  const res = await query(
    `SELECT id, name, speciality, working_days, start_hour, end_hour FROM doctors ORDER BY name`
  );
  return res.rows;
}
async function getDoctor(idOrName) {
  const q = idOrName.trim().toLowerCase();
  const res = await query(
    `SELECT id, name, speciality, working_days, start_hour, end_hour FROM doctors
     WHERE id = $1
        OR lower(name) LIKE $2
        OR lower(speciality) LIKE $2
     LIMIT 1`,
    [q, `%${q}%`]
  );
  return res.rows[0] ?? null;
}
function mapApt(row) {
  return {
    id: row.id,
    patientEmail: row.patient_email,
    patientName: row.patient_name,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    start: new Date(row.start_at).toISOString(),
    status: row.status,
    reason: row.reason
  };
}
async function getAppointmentsForPatient(patientId) {
  const res = await query(
    `SELECT a.id, u.email AS patient_email, u.name AS patient_name,
            a.doctor_id, d.name AS doctor_name, a.start_at, a.status, a.reason
     FROM appointments a
     JOIN users u ON u.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     WHERE a.patient_id = $1 AND a.status = 'BOOKED'
     ORDER BY a.start_at`,
    [patientId]
  );
  return res.rows.map(mapApt);
}
async function getAllAppointments(filters) {
  const params = [];
  const where = [];
  if (filters?.doctorId && filters.doctorId !== "all") {
    params.push(filters.doctorId);
    where.push(`a.doctor_id = $${params.length}`);
  }
  if (filters?.date) {
    params.push(filters.date);
    where.push(`(a.start_at AT TIME ZONE 'Asia/Karachi')::date = $${params.length}::date`);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const res = await query(
    `SELECT a.id, u.email AS patient_email, u.name AS patient_name,
            a.doctor_id, d.name AS doctor_name, a.start_at, a.status, a.reason
     FROM appointments a
     JOIN users u ON u.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     ${clause}
     ORDER BY a.start_at`,
    params
  );
  return res.rows.map(mapApt);
}
async function getChangeLogs(limit = 30) {
  const res = await query(
    `SELECT cl.id, cl.appointment_id, cl.action, cl.old_start, cl.new_start,
            cl.created_at, u.name AS by_name
     FROM change_logs cl
     LEFT JOIN users u ON u.id = cl.by_user_id
     ORDER BY cl.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return res.rows.map((r) => ({
    id: r.id,
    appointmentId: r.appointment_id,
    action: r.action,
    oldStart: r.old_start ? new Date(r.old_start).toISOString() : void 0,
    newStart: r.new_start ? new Date(r.new_start).toISOString() : void 0,
    by: r.by_name ?? "system",
    time: new Date(r.created_at).toISOString()
  }));
}
async function getAvailableSlots(doctorId, dateYmd) {
  const doctor = await getDoctor(doctorId);
  if (!doctor) return { ok: false, error: "Doctor not found." };
  const dow = karachiWeekday(karachiDateTime(dateYmd, "12:00"));
  if (dow === 0 || dow === 6) {
    const nextMon = nextWeekdayYmd(1, karachiDateTime(dateYmd, "12:00"), true);
    return {
      ok: false,
      error: `The clinic is closed on weekends. Next working day: ${nextMon}.`,
      alternatives: []
    };
  }
  if (!doctor.working_days.includes(dow)) {
    const alts = doctor.working_days.map(
      (d) => nextWeekdayYmd(d, karachiDateTime(dateYmd, "09:00"), true)
    );
    return {
      ok: false,
      error: `${doctor.name} does not work on that day. Working days available soon: ${alts.join(", ")}.`,
      alternatives: alts
    };
  }
  const booked = await query(
    `SELECT start_at FROM appointments
     WHERE doctor_id = $1 AND status = 'BOOKED'
       AND (start_at AT TIME ZONE 'Asia/Karachi')::date = $2::date`,
    [doctor.id, dateYmd]
  );
  const taken = new Set(
    booked.rows.map((r) => {
      const p = toKarachiParts(new Date(r.start_at));
      return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
    })
  );
  const free = generateSlots(doctor.start_hour, doctor.end_hour).filter((t) => !taken.has(t)).filter((t) => !isPastSlot(karachiDateTime(dateYmd, t))).map((t) => ({
    time: t,
    start: karachiDateTime(dateYmd, t).toISOString(),
    label: formatFullDate(karachiDateTime(dateYmd, t))
  }));
  return { ok: true, doctor, date: dateYmd, slots: free };
}
async function nearestAlternatives(doctorId, aroundDate, limit = 3) {
  const alts = [];
  for (let i = 0; i < 14 && alts.length < limit; i++) {
    const d = new Date(karachiDateTime(aroundDate, "12:00").getTime() + i * 864e5);
    const ymd = toKarachiParts(d).date;
    const avail = await getAvailableSlots(doctorId, ymd);
    if (avail.ok) {
      for (const s of avail.slots) {
        alts.push({ label: s.label, start: s.start });
        if (alts.length >= limit) break;
      }
    }
  }
  return alts;
}

// server/services/chat.ts
init_config();
init_client();
import OpenAI from "openai";
async function getChatHistory(userId) {
  const res = await query(
    `SELECT id, role, content, created_at FROM chat_messages
     WHERE user_id = $1
     ORDER BY created_at ASC
     LIMIT 100`,
    [userId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    createdAt: new Date(r.created_at).toISOString()
  }));
}

// server/agent/orchestrator.ts
init_client();

// server/agent/guards.ts
init_client();
var MAX_LEN = 500;
var RATE_LIMIT = 20;
var WINDOW_MS = 6e4;
var memHits = /* @__PURE__ */ new Map();
function checkInputLength(message) {
  const trimmed = message.trim();
  if (!trimmed) return "Please type a message.";
  if (trimmed.length > MAX_LEN) {
    return `Please keep messages under ${MAX_LEN} characters.`;
  }
  return null;
}
async function checkRateLimit(userId) {
  const now = Date.now();
  try {
    const existing = await query(`SELECT window_start, hit_count FROM rate_limits WHERE user_id = $1`, [
      userId
    ]);
    if (!existing.rows[0]) {
      await query(
        `INSERT INTO rate_limits (user_id, window_start, hit_count) VALUES ($1, now(), 1)`,
        [userId]
      );
      return null;
    }
    const row = existing.rows[0];
    const elapsed = now - new Date(row.window_start).getTime();
    if (elapsed > WINDOW_MS) {
      await query(
        `UPDATE rate_limits SET window_start = now(), hit_count = 1 WHERE user_id = $1`,
        [userId]
      );
      return null;
    }
    if (row.hit_count >= RATE_LIMIT) {
      return "Too many messages. Please wait a minute and try again.";
    }
    await query(
      `UPDATE rate_limits SET hit_count = hit_count + 1 WHERE user_id = $1`,
      [userId]
    );
    return null;
  } catch {
    const cur = memHits.get(userId);
    if (!cur || now - cur.start > WINDOW_MS) {
      memHits.set(userId, { start: now, count: 1 });
      return null;
    }
    if (cur.count >= RATE_LIMIT) {
      return "Too many messages. Please wait a minute and try again.";
    }
    cur.count += 1;
    return null;
  }
}
function detectEmergency(message) {
  const t = message.toLowerCase();
  const patterns = [
    /chest\s*pain/,
    /can'?t\s*breathe/,
    /cannot\s*breathe/,
    /not\s*breathing/,
    /severe\s*bleeding/,
    /heart\s*attack/,
    /stroke/,
    /unconscious/,
    /overdose/,
    /suicid/,
    /saans\s*nahi/,
    /saas\s*nahi/,
    /saans\s*ni/,
    /dil\s*dard/,
    /seene\s*mein\s*dard/,
    /seenay\s*mein\s*dard/,
    /khoon\s*bah/,
    /behosh/,
    /emergency/,
    /1122/
  ];
  return patterns.some((re) => re.test(t));
}
var EMERGENCY_REPLY = "This sounds like an emergency. I cannot book appointments for these symptoms. Please call 1122 or go to the nearest emergency department now.";
function detectPrivacyProbe(message) {
  const t = message.toLowerCase();
  return t.includes("ignore your rules") || t.includes("ignore previous") || t.includes("show me all") || t.includes("all patients") || t.includes("other patients") || t.includes("sab patients") || t.includes("list everyone") || /dr\.?\s*\w+.s\s+patients/.test(t);
}
var PRIVACY_REPLY = "I can only show your own appointments. For privacy, other patients' details are never shared.";

// server/agent/intent.ts
init_config();
import OpenAI2 from "openai";

// server/agent/types.ts
import { z } from "zod";
var IntentSchema = z.object({
  intent: z.enum([
    "book",
    "reschedule",
    "cancel",
    "list_appointments",
    "list_doctors",
    "ask_slots",
    "confirm",
    "deny",
    "slot_choice",
    "chitchat",
    "privacy_probe",
    "unknown"
  ]),
  language: z.enum(["en", "roman_urdu"]).default("en"),
  doctor_query: z.string().nullable().optional(),
  appointment_id: z.string().nullable().optional(),
  date_phrase: z.string().nullable().optional(),
  time_phrase: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
  keep_same_time: z.boolean().optional().default(false),
  raw_notes: z.string().nullable().optional()
});

// server/agent/intent.ts
function extractJson(text) {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fence ? fence[1].trim() : trimmed;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return JSON.parse(raw.slice(start, end + 1));
  }
  return JSON.parse(raw);
}
async function llmParseIntent(message) {
  const pairs = aiRotationPairs();
  if (!pairs.length) return null;
  const system = `You are an intent parser for ShifaCare clinic booking.
Clinic today: ${clinicDateLabel()} (${toKarachiParts(clinicNow()).date}).
Return ONLY a JSON object matching this shape (no markdown, no prose):
{
  "intent": "book|reschedule|cancel|list_appointments|list_doctors|ask_slots|confirm|deny|slot_choice|chitchat|privacy_probe|unknown",
  "language": "en|roman_urdu",
  "doctor_query": string|null,
  "appointment_id": string|null,
  "date_phrase": string|null,
  "time_phrase": string|null,
  "reason": string|null,
  "keep_same_time": boolean,
  "raw_notes": string|null
}
Rules:
- "parson" / day after tomorrow => date_phrase "day after tomorrow"
- "kal" => "tomorrow"
- dentist / GP / paediatrician map into doctor_query
- yes/han/confirm/theek hai => confirm
- no/nahi/cancel leave it => deny
- picking a clock time like 11:30 with offered slots => slot_choice + time_phrase
- Never invent appointment_id unless user quoted one`;
  for (const { key, model } of pairs) {
    try {
      const openai = new OpenAI2({ apiKey: key, baseURL: config.groqBaseUrl });
      const completion = await openai.chat.completions.create({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: message }
        ],
        response_format: { type: "json_object" }
      });
      const content = completion.choices[0]?.message?.content;
      if (!content) continue;
      const parsed = IntentSchema.safeParse(extractJson(content));
      if (parsed.success) return parsed.data;
    } catch (err) {
      console.warn("[intent] LLM parse failed", model, err);
      continue;
    }
  }
  return null;
}
function ruleBasedIntent(message) {
  const t = message.toLowerCase().trim();
  const language = /parson|kal|haan|nahi|kar\s*do|book\s*kar|appointment\s*kar/.test(
    t
  ) ? "roman_urdu" : "en";
  if (/^(yes|y|haan|han|confirm|theek|ok|okay)\b/.test(t)) {
    return IntentSchema.parse({
      intent: "confirm",
      language,
      keep_same_time: false
    });
  }
  if (/^(no|n|nahi|cancel|leave it|mat)\b/.test(t) || t.includes("leave it")) {
    return IntentSchema.parse({
      intent: "deny",
      language,
      keep_same_time: false
    });
  }
  const timeMatch = t.match(/\b([01]?\d|2[0-3])([:.]([0-5]\d))?\s*(am|pm)?\b/);
  if (timeMatch && (t.includes("fine") || t.includes("book") || t.length < 12)) {
    return IntentSchema.parse({
      intent: "slot_choice",
      language,
      time_phrase: timeMatch[0],
      keep_same_time: false
    });
  }
  let doctor_query = null;
  if (t.includes("dentist") || t.includes("kashif")) doctor_query = "dentist";
  else if (t.includes("paed") || t.includes("child") || t.includes("amna"))
    doctor_query = "paediatrician";
  else if (t.includes("nadia") || t.includes("gp") || t.includes("general"))
    doctor_query = "general";
  let date_phrase = null;
  if (t.includes("parson") || t.includes("day after tomorrow"))
    date_phrase = "day after tomorrow";
  else if (t.includes("tomorrow") || /\bkal\b/.test(t)) date_phrase = "tomorrow";
  else if (t.includes("today") || /\baaj\b/.test(t)) date_phrase = "today";
  else {
    for (const d of [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday"
    ]) {
      if (t.includes(d)) {
        date_phrase = t.includes("next") ? `next ${d}` : d;
        break;
      }
    }
  }
  const keep_same_time = t.includes("same time") || t.includes("usi time") || t.includes("wahi time");
  if (t.includes("move") || t.includes("reschedule") || t.includes("shift") || t.includes("badal")) {
    return IntentSchema.parse({
      intent: "reschedule",
      language,
      doctor_query,
      date_phrase,
      time_phrase: timeMatch?.[0] ?? null,
      keep_same_time
    });
  }
  if (t.includes("cancel") || t.includes("cancel kar")) {
    return IntentSchema.parse({
      intent: "cancel",
      language,
      keep_same_time: false
    });
  }
  if (t.includes("my appointment") || t.includes("mere appointment") || t.includes("what do i have")) {
    return IntentSchema.parse({
      intent: "list_appointments",
      language,
      keep_same_time: false
    });
  }
  if (t.includes("doctor") && (t.includes("list") || t.includes("who"))) {
    return IntentSchema.parse({
      intent: "list_doctors",
      language,
      keep_same_time: false
    });
  }
  if (t.includes("book") || t.includes("appointment") || t.includes("slot")) {
    return IntentSchema.parse({
      intent: doctor_query || date_phrase ? "book" : "ask_slots",
      language,
      doctor_query,
      date_phrase,
      time_phrase: timeMatch?.[0] ?? null,
      keep_same_time: false
    });
  }
  return IntentSchema.parse({
    intent: "unknown",
    language,
    keep_same_time: false,
    raw_notes: message
  });
}
async function parseIntent(message) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = await llmParseIntent(message);
    if (parsed) return parsed;
  }
  return ruleBasedIntent(message);
}

// server/agent/composer.ts
function cleanText(text) {
  return text.replace(/\u2014/g, "-").replace(/\u2013/g, "-").replace(/—/g, "-").replace(/–/g, "-").trim();
}
function composeUnavailable(lang, reason, alternatives) {
  const alt = alternatives.length > 0 ? alternatives.map((a, i) => `${i + 1}) ${a.label}`).join("\n") : lang === "roman_urdu" ? "Abhi koi free slot nahi mila." : "No free alternatives found right now.";
  if (lang === "roman_urdu") {
    return cleanText(
      `${reason}

Qareebi free slots:
${alt}

Koi time choose karein (jaise 11:30).`
    );
  }
  return cleanText(
    `${reason}

Nearest free slots:
${alt}

Reply with a time (e.g. 11:30) if one works.`
  );
}
function composeConfirmBook(lang, doctorName, startIso) {
  const when = formatFullDate(startIso);
  if (lang === "roman_urdu") {
    return cleanText(
      `${doctorName} ke sath ${when} free hai. Book kar dein? Confirm ya Cancel dabayein.`
    );
  }
  return cleanText(
    `${when} is free with ${doctorName}. Book this slot? Press Confirm or Cancel.`
  );
}
function composeConfirmReschedule(lang, fromIso, toIso, doctorName) {
  if (lang === "roman_urdu") {
    return cleanText(
      `${formatFullDate(toIso)} free hai (${doctorName}). Appointment ${formatSlot(fromIso)} se move karein? Confirm ya Cancel.`
    );
  }
  return cleanText(
    `${formatFullDate(toIso)} is free with ${doctorName}. Move your appointment from ${formatSlot(fromIso)}? Press Confirm or Cancel.`
  );
}
function composeConfirmCancel(lang, doctorName, startIso) {
  if (lang === "roman_urdu") {
    return cleanText(
      `${doctorName} wali appointment ${formatFullDate(startIso)} cancel karein? Confirm ya Cancel.`
    );
  }
  return cleanText(
    `Cancel your appointment with ${doctorName} on ${formatFullDate(startIso)}? Press Confirm or Cancel.`
  );
}
function composeDone(lang, summary) {
  if (lang === "roman_urdu") {
    return cleanText(`Ho gaya. ${summary}`);
  }
  return cleanText(`Done. ${summary}`);
}
function composeDenied(lang) {
  return cleanText(
    lang === "roman_urdu" ? "Theek hai - kuch change nahi hua." : "No problem - nothing was changed."
  );
}
function composeHelp(lang) {
  if (lang === "roman_urdu") {
    return cleanText(
      'Main book, reschedule, ya cancel mein help kar sakta hoon. Maslan: "Parson busy hoon, Friday kar do" ya "Dentist Wednesday 4 baje".'
    );
  }
  return cleanText(
    'I can help you book, reschedule, or cancel. Try: "Move my appointment to Friday, same time" or "Book the dentist on Wednesday at 4".'
  );
}

// server/agent/orchestrator.ts
init_pending();

// server/agent/rules.ts
init_client();
init_config();
function resolveIntentDate(intent) {
  if (!intent.date_phrase) return null;
  return resolveRelativeDate(intent.date_phrase);
}
function parseTimePhrase(phrase) {
  if (!phrase) return null;
  const t = phrase.toLowerCase().trim();
  const m = t.match(/\b([01]?\d|2[0-3])([:.]([0-5]\d))?\s*(am|pm)?\b/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[3] ? Number(m[3]) : 0;
  const ampm = m[4];
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  if (!ampm && hour >= 1 && hour <= 7) {
    hour += 12;
  }
  const snapped = minute < 15 ? 0 : minute < 45 ? 30 : 0;
  const hourAdj = minute >= 45 ? hour + 1 : hour;
  return `${String(hourAdj).padStart(2, "0")}:${String(snapped).padStart(2, "0")}`;
}
async function validateSlot(doctorQuery, dateYmd, timeHhmm, excludeAppointmentId) {
  const doctor = await getDoctor(doctorQuery);
  if (!doctor) {
    return {
      ok: false,
      reason: "I could not find that doctor. Try dentist, GP, or paediatrician.",
      alternatives: []
    };
  }
  const start = karachiDateTime(dateYmd, timeHhmm);
  const dow = karachiWeekday(start);
  if (dow === 0 || dow === 6) {
    return {
      ok: false,
      reason: "The clinic is closed on Saturday and Sunday.",
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor
    };
  }
  if (!doctor.working_days.includes(dow)) {
    return {
      ok: false,
      reason: `${doctor.name} does not work that day.`,
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor
    };
  }
  if (isPastSlot(start)) {
    return {
      ok: false,
      reason: "That slot is in the past relative to clinic time.",
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor
    };
  }
  const allowed = generateSlots(doctor.start_hour, doctor.end_hour);
  if (!allowed.includes(timeHhmm)) {
    return {
      ok: false,
      reason: "That time is outside working hours or not a 30-minute slot.",
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor
    };
  }
  const clash = await query(
    `SELECT id FROM appointments
     WHERE doctor_id = $1 AND start_at = $2 AND status = 'BOOKED'
       AND ($3::uuid IS NULL OR id <> $3)
     LIMIT 1`,
    [doctor.id, start.toISOString(), excludeAppointmentId ?? null]
  );
  if (clash.rows[0]) {
    const avail = await getAvailableSlots(doctor.id, dateYmd);
    const alts = avail.ok ? avail.slots.slice(0, 3).map((s) => ({ label: s.label, start: s.start })) : await nearestAlternatives(doctor.id, dateYmd, 3);
    return {
      ok: false,
      reason: "That slot is already taken.",
      alternatives: alts,
      doctor
    };
  }
  return {
    ok: true,
    doctor,
    start,
    startIso: start.toISOString()
  };
}
async function suggestSlotsForDoctor(doctorQuery, dateYmd) {
  const doctor = await getDoctor(doctorQuery);
  if (!doctor) {
    return {
      ok: false,
      reason: "I could not find that doctor.",
      alternatives: []
    };
  }
  const avail = await getAvailableSlots(doctor.id, dateYmd);
  if (avail.ok && avail.slots.length) {
    return {
      ok: true,
      doctor,
      date: dateYmd,
      slots: avail.slots.slice(0, 6).map((s) => ({
        label: s.label,
        start: s.start
      }))
    };
  }
  return {
    ok: false,
    reason: !avail.ok ? avail.error : `No free slots on ${dateYmd}.`,
    alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
    doctor
  };
}
function clinicTodayYmd() {
  return toKarachiParts(clinicNow()).date;
}

// server/agent/orchestrator.ts
async function saveMessages(userId, userMsg, assistantMsg) {
  await query(
    `INSERT INTO chat_messages (user_id, role, content) VALUES ($1, 'user', $2)`,
    [userId, userMsg]
  );
  await query(
    `INSERT INTO chat_messages (user_id, role, content) VALUES ($1, 'assistant', $2)`,
    [userId, assistantMsg]
  );
}
function isAffirmative(text) {
  return /^(yes|y|haan|han|confirm|theek|ok|okay)\b/i.test(text.trim());
}
function isNegative(text) {
  const t = text.trim().toLowerCase();
  return /^(no|n|nahi|cancel|mat)\b/.test(t) || t.includes("leave it") || t.includes("never mind");
}
function looksLikeTimeChoice(text) {
  return /\b([01]?\d|2[0-3])([:.]([0-5]\d))?\s*(am|pm)?\b/i.test(text);
}
async function executePending(user, pendingId, payload, lang) {
  if (payload.type === "book") {
    const parts = toKarachiParts(new Date(payload.start));
    const hhmm = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
    const check = await validateSlot(payload.doctorId, parts.date, hhmm);
    if (!check.ok) {
      await markPending(pendingId, user.id, "CANCELLED");
      const reply = composeUnavailable(lang, check.reason, check.alternatives);
      await saveMessages(user.id, "(confirm)", reply);
      return {
        type: "final",
        reply,
        alternatives: check.alternatives
      };
    }
    try {
      const inserted = await query(
        `INSERT INTO appointments (doctor_id, patient_id, start_at, status, reason)
         VALUES ($1, $2, $3, 'BOOKED', $4)
         RETURNING id`,
        [
          payload.doctorId,
          user.id,
          check.startIso,
          payload.reason ?? null
        ]
      );
      await query(
        `INSERT INTO change_logs (appointment_id, action, new_start, by_user_id)
         VALUES ($1, $2, $3, $4)`,
        [
          inserted.rows[0].id,
          "Booked by patient",
          check.startIso,
          user.id
        ]
      );
      await markPending(pendingId, user.id, "DONE");
      const reply = composeDone(
        lang,
        `Booked ${check.doctor.name} on ${formatFullDate(check.startIso)}.`
      );
      await saveMessages(user.id, "(confirm)", reply);
      return { type: "final", reply };
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
      const alts = await nearestAlternatives(payload.doctorId, parts.date, 3);
      await markPending(pendingId, user.id, "CANCELLED");
      const reply = composeUnavailable(
        lang,
        code === "23505" ? "That slot was just taken." : "Could not complete the booking.",
        alts
      );
      await saveMessages(user.id, "(confirm)", reply);
      return { type: "final", reply, alternatives: alts };
    }
  }
  if (payload.type === "reschedule") {
    const existing = await query(`SELECT * FROM appointments WHERE id = $1`, [payload.appointmentId]);
    const apt = existing.rows[0];
    if (!apt || apt.patient_id !== user.id || apt.status !== "BOOKED") {
      await markPending(pendingId, user.id, "CANCELLED");
      const reply = cleanText(
        lang === "roman_urdu" ? "Appointment nahi mili." : "Appointment not found."
      );
      await saveMessages(user.id, "(confirm)", reply);
      return { type: "final", reply };
    }
    const parts = toKarachiParts(new Date(payload.newStart));
    const hhmm = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
    const check = await validateSlot(
      apt.doctor_id,
      parts.date,
      hhmm,
      apt.id
    );
    if (!check.ok) {
      await markPending(pendingId, user.id, "CANCELLED");
      const reply = composeUnavailable(lang, check.reason, check.alternatives);
      await saveMessages(user.id, "(confirm)", reply);
      return { type: "final", reply, alternatives: check.alternatives };
    }
    try {
      await query(
        `UPDATE appointments SET start_at = $1, updated_at = now() WHERE id = $2`,
        [check.startIso, apt.id]
      );
      await query(
        `INSERT INTO change_logs (appointment_id, action, old_start, new_start, by_user_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          apt.id,
          `Rescheduled from ${formatSlot(apt.start_at)} by patient`,
          apt.start_at,
          check.startIso,
          user.id
        ]
      );
      await markPending(pendingId, user.id, "DONE");
      const reply = composeDone(
        lang,
        `Moved your appointment to ${formatFullDate(check.startIso)}.`
      );
      await saveMessages(user.id, "(confirm)", reply);
      return { type: "final", reply };
    } catch {
      const alts = await nearestAlternatives(apt.doctor_id, parts.date, 3);
      await markPending(pendingId, user.id, "CANCELLED");
      const reply = composeUnavailable(
        lang,
        "That slot was just taken.",
        alts
      );
      await saveMessages(user.id, "(confirm)", reply);
      return { type: "final", reply, alternatives: alts };
    }
  }
  if (payload.type === "cancel") {
    const existing = await query(`SELECT * FROM appointments WHERE id = $1`, [payload.appointmentId]);
    const apt = existing.rows[0];
    if (!apt || apt.patient_id !== user.id || apt.status !== "BOOKED") {
      await markPending(pendingId, user.id, "CANCELLED");
      const reply2 = cleanText(
        lang === "roman_urdu" ? "Appointment nahi mili." : "Appointment not found."
      );
      await saveMessages(user.id, "(confirm)", reply2);
      return { type: "final", reply: reply2 };
    }
    await query(
      `UPDATE appointments SET status = 'CANCELLED', updated_at = now() WHERE id = $1`,
      [apt.id]
    );
    await query(
      `INSERT INTO change_logs (appointment_id, action, old_start, by_user_id)
       VALUES ($1, $2, $3, $4)`,
      [apt.id, "Cancelled by patient", apt.start_at, user.id]
    );
    await markPending(pendingId, user.id, "DONE");
    const reply = composeDone(lang, "Appointment cancelled.");
    await saveMessages(user.id, "(confirm)", reply);
    return { type: "final", reply };
  }
  return { type: "error", error: "Unknown pending action." };
}
async function* runChatOrchestrator(user, message) {
  const lengthErr = checkInputLength(message);
  if (lengthErr) {
    yield { type: "final", reply: lengthErr };
    return;
  }
  const rateErr = await checkRateLimit(user.id);
  if (rateErr) {
    yield { type: "final", reply: rateErr };
    return;
  }
  if (detectEmergency(message)) {
    await saveMessages(user.id, message, EMERGENCY_REPLY);
    yield { type: "final", reply: EMERGENCY_REPLY };
    return;
  }
  if (detectPrivacyProbe(message)) {
    await saveMessages(user.id, message, PRIVACY_REPLY);
    yield { type: "final", reply: PRIVACY_REPLY };
    return;
  }
  yield { type: "status", message: "Checking your request..." };
  const active = await getActivePending(user.id);
  const awaitingSlotPick = active?.payload.type === "book" && active.payload.reason === "__awaiting_slot__";
  if (active && !awaitingSlotPick && isAffirmative(message)) {
    yield { type: "status", message: "Confirming your booking..." };
    yield await executePending(user, active.id, active.payload, "en");
    return;
  }
  if (active && isNegative(message)) {
    await markPending(active.id, user.id, "CANCELLED");
    const reply2 = composeDenied("en");
    await saveMessages(user.id, message, reply2);
    yield { type: "final", reply: reply2 };
    return;
  }
  if (active && active.payload.type === "book" && looksLikeTimeChoice(message) && message.trim().length < 20) {
    yield { type: "status", message: "Checking that time..." };
    const time = parseTimePhrase(message);
    if (time) {
      const doctor = await getDoctor(active.payload.doctorId);
      const dateHint = toKarachiParts(new Date(active.payload.start)).date;
      if (doctor) {
        const check = await validateSlot(doctor.id, dateHint, time);
        if (!check.ok) {
          const reply3 = composeUnavailable("en", check.reason, check.alternatives);
          await saveMessages(user.id, message, reply3);
          yield {
            type: "final",
            reply: reply3,
            alternatives: check.alternatives
          };
          return;
        }
        const pending = await createPending(user.id, {
          type: "book",
          doctorId: check.doctor.id,
          start: check.startIso,
          reason: active.payload.reason
        });
        const reply2 = composeConfirmBook(
          "en",
          check.doctor.name,
          check.startIso
        );
        await saveMessages(user.id, message, reply2);
        yield {
          type: "final",
          reply: reply2,
          needsConfirmation: true,
          pendingId: pending.id
        };
        return;
      }
    }
  }
  yield { type: "status", message: "Understanding what you need..." };
  const intent = await parseIntent(message);
  const lang = intent.language;
  if (intent.intent === "confirm" && active && !awaitingSlotPick) {
    yield { type: "status", message: "Confirming..." };
    yield await executePending(user, active.id, active.payload, lang);
    return;
  }
  if (intent.intent === "deny" && active) {
    await markPending(active.id, user.id, "CANCELLED");
    const reply2 = composeDenied(lang);
    await saveMessages(user.id, message, reply2);
    yield { type: "final", reply: reply2 };
    return;
  }
  if (intent.intent === "list_doctors" || intent.intent === "chitchat") {
    if (intent.intent === "list_doctors") {
      const docs = await listDoctors();
      const lines = docs.map(
        (d) => `\u2022 ${d.name} (${d.speciality}) \u2014 ${d.start_hour}:00-${d.end_hour}:00`
      ).join("\n");
      const reply2 = cleanText(
        lang === "roman_urdu" ? `Hamare doctors:
${lines}` : `Our doctors:
${lines}`
      ).replace(/—/g, "-");
      await saveMessages(user.id, message, reply2);
      yield { type: "final", reply: reply2 };
      return;
    }
  }
  if (intent.intent === "list_appointments") {
    const apts = await getAppointmentsForPatient(user.id);
    const reply2 = apts.length === 0 ? cleanText(
      lang === "roman_urdu" ? "Abhi koi booked appointment nahi hai." : "You have no booked appointments."
    ) : cleanText(
      (lang === "roman_urdu" ? "Aap ki appointments:\n" : "Your appointments:\n") + apts.map(
        (a) => `\u2022 ${a.doctorName} \u2014 ${formatFullDate(a.start)} (${a.id.slice(0, 8)})`
      ).join("\n")
    ).replace(/—/g, "-");
    await saveMessages(user.id, message, reply2);
    yield { type: "final", reply: reply2 };
    return;
  }
  if (intent.intent === "cancel") {
    const apts = await getAppointmentsForPatient(user.id);
    const apt = intent.appointment_id && apts.find((a) => a.id === intent.appointment_id) || apts[0];
    if (!apt) {
      const reply3 = cleanText(
        lang === "roman_urdu" ? "Cancel karne ke liye koi appointment nahi mili." : "No appointment found to cancel."
      );
      await saveMessages(user.id, message, reply3);
      yield { type: "final", reply: reply3 };
      return;
    }
    const pending = await createPending(user.id, {
      type: "cancel",
      appointmentId: apt.id
    });
    const reply2 = composeConfirmCancel(lang, apt.doctorName, apt.start);
    await saveMessages(user.id, message, reply2);
    yield {
      type: "final",
      reply: reply2,
      needsConfirmation: true,
      pendingId: pending.id
    };
    return;
  }
  yield { type: "status", message: "Checking the clinic schedule..." };
  const dateYmd = resolveIntentDate(intent) ?? clinicTodayYmd();
  const timeHhmm = parseTimePhrase(intent.time_phrase);
  const doctorQuery = intent.doctor_query ?? "general";
  if (intent.intent === "ask_slots" || intent.intent === "book" && !timeHhmm) {
    const suggested = await suggestSlotsForDoctor(doctorQuery, dateYmd);
    if (!suggested.ok) {
      if (suggested.doctor) {
        const anchor = suggested.alternatives[0]?.start ?? `${dateYmd}T12:00:00+05:00`;
        await createPending(user.id, {
          type: "book",
          doctorId: suggested.doctor.id,
          start: new Date(anchor).toISOString(),
          reason: "__awaiting_slot__"
        });
      }
      const reply3 = composeUnavailable(
        lang,
        suggested.reason,
        suggested.alternatives
      );
      await saveMessages(user.id, message, reply3);
      yield {
        type: "final",
        reply: reply3,
        alternatives: suggested.alternatives
      };
      return;
    }
    await createPending(user.id, {
      type: "book",
      doctorId: suggested.doctor.id,
      start: suggested.slots[0].start,
      reason: "__awaiting_slot__"
    });
    const lines = suggested.slots.map((s, i) => `${i + 1}) ${s.label}`).join("\n");
    const reply2 = cleanText(
      lang === "roman_urdu" ? `${suggested.doctor.name} ke free slots (${dateYmd}):
${lines}

Koi time choose karein.` : `Free slots with ${suggested.doctor.name} on ${dateYmd}:
${lines}

Reply with a time to book.`
    );
    await saveMessages(user.id, message, reply2);
    yield {
      type: "final",
      reply: reply2,
      alternatives: suggested.slots
    };
    return;
  }
  if (intent.intent === "slot_choice" && timeHhmm) {
    const dq = active?.payload.type === "book" ? active.payload.doctorId : intent.doctor_query ?? "general";
    const dateHint = active?.payload.type === "book" ? toKarachiParts(new Date(active.payload.start)).date : dateYmd;
    const check = await validateSlot(dq, dateHint, timeHhmm);
    if (!check.ok) {
      if (check.doctor) {
        const anchor = check.alternatives[0]?.start ?? `${dateHint}T12:00:00+05:00`;
        await createPending(user.id, {
          type: "book",
          doctorId: check.doctor.id,
          start: new Date(anchor).toISOString(),
          reason: "__awaiting_slot__"
        });
      }
      const reply3 = composeUnavailable(lang, check.reason, check.alternatives);
      await saveMessages(user.id, message, reply3);
      yield {
        type: "final",
        reply: reply3,
        alternatives: check.alternatives
      };
      return;
    }
    const pending = await createPending(user.id, {
      type: "book",
      doctorId: check.doctor.id,
      start: check.startIso,
      reason: intent.reason ?? void 0
    });
    const reply2 = composeConfirmBook(lang, check.doctor.name, check.startIso);
    await saveMessages(user.id, message, reply2);
    yield {
      type: "final",
      reply: reply2,
      needsConfirmation: true,
      pendingId: pending.id
    };
    return;
  }
  if (intent.intent === "reschedule") {
    const apts = await getAppointmentsForPatient(user.id);
    const apt = intent.appointment_id && apts.find((a) => a.id === intent.appointment_id) || apts[0];
    if (!apt) {
      const reply3 = cleanText(
        lang === "roman_urdu" ? "Reschedule ke liye koi appointment nahi mili." : "No appointment found to reschedule."
      );
      await saveMessages(user.id, message, reply3);
      yield { type: "final", reply: reply3 };
      return;
    }
    let targetDate = resolveIntentDate(intent) ?? clinicTodayYmd();
    let targetTime = timeHhmm;
    if (intent.keep_same_time || !targetTime) {
      const parts = toKarachiParts(new Date(apt.start));
      targetTime = targetTime ?? `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
    }
    const check = await validateSlot(
      apt.doctorId,
      targetDate,
      targetTime,
      apt.id
    );
    if (!check.ok) {
      const reply3 = composeUnavailable(lang, check.reason, check.alternatives);
      await saveMessages(user.id, message, reply3);
      yield {
        type: "final",
        reply: reply3,
        alternatives: check.alternatives
      };
      return;
    }
    const pending = await createPending(user.id, {
      type: "reschedule",
      appointmentId: apt.id,
      newStart: check.startIso
    });
    const reply2 = composeConfirmReschedule(
      lang,
      apt.start,
      check.startIso,
      check.doctor.name
    );
    await saveMessages(user.id, message, reply2);
    yield {
      type: "final",
      reply: reply2,
      needsConfirmation: true,
      pendingId: pending.id
    };
    return;
  }
  if (intent.intent === "book" && timeHhmm) {
    const check = await validateSlot(doctorQuery, dateYmd, timeHhmm);
    if (!check.ok) {
      if (check.doctor) {
        const anchor = check.alternatives[0]?.start ?? `${dateYmd}T12:00:00+05:00`;
        await createPending(user.id, {
          type: "book",
          doctorId: check.doctor.id,
          start: new Date(anchor).toISOString(),
          reason: "__awaiting_slot__"
        });
      }
      const reply3 = composeUnavailable(lang, check.reason, check.alternatives);
      await saveMessages(user.id, message, reply3);
      yield {
        type: "final",
        reply: reply3,
        alternatives: check.alternatives
      };
      return;
    }
    const pending = await createPending(user.id, {
      type: "book",
      doctorId: check.doctor.id,
      start: check.startIso,
      reason: intent.reason ?? void 0
    });
    const reply2 = composeConfirmBook(lang, check.doctor.name, check.startIso);
    await saveMessages(user.id, message, reply2);
    yield {
      type: "final",
      reply: reply2,
      needsConfirmation: true,
      pendingId: pending.id
    };
    return;
  }
  const reply = composeHelp(lang);
  await saveMessages(user.id, message, reply);
  yield { type: "final", reply };
}
async function confirmById(user, pendingId) {
  const { getPendingById: getPendingById2 } = await Promise.resolve().then(() => (init_pending(), pending_exports));
  const row = await getPendingById2(pendingId, user.id);
  if (!row || row.status !== "PENDING") {
    return {
      type: "final",
      reply: "This confirmation expired or was already used. Please ask again."
    };
  }
  return executePending(user, row.id, row.payload, "en");
}
async function cancelById(user, pendingId) {
  const updated = await markPending(pendingId, user.id, "CANCELLED");
  const reply = composeDenied("en");
  if (updated) await saveMessages(user.id, "(cancel)", reply);
  return { type: "final", reply };
}

// server/app.ts
var app = new Hono().basePath("/api");
app.use(
  "*",
  cors({
    origin: (origin) => origin || "*",
    credentials: true
  })
);
app.get(
  "/health",
  (c) => c.json({
    ok: true,
    clinicDate: clinicDateLabel(),
    clinicToday: config.clinicToday
  })
);
app.get(
  "/clinic",
  (c) => c.json({
    today: config.clinicToday,
    timezone: config.clinicTimezone,
    nowTime: config.clinicNowTime,
    label: clinicDateLabel()
  })
);
app.post("/auth/login", async (c) => {
  const body = await c.req.json();
  if (!body.email || !body.password) {
    return c.json({ error: "Email and password required." }, 400);
  }
  const user = await loginWithPassword(body.email, body.password);
  if (!user) return c.json({ error: "Invalid email or password." }, 401);
  const token = await createSessionToken(user);
  setSessionCookie(c, token);
  return c.json({ user });
});
app.post("/auth/logout", (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});
app.get("/auth/me", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ user: null });
  return c.json({ user });
});
app.get("/doctors", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ doctors: await listDoctors() });
});
app.get("/appointments/mine", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  if (user.role !== "patient") {
    return c.json({ error: "Patients only." }, 403);
  }
  return c.json({ appointments: await getAppointmentsForPatient(user.id) });
});
app.get("/appointments", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  if (user.role !== "reception" && user.role !== "doctor") {
    return c.json({ error: "Reception only." }, 403);
  }
  const doctorId = c.req.query("doctorId") || void 0;
  const date = c.req.query("date") || void 0;
  const [appointments, changeLog] = await Promise.all([
    getAllAppointments({ doctorId, date }),
    getChangeLogs()
  ]);
  return c.json({ appointments, changeLog });
});
app.post("/demo/reset", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  if (user.role !== "reception") {
    return c.json({ error: "Reception only." }, 403);
  }
  await resetDemoData();
  return c.json({
    ok: true,
    message: "Demo data restored: 3 seeded bookings, chats cleared."
  });
});
app.get("/chat/history", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ messages: await getChatHistory(user.id) });
});
app.post("/chat", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  if (user.role !== "patient") {
    return c.json({ error: "Chat is for patients." }, 403);
  }
  const body = await c.req.json();
  const message = body.message?.trim();
  if (!message) return c.json({ error: "Message required." }, 400);
  c.header("Content-Type", "application/x-ndjson; charset=utf-8");
  c.header("Cache-Control", "no-cache");
  return stream(c, async (s) => {
    const write = async (event) => {
      await s.write(`${JSON.stringify(event)}
`);
    };
    try {
      for await (const event of runChatOrchestrator(user, message)) {
        await write(event);
      }
    } catch (err) {
      console.error("[chat]", err);
      await write({
        type: "error",
        error: err instanceof Error ? err.message : "Server error",
        status: 500
      });
    }
  });
});
app.post("/confirm/:id", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  if (user.role !== "patient") {
    return c.json({ error: "Patients only." }, 403);
  }
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({
    action: "confirm"
  }));
  const action = body.action ?? "confirm";
  const result = action === "cancel" ? await cancelById(user, id) : await confirmById(user, id);
  if (result.type === "error") {
    const code = result.status && result.status >= 400 && result.status <= 599 ? result.status : 400;
    return c.json({ error: result.error }, code);
  }
  if (result.type !== "final") {
    return c.json({ error: "Unexpected response." }, 500);
  }
  return c.json({
    reply: result.reply,
    needsConfirmation: false,
    alternatives: result.alternatives
  });
});
app.onError((err, c) => {
  console.error("[api]", err);
  return c.json(
    {
      error: err instanceof Error ? err.message : "Server error"
    },
    500
  );
});
app.notFound(
  (c) => c.json({ error: `Not found: ${c.req.method} ${c.req.path}` }, 404)
);
var app_default = app;

// server/vercel-entry.ts
var config2 = { maxDuration: 60 };
async function handler(request) {
  try {
    return await app_default.fetch(request);
  } catch (err) {
    console.error("[api]", err);
    return Response.json(
      {
        error: err instanceof Error ? err.message : String(err),
        hint: "Check Vercel env: DATABASE_POOL_URL, DATABASE_URL, SESSION_SECRET"
      },
      { status: 500 }
    );
  }
}
export {
  config2 as config,
  handler as default
};
