import Link from "next/link";

import { formatShortDaySq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { JOURNEY_LABELS, JOURNEY_STEP_LABELS, PROJECT_LIST_LABELS } from "../labels";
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
      <div className="rounded-card border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
        {filtered ? PROJECT_LIST_LABELS.emptyFiltered : PROJECT_LIST_LABELS.empty}
      </div>
    );
  }
  const columns = PROJECT_LIST_LABELS.columns;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-card border bg-card">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs font-semibold text-muted-foreground uppercase">
              <th scope="col" className="px-4.5 py-3">{columns.project}</th>
              <th scope="col" className="px-4.5 py-3">{columns.customer}</th>
              <th scope="col" className="px-4.5 py-3">{columns.type}</th>
              <th scope="col" className="px-4.5 py-3">{columns.step}</th>
              <th scope="col" className="px-4.5 py-3">{columns.todo}</th>
              <th scope="col" className="px-4.5 py-3">{columns.installation}</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((project) => (
              <tr key={project.id} className="relative h-12 border-b border-line-soft last:border-0 hover:bg-accent/60 focus-within:bg-accent/60">
                <td className="px-4.5 py-3">
                  <Link
                    href={`/projects/${project.id}`}
                    title={project.code}
                    className="font-semibold outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
                  >
                    {project.name}
                  </Link>
                </td>
                <td className="px-4.5 py-3">
                  {project.customer?.name ?? "—"}
                </td>
                <td className="px-4.5 py-3 text-muted-foreground">{typeLabel(project.projectType)}</td>
                <td className="px-4.5 py-3">
                  <JourneyBar journey={project.journey} />
                  {project.journey.cancelled && <span className="mt-1 block text-xs text-muted-foreground">{JOURNEY_LABELS.cancelled}</span>}
                </td>
                <td className={cn("px-4.5 py-3", NEXT_STEP_TONE[project.nextStep.tone])}>{project.nextStep.text}</td>
                <td className="px-4.5 py-3 whitespace-nowrap text-muted-foreground">{project.installationAt ? formatShortDaySq(project.installationAt) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-muted-foreground">{PROJECT_LIST_LABELS.legend(JOURNEY_STEP_LABELS)}</p>
    </div>
  );
}
