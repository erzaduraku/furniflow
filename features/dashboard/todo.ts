// Builds the "Duhet bërë sot" action rows from already loaded data. Pure, tested.

import { DASHBOARD_LABELS as L } from "./labels";

export type TodoKind = "changed" | "approved" | "quotation" | "request" | "measurement" | "expiring";

export type TodoItem = { key: string; kind: TodoKind; sentence: string; action: string; href: string; sortAt: string };

export type TodoInput = {
  designChanged: { projectId: string; projectName: string; version: number; decidedAt: string }[];
  /** `needsOffer`: approved without a price, so the offer comes before the order. */
  approvedWithoutOrder: { projectId: string; projectName: string; decidedAt: string; needsOffer?: boolean }[];
  quotationsReady: { id: string; number: string; projectName: string; updatedAt: string }[];
  openRequests: { id: string; projectId: string; projectName: string; title: string; createdAt: string }[];
  measurementsSoon: { id: string; projectId: string; projectName: string; startsAt: string; when: string }[];
  expiringQuotations: { id: string; number: string; projectName: string; validUntil: string; date: string }[];
};

const ORDER: Record<TodoKind, number> = { changed: 0, approved: 1, quotation: 2, request: 3, measurement: 4, expiring: 5 };

export function buildTodoItems(input: TodoInput): TodoItem[] {
  const items: TodoItem[] = [
    ...input.designChanged.map((row) => ({
      key: `changed-${row.projectId}`,
      kind: "changed" as const,
      sentence: L.sentences.changed(row.projectName, row.version),
      action: L.actions.changed,
      href: `/projects/${row.projectId}/ndryshimi`,
      sortAt: row.decidedAt,
    })),
    ...input.approvedWithoutOrder.map((row) => ({
      key: `approved-${row.projectId}`,
      kind: "approved" as const,
      sentence: L.sentences.approved(row.projectName),
      action: row.needsOffer ? L.actions.offer : L.actions.approved,
      href: `/projects/${row.projectId}`,
      sortAt: row.decidedAt,
    })),
    ...input.quotationsReady.map((row) => ({
      key: `quotation-${row.id}`,
      kind: "quotation" as const,
      sentence: L.sentences.quotation(row.number, row.projectName),
      action: L.actions.quotation,
      href: `/quotations/${row.id}`,
      sortAt: row.updatedAt,
    })),
    ...input.openRequests.map((row) => ({
      key: `request-${row.id}`,
      kind: "request" as const,
      sentence: L.sentences.request(row.projectName, row.title),
      action: L.actions.request,
      href: `/projects/${row.projectId}`,
      sortAt: row.createdAt,
    })),
    ...input.measurementsSoon.map((row) => ({
      key: `measurement-${row.id}`,
      kind: "measurement" as const,
      sentence: L.sentences.measurement(row.projectName, row.when),
      action: L.actions.measurement,
      href: `/projects/${row.projectId}`,
      sortAt: row.startsAt,
    })),
    ...input.expiringQuotations.map((row) => ({
      key: `expiring-${row.id}`,
      kind: "expiring" as const,
      sentence: L.sentences.expiring(row.number, row.projectName, row.date),
      action: L.actions.expiring,
      href: `/quotations/${row.id}`,
      sortAt: row.validUntil,
    })),
  ];
  // By kind first (what blocks the workshop most), then oldest first within a kind; measurements soonest first.
  return items.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.sortAt.localeCompare(b.sortAt));
}
