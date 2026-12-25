import Link from "next/link";
import type { ReactNode } from "react";

import { Hint } from "@/components/layout/design";
import type { WorkshopSettings } from "@/features/quotations/queries/quotation-queries";
import { formatMoney } from "@/lib/money/decimal";
import { cn } from "@/lib/utils";

import { SETTINGS_LABELS as L } from "../labels";
import type { SpaceUsage, StaffUser } from "../queries";
import { formatBytes, FREE_PLAN_LIMITS, spaceMeter } from "../space";
import type { StandardRow } from "../standard";

export function SettingsCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-4 rounded-card border bg-card p-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {hint && <Hint>{hint}</Hint>}
      </div>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: readonly { key: string; label: string; value: string }[] }) {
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

export function StandardCard({ rows, settings }: { rows: StandardRow[]; settings: WorkshopSettings }) {
  const money = (value: string | null) => (value === null ? L.notSet : formatMoney(value, settings.currency));
  const rates = [
    { key: "margin", label: L.margin, value: settings.defaultMarginPct === null ? L.notSet : `${settings.defaultMarginPct} %` },
    { key: "labor", label: L.labor, value: money(settings.laborHourlyRate) },
    { key: "installation", label: L.installation, value: money(settings.installationPerCabinet) },
  ];
  return (
    <SettingsCard title={L.standardTitle} hint={L.standardHint}>
      <Rows rows={[...rows, ...rates]} />
      <Link href="/admin?tab=quotation" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        {L.editRates}
      </Link>
      <Hint>{L.noPriceHint}</Hint>
    </SettingsCard>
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
