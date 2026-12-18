#!/usr/bin/env bash
# Converts SketchUp .obj exports (from scripts/sketchup/eksporto-per-furniflow.rb) to optimized .glb files
# for the FurniFlow 3D view (meshopt + textures at most 1024 px).
#
#   bash scripts/models/konverto-ne-glb.sh <furniflow_obj-folder> [public/models/objekte]
#
# Requires Node.js; the tools are fetched with npx (obj2gltf, @gltf-transform/cli), not added to package.json.
set -euo pipefail

IN="${1:?Pass the furniflow_obj folder}"
OUT="${2:-public/models/objekte}"
mkdir -p "$OUT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

shopt -s nullglob
for obj in "$IN"/*/*.obj "$IN"/*.obj; do
  name="$(basename "$obj" .obj)"
  slug="$(printf '%s' "$name" | iconv -f utf-8 -t ascii//TRANSLIT 2>/dev/null | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g')"
  echo "→ $name  ($slug.glb)"
  npx --yes obj2gltf@3 -i "$obj" -o "$TMP/$slug.glb"
  npx --yes @gltf-transform/cli@4 optimize "$TMP/$slug.glb" "$OUT/$slug.glb" --compress meshopt --texture-size 1024
done
echo "Gati: $(ls "$OUT"/*.glb 2>/dev/null | wc -l) modele në $OUT"
