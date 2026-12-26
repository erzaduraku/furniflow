import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { WalkinPlayer } from "@/features/walkin/components/walkin-player";
import { WALKIN_TEXT } from "@/features/walkin/labels";
import { getPortalWalkin } from "@/features/walkin/queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: WALKIN_TEXT.portalTitle };

export default async function WalkinPage({ params }: PageProps<"/portal/projects/[id]/ec-brenda">) {
  await requireUser(["client"]);
  const { id } = await params;
  const supabase = await createClient();
  const walkin = await getPortalWalkin(supabase, id);
  const backHref = `/portal/projects/${id}`;

  if (!walkin) {
    return (
      <div className="space-y-4 py-10 text-center">
        <p className="text-sm text-muted-foreground">{WALKIN_TEXT.missing}</p>
        <Link href={backHref} className={buttonVariants({ variant: "outline", className: "h-11" })}>
          {WALKIN_TEXT.back}
        </Link>
      </div>
    );
  }

  return <WalkinPlayer walkin={walkin} backHref={backHref} approveHref={`${backHref}#decision`} />;
}
