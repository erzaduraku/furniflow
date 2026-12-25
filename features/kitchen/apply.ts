"use client";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { LayoutDocument } from "@/features/furniture/layout/types";

/** Puts a finished layout in place of the current one, as one undoable step. */
export const applyLayout = (layout: LayoutDocument): boolean => useLayoutEditor.getState().apply(() => layout);
