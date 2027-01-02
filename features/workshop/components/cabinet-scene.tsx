"use client";

import { Edges, Html, OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, type ReactNode } from "react";
import { BoxGeometry, MeshStandardMaterial } from "three";

import { isLCorner, type CabinetPart, type GeneratedCabinet, type PartType } from "@/engines/cabinet";
import { partToBox } from "@/engines/cabinet/geometry";
import { DEFAULT_PREVIEW_COLORS, HARDWARE_PREVIEW_COLOR, previewMaterial } from "@/features/furniture/preview-materials";
import { hasNotch, notchedBoard } from "@/features/furniture/visualization/notched-board";
import { mmToWorld, type Vec3 } from "@/features/rooms/three/units";

import { HOWTO_LABELS as L } from "../labels";

export type SceneStep = { nr: number; previous: PartType[]; added: PartType[] };

type Props = {
  cabinet: GeneratedCabinet;
  /** Part key → number shown on the exploded view. */
  numbers?: Record<string, number>;
  /** Assembly picture: earlier parts in place, the new ones coloured and pulled apart, later ones hidden. */
  step?: SceneStep;
  onCapture?: (nr: number, image: Blob) => void;
  onError?: () => void;
};

/** Camera direction per assembly step: the back comes in from above, the legs are seen from below. */
const VIEWS: Record<number, Vec3> = { 1: [0.8, 0.6, 1], 2: [0.8, 0.6, 1], 3: [0.6, 0.9, 1], 4: [0.6, 0.8, 1], 5: [0.7, 0.15, 1], 6: [0.8, 0.45, 1] };
const EXPLODED_VIEW: Vec3 = [0.75, 0.45, 1];

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

class SceneBoundary extends Component<{ children: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? <p className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{L.noDrawing}</p> : this.props.children;
  }
}

function colorOf(part: CabinetPart) {
  if (part.kind === "hardware" || !part.materialSlot) return HARDWARE_PREVIEW_COLOR;
  return part.finishColor ?? previewMaterial(part.materialId)?.color ?? DEFAULT_PREVIEW_COLORS[part.materialSlot];
}

function placement(part: CabinetPart, added: boolean, step: SceneStep | undefined, height: number) {
  if (!step) return partToBox(part, 1);
  const box = partToBox(part, added ? 0.7 : 0);
  // The back slides down into its grooves, so it is shown above them.
  if (added && part.type === "back") {
    const home = partToBox(part, 0);
    return { ...home, center: [home.center[0], home.center[1] + mmToWorld(height * 0.4), home.center[2]] as Vec3 };
  }
  return box;
}

function Parts({ cabinet, numbers, step }: Pick<Props, "cabinet" | "numbers" | "step">) {
  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const boards = useMemo(() => new Map(cabinet.parts.filter(hasNotch).map((p) => [p.key, notchedBoard(p)])), [cabinet.parts]);
  const highlight = token("--primary");
  const colors = [...new Set([highlight, ...cabinet.parts.map(colorOf)])].join(" ");
  const materials = useMemo(() => new Map(colors.split(" ").map((color) => [color, new MeshStandardMaterial({ color, roughness: 0.7 })])), [colors]);
  useEffect(() => () => box.dispose(), [box]);
  useEffect(() => () => boards.forEach((g) => g.dispose()), [boards]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  return cabinet.parts.map((part) => {
    const added = !!step?.added.includes(part.type);
    if (step && !added && !step.previous.includes(part.type)) return null;
    const { center, size } = placement(part, added, step, cabinet.dimensions.external.height);
    const nr = numbers?.[part.key];
    return (
      <mesh key={part.key} geometry={boards.get(part.key) ?? box} material={materials.get(added ? highlight : colorOf(part))} position={center} scale={boards.has(part.key) ? 1 : size}>
        <Edges color={token("--ink-2")} />
        {nr !== undefined && (
          <Html center zIndexRange={[10, 0]}>
            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground shadow">{nr}</span>
          </Html>
        )}
      </mesh>
    );
  });
}

/** Points the camera and, for step pictures, reads the frame back once it is drawn. */
function Shot({ target, position, nr, onCapture }: { target: Vec3; position: Vec3; nr?: number; onCapture?: Props["onCapture"] }) {
  const { gl, scene, camera, invalidate } = useThree();
  const [x, y, z] = position;
  const [tx, ty, tz] = target;
  useEffect(() => {
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld();
    invalidate();
    if (!onCapture || nr === undefined) return;
    // Two frames: the canvas has its size and the edges are built. Render and read back in the same task.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        gl.render(scene, camera);
        gl.domElement.toBlob((blob) => blob && onCapture(nr, blob), "image/png");
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [camera, gl, scene, invalidate, onCapture, nr, x, y, z, tx, ty, tz]);
  return null;
}

/** One cabinet from the engine's parts: the numbered exploded view, or the picture of one assembly step. */
export default function CabinetScene({ cabinet, numbers, step, onCapture, onError }: Props) {
  const { width, height, depth } = cabinet.dimensions.external;
  const target: Vec3 = [mmToWorld(width / 2), mmToWorld(height / 2), mmToWorld(depth / 2)];
  const [side, ...rest] = step ? VIEWS[step.nr] : EXPLODED_VIEW;
  // Seen from where the door of an L-shaped corner opens.
  const view: Vec3 = [isLCorner(cabinet.config) && cabinet.config.blindCorner?.side === "right" ? -side : side, ...rest];
  const distance = (mmToWorld(Math.max(width, height, depth)) + 0.5) * 1.6;
  const length = Math.hypot(...view);
  const position = target.map((t, i) => t + (view[i] / length) * distance) as Vec3;
  return (
    <SceneBoundary onError={onError}>
      <Canvas frameloop="demand" dpr={onCapture ? 1 : [1, 2]} camera={{ position, fov: 40, near: 0.01, far: 100 }}>
        <color attach="background" args={[token("--surface-2")]} />
        <hemisphereLight args={["white", "silver", 1.6]} />
        <directionalLight position={[target[0] + 2, 4, target[2] + 3]} intensity={1.4} />
        <Parts cabinet={cabinet} numbers={numbers} step={step} />
        <Shot target={target} position={position} nr={step?.nr} onCapture={onCapture} />
        {!onCapture && <OrbitControls makeDefault target={target} />}
      </Canvas>
    </SceneBoundary>
  );
}
