import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ChangeActions } from "@/features/changes/components/change-actions";
import { CHANGE_LABELS as L } from "@/features/changes/labels";
import { loadDesignChange } from "@/features/changes/queries";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { moneySq } from "@/features/quotations/labels";
import { offerHrefForProject } from "@/features/quotations/offer-href";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { formatDateSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: L.pageTitle };

const CARD = "rounded-xl border bg-card";
const money = (v: string | null) => moneySq(v, "EUR");
const signed = (v: string | null) => (v === null ? "—" : Number(v) > 0 ? `+ ${money(v)}` : money(v));

export default async function DesignChangePage({ params }: PageProps<"/projects/[id]/ndryshimi">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();
  const permissions = await getProjectPermissions(supabase, user, project.id);
  const [view, offerHref] = await Promise.all([
    loadDesignChange(supabase, project, permissions.isAdmin),
    permissions.isAdmin ? offerHrefForProject(supabase, project.id) : null,
  ]);

  const back = (
    <Link href={`/projects/${project.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
      ← {project.name} · {project.customer.name}
    </Link>
  );

  if (view.state !== "changed") {
    return (
      <div className="space-y-[22px]">
        <div>
          {back}
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{L.pageTitle}</h1>
        </div>
        <p className={`${CARD} p-5 text-[15px] text-muted-foreground`}>{view.state === "none" ? L.none : view.state === "never_approved" ? L.neverApproved : L.notApplied}</p>
      </div>
    );
  }

  const { diff } = view;
  const prices = !view.manual && diff.totalBefore !== null;
  const rows = diff.changes.map((c) => `${c.part}: ${c.after}`);
  // No prices in the message: the whole project team can read it. The client gets them from the attached quotation.
  const message = L.clientMessage(rows).slice(0, 2000);
  // A changed price is signed together with a new quotation; only admins see either.
  const priceChanged = diff.delta !== null && Number(diff.delta) !== 0;
  // With typed prices every change needs the admin's new total.
  const blocked = permissions.isAdmin ? (view.manual || priceChanged) && !view.newQuotationId : view.quoted;
  // The editor shows the current design; a room-by-room comparison view does not exist.
  const editor = `/projects/${project.id}/furniture`;

  return (
    <div className="space-y-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {back}
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{L.title(view.approvedNumber, view.nextNumber)}</h1>
          <p className="text-[15px] text-muted-foreground">{L.subtitle(view.approvedNumber, formatDateSq(view.approvedAt.slice(0, 10)))}</p>
        </div>
        <span className="rounded-sm bg-attention-soft px-3 py-1.5 text-[13px] font-semibold text-attention-foreground">{L.stopped}</span>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <section aria-labelledby="changes" className={`${CARD} min-w-0 flex-[2_1_560px] p-5`}>
          <h2 id="changes" className="mb-2 text-base font-semibold">
            {L.what}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">{L.part}</th>
                  <th className="pr-3 font-medium">{L.was(view.approvedNumber)}</th>
                  <th className="pr-3 font-medium">{L.becomes(view.nextNumber)}</th>
                  {!view.manual && <th className="text-right font-medium">{L.difference}</th>}
                </tr>
              </thead>
              <tbody>
                {diff.changes.map((change, i) => (
                  <tr key={i} className="border-t border-line-soft align-top">
                    <td className="py-3 pr-3 font-semibold">{change.part}</td>
                    <td className={`py-3 pr-3 text-muted-foreground ${change.before !== change.after && change.before !== "—" ? "line-through" : ""}`}>{change.before}</td>
                    <td className="py-3 pr-3">{change.after}</td>
                    {!view.manual && <td className={`py-3 text-right tabular-nums ${change.delta && Number(change.delta) !== 0 ? "text-primary" : "text-muted-foreground"}`}>{signed(change.delta)}</td>}
                  </tr>
                ))}
              </tbody>
              {prices && (
                <tfoot>
                  <tr className="border-t text-base font-bold tabular-nums">
                    <td className="py-3 pr-3">{L.total}</td>
                    <td className="pr-3">{money(view.totalBefore)}</td>
                    <td className="pr-3">{money(view.totalAfter)}</td>
                    <td className="text-right text-primary">{signed(diff.delta)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {view.manual && permissions.isAdmin && (
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 border-t pt-3 text-base font-bold tabular-nums">
              <div className="flex gap-2">
                <dt>{L.approvedTotal}</dt>
                <dd>{money(view.totalBefore)}</dd>
              </div>
              <div className="flex gap-2">
                <dt>{L.newTotal}</dt>
                <dd className="text-primary">{view.totalAfter === null ? L.newTotalMissing : money(view.totalAfter)}</dd>
              </div>
            </dl>
          )}
          {view.incomplete && <p className="mt-2 text-[13px] text-attention-foreground">{L.missingPrices}</p>}
          {!view.manual && !permissions.isAdmin && <p className="mt-2 text-[13px] text-muted-foreground">{L.adminOnly}</p>}
          {view.request && (
            <div className="mt-3 border-t border-line-soft pt-3 text-sm">
              <p className="font-semibold">
                {L.reason}: {view.request.title}
              </p>
              <p className="whitespace-pre-line text-muted-foreground">{view.request.description}</p>
            </div>
          )}
        </section>

        <aside className="flex flex-[1_1_320px] flex-col gap-4 lg:max-w-[420px]">
          <section className={`${CARD} space-y-3 p-4`}>
            {view.renderUrl ? (
              <Image src={view.renderUrl} alt={L.image(view.nextNumber)} width={640} height={400} unoptimized className="aspect-[16/10] w-full rounded-lg object-cover" />
            ) : (
              <div className="flex aspect-[16/10] items-center justify-center rounded-lg bg-secondary text-sm text-muted-foreground">{L.noImage}</div>
            )}
            <Link href={editor} className="inline-flex h-[46px] w-full items-center justify-center rounded-lg border border-input bg-card text-[15px] font-medium hover:bg-muted">
              {L.compare(view.approvedNumber, view.nextNumber)}
            </Link>
          </section>
          <section aria-labelledby="send" className={`${CARD} space-y-3 p-5`}>
            <h2 id="send" className="text-base font-semibold">
              {L.sendTitle}
            </h2>
            <p className="text-[13px] text-muted-foreground">{view.awaiting ? L.waiting(view.nextNumber) : L.sendHint}</p>
            {offerHref && blocked && (
              <p className="text-[13px] text-attention-foreground">
                {view.manual ? L.askTotal : L.newQuotation}{" "}
                <Link href={offerHref} className="underline">
                  {L.openQuotation}
                </Link>
              </p>
            )}
            {!permissions.isAdmin && blocked && <p className="text-[13px] text-attention-foreground">{L.adminSends}</p>}
            {permissions.canEdit && !project.deleted_at && (
              <ChangeActions projectId={project.id} approvedNumber={view.approvedNumber} awaiting={view.awaiting} blocked={blocked} message={message} quotationId={view.newQuotationId} />
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
