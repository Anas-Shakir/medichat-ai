import { SignJWT, jwtVerify } from "jose"
import type { Context } from "hono"
import { getCookie, setCookie, deleteCookie } from "hono/cookie"
import bcrypt from "bcryptjs"
import { config } from "../config"
import { query } from "../db/client"

export type SessionUser = {
  id: string
  email: string
  name: string
  role: "patient" | "reception" | "doctor"
}

const COOKIE = "shifa_session"
const encoder = new TextEncoder()

function secretKey() {
  return encoder.encode(config.sessionSecret)
}

export async function createSessionToken(user: SessionUser) {
  return new SignJWT({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey())
}

export async function readSessionUser(c: Context): Promise<SessionUser | null> {
  const token = getCookie(c, COOKIE)
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secretKey())
    return {
      id: String(payload.id),
      email: String(payload.email),
      name: String(payload.name),
      role: payload.role as SessionUser["role"],
    }
  } catch {
    return null
  }
}

export function setSessionCookie(c: Context, token: string) {
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, COOKIE, { path: "/" })
}

export async function loginWithPassword(email: string, password: string) {
  const result = await query<{
    id: string
    email: string
    name: string
    role: SessionUser["role"]
    password_hash: string
  }>(`SELECT id, email, name, role, password_hash FROM users WHERE lower(email) = lower($1)`, [
    email.trim(),
  ])

  const row = result.rows[0]
  if (!row) return null
  const ok = await bcrypt.compare(password, row.password_hash)
  if (!ok) return null
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  } satisfies SessionUser
}

export async function requireUser(c: Context) {
  const user = await readSessionUser(c)
  if (!user) return null
  return user
}
