"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { decideDesign } from "../../actions/portal-actions";
import { isSigned, signaturePath, type Point } from "../../approval";
import { PORTAL } from "../../labels";
import { portalHref } from "../../links";
import { footerButton } from "./phone-ui";
import { SignaturePad } from "./signature-pad";

const L = PORTAL.approve;

/** The two checkboxes, the signature and "Mirato dhe dërgo". `hasOffer`: the price is approved too. */
export function ApproveForm({ projectId, reviewId, hasOffer }: { projectId: string; reviewId: string; hasOffer: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [seen, setSeen] = useState({ plan: false, materials: false });
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [error, setError] = useState<string>();
  const ready = seen.plan && seen.materials && isSigned(strokes);

  const approve = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await decideDesign({ reviewId, decision: "approved", signature: signaturePath(strokes) }, projectId).catch(() => null);
      if (!result?.ok) {
        setError(result?.error ?? L.failed);
        router.refresh();
        return;
      }
      router.push(portalHref(projectId, "porosia"));
    });
  };

  return (
    <div className="space-y-3">
      <div>
        {(["plan", "materials"] as const).map((key) => (
          <label key={key} className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" checked={seen[key]} onChange={(e) => setSeen((s) => ({ ...s, [key]: e.target.checked }))} className="size-5.5 accent-primary" />
            {L.seen[key]}
          </label>
        ))}
      </div>
      <SignaturePad strokes={strokes} onChange={setStrokes} />
      <p className="text-[13px] text-pretty text-muted-foreground">{hasOffer ? L.after : L.afterWithoutPrice}</p>
      {!ready && <p className="text-[13px] text-pretty text-muted-foreground">{L.missing}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button className={cn(footerButton(), "w-full")} disabled={pending || !ready} onClick={approve}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {L.submit}
      </Button>
    </div>
  );
}
