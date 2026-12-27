import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { PROJECT_PAGE_SIZE, projectListHref, type ProjectSearchParams } from "../schemas/project-search";

type Props = { params: ProjectSearchParams; total: number; pageCount: number };

export function ProjectPagination({ params, total, pageCount }: Props) {
  if (total === 0) return null;
  const { page } = params;
  const first = (page - 1) * PROJECT_PAGE_SIZE + 1;
  const last = Math.min(page * PROJECT_PAGE_SIZE, total);

  const pageLink = (target: number, label: string, icon: React.ReactNode, disabled: boolean) =>
    disabled ? (
      <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")} aria-disabled>
        {icon}
        {label}
      </span>
    ) : (
      <Link href={projectListHref({ ...params, page: target })} className={buttonVariants({ variant: "outline", size: "sm" })}>
        {icon}
        {label}
      </Link>
    );

  return (
    <nav className="flex items-center justify-between gap-2 text-sm" aria-label="Faqet">
      <p className="text-muted-foreground">
        {first}–{last} nga {total}
      </p>
      <div className="flex items-center gap-2">
        {pageLink(page - 1, "E mëparshme", <ChevronLeft aria-hidden />, page <= 1)}
        <span className="text-muted-foreground">
          Faqja {page} nga {pageCount}
        </span>
        {pageLink(page + 1, "Tjetra", <ChevronRight aria-hidden />, page >= pageCount)}
      </div>
    </nav>
  );
}
