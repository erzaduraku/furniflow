export const SEND_CHANNELS = ["whatsapp", "viber", "sms", "copy"] as const;
export type SendChannel = (typeof SEND_CHANNELS)[number];

export const LINK_TTL_DAYS = 7;

/** A few minutes short of the database's 7 days, so a server clock that runs ahead is not refused. */
export const linkExpiry = (now: Date = new Date()) => new Date(now.getTime() + LINK_TTL_DAYS * 86_400_000 - 10 * 60_000).toISOString();

export const linkPath = (token: string) => `/k/${token}`;

/** Digits with the country code, as WhatsApp wants them. A local number ("044 …") is taken as Kosovo's. */
export function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  return digits.startsWith("0") ? `383${digits.slice(1)}` : digits;
}

/** Opens the sender's own app with the message written. FurniFlow sends nothing by itself. */
export function channelHref(channel: Exclude<SendChannel, "copy">, phone: string, message: string): string {
  const text = encodeURIComponent(message);
  if (channel === "whatsapp") return `https://wa.me/${phoneDigits(phone)}?text=${text}`;
  if (channel === "viber") return `viber://forward?text=${text}`;
  return `sms:${phone ? `+${phoneDigits(phone)}` : ""}?&body=${text}`;
}
