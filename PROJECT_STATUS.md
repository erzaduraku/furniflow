# FurniFlow: Project Status

Last updated: 2026-12-16

## Phase 1: Project foundation ✅

- [x] Next.js 16.5 App Router, React 19.3, TypeScript (`strict`), Tailwind CSS 4, shadcn/ui, Lucide
- [x] Supabase cloud project `afhvbsasmzqgzysrbqvw` (no Docker)
- [x] `@supabase/ssr` browser, server and proxy clients with env validation
- [x] App shell (sidebar, top bar), Vitest, README

## Phase 2: Database and authentication ✅

### Database (applied to the cloud project)
- [x] `20261215223524_initial_schema`: 15 tables, integer-millimeter geometry, soft delete on customers/projects/rooms
- [x] `20261215223552_roles_and_permissions`: roles seed, `private.*` SECURITY DEFINER helpers, integrity triggers
- [x] `20261215223619_rls_policies`: RLS on every table, 38 policies, no `anon` access
- [x] `20261215223633_auth_and_audit_triggers`: profile creation from `auth.users`, audit logging
- [x] Internal costs isolated in `project_financials` (admin-only)
- [x] Generated types in `types/database.ts`
- [x] Supabase security advisor: 0 issues

### Application
- [x] Email/password sign-in and sign-out (Server Actions, Zod validation, no account enumeration)
- [x] `proxy.ts` session refresh and redirect to `/login` for signed-out users (safe `next` redirects)
- [x] Server-side role checks: `requireUser()` and `<RoleGate>` (any role, `/workspace` = admin+employee, `/admin` = admin)
- [x] Login, unauthorized, loading and error states
- [x] Role-aware navigation and user menu
- [x] Zod schemas: profile, customer, project, room, wall, opening, obstacle (type-checked against DB types)

### Open items
- [x] Run `supabase/tests/rls_access_test.sql` against the database (passed, 47 checks)
- [ ] Create the first admin account (see README → "First admin")
- [ ] Disable public sign-ups in Supabase Auth settings (accounts are created by admins)
- [ ] Split `for all` editor policies on walls/openings/obstacles into insert/update/delete (performance advisor warning)
- [ ] End-to-end sign-in test once a real account exists

## Phase 3: Customer management ✅

### Database
- [x] `20261215235900_customer_management` applied (via the SQL editor). Additive only:
  `first_name`/`last_name` (NOT NULL, backfilled from `name`), `name` derived by trigger, `created_by default auth.uid()`,
  length checks, unique active email (case-insensitive), sort indexes, `customer_cities()` RPC (security invoker, RLS applies)
- [x] `types/database.ts` regenerated from the database; security advisor: 0 issues
- Field mapping: notes → `internal_notes`, address → `address_line1` (existing columns reused)

### Application (`features/customers/`, routes under `/customers`)
- [x] List: server-side search (first/last name, email, phone; multi-word), city filter, sort (newest/oldest/name), pagination (20/page), loading/empty/error/out-of-range states
- [x] Create / edit (React Hook Form + Zod, email lowercased, phone normalized, duplicate email → field error)
- [x] Archive (soft delete) with confirmation dialog; blocked while the customer has open projects; projects keep their FK
- [x] Details page: personal/contact info, notes, dates, RLS-visible projects with status and count, empty state
- [x] "New project" entry point → `/projects/new?customer=<id>` (prefilled placeholder until project CRUD exists)
- [x] Access: staff-only routes (`RoleGate`), admin-only mutations checked in Server Actions, RLS unchanged and never bypassed
- [x] Tests: `tests/customers.test.ts` (validation, search params, query building, pagination, sorting, CRUD actions, unauthorized access); RLS SQL test extended with customer checks

### Open items
- [x] `supabase/tests/rls_access_test.sql` passed (47 checks)
- [x] Migration recorded in history (2026-12-16)
- [ ] End-to-end browser test once the first admin account exists
- [ ] Archived customers have no restore UI (admins can still read them via RLS)
- [ ] Substring search uses `ilike` without trigram indexes: fine for workshop-sized data, add `pg_trgm` if it grows
- [ ] Run Vitest from an upper-case `D:\` path on Windows: a lower-case `d:` working directory loads Vitest twice and every suite fails with "reading 'config'"

## Phase 4: Project management ✅

### Database (applied to the cloud project via MCP, recorded in migration history)
- [x] `20261215230720_project_management`: workflow statuses (old `design`/`review`/`production` remapped), `project_type`,
  `assigned_to` (active admin/employee only), generated project code (`P26-0001`), `created_by default auth.uid()`,
  status-transition trigger (mirrors `features/projects/status.ts`), active-customer check on create/restore,
  assignee synced to `project_members` as `lead` (previous lead removed on reassignment), assignee change admin-only
- [x] Staff-only `project_internals` (estimated price, internal notes): RLS admin or project member; clients can read
  `projects`, so internal fields are never stored there. `project_financials.actual_price` (admin-only)
- [x] Automatic versions (trigger) on create and on changes to name/status/type/description/assignee/customer/site address;
  internal-only edits create no version. Mapping: `label` = generated change summary, `notes` = user change description,
  `snapshot` = public project fields only (no internals/financials)
- [x] `create_project` / `update_project` RPCs (SECURITY INVOKER, one transaction); `update_project` rejects stale saves
  (`updated_at` check → 40001) so nothing is overwritten silently
- [x] `20261215230938_project_rpc_defaults`: parameter defaults so optional RPC arguments can be omitted
- [x] `types/database.ts` updated; security advisor: only the pre-existing "leaked password protection" Auth warning

### Application (`features/projects/`, routes under `/projects`)
- [x] List: search by name/code, search by customer name, filters (status, type, assignee incl. unassigned), newest/oldest,
  server-side pagination (20/page), archived view (admins), empty/loading/out-of-range states
- [x] Create (admins): React Hook Form + Zod, searchable customer combobox (server search, RLS), `?customer=` preselect
- [x] Details: project + customer info, assignee, estimate, actual price (admins), notes, dates, quick status change
  (allowed transitions only, cancel confirmation), versions list, audit history (admins), coming-soon module cards
- [x] Edit (admins and lead/designer members): employees cannot reassign or see/set actual price; optional change description
- [x] Read-only version view (`/projects/[id]/versions/[n]`)
- [x] Archive / restore (admins) with confirmation; restore blocked while the customer is archived
- [x] Customer details: projects with type, status, creation date and links; "New project" preselects the customer;
  customer archive check uses the new open statuses
- [x] Navigation: Projects (admins, employees)
- [x] Tests: `tests/projects.test.ts` (validation, transitions, search params, query building, pagination, permissions,
  create/edit/status/archive/restore actions, customer project list); RLS SQL test extended with project checks

### Open items
- [ ] Extended `supabase/tests/rls_access_test.sql` run 2026-12-16: 66 of 67 pass; "employee sees 1 project internals (expected 2)" fails (open)
- [ ] Browser check that created/edited projects persist after refresh (needs the first admin account)
- [ ] Migration file order: `project_management` (230720) sorts before `customer_management` (235900) although it was
  applied after it; they are independent, but repair the customer migration's history entry before any `db push`
- [ ] Employees only see themselves in the assignee filter (RLS on `user_roles`); fine for now
- [ ] Version view shows other assignees/customers generically ("Another staff member"); resolve names if needed

## Phase 5: 2D room builder ✅

### Database
- [x] `20261216090000_room_builder` applied to the cloud project via the SQL editor (2026-12-16). Additive:
  `walls.name`, obstacle types `water_connection`/`drainage`, `walls_room_sequence_key` made `deferrable initially deferred`,
  column comments for the wall-relative obstacle convention, `create_room` and `save_room_layout` RPCs
  (SECURITY INVOKER, one transaction, RLS applies; upsert by client UUID so repeated saves never duplicate; rows missing from the
  payload are deleted; unchanged rows are not rewritten; stale `updated_at` → 40001; ids of another room → 23514)
- [x] Recorded in migration history (together with `20261215235900_customer_management`) on 2026-12-16
- [x] `types/database.ts` updated (`walls.name`, `create_room`, `save_room_layout`). Optional cleanup: the `callRoomRpc` shim and
  `select("*")` on walls in `features/rooms/queries/room-queries.ts` can now use the generated types
- [x] `supabase/tests/room_builder_test.sql` passed (12 checks). A wall id from a room the caller cannot see is rejected by RLS
  (42501) rather than 23514; nothing is written either way

### Application (`features/rooms/`, routes `/projects/[id]/rooms` and `/projects/[id]/rooms/[roomId]`)
- [x] Coordinate system (`calculations/coordinates.ts`): integer mm, x right / y down, wall points = inner face, thickness outwards;
  `mmToPixels`, `pixelsToMm`, `worldToScreen`, `screenToWorld`, zoom around pointer, fit, snapping. Pixels are never stored
- [x] Pure geometry modules (walls loop, openings, obstacles, hit testing, validation) independent of React
- [x] Zustand store: document vs UI state, snapshot undo/redo (100 steps), drags committed as one step, edits that add
  validation problems are rejected with a message
- [x] Creation flow (shape → width/length → height/thickness → create); custom polygon opens in outline-drawing mode
- [x] Konva canvas (presentational only, client-only): grid, mitred walls, door swings, windows, obstacles, measurements,
  selection, corner handles, obstacle resize/rotate handles; zoom (wheel/buttons), pan (drag empty space, middle mouse, space)
- [x] Tools: select, draw outline, wall split, door, window, column, radiator, outlet, switch, water, drainage, vent, pipe, custom
- [x] Properties panel (React Hook Form + Zod): room (incl. rectangle width/length, all-wall thickness), wall (length, thickness,
  height, endpoints, add door/window, split), corner, opening (wall, type, hinge, direction, size, sill, offset), obstacle
  (type, wall association, size, elevation, position, rotation), delete/duplicate, problems list
- [x] Keyboard: Ctrl+S/Z/Shift+Z/Y/D/A, Delete, Esc, arrows (Shift = 100 mm), + − F/0, G, S, M, V R W D N, Enter closes outline
- [x] Saving: Server Action validates (Zod + geometry) then one RPC; debounced autosave (1.5 s), manual save, saving/saved/
  error/conflict states, localStorage recovery copy with restore banner, unsaved-changes warning on leave
- [x] Read-only editor for viewer members; project page "Room design" module links to the rooms list
- [x] Tests: `tests/rooms.test.ts` (58: coordinates, snapping, dimensions, walls, connectivity, openings, overlap, objects,
  validation, document ops, hit testing, undo/redo, forms, mapping, server actions with mocked Supabase)

### Open items
- [ ] Verify in the browser that saved rooms persist after refresh
- [ ] No room archive/delete UI yet (RLS: admins may delete)
- [ ] Multi-select is shift-click only (no marquee); openings move to another wall via the properties panel only
- [ ] Redrawing the outline removes openings and detaches wall objects (they stay on the floor)

## Phase 6: 3D room generator ✅

### Application (`features/rooms/three/` pure geometry, `features/rooms/components/viewer3d/` React Three Fiber)
- [x] Dependencies: `three`, `@react-three/fiber`, `@react-three/drei`, `@types/three`; viewer loaded with `next/dynamic` only when opened
- [x] One conversion module (`three/units.ts`): 1000 mm = 1 unit, plan x → X, plan y → Z, height → Y (top view matches the 2D plan)
- [x] `buildRoomModel(doc)`: pure and deterministic, generated from the same `RoomDocument` the 2D editor edits (no second model)
- [x] Walls from start/end points with own height/thickness; mitred corners reuse `wallOutline` (no gaps, no overlap);
  openings are real holes by slicing the wall at opening edges (no CSG); faces hidden between slices are omitted
- [x] Floor and ceiling triangulated from the inner room polygon (rectangles and irregular polygons)
- [x] Doors (frame, leaf open 90° on the hinge/opening side, double, sliding, none), windows (frame + glass), passages (hole)
- [x] Obstacles from their stored size/position: wall-mounted follow the wall, floor objects use room coordinates/rotation
- [x] Errors: invalid outline/walls → no 3D room and a list of problems; invalid openings/objects skipped with warnings; WebGL failure message
- [x] Viewer: 2D / Split / 3D switch in the editor toolbar (`?view=3d|split`), orbit/pan, zoom, reset, fit, perspective/orthographic,
  ceiling, walls, hide selected wall, dimensions, fullscreen, shadows, grid, selection shared with the 2D editor and properties panel
- [x] Visual materials (`three/visual-materials.ts`) kept apart from manufacturing materials, keyed per surface for later textures
- [x] Shared unit geometries/materials, wall buffers rebuilt only when that wall's geometry key changes, resources disposed
- [x] Tests: `tests/rooms3d.test.ts` (27: units, wall position/rotation/mesh, corners, polygons, holes, jambs, openings, door/window
  sizes, swing side, floor/ceiling, obstacles, invalid data, camera framing, dimensions, store edits → 3D, undo, save/reload round trip)

### Open items
- [ ] Browser check of the 3D view (needs the first admin account)
- [ ] Openings closer to a reflex (inside) corner than the wall thickness cut into the neighbouring wall's mitre area
- [ ] Dimension labels are not occlusion-tested (labels behind walls stay visible)

## Phase 7: Parametric furniture engine ✅

### Engine (`engines/cabinet/`, pure TypeScript, no React/Three)
- [x] Cabinet space: mm, origin back-left-bottom at floor, x right / y up / z back→front (same axes as the room viewer);
  conversion to world units only in `engines/cabinet/geometry.ts` (reuses `features/rooms/three/units.ts`)
- [x] Separated modules: `definitions` (16 types, defaults, category limits), `schema` (Zod config), `profiles` (construction
  profiles), `layout` (external/carcass/internal dims, sections, columns, front rectangles), `build` (parts), `validation`,
  `materials` (slot references and fallbacks), `manufacturing` (grouped part list, net board area, banding length, hardware counts)
- [x] Types: base single/double door, drawers, sink (rails instead of top), open shelf, pull-out, blind corner; wall single/double
  door, open shelf, lift-up (1–2 flaps), blind corner; tall pantry, integrated fridge housing, oven tower, storage
- [x] Configurable: W/H/D, board/back/front thickness, overlay/inset fronts, plinth/legs/none, stacked sections with fixed dividers
  (doors 1–2 + hinge side, drawers with custom proportions, flaps, open, appliance niche), shelves, partitions, handles
  (bar/knob/handleless/none), blind corner side/width, material and hardware IDs, edge banding
- [x] Profiles: `standard-grooved` (top/bottom between sides, 8 mm grooved back) and `overlay-back` (top over sides, sides on
  bottom, back on the rear); gaps, shelf setback/clearance, runner lengths and clearances, plinth setback live in the profile
- [x] Every part: id `<cabinetId>:<key>`, type, name, finished and cut size (banding subtracted when the profile says so),
  thickness, quantity, material/hardware ID, grain, banding per edge (L1/L2/W1/W2 with physical position), position, size,
  orientation, housings (grooves), notes. Machining is described in notes only; nothing is marked production-ready
- [x] Validation (structured `{code, path, message}`): category limits, thicknesses, base, section/front rules, section heights,
  column width, shelf spacing, front min/max sizes, runner fit, drawer box height, handle fit, zero/negative part sizes,
  AABB collisions (declared grooves excepted). Invalid configurations generate no parts

### Database
- [x] `20261216120000_furniture_items`: `furniture_items` (project FK, optional room FK checked to
  be in the same project, category/type, integer W/H/D, `config` JSONB, `components` JSONB snapshot, `engine_version`),
  RLS view = `can_view_project`, insert/update/delete = `can_edit_project`, `set_updated_at`, parent-change guard
- [x] Present in the cloud database (it had already been applied outside the migration tool, and matched the file exactly);
  recorded in migration history on 2026-12-16. `types/database.ts` updated, shim removed. Security advisor: only the
  pre-existing "leaked password protection" warning

### Application (`features/furniture/`, routes `/projects/[id]/furniture` and `/projects/[id]/furniture/[itemId]`)
- [x] List + create (type, name; starts from type defaults), configurator (all parameters, defaults reset, unsaved warning),
  save regenerates server-side and rejects invalid configs, stale save → conflict, delete with confirmation
- [x] R3F viewer: one mesh per part from the shared unit box, preview materials by slot, select part (3D or list), hide
  parts/groups, exploded view, reset view; inspector shows dimensions, cut size, position, orientation, material, banding, notes;
  net material quantities. Invalid configs keep the last valid cabinet visible with the problems listed
- [x] Project module "Furniture design" links to the list
- [x] Tests: `tests/cabinets.test.ts` (73: all types, known dimension sets, profiles, inset, drawers, wall/tall, sink, partitions,
  validation, materials, part list, 3D boxes = part dims), `tests/furniture-actions.test.ts` (6)

### Open items
- [ ] Browser check of the configurator and saving (needs the first admin account)
- [ ] No materials table yet: material IDs are strings in `config` (preview catalog in `features/furniture/preview-materials.ts`);
  switch to FK references when the materials module exists
- [ ] Corner units are blind-corner only (no L-shaped/diagonal); pull-out mechanism modelled as one drawer box
- [ ] Machining (hinge bores, shelf-pin rows, connectors), hinge/runner hardware geometry, back-panel cut-outs not defined
- [x] ~~Cabinets are not placed in rooms yet~~ → Phase 8

## Phase 8: Furniture editor & material integration ✅

### Application (`features/furniture/layout/` pure logic, `features/furniture/editor/` store, route `/projects/[id]/rooms/[roomId]/furniture`)
- [x] Layout model: placement = engine origin (back-left-bottom) + clockwise `rotationDeg` + `elevationMm`; geometry always
  from the cabinet engine (cached per config object); dimension edits regenerate, invalid configs are rejected
- [x] Editor: toolbar (save + status, undo/redo, select/move/rotate, duplicate, delete, zoom, reset camera, grid/dimensions/snap
  toggles, fullscreen), library (base, wall, tall, corner, drawer, sink, open shelves + unplaced project cabinets, SVG thumbnails,
  click/drag/auto placement), properties (name, X/Y/elevation/rotation, configuration, materials per slot, components:
  highlight, hide, exploded view), shortcuts (Ctrl+S/Z/Y/D, Del, Esc, V/M/R, Q/E, G, S, arrows)
- [x] Snapping: walls (back flush, wall-facing rotation), corners, neighbours side-by-side with configurable spacing, stacked edge
  alignment, wall-cabinet top alignment, grid in manual mode; guides + W/D/H/elevation/clearance labels
- [x] Collisions: cabinets/countertops (SAT, touching allowed), walls, room bounds, ceiling, door swing/passage and window
  keep-clear zones, blocking obstacles; red overlay, issue list; per-cabinet `allow_overlap` exception; edits that add
  issues are rejected (drag rolls back)
- [x] Countertops generated from runs of adjoining base cabinets (keeps overrides on regeneration), editable thickness/overhang/material
- [x] Materials: `MaterialCatalog` interface (`features/furniture/materials/catalog.ts`) with search, category filter, preview;
  currently backed by the preview catalog (`isComplete: false`), server rejects unknown material IDs
- [x] Store: Zustand snapshot undo/redo, per-row dirty tracking; autosave (1.5 s debounce, backoff after errors), manual save,
  unload warning; saving blocked while the layout has issues
- [x] Server action `saveFurnitureLayout`: staff only, regenerates + validates whole layout server-side, sends only changed rows,
  optimistic concurrency per row (conflict → reload message)
- [x] Room editor toolbar links to the furniture editor
- [x] Tests: `tests/furniture-layout.test.ts` (32: placement, snapping, collisions, store/undo, regeneration, materials,
  countertops, persistence mapping, server action)

### Database
- [x] `20261216150000_furniture_placement` (present in the cloud DB, verified 2026-12-16; `types/database.ts` regenerated,
  shims removed): `furniture_items` position/elevation/rotation/allow_overlap columns,
  `countertops` table (RLS like `furniture_items`, room-in-project check, parent-change guard), RPC `save_furniture_layout`
  (SECURITY INVOKER, per-row `updated_at` check, idempotent insert, explicit delete lists)

### Open items
- [x] `20261216150000` is recorded in the remote migration history (verified 2026-12-16)
- [ ] Browser check of the editor (drag, snapping, saving)
- [ ] No materials table: catalog is the preview list; plug a DB-backed `MaterialCatalog` in when the materials module exists
- [x] ~~One "fronts" slot covers doors and drawer fronts~~ → Feature: Visual material assignment (per-component slots)
- [ ] Countertops: no cut-outs, joints, corner (L) tops or drag handles; rotation by buttons/field/Q-E only (no rotate gizmo)

## Phase 9: 3D visualization & walkthrough ✅ (browser check pending)

### Application (furniture editor route; pure logic in `features/furniture/visualization/`, R3F in `components/visualization/`)
- [x] Modes in `visualization/viewer-store.ts` (separate Zustand store; switching never touches the layout, history or save state):
  **Design** (editing, grid, guides, dimensions, selection), **Presentation** (library/properties/editing tools hidden, no outlines
  or problem overlays, camera-facing walls hidden automatically), **Walkthrough** (first person). Orbit camera restored after walking
- [x] Cameras: orbit/pan/zoom, reset, fit, perspective with adjustable FOV, orthographic front/side/top (`CameraRig` gained optional
  `fov`, `initialView`, `look`/`view`/`setView`), default views (overview + eye-level corner views) and saved views per room (localStorage)
- [x] Materials (`visualization/finishes.ts`): catalog category → surface type (melamine, wood, MDF, lacquer/gloss, stone/worktop,
  glass, metal, ceramic); catalog colour/roughness kept; hardware rendered as metal. Procedural textures (`visualization/textures.ts`,
  no downloads; `textureUrl` used when a record has one). Parts use real-size geometry with box-projected UVs in mm, so textures keep
  their scale when dimensions change and wood grain follows the part's `lengthAxis`. Floor preview finish (wood/tile/plain, not stored)
- [x] Lighting (`components/visualization/scene-lights.tsx`): ambient (hemisphere), shadow-casting sun, local studio environment
  (Lightformers), ceiling point/spot lamps, window daylight, exposure, intensities, shadows and optional contact shadows
- [x] Walkthrough: pointer lock, WASD/arrows, Shift faster, mouse look, Esc exits, P screenshot, adjustable speed and eye height,
  eased movement, touch drag-to-look + on-screen arrows, resumes where the user stood
- [x] Collision (`visualization/walk-collision.ts`): convex colliders from wall slices that reach the body column (door holes open,
  window sills block), door frames/open leaves, obstacles, cabinets, countertops; circle push-out with sub-steps (no tunnelling),
  axis fallback for sliding; walker stays inside the room polygon or a doorway zone (door width, through the wall, 900 mm landing)
- [x] Toolbar: mode switch, reset/fit, views, perspective/orthographic/front/side/top, room dimensions, labels, ceiling, walls
  (all / auto / none + per-wall), scene settings, walk, screenshot (PNG at ~2560 px long edge, `project_room_timestamp.png`,
  browser download only; `captureCanvas` returns a Blob for later attachments), fullscreen. Scrolls on narrow screens
- [x] Tests: `tests/visualization.test.ts` (32: mode switching keeps layout, ortho/reset framing, default/saved views, auto walls,
  movement, smoothing, look limits, boundaries, tunnelling, cabinet collision, sliding, corners, step-over, doorway/landing, window
  and low openings, finishes, editor material change, texture density and grain, lamps/daylight, screenshot name/resolution/restore,
  collision world follows editor edits)

### Open items
- [ ] Browser check of all three modes, pointer lock, collisions, screenshots (needs the first admin account)
- [ ] No SSAO/post-processing (would need `@react-three/postprocessing`); contact shadows are the AO approximation
- [ ] Furniture labels are HTML and do not appear in screenshots; doors are always shown open (no closed-door state)
- [ ] Saved views are per browser (localStorage), not shared with the team; no instancing (parts vary in size and material)

## Phase 10: Manufacturing engine & cutting optimization ✅ (browser check pending)

### Engine (`engines/manufacturing/`, pure TypeScript, mm, deterministic)
- [x] `calculations/parts.ts`: parts come from `generateCabinet` (no recalculated dimensions; ids `<furnitureItemId>:<key>`); countertops =
  stored run + overhangs; invalid cabinets → blocking errors (never dropped); engine-version drift → warning
- [x] `bom/`: cutting list (identical parts per instance grouped, all part ids kept, sorted by material+thickness); BOM boards
  (net cut area, waste %, sheets when a layout exists, else m²), edge banding (m), hardware; every line keeps its sources
- [x] `edging/`: only engine-banded edges, finished edge length + per-edge allowance, waste % of the banding material
- [x] `hardware/`: explicit rules: hinges by door height (`HINGE_RULES` now exported by the cabinet engine), runner pairs per drawer
  box, lift sets per flap, pull-out set per `base_pullout`, handles/legs as generated; shelf supports and connectors/screws only when
  configured (otherwise warning/info); missing product → blocking error
- [x] `cutting/`: guillotine optimizer, First Fit Decreasing over sheets + Best Short Side Fit + Shorter Leftover Axis split, kerf
  between parts, trim on every edge, grain-constrained parts on directional materials never rotated, `verifyLayout` independent check
- [x] `validation/`: errors / warnings / infos; status `blocked` | `review` | `ready` (ready only without errors and warnings)
- [x] `calculations/generate.ts`: `CALCULATION_VERSION`, defaults (kerf 4 mm, trim 10 mm, allowance 0), `manufacturingInputHash`
  (sorted-key JSON → cyrb53×2) over cabinets, countertops, catalog, settings and versions; `reports/csv.ts` CSV exports

### Database
- [x] `20261216180000_manufacturing` (applied with `supabase db push` on 2026-12-16, recorded in history; `types/database.ts`
  regenerated, untyped shim removed): `materials` (text id = ids already in configs, category, thickness,
  sheet size, grain, waste %), `hardware_items` (category, unit), RLS staff read / admin write; `manufacturing_snapshots`
  (insert-only, project version, input hash, calculation + engine version, status, counts, settings, full result JSONB; staff with
  project access read, editors insert, admins delete). Instead of `manufacturing_parts`/`cutting_plans` tables, one immutable JSONB
  snapshot per generation (complete, auditable)

### Application (`features/manufacturing/`, route `/projects/[id]/manufacturing`)
- [x] Server Action `generateManufacturingSnapshot` (staff, Zod settings, computes on the server, inserts a new snapshot)
- [x] Page: kerf/trim/allowance form, status, outdated detection (latest snapshot hash ≠ hash of current data, or older snapshot),
  tabs Summary / BOM / Cutting list / Edge banding / Hardware / Cutting layouts (SVG to scale, material + board switcher, part
  inspector, statistics) / Validation, earlier snapshots list, migration-pending notice; project module card enabled
- [x] Exports: CSV per document (`/projects/[id]/manufacturing/export/[doc]`), print view for PDF (`(print)` route group, no app shell)
- [x] Tests: `tests/manufacturing.test.ts` (33), `tests/manufacturing-actions.test.ts` (6)

### Open items
- [ ] Add materials/hardware rows (tables are empty; no admin UI for the catalogs yet; preview IDs `preview:*`
  can get real data by inserting rows with the same id)
- [ ] Default cabinets fall back to the 18 mm body board for 16 mm drawer boxes → thickness-mismatch errors until a drawer-box material is set
- [ ] Hardware rules use defaults (not editable in the UI); no connector/screw/shelf-support rule configured
- [ ] Optimizer: heuristic (no rectangle merging, no offcut reuse, one sheet size per material); computed in the Server Action, no Web Worker
- [ ] Countertops: no cut-outs/joints; banding of worktop edges not modelled; machining still notes only
- [ ] Browser check of generation, layouts, CSV and print (needs the first admin account)

## Phase 11: Quotations & production management ✅ (browser check pending)

### Database
- [x] `20261216210000_quotations_production` (pushed 2026-12-16, types regenerated). Admin-only: `workshop_settings` (singleton:
  company data, currency, default margin/tax, labor/installation/transport rates, validity days, terms; null = not configured),
  `catalog_prices` (supplier cost per material/hardware and unit), `quotation_internals` (pricing config, cost total, internal
  notes), `quotation_item_costs`, `quotation_events`. Customer-facing: `quotations` (number `Q26-0001` + version, status,
  currency, subtotal/discount/tax/total with CHECKs that recompute discount, tax and total, `pricing_complete`, snapshot + project
  version, approval/sent/accepted/rejected/superseded/archived stamps, `shared_with_client`), `quotation_items` (CHECK total =
  round(qty × unit price, 2); null price = missing). RPCs `create_quotation` / `save_quotation_draft` (SECURITY INVOKER, one
  transaction, stale save → 40001, header totals must equal Σ items → 22000). Triggers: only drafts editable (items too), status
  transitions, release needs complete prices + future validity, revisions keep the number and supersede the previous version
- [x] Production: `production_orders` (`PO26-0001`, 10 stages + cancelled, snapshot FK + source project version/input hash copied
  from the snapshot and immutable, approved project + non-blocked snapshot + accepted quotation of the same project required,
  one-step forward/back, completion needs all tasks closed, actual dates stamped), `production_tasks` (stage, assignee, priority,
  planned start ≤ due, `completed_at` stamped), `installations` + `installation_team` (team member overlap → 23P01),
  `production_events` (written by triggers only), RPC `schedule_installation`. Assignees must be active admins or project members
- [x] RLS: quotations admin-only; clients read only quotations explicitly shared after sending (and their items), never costs;
  production for staff with project access or assigned work; leads/designers manage; assignees may only move the stage / update
  their task status and notes (trigger-enforced); events and audit rows only via SECURITY DEFINER triggers
- [x] Fixes pushed 2026-12-16: `20261216213000_production_orders_select_policy` (select policy checks the row's own columns so
  `insert … returning` works for leads/designers), `20261216214000_installation_conflict_check_fix` (trigger read a missing column)
- [x] `supabase/tests/quotation_production_test.sql` passed against the cloud DB (43 checks, rolled back); security advisor: no new
  findings (only pre-existing warnings)

### Application
- [x] `lib/money/decimal.ts`: bigint micro-unit decimals, half-away-from-zero rounding (same as Postgres `round`), money formatting
- [x] Pricing engine (`features/quotations/pricing/engine.ts`): BOM boards per sheet (or m² with waste), edge banding per m,
  hardware per unit (hinges/drawer systems/handles/hardware/accessories), labor hours from parts × min + cabinets × min, installation
  per cabinet/countertop, transport, extra expenses; customer price = round2(cost × (1 + margin)); missing price/margin/currency
  mismatch → null price + issue, never guessed. Totals recomputed server-side on every save and re-checked by the database
- [x] `/quotations` (admin): search (number/customer/project), status, latest/all/archived, sort, pagination; create from a project
  (generated from the latest snapshot only when current and not blocked, else manual draft); draft editor (items, quantities,
  prices, manual items, margin/labor/installation/transport/extras, discount, tax, validity, notes, internal notes, recalculate
  from manufacturing, live totals, unsaved warning); status actions, duplicate, new version (reason), archive/restore, share with
  client; versions with item diff; history. `/admin/pricing`: settings + supplier price list
- [x] PDF: `lib/pdf/simple-pdf.ts` (dependency-free PDF 1.4, Helvetica/WinAnsi) + `features/quotations/pdf/quotation-pdf.ts`
  (`toCustomerDocument` copies customer fields only). Download at `/quotations/[id]/pdf`; nothing is emailed
- [x] `/production` (staff): stage counts, overdue tasks/orders, recently completed, search, group/stage/priority/employee filters,
  sort, pagination, stage board; `/production/new` (approved project, current snapshot, accepted quotation, assignee);
  `/production/[id]`: details, stage control, edit, manufacturing documents of the order's snapshot (open/print/CSV + BOM,
  cutting list, hardware), tasks by stage, installation scheduling, history; warning when the design changed after creation
- [x] Navigation (Quotations admin, Production staff), project modules link to both
- [x] Tests: `tests/quotations.test.ts` (28), `tests/production.test.ts` (11); 429 total passing

### Open items
- [ ] Pre-existing, unrelated: `supabase/tests/rls_access_test.sql` (extended in Phase 4, first run now) fails 1 of 67 checks:
  "employee sees 1 project internals (expected 2)" (project module, untouched here)
- [ ] Browser check of quotation editor, PDF download and production pages (needs the first admin account)
- [ ] Price list only covers catalog rows: preview materials (`preview:*`) have no price until real catalog rows exist
- [ ] Labor model is a simple per-part/per-cabinet minute estimate; no per-operation rates
- [ ] No automatic expiry job: sent quotations past `valid_until` are marked expired manually
- [x] ~~Client portal (viewing shared quotations, "viewed" status by the client) not implemented~~ → Phase 12

## Phase 12: Client portal, approvals & integration 🟡 (code complete; migration NOT yet applied, browser/E2E not run)

### Database (`20261217090000_client_portal`, written, **not pushed**; pending `npm run db:push`, then `npm run db:types`)
- [x] Tightened access: clients no longer read the live design (`rooms`, `walls`, `room_openings`, `room_obstacles`,
  `furniture_items`, `countertops`); `project_versions` only when a published review references the version.
  New helper `private.can_view_project_internal` (admin or project member)
- [x] `design_reviews`: published, immutable snapshot of the canonical design computed by the database
  (`private.project_design_snapshot`, md5 `design_hash`), linked to a new project version and optionally to an exact
  quotation version; statuses awaiting_approval / approved / changes_requested / rejected / superseded. No write policies
- [x] RPC `publish_design_review` (editors): supersedes the open review, records a project version, walks the project to
  *waiting for client approval*, notifies shared clients
- [x] `design_approvals` (append-only): review, project version, quotation version, client, recorded_by, decision, comment,
  design hash. RPC `decide_design_review` (client for themselves; editors on behalf of a shared client); approval →
  project *approved*, changes/rejection → *designing*
- [x] `project_design_state` RPC (staff): is the live design still the published/approved one?
- [x] Production gate trigger: once a project has reviews, a production order needs the latest review approved **and**
  its hash equal to the live design (outdated approvals are never reused silently)
- [x] `project_invitations`: SHA-256 token hash only, ≤ 30 days, single use, revocation (guard trigger), audited.
  RPC `accept_project_invitation`: token + pending + unexpired + matching **confirmed** email; staff refused; role-less
  account gets `client`; creates the `client_shares` row
- [x] `change_requests`: categories/statuses as specified, linked to the review/version (server-set), client reply,
  staff response (stamped), `resolved_in_review_id`; trigger enforces who may change what and the transitions.
  Private storage bucket `change-request-images` (5 MB, PNG/JPEG/WebP, path `<project_id>/…`, select/insert policies)
- [x] `quotation_client_responses` + RPCs `respond_to_quotation` (accept/reject/comment; latest, unexpired, shared
  versions only; never starts production), `mark_quotation_viewed`, `quotation_document_header` (PDF header for clients)
- [x] `notifications` (own rows only, only `read_at` updatable, inserted by SECURITY DEFINER functions/triggers):
  project shared, design published, quotation shared, change-request response, production started / ready for
  installation / completed, installation scheduled/rescheduled/completed, project completed (clients); new/updated
  change requests, design decisions, quotation responses (staff; quotation events admins only)
- [x] `project_timeline` RPC: events only from recorded rows (projects, shares, reviews, approvals, quotation events and
  responses, change requests, production events, installations, completed version); clients get customer-facing events
- [x] `supabase/tests/client_portal_test.sql` written (≈60 checks: isolation, live-design hiding, unpublished versions,
  publish/approve/reapprove, version + quotation references, production gate, invitations expired/revoked/reused/wrong
  email/staff, change-request rules, notifications, quotation acceptance, revoked share, anon). **Not run yet** (needs the migration)

### Application
- [x] Client portal (`/portal`, clients only): dashboard (welcome, active projects with plan thumbnails, status, design and
  quotation status, pending approvals, open quotations, open change requests, latest updates); project page (overview,
  version switcher, 2D plans, furniture with dimensions, selected materials, decision panel, quotations, change requests
  with reference images, timeline); read-only 3D viewer (`/portal/projects/[id]/viewer`) = the existing furniture viewer
  with `canEdit=false` fed by the published snapshot through the same `rowsToDocument`/`rowsToLayout` mappers;
  quotation page (items, discounts, tax, totals, versions, responses, accept/reject/comment, PDF at `/portal/quotations/[id]/pdf`)
- [x] Invitations: `/invite/[token]` (outside the app shell, `no-referrer`, nothing revealed before acceptance)
- [x] Staff (`/projects/[id]/client`, module card on the project page): share/revoke, invitations (link shown once),
  publish with quotation and message, design-changed/approval-current indicators, record decision on behalf of a client,
  change-request status/response/"implemented in version", quotation responses (admins), timeline
- [x] Dashboard `/` (staff): awaiting approval, new feedback, unresolved requests, approved designs, projects needing a new
  approval, expired quotations (admins). Clients are redirected to `/portal`
- [x] Notifications: header bell with unread count, `/notifications` (history, mark read/unread, mark all read)
- [x] Shim removed after type regeneration; set-returning RPC rows typed in `features/portal/types.ts` (generated types lose their nullability)
- [x] Tests: `tests/portal.test.ts` (34: tokens/hash parity with SQL, invitation status/expiry, transitions, decision and
  image validation, error mapping, snapshot → editor documents, PDF privacy, client/staff/notification actions with mocked
  Supabase); `tests/auth.test.ts` navigation updated. `npm run typecheck`, `npm run lint`, `npm test` (463) pass

### Open items / limitations
- [x] Migration `20261217090000_client_portal` applied to the cloud project; `types/database.ts` regenerated
- [x] `client_portal_test.sql` passed against the cloud DB (61 checks, rolled back)
- [ ] Playwright is not installed and there are no test accounts (no admin yet): **no end-to-end tests exist**; the full
  customer → completion workflow has not been run in a browser
- [ ] Projects without any published review keep the old rule (production only needs an approved status), so legacy
  projects are not forced through the client approval workflow
- [ ] No emails/SMS/push: invitation links are copied manually; notifications are in-app only (no realtime refresh)
- [ ] Employees see clients as "Client" (RLS hides client profiles from employees)
- [ ] An image uploaded for a change request whose insert then fails stays in storage (no delete policy)
- [ ] Approvals are design confirmations, not legally binding e-signatures
- [ ] Materials in the portal use the preview catalog names (no materials catalog UI yet)

## Feature: Extend wall cabinets to ceiling ✅ (browser check pending)

- [x] `features/furniture/layout/ceiling-extension.ts` (pure): `newHeight = room ceiling − cabinet elevation − top clearance` per
  cabinet; only `height` changes (plus the top section's height when every section is fixed); the cabinet engine regenerates
  every part (sides, back, doors, flaps, hinge count via `HINGE_RULES`, handles, shelf spacing). Nothing clamped: engine errors
  (e.g. wall height > 1200 mm) and new layout issues (ceiling, beams/obstacles, cabinet mounted above) are reported per cabinet
- [x] Config field `ceilingExtension` (optional, `engines/cabinet/schema.ts`): original height/sections + clearance, used for
  restore; not read by the engine. Stored in `furniture_items.config` through the existing layout save (no migration)
- [x] Editor: "Extend to ceiling" in wall-cabinet properties (clearance, multi-select of the room's wall cabinets, current/new/
  additional height, section and door/hinge changes, warnings/errors, 3D preview via store `preview`, Apply/Cancel; untick restores;
  undo/redo through history). 3D dimensions/collisions come from the regenerated config
- [x] Manufacturing: the changed config changes `manufacturingInputHash`, so the last snapshot shows as outdated; generating
  recalculates cutting list, BOM, banding, hardware and layouts from the new parts
- [x] Tests: `tests/ceiling-extension.test.ts` (19)

### Open items
- [ ] Ceiling = room `ceiling_height_mm`; per-wall `heightMm` (lower walls/slopes) is not used
- [ ] No max door height rule exists in the profiles, so tall doors are only limited by the category height (1200 mm) and hinge rules
- [ ] No project version is created (furniture edits never create versions); manufacturing snapshots are not regenerated
  automatically (outdated flag + "Generate")
- [ ] Browser check in the furniture editor

## Feature: Visual material assignment in the 3D furniture editor ✅ (browser check pending)

- [x] Engine: new material slots `side` (→ body), `door` (doors and flaps → front), `drawerFront` (→ front), `handle` (finish of
  handle hardware); optional in the schema (`.default(null)`), so stored configs stay valid. Per-slot custom colours
  `config.colors` (`#rrggbb`); a slot inherits its fallback's colour only while it has no own material/colour
  (`resolveFinishColor`). Parts carry `finishColor`; coloured board parts get a "Finish colour #…" note (cutting list).
  Geometry unchanged; `ENGINE_VERSION` not bumped (parts only gained slot names/colour)
- [x] Catalog: `materials/load-catalog.ts` loads active `materials` rows (RLS) + `catalog_prices` (admin-only by RLS; others get
  no prices) and merges the preview finishes (a row with a preview id replaces it). Used by the editor page and by
  `saveFurnitureLayout` (unknown ids rejected). Groups: MDF, Melamine, Laminate, Wood, Veneer, High gloss, Matte, Acrylic,
  Glass, Metal, Stone, Countertop (+ Other) mapped from the free-text category; lacquer split by roughness
- [x] Right properties panel, tabs Properties (dimensions/position/configuration) · **Materials & Colors** · **Manufacturing** ·
  Components. Materials & Colors: component list with swatches and inheritance ("Same as cabinet body"), Apply to selected
  component / entire cabinet (body, sides, fronts, doors, drawer fronts, shelves, back; drawer boxes, handles, banding kept),
  visual thumbnail grid (texture image when the row has one, otherwise the catalog colour; glass over a checkerboard), search
  (name, manufacturer, code, colour), groups with counts, details (manufacturer, code, colour, finish, thickness, sheet size,
  texture, price when readable). Colour: palette, native picker, HEX field, recent + saved colours (localStorage, per browser),
  reset to material colour. Picks are previewed in 3D (store `preview`) and only applied on Apply (one undo step) or dropped
  on Cancel. Countertops: same picker with preview/apply. Manufacturing tab: boards per slot/material (area, parts, colour,
  catalog thickness mismatch), banding, note + link to the manufacturing page
- [x] 3D: custom colour replaces the material colour but keeps its surface (sheen/texture); handles use the handle material;
  more categories mapped to surfaces (laminate, acrylic, matte/high gloss, granite/marble, aluminium/steel…); supplier textures
  now load with repeat wrapping + sRGB and are not tinted by the row colour
- [x] Persistence/manufacturing: materials and colours live in `furniture_items.config` (no migration); any change alters
  `manufacturingInputHash`, so the last snapshot shows as outdated and quotations refuse it until recalculated; BOM, cutting
  plans and banding regroup by the new material ids
- [x] Tests: `tests/material-assignment.test.ts` (20: old configs, colour validation, fallbacks, part slots/colour/handle, sizes
  unchanged, component vs whole-cabinet apply, colours per slot, preview/apply/undo, dimension edits keep materials,
  persistence round trip, rendered finishes per type, supplier texture, catalog groups/merge/loader/prices, hash + BOM change);
  existing tests adjusted for the side/door/drawer-front slots. Full suite 502 passed; `tsc` and ESLint clean

### Open items
- [ ] The `materials` table is still empty (checked 2026-12-16) and no texture files/bucket exist: the picker shows only the 8
  preview finishes (colour swatches, no manufacturer/code/price, empty groups disabled). Add catalog rows (and `texture_url`)
  to get real thumbnails and data; there is no admin UI for materials yet
- [ ] Without `texture_url` the 3D view keeps the generic procedural surface pattern per category (labelled in the details as
  "None in catalog"); no normal/roughness/AO map columns exist, so PBR is colour + roughness/metalness/clearcoat/opacity only
- [ ] Countertops have no custom colour (would need a `countertops` column); handle finish is visual + stored, the priced item
  is still the handle hardware product
- [ ] Recent/saved colours are per browser; portal pages still use the preview catalog (clients cannot read `materials`)
- [ ] Browser check of the panel, preview/apply and reload persistence (needs the first admin account)

## Feature: Workshop components from SketchUp ✅ (browser check pending)

- [x] 55 client `.skp` files inventoried (thumbnails, dynamic-component parameters and formulas, materials); see `docs/komponentet-e-punetorise.md`
- [x] Construction profile `punetoria` from the client's formulas: 10 cm rails instead of a top panel on base cabinets
  (`baseTopRails`), 3 mm lesonit back in 7 mm grooves (= width − 22 mm), 1.5 mm front reveal, legs 35 mm in, gola, doors up to 650 mm
- [x] 17 presets (`engines/cabinet/presets.ts`): base, drawers, sink, oven, wire pull-out, corners, middle units, wall units,
  open shelves, fridge and oven towers, tall shelving and drawer units; new type `base_oven`; `tall_storage` allows drawers
- [x] Wall cabinet limits: width up to 1600 mm (open shelves), depth up to 600 mm (units above a fridge)
- [x] Furniture editor library: "Komponentët e punëtorisë" with the client's own pictures; presets resize and regenerate like any cabinet
- [x] Workshop boards (iverica, mediapan, lesonit, gola) and 31 Evora worktop ceramics with textures in the preview catalog
- [x] Tests: `tests/workshop-presets.test.ts` (every preset generates; rails/back/door sizes match the SketchUp formulas)

### Open items
- [ ] Confirm the estimated sizes (Kuti lart 120, open shelves 150/130) and the oven/fridge niche heights with the workshop
- [ ] Add the workshop materials to the `materials` table (sheet size, price) so manufacturing and quotations use them
- [ ] Fixed 3D objects (appliances, decor, doors, windows): export with `scripts/sketchup/eksporto-per-furniflow.rb`, convert with
  `scripts/models/konverto-ne-glb.sh`, then build object placement (library, persistence, 3D)
- [ ] "Kendi i mesit" is L-shaped in SketchUp; built as a blind corner until L-shaped corners exist

## Next phases (not started)

- [ ] User management UI (invite users, assign roles)

## Notes

- Migrations live in `supabase/migrations/` and are applied to the cloud project (MCP or `npm run db:push`).
- After schema changes, regenerate `types/database.ts`.
- Project version snapshots must never include `project_financials` data: clients can read snapshots.
