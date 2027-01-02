"use client";

import { useRef, useState, type PointerEvent } from "react";

import { boxPoint, SIGNATURE_BOX, signaturePath, type Point } from "../../approval";
import { PORTAL } from "../../labels";

const L = PORTAL.approve;

/** Draw with a finger or the mouse. The strokes live in the parent, so it decides when they count. */
export function SignaturePad({ strokes, onChange }: { strokes: Point[][]; onChange: (update: (old: Point[][]) => Point[][]) => void }) {
  const [drawing, setDrawing] = useState(false);
  const last = useRef<Point | null>(null);

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return boxPoint({ x: e.clientX - box.left, y: e.clientY - box.top }, box);
  };
  const start = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = point(e);
    last.current = at;
    setDrawing(true);
    onChange((old) => [...old, [at]]);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!drawing) return;
    const at = point(e);
    // Points closer than two units add length to the path and nothing to the line.
    if (last.current && Math.hypot(at.x - last.current.x, at.y - last.current.y) < 2) return;
    last.current = at;
    onChange((old) => [...old.slice(0, -1), [...(old.at(-1) ?? []), at]]);
  };

  return (
    <div className="space-y-1">
      <p id="signature-label" className="text-[13px] font-semibold">
        {L.signature}
      </p>
      <svg
        role="img"
        aria-labelledby="signature-label"
        viewBox={`0 0 ${SIGNATURE_BOX.width} ${SIGNATURE_BOX.height}`}
        preserveAspectRatio="none"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={() => setDrawing(false)}
        onPointerCancel={() => setDrawing(false)}
        className="block h-24 w-full touch-none rounded-lg border-2 border-dashed border-line-strong bg-card"
      >
        <path d={signaturePath(strokes)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex justify-end">
        <button type="button" onClick={() => onChange(() => [])} className="min-h-11 px-2 text-[13px] font-semibold text-primary">
          {L.clear}
        </button>
      </div>
    </div>
  );
}
