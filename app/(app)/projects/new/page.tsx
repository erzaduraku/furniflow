import type { Metadata } from "next";
import Link from "next/link";

import type { CustomerHit } from "@/features/projects/actions/start-project-actions";
import { StartProjectForm } from "@/features/projects/components/start-project-form";
import { NEW_PROJECT_LABELS } from "@/features/projects/labels";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: NEW_PROJECT_LABELS.title };

/** "Projekt i ri" (admins). `?customer=<id>` preselects an active customer. */
export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  await requireUser(["admin"]);
  const { customer: customerParam } = await searchParams;
  let initialCustomer: CustomerHit | null = null;
  if (typeof customerParam === "string" && uuidSchema.safeParse(customerParam).success) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("customers")
      .select("id, name, city, projects(count)")
      .eq("id", customerParam)
      .is("deleted_at", null)
      .maybeSingle();
    if (data) initialCustomer = { id: data.id, name: data.name, city: data.city, projectCount: data.projects[0]?.count ?? 0 };
  }

  return (
    <div className="mx-auto w-full max-w-[820px] space-y-6">
      <section className="space-y-1">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          {NEW_PROJECT_LABELS.back}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{NEW_PROJECT_LABELS.title}</h1>
        <p className="text-sm text-muted-foreground">{NEW_PROJECT_LABELS.subtitle}</p>
      </section>
      <StartProjectForm initialCustomer={initialCustomer} />
    </div>
  );
}
