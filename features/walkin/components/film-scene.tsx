"use client";

import { useProgress } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, type ReactNode } from "react";
import { PerspectiveCamera } from "three";

import { CabinetResourcesProvider } from "@/features/furniture/components/layout-editor/cabinet-resources";
import { CountertopMesh, PlacedCabinetMesh } from "@/features/furniture/components/layout-editor/layout-meshes";
import { useSurfaceOverrides } from "@/features/furniture/components/layout-editor/layout-viewer-3d";
import { RoomObjectMesh } from "@/features/furniture/components/layout-editor/room-objects-layer";
import { SceneLights } from "@/features/furniture/components/visualization/scene-lights";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { MaterialCatalog } from "@/features/furniture/materials/catalog";
import { useViewer } from "@/features/furniture/visualization/viewer-store";
import { RoomScene } from "@/features/rooms/components/viewer3d/room-scene";
import { SceneResourcesProvider } from "@/features/rooms/components/viewer3d/scene-resources";
import { roomBox } from "@/features/rooms/three/camera";
import { buildRoomModel, type RoomModel } from "@/features/rooms/three/room-model";
import { planToWorld } from "@/features/rooms/three/units";
import type { RoomDocument } from "@/features/rooms/types";

import type { Pose } from "../stops";
import { FILM_HEIGHT, FILM_WIDTH } from "../types";

/** Draws the scene as seen from a pose and returns the canvas holding that picture (valid until the next call). */
export type DrawPose = (pose: Pose) => HTMLCanvasElement;

type FilmRoom = { doc: RoomDocument; layout: LayoutDocument };

/** Quiet time after the last texture or model arrived before the first frame is trusted. */
const SETTLE_MS = 800;
const LOAD_TIMEOUT_MS = 30_000;

function Driver({ onReady }: { onReady: (draw: DrawPose) => void }) {
  const get = useThree((s) => s.get);

  useEffect(() => {
    const draw: DrawPose = (pose) => {
      const { camera, gl, advance } = get();
      const view = camera as PerspectiveCamera;
      view.position.set(...planToWorld(pose.eye, pose.eyeHeightMm));
      view.lookAt(...planToWorld(pose.look, pose.lookHeightMm));
      view.fov = pose.fov;
      view.aspect = FILM_WIDTH / FILM_HEIGHT;
      view.near = 0.05;
      view.updateProjectionMatrix();
      advance(performance.now());
      return gl.domElement;
    };

    const started = performance.now();
    let quietSince = started;
    const timer = setInterval(() => {
      const now = performance.now();
      if (useProgress.getState().active) quietSince = now;
      if (now - quietSince < SETTLE_MS && now - started < LOAD_TIMEOUT_MS) return;
      clearInterval(timer);
      onReady(draw);
    }, 100);
    return () => clearInterval(timer);
  }, [get, onReady]);

  return null;
}

function Kitchen({ room, catalog, model }: { room: FilmRoom; catalog: MaterialCatalog; model: RoomModel }) {
  const floor = useViewer((s) => s.floor);
  const overrides = useSurfaceOverrides(floor, room.layout.materialDefaults, catalog);
  const box = useMemo(() => roomBox(model), [model]);
  const { materialDefaults } = room.layout;

  return (
    <SceneResourcesProvider overrides={overrides}>
      <color attach="background" args={["#e7e9ec"]} />
      <SceneLights model={model} box={box} />
      <RoomScene model={model} visibility={{ ceiling: true, walls: true, hiddenWallIds: [] }} selected={null} onSelect={() => undefined} />
      <CabinetResourcesProvider>
        {room.layout.cabinets.map((c) => (
          <PlacedCabinetMesh key={c.id} cabinet={c} catalog={catalog} room={materialDefaults} selected={false} invalid={false} clean />
        ))}
        {room.layout.countertops.map((t) => (
          <CountertopMesh key={t.id} top={t} catalog={catalog} room={materialDefaults} selected={false} invalid={false} clean />
        ))}
        {(room.layout.objects ?? []).map((o) => (
          <RoomObjectMesh key={o.id} object={o} selected={false} invalid={false} clean />
        ))}
      </CabinetResourcesProvider>
    </SceneResourcesProvider>
  );
}

/** A model or texture that cannot be loaded ends the film with a message, not the whole editor page. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The kitchen rendered off screen at the film's size; frames are drawn on demand, never by an animation loop. */
export default function FilmScene({ room, catalog, onReady, onError }: { room: FilmRoom; catalog: MaterialCatalog; onReady: (draw: DrawPose) => void; onError: () => void }) {
  const model = useMemo(() => {
    // A door leaf stands open into the room, in front of the camera: the film shows the doorway only.
    const openings = room.doc.openings.map((o) => (o.type === "door" ? { ...o, swing: "none" as const } : o));
    const result = buildRoomModel({ ...room.doc, openings });
    return result.ok ? result.model : null;
  }, [room]);
  useEffect(() => {
    if (!model) onError();
  }, [model, onError]);
  if (!model) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed top-0 -left-[10000px]" style={{ width: FILM_WIDTH, height: FILM_HEIGHT }}>
      <SceneBoundary onError={onError}>
        <Canvas shadows dpr={1} frameloop="never" gl={{ preserveDrawingBuffer: true, antialias: true }}>
          <Kitchen room={room} catalog={catalog} model={model} />
          <Driver onReady={onReady} />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
