/** The version the client sees: the newest that was not withdrawn (`reviews`: newest first). */
export function shownReview<T extends { status: string }>(reviews: readonly T[]): T | null {
  return reviews.find((r) => r.status !== "superseded") ?? null;
}

/** The offer that goes with a version: the attached one while it counts, else the newest that is not replaced. */
export function currentOffer<Q extends { id: string; supersededAt: string | null }>(quotations: readonly Q[], review: { quotationId: string | null } | null): Q | null {
  const attached = quotations.find((q) => q.id === review?.quotationId) ?? null;
  return attached && !attached.supersededAt ? attached : (quotations.find((q) => !q.supersededAt) ?? attached);
}
