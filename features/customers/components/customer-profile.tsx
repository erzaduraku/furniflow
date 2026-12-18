import Link from "next/link";
import { Mail, MapPin, Pencil, Phone, Plus } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { JourneyBar } from "@/features/projects/components/journey-bar";
import { NEXT_STEP_TONE } from "@/features/projects/components/project-overview-table";
import type { ProjectOverview } from "@/features/projects/queries/overview-queries";
import { statusLabel } from "@/features/projects/status";
import { formatDateSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { fullName } from "../format";
import { CUSTOMER_LABELS as L } from "../labels";
import type { CustomerDetails } from "../types";

type Props = {
  customer: CustomerDetails;
  projects: ProjectOverview[];
  portalAccess: boolean;
  isAdmin: boolean;
  /** Extra admin actions (e.g. archive) rendered next to "Ndrysho". */
  actions?: React.ReactNode;
};

export function CustomerProfile({ customer, projects, portalAccess, isAdmin, actions }: Props) {
  const name = fullName(customer);
  const address = [customer.address_line1, customer.city].filter(Boolean).join(", ");
  const sharedProject = projects[0];
  return (
    <article aria-label={name} className="space-y-4">
      <section className="rounded-[14px] border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight">{name}</h2>
            <p className="text-xs text-muted-foreground">{L.customerSince(formatDateSq(customer.created_at))}</p>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              <Link href={`/customers/${customer.id}/edit`} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl bg-card")}>
                <Pencil aria-hidden />
                {L.edit}
              </Link>
              {actions}
            </div>
          )}
        </div>

        <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <div className="flex items-center gap-2">
            <dt><Phone className="size-4 text-muted-foreground" aria-label={L.phone} /></dt>
            <dd>{customer.phone ? <a href={`tel:${customer.phone}`} className="hover:underline">{customer.phone}</a> : "—"}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt><Mail className="size-4 text-muted-foreground" aria-label={L.email} /></dt>
            <dd className="break-all">{customer.email ? <a href={`mailto:${customer.email}`} className="hover:underline">{customer.email}</a> : "—"}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt><MapPin className="size-4 text-muted-foreground" aria-label={L.address} /></dt>
            <dd>{address || "—"}</dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium",
              portalAccess ? "bg-success-soft text-success" : "bg-muted text-muted-foreground",
            )}
          >
            {portalAccess ? L.portalAccess : L.noPortalAccess}
          </span>
          {sharedProject && (
            <Link href={`/projects/${sharedProject.id}/client`} className="min-h-11 content-center text-sm font-medium text-primary hover:underline">
              {L.clientView}
            </Link>
          )}
        </div>

        {isAdmin && (
          <Link href={`/projects/new?customer=${customer.id}`} className={cn(buttonVariants(), "mt-4 h-12 w-full rounded-xl text-base sm:w-auto sm:px-5")}>
            <Plus aria-hidden />
            {L.newProjectForCustomer}
          </Link>
        )}
      </section>

      <section aria-labelledby="customer-projects" className="rounded-[14px] border bg-card p-5 sm:p-6">
        <h3 id="customer-projects" className="mb-3 font-semibold">{L.projectsTitle}</h3>
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">{L.noProjects}</p>
        ) : (
          <ul className="divide-y">
            {projects.map((project) => (
              <li key={project.id}>
                <Link href={`/projects/${project.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-3 hover:bg-accent/50">
                  <span className="min-w-0">
                    <span className="block font-medium">{project.name}</span>
                    <span className="block text-xs text-muted-foreground">{project.code} · {statusLabel(project.status)}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <JourneyBar journey={project.journey} className="w-32" />
                    <span className={cn("text-xs font-medium", NEXT_STEP_TONE[project.nextStep.tone])}>{project.nextStep.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="customer-notes" className="rounded-[14px] border bg-card p-5 sm:p-6">
        <h3 id="customer-notes" className="mb-2 font-semibold">{L.notesTitle}</h3>
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">{customer.internal_notes || L.noNotes}</p>
      </section>
    </article>
  );
}
