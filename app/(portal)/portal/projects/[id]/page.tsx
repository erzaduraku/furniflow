import { redirect } from "next/navigation";

import { portalHref } from "@/features/portal/links";

/** The project's own link (invitations, notifications) opens the walk-in. */
export default async function PortalProjectPage({ params }: PageProps<"/portal/projects/[id]">) {
  redirect(portalHref((await params).id, "ec-brenda"));
}
