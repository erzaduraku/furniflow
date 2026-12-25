import { nestGroups, type SheetGroup } from "./sheets";

// Nesting of big orders off the main thread.
self.onmessage = (event: MessageEvent<SheetGroup[]>) => self.postMessage(nestGroups(event.data));
