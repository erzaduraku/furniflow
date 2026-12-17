// User-facing strings of the client portal.

export const PORTAL_APPOINTMENT_LABELS = {
  title: "Takimet",
  empty: "Ende nuk ka takime të caktuara. Punëtoria do t'ju njoftojë.",
  upcoming: "Në vijim",
  past: "Të kaluara",
  kinds: { measurement: "Matja", meeting: "Takim", installation: "Montimi" } as Record<string, string>,
  done: "U krye",
  loadError: "Takimet nuk u ngarkuan. Rifreskoni faqen.",
} as const;
