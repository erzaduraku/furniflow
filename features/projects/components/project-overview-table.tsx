import Link from "next/link";

import { formatDateSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { currentStepLabel } from "../journey";
import { JOURNEY_LABELS, PROJECT_LIST_LABELS } from "../labels";
import type { ProjectOverview } from "../queries/overview-queries";
import { typeLabel } from "../status";
import { JourneyBar } from "./journey-bar";

export const NEXT_STEP_TONE = {
  attention: "text-attention-foreground",
  success: "text-success",
  muted: "text-muted-foreground",
} as const;

/** Project list: the whole row opens the project (stretched link on the name). Scrolls sideways on small screens. */
export function ProjectOverviewTable({ projects, filtered }: { projects: ProjectOverview[]; filtered: boolean }) {
  if (projects.length === 0) {
    return (
      <div className="rounded-[14px] border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
        {filtered ? PROJECT_LIST_LABELS.emptyFiltered : PROJECT_LIST_LABELS.empty}
      </div>
    );
  }
  const columns = PROJECT_LIST_LABELS.columns;
  return (
    <div className="overflow-x-auto rounded-[14px] border bg-card">
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs font-medium text-muted-foreground">
            <th scope="col" className="px-4 py-3">{columns.project}</th>
            <th scope="col" className="px-4 py-3">{columns.customer}</th>
            <th scope="col" className="px-4 py-3">{columns.type}</th>
            <th scope="col" className="px-4 py-3">{columns.step}</th>
            <th scope="col" className="px-4 py-3">{columns.todo}</th>
            <th scope="col" className="px-4 py-3">{columns.installation}</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => (
            <tr key={project.id} className="relative border-b last:border-0 hover:bg-accent/60 focus-within:bg-accent/60">
              <td className="px-4 py-3">
                <Link
                  href={`/projects/${project.id}`}
                  className="font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
                >
                  {project.name}
                </Link>
                <span className="block text-xs text-muted-foreground">{project.code}</span>
              </td>
              <td className="px-4 py-3">
                {project.customer?.name ?? "—"}
                {project.customer?.city && <span className="block text-xs text-muted-foreground">{project.customer.city}</span>}
              </td>
              <td className="px-4 py-3">{typeLabel(project.projectType)}</td>
              <td className="px-4 py-3">
                <JourneyBar journey={project.journey} />
                <span className="mt-1 block text-xs text-muted-foreground">
                  {currentStepLabel(project.journey) ?? (project.journey.cancelled ? JOURNEY_LABELS.cancelled : JOURNEY_LABELS.done)}
                </span>
              </td>
              <td className={cn("px-4 py-3 font-medium", NEXT_STEP_TONE[project.nextStep.tone])}>{project.nextStep.text}</td>
              <td className="px-4 py-3 whitespace-nowrap">{project.installationAt ? formatDateSq(project.installationAt) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
