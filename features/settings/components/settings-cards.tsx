import type { ReactNode } from "react";

import { Hint } from "@/components/layout/design";
import { cn } from "@/lib/utils";

import { SETTINGS_LABELS as L } from "../labels";
import type { SpaceUsage, StaffUser } from "../queries";
import { formatBytes, FREE_PLAN_LIMITS, spaceMeter } from "../space";
import type { StandardRow } from "../standard";

/** 46 px field of the settings cards. */
export const FIELD = "h-11.5 rounded-lg border-line-strong bg-card px-3 text-[15px] font-normal text-foreground md:text-[15px]";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-[13px] font-semibold text-ink-2">
      {label}
      {children}
    </label>
  );
}

export function SettingsCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-4 rounded-card border bg-card p-4.5">
      <div className="space-y-1">
        <h2 className="font-bold">{title}</h2>
        {hint && <Hint>{hint}</Hint>}
      </div>
      {children}
    </section>
  );
}

/** What every new project starts with (Punëtoria tab). */
export function StandardRows({ rows }: { rows: readonly StandardRow[] }) {
  return (
    <dl className="divide-y divide-line-soft text-sm">
      {rows.map((row) => (
        <div key={row.key} className="flex min-h-11 items-center justify-between gap-4 py-2">
          <dt className="font-semibold text-ink-2">{row.label}</dt>
          <dd className="text-right">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const { percent, warn } = spaceMeter(used, limit);
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap justify-between gap-x-3 text-sm">
        <span className="font-semibold text-ink-2">{label}</span>
        <span className={cn(warn && "text-attention-foreground")}>{L.usage(formatBytes(used), formatBytes(limit), percent)}</span>
      </p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(percent, 100)}
        className="h-1.5 overflow-hidden rounded-full bg-step-later"
      >
        <div className={cn("h-full", warn ? "bg-attention" : "bg-primary")} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      {warn && <p className="text-[13px] text-attention-foreground">{L.spaceWarning}</p>}
    </div>
  );
}

export function SpaceCard({ usage }: { usage: SpaceUsage | null }) {
  return (
    <SettingsCard title={L.spaceTitle} hint={L.spaceHint}>
      {usage ? (
        <>
          <Meter label={L.database} used={usage.databaseBytes} limit={FREE_PLAN_LIMITS.databaseBytes} />
          <Meter label={L.files} used={usage.storageBytes} limit={FREE_PLAN_LIMITS.storageBytes} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{L.spaceUnavailable}</p>
      )}
    </SettingsCard>
  );
}

/** Who made the 3D models that are not ours (the licence asks for it). */
export function ModelCredits() {
  const link = ({ label, url }: { label: string; url: string }) => (
    <a href={url} target="_blank" rel="noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">{label}</a>
  );
  return (
    <SettingsCard title={L.creditsTitle}>
      <Hint>
        {L.credits.before}
        {link(L.credits.source)}
        {L.credits.between}
        {link(L.credits.licence)}
        {L.credits.after}
      </Hint>
    </SettingsCard>
  );
}

export function StaffList({ users }: { users: StaffUser[] }) {
  if (users.length === 0) return <p className="text-sm text-muted-foreground">{L.noUsers}</p>;
  return (
    <ul className="divide-y divide-line-soft">
      {users.map((user) => (
        <li key={user.id} className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold">{user.name}</p>
            <p className="truncate text-[13px] text-muted-foreground">{user.email}</p>
          </div>
          <p className="text-sm text-ink-2">
            {user.roles.map((role) => L.roles[role] ?? role).join(" · ")}
            {!user.active && ` · ${L.inactive}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
