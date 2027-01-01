/** Used only by automatic pricing: shown, checked and saved only while it is on. */
export const AUTO_PRICING_FIELDS = {
  defaultMarginPct: true,
  laborHourlyRate: true,
  laborMinutesPerPart: true,
  laborMinutesPerCabinet: true,
  installationPerCabinet: true,
  installationPerCountertop: true,
  transportCost: true,
} as const;
