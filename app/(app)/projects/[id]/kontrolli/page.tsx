import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PaymentsCard } from "@/features/production/components/payments-card";
import { PreproductionChecklist, type ChecklistRow } from "@/features/production/components/preproduction-checklist";
import { SendToWorkshop } from "@/features/production/components/send-to-workshop";
import { checkTitle, PREPRODUCTION_LABELS as L } from "@/features/production/labels";
import { canStartProduction, CHECK_ITEMS, MANUAL_CHECK_ITEMS, paymentPlan } from "@/features/production/preproduction";
import { loadPreproduction } from "@/features/production/queries/preproduction-queries";
import { listProjectOrders } from "@/features/production/queries/production-queries";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { moneySq } from "@/features/quotations/labels";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { formatDateSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: L.pageTitle };

export default async function PreproductionPage({ params }: PageProps<"/projects/[id]/kontrolli">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();
  const [permissions, data, orders] = await Promise.all([getProjectPermissions(supabase, user, project.id), loadPreproduction(supabase, project.id), listProjectOrders(supabase, project.id)]);

  const { approval } = data;
  const plan = paymentPlan(data.total, data.payments);
  const depositPaid = data.depositPaidOn !== null;
  const start = canStartProduction(data.checks, [{ kind: "deposit", paidDate: data.depositPaidOn }], approval);
  const deposit = plan.rows[0];
  const order = orders.find((o) => o.status === "design_approved") ?? orders.find((o) => o.status !== "cancelled") ?? null;
  const { data: orderStamp } = order ? await supabase.from("production_orders").select("updated_at").eq("id", order.id).maybeSingle() : { data: null };
  const override = data.checks.find((c) => c.item === "override");
  const canEdit = permissions.canEdit && !project.deleted_at && data.available;

  const approvalRow: ChecklistRow =
    approval.state === "approved"
      ? { key: "approval", done: true, warning: false, title: L.signed(approval.approvedNumber!), sub: L.signedBy(formatDateSq(approval.decidedAt!.slice(0, 10)), approval.byClient) }
      : approval.state === "pending"
        ? { key: "approval", done: false, warning: true, title: approval.latestNumber === approval.approvedNumber ? L.changed(approval.approvedNumber!) : L.waiting(approval.latestNumber!), sub: L.waitingHint, link: { href: `/projects/${project.id}/ndryshimi`, label: L.seeChange } }
        : { key: "approval", done: false, warning: false, title: L.notSigned, sub: L.notSignedHint, link: { href: `/projects/${project.id}/client`, label: L.openClient } };

  const rows: ChecklistRow[] = [
    approvalRow,
    {
      key: "deposit",
      done: depositPaid,
      warning: false,
      title: depositPaid ? L.depositPaid : L.depositOpen,
      sub: permissions.isAdmin ? L.depositLine(moneySq(deposit.amount, "EUR"), deposit.percent) : L.depositAdmin,
    },
    ...MANUAL_CHECK_ITEMS.map((item): ChecklistRow => {
      const check = data.checks.find((c) => c.item === item);
      const done = !!check?.doneAt;
      const asked = !done && check?.requestedAt ? L.asked(formatDateSq(check.requestedAt.slice(0, 10))) : null;
      const sub = done ? [check.doneBy, formatDateSq(check.doneAt!.slice(0, 10)), L.manual[item].hint].filter(Boolean).join(" · ") : (asked ?? L.manual[item].hint);
      return { key: item, done, warning: !!asked, title: checkTitle(item, done), sub, manual: { item, canRequest: true } };
    }),
  ];

  return (
    <div className="space-y-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href={`/projects/${project.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            ← {project.name} · {project.customer.name}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{L.pageTitle}</h1>
          <p className="text-[15px] text-muted-foreground">{L.hint(CHECK_ITEMS.length)}</p>
        </div>
        <span className="rounded-sm bg-secondary px-3 py-1.5 text-[13px] font-semibold text-secondary-foreground">{L.ready(start.done, CHECK_ITEMS.length)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div role="progressbar" aria-label={L.ready(start.done, CHECK_ITEMS.length)} aria-valuemin={0} aria-valuemax={CHECK_ITEMS.length} aria-valuenow={start.done} className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-step-later">
          <div className="h-full bg-primary" style={{ width: `${(start.done / CHECK_ITEMS.length) * 100}%` }} />
        </div>
        {start.missing.length > 0 && <span className="text-sm font-semibold text-attention-foreground">{L.left(start.missing.length)}</span>}
      </div>

      {!data.available && <p className="rounded-xl bg-attention-soft p-4 text-sm text-attention-foreground">{L.notApplied}</p>}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <section className="min-w-0 flex-[2_1_560px] rounded-xl border bg-card px-5 py-1.5">
          <PreproductionChecklist projectId={project.id} rows={rows} canEdit={canEdit} />
        </section>
        <aside className="flex flex-[1_1_320px] flex-col gap-4 lg:max-w-[420px]">
          {permissions.isAdmin && <PaymentsCard projectId={project.id} plan={plan} version={approval.approvedNumber} canEdit={canEdit} stored={data.payments} />}
          <SendToWorkshop
            projectId={project.id}
            order={order && orderStamp ? { id: order.id, status: order.status, updatedAt: orderStamp.updated_at } : null}
            canStart={data.available && start.ok}
            canOverride={canEdit && permissions.isAdmin && !start.pendingChange}
            overrideNote={start.overridden && override?.note ? L.overridden(override.doneBy ?? "Admin", override.note) : null}
          />
        </aside>
      </div>
    </div>
  );
}
