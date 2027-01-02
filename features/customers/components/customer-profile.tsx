import Link from "next/link";

import { Chip, designButton } from "@/components/layout/design";
import { JourneyBar } from "@/features/projects/components/journey-bar";
import type { ProjectOverview } from "@/features/projects/queries/overview-queries";
import { shownStatus, statusLabel } from "@/features/projects/status";
import { cn } from "@/lib/utils";

import { fullName } from "../format";
import { CUSTOMER_LABELS as L } from "../labels";
import type { CustomerDetails } from "../types";

const FINISHED = new Set(["installed", "completed"]);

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
    <article aria-label={name} className="space-y-5 rounded-card border bg-card p-5 sm:p-6">
      <header className="space-y-3">
        <div>
          <h2 className="text-[22px] leading-tight font-bold">{name}</h2>
          <address className="mt-1 flex flex-wrap items-center text-sm text-muted-foreground not-italic [&>*+*]:before:mx-1.5 [&>*+*]:before:content-['·']">
            {customer.phone && <span><a href={`tel:${customer.phone}`} aria-label={`${L.phone}: ${customer.phone}`} className="hover:underline">{customer.phone}</a></span>}
            {customer.email && <span className="break-all"><a href={`mailto:${customer.email}`} aria-label={`${L.email}: ${customer.email}`} className="hover:underline">{customer.email}</a></span>}
            {address && <span>{address}</span>}
          </address>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Link href={`/customers/${customer.id}/edit`} className={designButton("secondary")}>{L.edit}</Link>
            <Link href={`/projects/new?customer=${customer.id}`} className={designButton()}>{L.newProjectForCustomer}</Link>
            {actions}
          </div>
        )}
      </header>

      <section aria-labelledby="customer-projects">
        <h3 id="customer-projects" className="mb-2 font-bold">{L.projectsTitle}</h3>
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">{L.noProjects}</p>
        ) : (
          <ul className="space-y-2.5">
            {projects.map((project) => (
              <li key={project.id}>
                <Link
                  href={`/projects/${project.id}`}
                  className="grid min-h-12 items-center gap-x-4 gap-y-2 rounded-lg border px-4 py-3 hover:border-primary sm:grid-cols-[1fr_140px_1fr]"
                >
                  <span className="font-semibold">{project.name}</span>
                  <JourneyBar journey={project.journey} />
                  <span className={cn("text-sm sm:text-right", FINISHED.has(project.status) ? "text-success" : "text-attention-foreground")}>{statusLabel(shownStatus(project.status, project.productionOrderId !== null, project.journey.current))}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="customer-notes">
        <h3 id="customer-notes" className="mb-2 font-bold">{L.notesTitle}</h3>
        <p className="rounded-lg bg-background px-3 py-2.5 text-sm whitespace-pre-wrap text-ink-2">{customer.internal_notes || L.noNotes}</p>
      </section>

      <footer className="flex flex-wrap items-center gap-2.5">
        <Chip tone={portalAccess ? "success" : "neutral"}>{portalAccess ? L.portalAccess : L.noPortalAccess}</Chip>
        {sharedProject && (
          <Link href={`/projects/${sharedProject.id}/client`} className="min-h-11 content-center text-sm text-primary underline underline-offset-2">
            {L.clientView}
          </Link>
        )}
      </footer>
    </article>
  );
}
