"use client";

import { Edges, Grid, OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { Component, useEffect, useMemo, type ReactNode } from "react";
import { BoxGeometry, MeshStandardMaterial } from "three";

import type { CabinetPart, GeneratedCabinet } from "@/engines/cabinet";
import { partToBox } from "@/engines/cabinet/geometry";
import { mmToWorld, type Vec3 } from "@/features/rooms/three/units";

import { EDITOR_LABELS } from "../labels";
import { DEFAULT_PREVIEW_COLORS, HARDWARE_PREVIEW_COLOR, previewMaterial } from "../preview-materials";
import { hasNotch, notchedBoard } from "../visualization/notched-board";

type Props = {
  cabinet: GeneratedCabinet;
  hidden: ReadonlySet<string>;
  explode: number;
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
  /** Changing it re-frames the camera. */
  viewKey: number;
};

class WebGLBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : "Unknown error" };
  }
  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="flex h-full items-center justify-center p-6 text-center text-sm text-destructive">
          {EDITOR_LABELS.webglFailed}
        </div>
      );
    }
    return this.props.children;
  }
}

function colorOf(part: CabinetPart) {
  if (part.kind === "hardware" || !part.materialSlot) return { color: HARDWARE_PREVIEW_COLOR, roughness: 0.35, metalness: 0.6 };
  const m = previewMaterial(part.materialId);
  return { color: m?.color ?? DEFAULT_PREVIEW_COLORS[part.materialSlot], roughness: m?.roughness ?? 0.65, metalness: 0 };
}

/** One material per distinct appearance; materials and the shared unit box are disposed when no longer used. */
function useResources(parts: CabinetPart[]) {
  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const boards = useMemo(() => new Map(parts.filter(hasNotch).map((p) => [p.key, notchedBoard(p)])), [parts]);
  const appearanceKey = [...new Set(parts.map((p) => JSON.stringify(colorOf(p))))].sort().join(";");
  const materials = useMemo(() => {
    const map = new Map<string, MeshStandardMaterial>();
    for (const key of appearanceKey.split(";")) {
      const a = JSON.parse(key) as ReturnType<typeof colorOf>;
      map.set(key, new MeshStandardMaterial({ color: a.color, roughness: a.roughness, metalness: a.metalness }));
    }
    map.set("selected", new MeshStandardMaterial({ color: "#3b82f6", roughness: 0.5, emissive: "#1d4ed8", emissiveIntensity: 0.3 }));
    return map;
  }, [appearanceKey]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  useEffect(() => () => box.dispose(), [box]);
  useEffect(() => () => boards.forEach((g) => g.dispose()), [boards]);
  return { box, boards, materials };
}

function Parts({ cabinet, hidden, explode, selectedKey, onSelect }: Omit<Props, "viewKey">) {
  const { box, boards, materials } = useResources(cabinet.parts);
  return (
    <group>
      {cabinet.parts.map((part) => {
        if (hidden.has(part.key)) return null;
        const b = partToBox(part, explode);
        const selected = part.key === selectedKey;
        return (
          <mesh
            key={part.key}
            geometry={boards.get(part.key) ?? box}
            material={selected ? materials.get("selected") : materials.get(JSON.stringify(colorOf(part)))}
            position={b.center}
            scale={boards.has(part.key) ? 1 : b.size}
            castShadow
            receiveShadow
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              onSelect(part.key);
            }}
          >
            <Edges color={selected ? "#1d4ed8" : "#6b7280"} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Interactive 3D view of one generated cabinet. Purely presentational: every size comes from the engine's parts. */
export default function CabinetViewer3D({ cabinet, hidden, explode, selectedKey, onSelect, viewKey }: Props) {
  const { width, height, depth } = cabinet.dimensions.external;
  const target: Vec3 = [mmToWorld(width / 2), mmToWorld(height / 2), mmToWorld(depth / 2)];
  const distance = mmToWorld(Math.max(width, height, depth)) * 2.2 + 0.5;
  const camera: Vec3 = [target[0] + distance * 0.6, target[1] + distance * 0.35, target[2] + distance];

  return (
    <WebGLBoundary>
      <Canvas key={viewKey} shadows dpr={[1, 2]} camera={{ position: camera, fov: 40, near: 0.01, far: 100 }} onPointerMissed={() => onSelect(null)} className="touch-none">
        <color attach="background" args={["#eef2f6"]} />
        <hemisphereLight args={["#ffffff", "#cbd5e1", 1.2]} />
        <directionalLight position={[target[0] + 2, 4, target[2] + 3]} intensity={1.3} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
        <Grid position={[0, -0.001, 0]} args={[10, 10]} cellSize={0.1} sectionSize={1} cellColor="#cbd5e1" sectionColor="#94a3b8" fadeDistance={20} infiniteGrid />
        <Parts cabinet={cabinet} hidden={hidden} explode={explode} selectedKey={selectedKey} onSelect={onSelect} />
        <OrbitControls makeDefault target={target} />
      </Canvas>
    </WebGLBoundary>
  );
}
