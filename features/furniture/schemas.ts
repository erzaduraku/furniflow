import { z } from "zod";

import { CABINET_TYPE_IDS } from "@/engines/cabinet";
import { requiredText, uuidSchema } from "@/lib/validation/common";

export const createFurnitureSchema = z.object({
  name: requiredText(120),
  type: z.enum(CABINET_TYPE_IDS, "Choose a cabinet type."),
});

/** The configuration itself is validated by the cabinet engine (Zod schema plus construction rules). */
export const saveFurnitureSchema = z.object({
  id: uuidSchema,
  projectId: uuidSchema,
  name: requiredText(120),
  config: z.unknown(),
  expectedUpdatedAt: z.string().min(1),
});
