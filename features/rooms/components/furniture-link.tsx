"use client";

import type { ComponentProps, MouseEvent } from "react";

import { settle } from "@/features/furniture/editor/use-layout-persistence";
import { isWizardPath, WizardLink } from "@/features/kitchen/components/wizard-link";

import { saveRoomNow } from "../hooks/use-room-persistence";
import { selectIsDirty, useRoomEditor } from "../store/editor-store";

const isDirty = () => selectIsDirty(useRoomEditor.getState());

/** "Mobiliet". The kitchen steps open with a full page load, so the last edits of the room are saved first. */
export function FurnitureLink({ href, onClick, ...props }: ComponentProps<typeof WizardLink>) {
  const open = async (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !isWizardPath(href) || !isDirty()) return;
    e.preventDefault();
    const saved = await settle(isDirty, () => useRoomEditor.getState().save.status, saveRoomNow);
    const { doc, save, notice, setNotice } = useRoomEditor.getState();
    // The type may be one of the edits: only a kitchen has the steps.
    if (saved) return window.location.assign(doc && doc.roomType !== "kitchen" ? `/projects/${doc.projectId}/rooms/${doc.id}/furniture` : href);
    setNotice(notice ?? save.message ?? "Dhoma nuk u ruajt. Provo përsëri.");
  };
  return <WizardLink href={href} onClick={(e) => void open(e)} {...props} />;
}
