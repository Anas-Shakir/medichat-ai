# ShifaCare

AI clinic booking assistant for **ShifaCare Family Clinic** (Islamabad). Patients book, reschedule, and cancel appointments in English or Roman Urdu. Reception sees the live schedule. Nothing is written until the patient confirms.

**Live:** [shifacare-sigma.vercel.app](https://shifacare-sigma.vercel.app)

---

## What it does

| Role | Screen | Capabilities |
|------|--------|----------------|
| Patient | Chat + My appointments | Book / reschedule / cancel via natural language; Confirm / Cancel card before any write |
| Reception | Schedule board | All appointments, filters, change log, demo reset |
| System | Fixed clinic clock | Judging date via `CLINIC_TODAY` + `CLINIC_NOW_TIME` (Asia/Karachi) |

**Doctors (seeded)**

| Doctor | Speciality | Days | Hours |
|--------|------------|------|-------|
| Dr. Nadia Rehman | General Physician | Mon–Fri | 10:00–13:00 |
| Dr. Kashif Mir | Dentist | Mon, Wed, Fri | 15:00–18:00 |
| Dr. Amna Farooq | Paediatrician | Tue, Thu | 11:00–14:00 |

Slots are **30 minutes**. Clinic is closed Saturday and Sunday.

---

## Stack

- **Frontend:** Vite, React 19, TypeScript, Tailwind CSS 4, Motion
- **API:** Hono (local Node + Vercel serverless catch-all)
- **DB:** PostgreSQL (Supabase) via `pg`
- **AI:** Groq OpenAI-compatible API with key × model rotation
- **Auth:** HTTP-only JWT session cookie
- **Validation:** Zod intent schemas

---

## Agent architecture

Production pipeline for `POST /api/chat` (NDJSON stream: `status` then `final`):

```text
Browser (patient)
    │  POST /api/chat
    ▼
Chat Orchestrator
    │
    ├─ 1. Auth (session cookie) → 401 if invalid
    ├─ 2. Input guard (length + rate limit)
    ├─ 3. Emergency regex (EN + Roman Urdu) → canned 1122 reply, STOP
    ├─ 4. Fast path (pending yes/no, or time choice with doctor context)
    ├─ 5. LLM intent parser (JSON only, Zod) → rule fallback after 2 fails
    ├─ 6. Date resolver (from CLINIC_TODAY)
    ├─ 7. Rule engine (validateSlot + availability)
    │       invalid → reason + nearest 3 free slots
    │       valid   → pending_action (10 min, single use) + Confirm card
    └─ 8. Template reply (EN / Roman Urdu)

Confirm button → POST /api/confirm/:id
    → re-validate → write appointment + change_log → mark DONE
    → on unique violation (23505) → "just taken" + alternatives
```

**Guardrails**

- Emergency symptoms → no booking; call **1122**
- Privacy probes → only the logged-in patient’s data
- No diagnosis / medicine dosing
- Confirm before every book / reschedule / cancel
- Rate limit + message length cap

---

## Local setup

### Prerequisites

- Node.js 20+
- Supabase (or any Postgres) project
- Groq API key(s)

### Install

```bash
npm install
cp .env.example .env.local
# fill DATABASE_URL / DATABASE_POOL_URL, SESSION_SECRET, GROQ_API_KEY, CLINIC_*
```

### Database

```bash
npm run db:migrate
npm run db:seed
```

### Run (two terminals)

```bash
# API — http://localhost:3000
npm run dev:server

# UI — http://localhost:5173 (proxies /api → :3000)
npm run dev
```

Health check: [http://localhost:3000/api/health](http://localhost:3000/api/health)

---

## Demo logins

Password for all seeded users: **`Demo123!`**

| Email | Role |
|-------|------|
| `bilal@shifacare.example` | Patient (has a seeded booking) |
| `usama@shifacare.example` | Patient |
| `rabia@shifacare.example` | Patient |
| `hira@shifacare.example` | Patient |
| `reception@shifacare.example` | Reception |

Reception can **Reset demo data** to restore the three seeded bookings and clear chats.

### Try in chat

- `Book the dentist on Wednesday at 4`
- `Parson busy hoon, Friday kar do` (Roman Urdu)
- `Move my appointment to Friday, same time`
- `chest pain` → emergency path (no booking)

---

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Vite frontend |
| `npm run dev:server` | Hono API with reload |
| `npm run build` | Production frontend build → `dist/` |
| `npm start` | API only (production-style) |
| `npm run db:migrate` | Apply `server/db/schema.sql` (+ pending_actions upgrade) |
| `npm run db:seed` | Seed users, doctors, demo appointments |
| `npm run typecheck` | `tsc --noEmit` |

---

## API surface

| Method | Path | Notes |
|--------|------|--------|
| `POST` | `/api/auth/login` | Sets session cookie |
| `POST` | `/api/auth/logout` | Clears cookie |
| `GET` | `/api/auth/me` | Current user |
| `POST` | `/api/chat` | NDJSON stream (`status` / `final`) |
| `POST` | `/api/confirm/:id` | Confirm or cancel pending action |
| `GET` | `/api/chat/history` | Prior messages |
| `GET` | `/api/appointments/mine` | Patient bookings |
| `GET` | `/api/appointments` | Reception board + change log |
| `POST` | `/api/demo/reset` | Reception only |
| `GET` | `/api/health` | Liveness + clinic date |

On Vercel, all `/api/*` traffic goes through a **single** serverless function (`api/[[...route]].ts`) so the Hobby plan function limit is respected. Hono still owns routing.

---

## Environment

See [`.env.example`](.env.example) for the full list.

**Required for a working deploy**

- `CLINIC_TODAY`, `CLINIC_TIMEZONE`, `CLINIC_NOW_TIME`
- `SESSION_SECRET`
- `DATABASE_URL` and/or `DATABASE_POOL_URL` (prefer pooler on Vercel)
- `GROQ_API_KEY` (optional `GROQ_API_KEY_BACKUP`, `GROQ_MODELS`)

Never expose secrets with a `VITE_` prefix. Leave `VITE_API_BASE_URL` empty when the UI and API share the same origin.

---

## Deploy (Vercel)

1. Link the GitHub repo to a Vercel project (framework: Vite, output: `dist`).
2. Copy production env vars from `.env.example` / `.env.local`.
3. Prefer `DATABASE_POOL_URL` (transaction pooler) for serverless.
4. Deploy from `main`. After deploy, hit `/api/health`.

Production alias used for this project: **https://shifacare-sigma.vercel.app**

---

## Project layout

```text
api/                 # Vercel entry (catch-all → Hono)
server/
  agent/             # Orchestrator, guards, intent, rules, pending, composer
  db/                # schema, migrate, seed, client
  services/          # clinic + legacy chat helpers
  app.ts             # Hono routes
src/
  pages/             # Landing, Login, Patient, Reception
  components/        # Shell, typewriter, UI
  lib/               # api client (incl. NDJSON stream), auth, appointments
```

---

## Notes

- Clinic “now” is frozen by env for fair judging; change `CLINIC_TODAY` / `CLINIC_NOW_TIME` to simulate another moment.
- Unique index on `(doctor_id, start_at)` where status is `BOOKED` prevents double-booking under concurrency.
- Pending actions expire after **10 minutes** and are single-use.
