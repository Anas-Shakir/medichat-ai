export const CLINIC_TODAY = "2026-12-15"
export const CLINIC_TIMEZONE = "Asia/Karachi"
export const CLINIC_NOW_TIME = "09:00"

export type Role = "patient" | "reception" | "doctor"

export type DemoUser = {
  email: string
  password: string
  name: string
  role: Role
}

export type Doctor = {
  id: string
  name: string
  speciality: string
  days: number[]
  startHour: number
  endHour: number
}

export type AppointmentStatus = "BOOKED" | "CANCELLED"

export type Appointment = {
  id: string
  patientEmail: string
  patientName: string
  doctorId: string
  doctorName: string
  start: string
  status: AppointmentStatus
  reason?: string
}

export type ChangeLogEntry = {
  id: string
  appointmentId: string
  action: string
  oldStart?: string
  newStart?: string
  by: string
  time: string
}

export const DEMO_USERS: DemoUser[] = [
  {
    email: "reception@shifacare.example",
    password: "Demo123!",
    name: "Reception Desk",
    role: "reception",
  },
  {
    email: "bilal@shifacare.example",
    password: "Demo123!",
    name: "Bilal Hassan",
    role: "patient",
  },
  {
    email: "usama@shifacare.example",
    password: "Demo123!",
    name: "Usama Tariq",
    role: "patient",
  },
  {
    email: "rabia@shifacare.example",
    password: "Demo123!",
    name: "Rabia Anwar",
    role: "patient",
  },
  {
    email: "hira@shifacare.example",
    password: "Demo123!",
    name: "Hira Siddiqui",
    role: "patient",
  },
  {
    email: "nadia@shifacare.example",
    password: "Demo123!",
    name: "Dr. Nadia Rehman",
    role: "doctor",
  },
  {
    email: "kashif@shifacare.example",
    password: "Demo123!",
    name: "Dr. Kashif Mir",
    role: "doctor",
  },
  {
    email: "amna@shifacare.example",
    password: "Demo123!",
    name: "Dr. Amna Farooq",
    role: "doctor",
  },
]

export const DOCTORS: Doctor[] = [
  {
    id: "nadia",
    name: "Dr. Nadia Rehman",
    speciality: "General Physician",
    days: [1, 2, 3, 4, 5],
    startHour: 10,
    endHour: 13,
  },
  {
    id: "kashif",
    name: "Dr. Kashif Mir",
    speciality: "Dentist",
    days: [1, 3, 5],
    startHour: 15,
    endHour: 18,
  },
  {
    id: "amna",
    name: "Dr. Amna Farooq",
    speciality: "Paediatrician",
    days: [2, 4],
    startHour: 11,
    endHour: 14,
  },
]

export function seedAppointments(): Appointment[] {
  return [
    {
      id: "apt-bilal-1",
      patientEmail: "bilal@shifacare.example",
      patientName: "Bilal Hassan",
      doctorId: "nadia",
      doctorName: "Dr. Nadia Rehman",
      start: "2026-12-17T11:00:00+05:00",
      status: "BOOKED",
    },
    {
      id: "apt-usama-1",
      patientEmail: "usama@shifacare.example",
      patientName: "Usama Tariq",
      doctorId: "kashif",
      doctorName: "Dr. Kashif Mir",
      start: "2026-12-16T16:00:00+05:00",
      status: "BOOKED",
    },
    {
      id: "apt-rabia-1",
      patientEmail: "rabia@shifacare.example",
      patientName: "Rabia Anwar",
      doctorId: "amna",
      doctorName: "Dr. Amna Farooq",
      start: "2026-12-17T11:00:00+05:00",
      status: "BOOKED",
      reason: "For her child",
    },
  ]
}

export function formatClinicDateLabel(isoDate = CLINIC_TODAY) {
  const d = new Date(`${isoDate}T${CLINIC_NOW_TIME}:00+05:00`)
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: CLINIC_TIMEZONE,
  })
}

export function formatSlot(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: CLINIC_TIMEZONE,
  })
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: CLINIC_TIMEZONE,
  })
}
