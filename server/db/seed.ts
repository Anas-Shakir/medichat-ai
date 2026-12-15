import bcrypt from "bcryptjs"
import { getPool, query } from "./client"
import { applySchema } from "./migrate"

const DEMO_PASSWORD = "Demo123!"

const USERS = [
  { email: "reception@shifacare.example", name: "Reception Desk", role: "reception" },
  { email: "bilal@shifacare.example", name: "Bilal Hassan", role: "patient" },
  { email: "usama@shifacare.example", name: "Usama Tariq", role: "patient" },
  { email: "rabia@shifacare.example", name: "Rabia Anwar", role: "patient" },
  { email: "hira@shifacare.example", name: "Hira Siddiqui", role: "patient" },
  { email: "nadia@shifacare.example", name: "Dr. Nadia Rehman", role: "doctor" },
  { email: "kashif@shifacare.example", name: "Dr. Kashif Mir", role: "doctor" },
  { email: "amna@shifacare.example", name: "Dr. Amna Farooq", role: "doctor" },
] as const

const DOCTORS = [
  {
    id: "nadia",
    name: "Dr. Nadia Rehman",
    speciality: "General Physician",
    working_days: [1, 2, 3, 4, 5],
    start_hour: 10,
    end_hour: 13,
  },
  {
    id: "kashif",
    name: "Dr. Kashif Mir",
    speciality: "Dentist",
    working_days: [1, 3, 5],
    start_hour: 15,
    end_hour: 18,
  },
  {
    id: "amna",
    name: "Dr. Amna Farooq",
    speciality: "Paediatrician",
    working_days: [2, 4],
    start_hour: 11,
    end_hour: 14,
  },
]

export async function resetDemoData() {
  await applySchema()

  await query("DELETE FROM pending_actions")
  await query("DELETE FROM chat_messages")
  await query("DELETE FROM change_logs")
  await query("DELETE FROM appointments")
  await query("DELETE FROM doctors")
  await query("DELETE FROM users")

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10)

  for (const u of USERS) {
    await query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)`,
      [u.email, passwordHash, u.name, u.role]
    )
  }

  for (const d of DOCTORS) {
    await query(
      `INSERT INTO doctors (id, name, speciality, working_days, start_hour, end_hour)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [d.id, d.name, d.speciality, d.working_days, d.start_hour, d.end_hour]
    )
  }

  const patients = await query<{ id: string; email: string }>(
    `SELECT id, email FROM users WHERE role = 'patient'`
  )
  const byEmail = Object.fromEntries(patients.rows.map((p) => [p.email, p.id]))

  const seeds = [
    {
      email: "bilal@shifacare.example",
      doctor_id: "nadia",
      start: "2026-12-17T11:00:00+05:00",
      reason: null as string | null,
    },
    {
      email: "usama@shifacare.example",
      doctor_id: "kashif",
      start: "2026-12-16T16:00:00+05:00",
      reason: null,
    },
    {
      email: "rabia@shifacare.example",
      doctor_id: "amna",
      start: "2026-12-17T11:00:00+05:00",
      reason: "For her child",
    },
  ]

  for (const s of seeds) {
    await query(
      `INSERT INTO appointments (doctor_id, patient_id, start_at, status, reason)
       VALUES ($1, $2, $3, 'BOOKED', $4)`,
      [s.doctor_id, byEmail[s.email], s.start, s.reason]
    )
  }
}

async function main() {
  console.log("Applying schema + seeding demo data…")
  await resetDemoData()
  console.log("Done. Demo password for all users: Demo123!")
  await getPool().end()
}

const isDirectRun =
  process.argv[1]?.replace(/\\/g, "/").endsWith("server/db/seed.ts") ||
  process.argv[1]?.replace(/\\/g, "/").endsWith("server/db/seed.js")

if (isDirectRun) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
