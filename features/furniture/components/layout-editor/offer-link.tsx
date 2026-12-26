"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

import { selectIsDirty, useLayoutEditor } from "../../editor/layout-store";
import { flushLayout } from "../../editor/use-layout-persistence";
import { validateLayout } from "../../layout/collision";

/** Opens the offer only after the last edit is saved; otherwise stays in the editor and shows why. */
export function OfferLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const open = async (e: MouseEvent) => {
    // A new tab leaves the editor open, so its autosave still runs.
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (!saving && !selectIsDirty(useLayoutEditor.getState())) return;
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const saved = await flushLayout();
    if (!mounted.current) return;
    setSaving(false);
    if (saved) return router.push(href);
    const { doc, room, save, setNotice } = useLayoutEditor.getState();
    if (save.status === "saving") return setNotice("Ruajtja po zgjat. Provoni përsëri pas pak.");
    const issue = doc && room ? validateLayout(room, doc)[0] : undefined;
    setNotice(`Oferta nuk u hap, sepse ndryshimi i fundit nuk u ruajt. ${issue?.message ?? save.message ?? "Provoni përsëri."}`);
  };

  return (
    <Link href={href} className={className} aria-busy={saving} onClick={(e) => void open(e)}>
      {saving ? "Po ruhet…" : children}
    </Link>
  );
}
