import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { getPortalFilmCards } from "@/features/walkin/queries";
import { pickRoom } from "@/features/walkin/stops";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import type { Json } from "@/types/database";

import type { PortalAppointment } from "../appointments";
import { familyName, filmMaterials } from "../facts";
import type { PublishedRoom } from "../snapshot";
import { currentOffer, shownReview } from "../versions";
import { getDesign, listClientQuotations, listPortalAppointments, listReviews, signImages, type ClientQuotationSummary, type ReviewSummary } from "./portal-queries";

/*
 * Reads of the client's phone screens. They run with the client's own session: RLS decides what comes back. No
 * prices of parts, notes or people are ever selected.
 */

/** Long enough to open the page's pictures once. */
const SIGNED_SECONDS = 600;

export type OfferContact = { workshop: string | null; phone: string | null; family: string | null };
const NO_CONTACT: OfferContact = { workshop: null, phone: null, family: null };

/** Workshop and customer name as printed on an offer: the only place a client may read them. */
export async function getOfferContact(quotationId: string): Promise<OfferContact> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quotation_document_header", { p_quotation_id: quotationId });
  if (error) throw new Error("Failed to load the workshop", { cause: error });
  const header = data as { company?: { [key: string]: Json | undefined } | null; customer?: { name?: string | null; company_name?: string | null } | null } | null;
  const text = (value: Json | undefined) => (typeof value === "string" && value.trim() ? value.trim() : null);
  return { workshop: text(header?.company?.name), phone: text(header?.company?.phone), family: familyName(header?.customer ?? {}) };
}

export type PortalProject = {
  id: string;
  name: string;
  status: string;
  reviews: ReviewSummary[];
  /** The version the client sees, and the offer that goes with it. */
  review: ReviewSummary | null;
  offer: ClientQuotationSummary | null;
  contact: OfferContact;
};

/** One project shared with the signed-in client; once per request. */
export const loadPortalProject = cache(async (projectId: string): Promise<PortalProject> => {
  const user = await requireUser(["client"]);
  if (!uuidSchema.safeParse(projectId).success) notFound();
  const supabase = await createClient();
  const { data: project, error } = await supabase.from("projects").select("id, name, status").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (error) throw new Error("Failed to load the project", { cause: error });
  if (!project) notFound();
  const [reviews, quotations] = await Promise.all([listReviews(supabase, [projectId]), listClientQuotations(supabase, [projectId])]);
  const review = shownReview(reviews);
  const offer = currentOffer(quotations, review);
  const contact = offer ? await getOfferContact(offer.id) : NO_CONTACT;
  return { ...project, reviews, review, offer, contact: { ...contact, family: contact.family ?? familyName({ name: user.fullName }) } };
});

/** "Familja Krasniqi · versioni 2" */
export const whoseKitchen = (project: PortalProject, version: string | null) => [project.contact.family ?? project.name, version].filter(Boolean).join(" · ");

export const loadAppointments = (projectId: string): Promise<PortalAppointment[] | null> =>
  createClient()
    .then((supabase) => listPortalAppointments(supabase, projectId))
    .catch(() => null);

export type PortalListItem = {
  project: { id: string; name: string; status: string };
  review: ReviewSummary | null;
  /** The published kitchen of that version. */
  room: PublishedRoom | null;
  offer: ClientQuotationSummary | null;
  /** The offer's lines in words, without prices. */
  descriptions: string[];
  /** Fronts, worktop and handles as the film names them. */
  materials: string[];
  contact: OfferContact;
};

/** Every project shared with the signed-in client, newest first. */
export async function listPortalProjects(): Promise<PortalListItem[]> {
  await requireUser(["client"]);
  const supabase = await createClient();
  const { data: projects, error } = await supabase.from("projects").select("id, name, status").is("deleted_at", null).order("updated_at", { ascending: false });
  if (error) throw new Error("Failed to load projects", { cause: error });
  if (projects.length === 0) return [];
  const ids = projects.map((p) => p.id);
  const [reviews, quotations] = await Promise.all([listReviews(supabase, ids), listClientQuotations(supabase, ids)]);

  return Promise.all(
    projects.map(async (project): Promise<PortalListItem> => {
      const review = shownReview(reviews.filter((r) => r.projectId === project.id));
      const offer = currentOffer(quotations.filter((q) => q.projectId === project.id), review);
      const [design, contact, cards, items] = await Promise.all([
        review ? getDesign(supabase, review.id) : null,
        offer ? getOfferContact(offer.id) : NO_CONTACT,
        getPortalFilmCards(supabase, project.id),
        offer ? supabase.from("quotation_items").select("description").eq("quotation_id", offer.id).order("position") : null,
      ]);
      if (items?.error) throw new Error("Failed to load the offer", { cause: items.error });
      return { project, review, offer, contact, room: design ? pickRoom(design.rooms) : null, descriptions: (items?.data ?? []).map((i) => i.description), materials: filmMaterials(cards) };
    }),
  );
}

/** The newest picture the workshop shared with the client, while there is no film. */
export async function getHeroRender(projectId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_renders").select("path").eq("project_id", projectId).eq("client_visible", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Failed to load the picture", { cause: error });
  if (!data) return null;
  const signed = await supabase.storage.from("project-renders").createSignedUrl(data.path, SIGNED_SECONDS);
  return signed.data?.signedUrl ?? null;
}

export type PortalNote = {
  id: string;
  title: string;
  text: string;
  status: string;
  createdAt: string;
  response: string | null;
  reply: string | null;
  mine: boolean;
  imageUrl: string | null;
};

/** The client's change requests, newest first. */
export async function listPortalNotes(projectId: string): Promise<PortalNote[]> {
  const user = await requireUser(["client"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("change_requests")
    .select("id, title, description, status, created_at, response, client_reply, created_by, reference_image_path")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Failed to load the requests", { cause: error });
  const images = await signImages(supabase, data.map((r) => r.reference_image_path));
  return data.map((r) => ({
    id: r.id,
    title: r.title,
    text: r.description,
    status: r.status,
    createdAt: r.created_at,
    response: r.response,
    reply: r.client_reply,
    mine: r.created_by === user.id,
    imageUrl: r.reference_image_path ? (images.get(r.reference_image_path) ?? null) : null,
  }));
}
