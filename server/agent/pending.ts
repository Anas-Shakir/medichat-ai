import { query } from "../db/client"
import type { PendingPayload } from "./types"

export async function expireStalePending(userId: string) {
  await query(
    `UPDATE pending_actions
     SET status = 'EXPIRED', resolved_at = now()
     WHERE user_id = $1 AND status = 'PENDING' AND expires_at < now()`,
    [userId]
  )
}

export async function getActivePending(userId: string) {
  await expireStalePending(userId)
  const res = await query<{
    id: string
    payload: PendingPayload
    expires_at: Date
  }>(
    `SELECT id, payload, expires_at FROM pending_actions
     WHERE user_id = $1 AND status = 'PENDING' AND expires_at >= now()
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  )
  return res.rows[0] ?? null
}

export async function createPending(userId: string, payload: PendingPayload) {
  await expireStalePending(userId)
  // Cancel any other active pending for this user (single active card)
  await query(
    `UPDATE pending_actions
     SET status = 'CANCELLED', resolved_at = now()
     WHERE user_id = $1 AND status = 'PENDING'`,
    [userId]
  )

  const res = await query<{ id: string; expires_at: Date }>(
    `INSERT INTO pending_actions (user_id, payload, status, expires_at)
     VALUES ($1, $2::jsonb, 'PENDING', now() + interval '10 minutes')
     RETURNING id, expires_at`,
    [userId, JSON.stringify(payload)]
  )
  return res.rows[0]
}

export async function markPending(
  id: string,
  userId: string,
  status: "DONE" | "CANCELLED"
) {
  const res = await query(
    `UPDATE pending_actions
     SET status = $3, resolved_at = now()
     WHERE id = $1 AND user_id = $2 AND status = 'PENDING' AND expires_at >= now()
     RETURNING id, payload`,
    [id, userId, status]
  )
  return res.rows[0] as
    | { id: string; payload: PendingPayload }
    | undefined
}

export async function getPendingById(id: string, userId: string) {
  await expireStalePending(userId)
  const res = await query<{
    id: string
    payload: PendingPayload
    status: string
    expires_at: Date
  }>(
    `SELECT id, payload, status, expires_at FROM pending_actions
     WHERE id = $1 AND user_id = $2`,
    [id, userId]
  )
  return res.rows[0] ?? null
}
