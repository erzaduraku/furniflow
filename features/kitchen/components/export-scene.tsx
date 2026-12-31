"use client";

import { useGLTF, useProgress } from "@react-three/drei";
import { createPortal } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Scene } from "three";

import { CabinetResourcesProvider } from "@/features/furniture/components/layout-editor/cabinet-resources";
import { CountertopMesh, PlacedCabinetMesh } from "@/features/furniture/components/layout-editor/layout-meshes";
import { RoomObjectMesh } from "@/features/furniture/components/layout-editor/room-objects-layer";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { getCatalogObject } from "@/features/furniture/objects/catalog";
import { RoomScene } from "@/features/rooms/components/viewer3d/room-scene";
import { buildRoomModel } from "@/features/rooms/three/room-model";

import { buildFileScene, fileNames, toGlb } from "../glb";

export type ExportResult = { blob: Blob; /** Names of the cabinets that could not be drawn. */ missingCabinets: string[]; missingTextures: boolean };

const TEXTURE_TIMEOUT_MS = 20_000;
const noop = () => undefined;

/** Its children appear once every model is loaded, so no placeholder gets into the file. */
function WithModels({ urls, children }: { urls: string[]; children: ReactNode }) {
  return urls.length > 0 ? (
    <WithModel url={urls[0]}>
      <WithModels urls={urls.slice(1)}>{children}</WithModels>
    </WithModel>
  ) : (
    children
  );
}

function WithModel({ url, children }: { url: string; children: ReactNode }) {
  useGLTF(url, false, true);
  return children;
}

function WhenDrawn({ run }: { run: (isCancelled: () => boolean) => void }) {
  useEffect(() => {
    let cancelled = false;
    run(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [run]);
  return null;
}

/**
 * Makes the .glb from a second copy of the scene that is never shown: the same meshes as the 3D view, but with every
 * wall (the view hides those in front of the camera) and without selection, outlines, grid or dimensions. The ceiling
 * is left out, as in the view from above. Has to be mounted inside the 3D view, whose room materials it shares.
 */
export default function ExportScene({ onDone, onError }: { onDone: (result: ExportResult) => void; onError: (error: unknown) => void }) {
  const [source] = useState(() => new Scene());
  const [{ room, doc, catalog }] = useState(() => useLayoutEditor.getState());
  const model = useMemo(() => {
    const result = buildRoomModel(room?.doc);
    return result.ok ? result.model : null;
  }, [room]);
  const urls = useMemo(() => [...new Set((doc?.objects ?? []).flatMap((o) => getCatalogObject(o.catalogId)?.glb ?? []))], [doc]);
  const run = useMemo(
    () => async (isCancelled: () => boolean) => {
      if (!room || !doc) return;
      try {
        const until = performance.now() + TEXTURE_TIMEOUT_MS;
        do await new Promise((resolve) => setTimeout(resolve, 100));
        while (useProgress.getState().active && performance.now() < until && !isCancelled());
        if (isCancelled()) return;
        const { scene, items, missingTextures } = buildFileScene(source, fileNames(room.doc, doc));
        const blob = await toGlb(scene);
        if (!isCancelled()) onDone({ blob, missingCabinets: doc.cabinets.filter((c) => !items.has(`cabinet:${c.id}`)).map((c) => c.name), missingTextures });
      } catch (error) {
        if (!isCancelled()) onError(error);
      }
    },
    [source, room, doc, onDone, onError],
  );
  if (!model || !doc) return null;

  return (
    <Suspense fallback={null}>
      {createPortal(
        <WithModels urls={urls}>
          <RoomScene model={model} visibility={{ ceiling: false, walls: true, hiddenWallIds: [] }} selected={null} onSelect={noop} />
          <CabinetResourcesProvider>
            {doc.cabinets.map((c) => (
              <PlacedCabinetMesh key={c.id} cabinet={c} catalog={catalog} room={doc.materialDefaults} selected={false} invalid={false} clean />
            ))}
            {doc.countertops.map((t) => (
              <CountertopMesh key={t.id} top={t} catalog={catalog} room={doc.materialDefaults} selected={false} invalid={false} clean />
            ))}
            {(doc.objects ?? []).map((o) => (
              <RoomObjectMesh key={o.id} object={o} selected={false} invalid={false} clean />
            ))}
          </CabinetResourcesProvider>
          <WhenDrawn run={run} />
        </WithModels>,
        source,
      )}
    </Suspense>
  );
}
