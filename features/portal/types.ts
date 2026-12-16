// Row shapes of the set-returning RPCs. The generated types mark their columns non-null; these keep the real nullability.
export type TimelineRow = { occurred_at: string; event_type: string; title: string; detail: string | null };

export type DesignStateRow = {
  current_hash: string;
  latest_review_id: string | null;
  latest_review_number: number | null;
  latest_status: string | null;
  latest_hash: string | null;
  design_changed: boolean;
  approval_current: boolean;
};
