// User-facing strings shared by the room editor, its 3D view and the validation messages.

import type { OpeningSwing, OpeningType } from "./types";

export const OPENING_LABELS: Record<OpeningType, string> = { door: "Derë", window: "Dritare", passage: "Kalim", other: "Hapje" };

/** "një derë", for use inside sentences. */
export const anOpening = (type: OpeningType) => `një ${OPENING_LABELS[type].toLowerCase()}`;

export const SWING_LABELS: Record<OpeningSwing, string> = {
  left: "majtas",
  right: "djathtas",
  double: "me dy krahë",
  sliding: "rrëshqitëse",
  none: "pa krah",
};

export const noFreeSpace = (type: OpeningType) => `Nuk ka vend të lirë për ${anOpening(type)} në këtë mur.`;
