import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArchiveCustomerButton } from "@/features/customers/components/archive-customer-button";
import { CustomerProfile } from "@/features/customers/components/customer-profile";
import { fullName } from "@/features/customers/format";
import { CUSTOMER_LABELS as L } from "@/features/customers/labels";
import { hasPortalAccess } from "@/features/customers/queries/customer-overview-queries";
import { getCustomer } from "@/features/customers/queries/customer-queries";
import { listCustomerProjectOverviews } from "@/features/projects/queries/overview-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: L.title };

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const customer = await getCustomer(supabase, id);
  if (!customer) notFound();

  const isAdmin = user.roles.includes("admin");
  const projects = await listCustomerProjectOverviews(supabase, customer.id);
  const portalAccess = await hasPortalAccess(supabase, projects.map((project) => project.id));

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3">
      <Link href={`/customers?selected=${customer.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary">
        {L.backToList}
      </Link>
      <CustomerProfile
        customer={customer}
        projects={projects}
        portalAccess={portalAccess}
        isAdmin={isAdmin}
        actions={<ArchiveCustomerButton customerId={customer.id} name={fullName(customer)} />}
      />
    </div>
  );
}
