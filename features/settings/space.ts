// Space used against the Supabase Free plan limits. Pure: no React, no database.

const MB = 1024 * 1024;

export const FREE_PLAN_LIMITS = { databaseBytes: 500 * MB, storageBytes: 1024 * MB } as const;

/** Share of a limit from which the settings screen warns. */
export const SPACE_WARNING_RATIO = 0.8;

export type SpaceMeter = { percent: number; warn: boolean };

export function spaceMeter(usedBytes: number, limitBytes: number): SpaceMeter {
  const ratio = limitBytes > 0 ? Math.max(0, usedBytes) / limitBytes : 0;
  return { percent: Math.round(ratio * 100), warn: ratio >= SPACE_WARNING_RATIO };
}

const NUMBER = new Intl.NumberFormat("sq-AL", { maximumFractionDigits: 1 });

/** "320 MB", "1,2 GB". */
export function formatBytes(bytes: number): string {
  const value = Math.max(0, bytes);
  if (value >= 1024 * MB) return `${NUMBER.format(value / (1024 * MB))} GB`;
  if (value >= MB) return `${NUMBER.format(value / MB)} MB`;
  return `${NUMBER.format(value / 1024)} KB`;
}
