import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { designButton } from "@/components/layout/design";
import { KitchenFrontSvg } from "@/features/portal/components/kitchen-front-svg";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { getDesign } from "@/features/portal/queries/portal-queries";
import { getHeroRender, loadPortalProject, whoseKitchen } from "@/features/portal/queries/screen-queries";
import { WALK_FRAME, WALK_SHADE, WalkHeader } from "@/features/walkin/components/walk-header";
import { WalkinPlayer } from "@/features/walkin/components/walkin-player";
import { WALKIN_TEXT } from "@/features/walkin/labels";
import { getPortalWalkin } from "@/features/walkin/queries";
import { pickRoom } from "@/features/walkin/stops";
import { stopIndex } from "@/features/walkin/walk";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: WALKIN_TEXT.portalTitle };

export default async function WalkinPage({ params, searchParams }: PageProps<"/portal/projects/[id]/ec-brenda">) {
  const { id } = await params;
  const { ndalesa, pamja } = await searchParams;
  const project = await loadPortalProject(id);
  const supabase = await createClient();
  const walkin = await getPortalWalkin(supabase, project.id);
  const review = project.reviews.find((r) => r.id === walkin?.reviewId) ?? project.review;
  const hint = whoseKitchen(project, review && PORTAL.version(review.reviewNumber));

  if (walkin) return <WalkinPlayer walkin={walkin} projectId={project.id} hint={hint} start={stopIndex(ndalesa)} photos={pamja === "foto"} />;

  const [hero, design] = await Promise.all([getHeroRender(project.id), review ? getDesign(supabase, review.id) : null]);
  const room = design ? pickRoom(design.rooms) : null;
  const detailsHref = portalHref(project.id, "detajet");
  // Nothing to look at yet: the details say so, instead of an empty dark screen.
  if (!hero && !room) redirect(detailsHref);
  return (
    <div className="fixed inset-0 z-50 bg-foreground">
      <div className={WALK_FRAME}>
        {hero && (
          // Signed, short-lived storage URL: plain <img> (next/image would cache it beyond its validity).
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hero} alt={WALKIN_TEXT.title} className="absolute inset-0 size-full object-cover" />
        )}
        <div aria-hidden className={WALK_SHADE} />
        {!hero && room && (
          <KitchenFrontSvg room={room.doc} layout={room.layout} className="absolute inset-x-4 top-[42%] h-auto w-[calc(100%-2rem)] -translate-y-1/2 rounded-xl" />
        )}
        <WalkHeader hint={hint} detailsHref={detailsHref} />
        <section className="absolute inset-x-4 bottom-[max(1.375rem,env(safe-area-inset-bottom))] space-y-1.5 rounded-xl bg-card px-4 py-3.5">
          <h2 className="text-xl leading-tight font-semibold">{WALKIN_TEXT.preparing}</h2>
          <p className="text-sm text-pretty text-ink-2">{WALKIN_TEXT.preparingHint}</p>
          <Link href={detailsHref} className={designButton("primary", "mt-2 h-13 w-full text-base")}>
            {WALKIN_TEXT.details}
          </Link>
        </section>
      </div>
    </div>
  );
}
