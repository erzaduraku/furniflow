import { createHash, randomBytes } from "node:crypto";

// Invitation tokens: 32 random bytes (base64url). Only the SHA-256 hex digest is stored; the database hashes the token
// the same way in `accept_project_invitation`.

export const INVITATION_TTL_DAYS = 7;
export const MAX_INVITATION_TTL_DAYS = 30;

export function generateInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export function invitationStatus(inv: { accepted_at: string | null; revoked_at: string | null; expires_at: string }, now: Date = new Date()): InvitationStatus {
  if (inv.revoked_at) return "revoked";
  if (inv.accepted_at) return "accepted";
  if (new Date(inv.expires_at).getTime() <= now.getTime()) return "expired";
  return "pending";
}

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  revoked: "Revoked",
  expired: "Expired",
};

export function invitationExpiry(days: number, now: Date = new Date()): string {
  const clamped = Math.min(Math.max(Math.round(days), 1), MAX_INVITATION_TTL_DAYS);
  return new Date(now.getTime() + clamped * 86_400_000).toISOString();
}

/** Same-origin invitation path; the token is URL-safe already. */
export const invitationPath = (token: string) => `/invite/${token}`;
