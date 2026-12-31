import { useEffect, useState, type RefObject } from "react";

type Point = { x: number; y: number };

/**
 * Turns points of the screen into points of the drawing (viewBox units, here millimetres), by the scale it has now. A
 * drag keeps the scale of its start: the drawing of an island gets another size while it changes.
 */
export function svgSpace(svg: SVGSVGElement | null): (x: number, y: number) => Point {
  const inverse = svg?.getScreenCTM()?.inverse();
  return (x, y) => {
    if (!inverse) return { x: 0, y: 0 };
    const p = new DOMPoint(x, y).matrixTransform(inverse);
    return { x: p.x, y: p.y };
  };
}

export const svgPoint = (svg: SVGSVGElement | null, x: number, y: number) => svgSpace(svg)(x, y);

/** Millimetres per screen pixel, so handles stay 44 px wide however large the wall is. */
export function useMmPerPx(ref: RefObject<SVGSVGElement | null>): number {
  const [scale, setScale] = useState(6);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const observer = new ResizeObserver(() => {
      const a = svg.getScreenCTM()?.a;
      if (a) setScale(1 / a);
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [ref]);
  return scale;
}
