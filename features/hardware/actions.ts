"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { PRICE_CATEGORIES, PRICE_UNITS, inferAttrs } from "@/lib/hardware/price-item";
import { createClient } from "@/lib/supabase/server";

import { PRICE_LIST_LABELS } from "./labels";
import { isNotMigrated, untyped } from "./queries";

const importSchema = z.object({
  supplier: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(200),
  items: z
    .array(
      z.object({
        code: z.string().trim().min(1).max(100),
        name: z.string().trim().min(1).max(300),
        category: z.enum(PRICE_CATEGORIES),
        unit: z.enum(PRICE_UNITS),
        price: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/).nullable(),
      }),
    )
    .min(1)
    .max(5000),
});

export type ImportListResult = { ok: true } | { ok: false; error: string };

/** Stores the parsed list and makes it the active one. */
export async function importAndActivatePriceList(input: unknown): Promise<ImportListResult> {
  const errors = PRICE_LIST_LABELS.errors;
  const user = await getCurrentUser();
  if (!user?.isActive || !user.roles.includes("admin")) return { ok: false, error: errors.notAllowed };
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: errors.invalid };

  const db = untyped(await createClient());
  const failure = (code: string | undefined): ImportListResult => ({
    ok: false,
    error: code === "42501" ? errors.notAllowed : isNotMigrated(code) ? errors.notMigrated : errors.failed,
  });
  const items = parsed.data.items.map((i) => ({ ...i, attrs: inferAttrs(i.name, i.category) }));
  const imported = await db.rpc("import_price_list", { p_supplier: parsed.data.supplier, p_name: parsed.data.name, p_items: items });
  if (imported.error) return failure(imported.error.code);
  const activated = await db.rpc("activate_price_list", { p_list_id: imported.data });
  if (activated.error) return failure(activated.error.code);
  revalidatePath("/admin/pricing");
  return { ok: true };
}
