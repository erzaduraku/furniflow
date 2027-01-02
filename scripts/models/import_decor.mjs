/*
 * Brings the decor of decor.json from Amazon Berkeley Objects (CC BY 4.0) into the project: downloads only the listed
 * models, makes them small (at most 20 000 triangles, 1024 px webp textures), moves the origin to our convention and
 * writes the .glb, the library picture (headless Chrome) and public/models/CREDITS.md.
 *
 *   node scripts/models/import_decor.mjs <folder for the downloads> [id ...]
 *
 * With ids only those models are written. Put the printed bounds into features/furniture/objects/catalog.ts.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { getBounds, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { clearNodeTransform, dedup, flatten, join as joinMeshes, prune, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const SOURCE = "https://amazon-berkeley-objects.s3.amazonaws.com/3dmodels/original";
const OUT = "public/models/objekte";
const PICTURES = "public/library/objekte";
const PICTURE_PX = 256;
const TARGET_TRIANGLES = 19_000;
/** A lamp longer than this gets a shorter cord, so that it hangs well above a worktop in a 2,6 m high room. */
const MAX_LAMP_MM = 950;
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error("Usage: node scripts/models/import_decor.mjs <folder for the downloads> [id ...]");
mkdirSync(folder, { recursive: true });
const list = JSON.parse(readFileSync("scripts/models/decor.json", "utf8"));
const wanted = list.filter((m) => only.length === 0 || only.includes(m.id));

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const mm = (v) => v.map((n) => Math.round(n * 1000));
const primitives = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
const triangles = (doc) => primitives(doc).reduce((sum, p) => sum + (p.getIndices() ?? p.getAttribute("POSITION")).getCount() / 3, 0);

async function download({ source }) {
  const file = join(folder, `${source}.glb`);
  if (!existsSync(file)) {
    const answer = await fetch(`${SOURCE}/${source.at(-1)}/${source}.glb`);
    if (!answer.ok) throw new Error(`${source}: ${answer.status}`);
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
  }
  return file;
}

function movePoints(doc, change) {
  for (const position of new Set(primitives(doc).map((p) => p.getAttribute("POSITION")))) {
    for (let i = 0; i < position.getCount(); i++) position.setElement(i, change(position.getElement(i, [])));
  }
}

async function convert(model) {
  const doc = await io.read(await download(model));
  await doc.transform(dedup(), flatten(), joinMeshes(), weld());
  for (const error of [0.001, 0.003, 0.01]) {
    const now = triangles(doc);
    if (now > TARGET_TRIANGLES + 500) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TARGET_TRIANGLES / now, error }));
  }
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024], quality: 80 }));

  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  for (const node of root.listNodes()) clearNodeTransform(node);
  const { min, max } = getBounds(scene);
  const top = model.kind === "pendant" ? max[1] : min[1];
  movePoints(doc, ([x, y, z]) => [x - min[0], y - top, z - min[2]]);

  const cut = (max[1] - min[1]) - MAX_LAMP_MM / 1000;
  if (model.cordMm && cut > 0) {
    const [from, to] = model.cordMm.map((v) => v / 1000);
    movePoints(doc, ([x, y, z]) => [x, y + cut * Math.min(1, Math.max(0, (-y - from) / (to - from))), z]);
  }

  // Woven seats and the like: holes instead of see-through glass, and seen from both sides.
  if (model.cutout) for (const material of root.listMaterials()) material.setAlphaMode("MASK").setAlphaCutoff(0.5).setDoubleSided(true);

  // Names in the files are the shop's own product codes.
  for (const part of [...root.listNodes(), ...root.listMeshes(), ...root.listMaterials(), ...root.listTextures(), ...root.listAccessors()]) part.setName("");
  for (const texture of root.listTextures()) texture.setURI("");
  root.getAsset().copyright = "Amazon.com, CC BY 4.0, modified";
  const file = `${OUT}/${model.id}.glb`;
  await io.write(file, doc);
  const box = getBounds(scene);
  console.log(`${model.id.padEnd(24)} ${Math.round(triangles(doc))} triangles ${Math.round(statSync(file).size / 1024)} KB  b([${mm(box.min)}], [${mm(box.max)}])`);
}

/** Pictures in the same view as the ones of build_generic_models.py. */
const page = (ids) => `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(${PICTURE_PX * 2}, ${PICTURE_PX * 2});
renderer.toneMapping = T.NeutralToneMapping;
const environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
for (const id of ${JSON.stringify(ids)}) {
  const scene = new T.Scene();
  scene.background = new T.Color("#fff");
  scene.environment = environment;
  const model = (await new GLTFLoader().loadAsync("/model/" + id)).scene;
  scene.add(model);
  const sphere = new T.Box3().setFromObject(model).getBoundingSphere(new T.Sphere());
  const r = sphere.radius * 1.02;
  const camera = new T.OrthographicCamera(-r, r, r, -r, 0.01, 50);
  camera.position.copy(sphere.center).add(new T.Vector3(-0.75, 0.55, 1.15).setLength(10));
  camera.lookAt(sphere.center);
  renderer.render(scene, camera);
  await fetch("/picture/" + id, { method: "POST", body: await new Promise((done) => renderer.domElement.toBlob(done)) });
}
await fetch("/done", { method: "POST" });
</script>`;

async function takePictures(models) {
  const ids = models.map((m) => m.id);
  const profile = mkdtempSync(join(tmpdir(), "decor-"));
  let chrome;
  await new Promise((done, failed) => {
    const server = createServer(async (request, response) => {
      const [, kind, ...rest] = new URL(request.url, "http://localhost").pathname.split("/");
      const path = rest.join("/");
      if (kind === "picture" && ids.includes(path)) {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        await sharp(Buffer.concat(chunks)).resize(PICTURE_PX).png({ palette: true, quality: 90 }).toFile(`${PICTURES}/${path}.png`);
      } else if (kind === "three" && /^[\w./-]+$/.test(path) && !path.includes("..")) {
        response.setHeader("content-type", "text/javascript");
        response.write(readFileSync(resolve("node_modules/three", path)));
      } else if (kind === "model" && ids.includes(path)) {
        response.write(readFileSync(`${OUT}/${path}.glb`));
      } else if (kind === "") {
        response.setHeader("content-type", "text/html");
        response.write(page(ids));
      } else if (kind === "done") {
        server.close();
        done();
      }
      response.end();
    }).listen(0, "127.0.0.1", () => {
      chrome = execFile(CHROME, ["--headless=new", "--enable-unsafe-swiftshader", `--user-data-dir=${profile}`, "--remote-debugging-port=0", `http://127.0.0.1:${server.address().port}/`]);
      chrome.on("error", failed);
    });
    setTimeout(() => failed(new Error("The pictures were not made in time.")), 180_000).unref();
  }).finally(() => chrome?.kill());
  await new Promise((done) => setTimeout(done, 1000));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}

function writeCredits() {
  const rows = list.map((m) => `| \`objekte/${m.id}.glb\` | ${m.name} | ${m.source} |`);
  writeFileSync(
    "public/models/CREDITS.md",
    `# Credits

Written by \`scripts/models/import_decor.mjs\`. Models that are not listed here were made for FurniFlow.

## Amazon Berkeley Objects

- Source: https://amazon-berkeley-objects.s3.amazonaws.com/index.html
- Author of the 3D models: Amazon.com
- Dataset built by: Matthieu Guillaumin (Amazon.com), Thomas Dideriksen (Amazon.com), Kenan Deng (Amazon.com), Himanshu Arora (Amazon.com), Jasmine Collins (UC Berkeley), Jitendra Malik (UC Berkeley)
- Licence: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/
- Changes: fewer triangles, smaller textures, new origin, removed names; the cords of long lamps are shorter.

| File | Name in FurniFlow | Source id |
| --- | --- | --- |
${rows.join("\n")}
`,
  );
}

for (const model of wanted) await convert(model);
await takePictures(wanted);
writeCredits();
process.exit();
