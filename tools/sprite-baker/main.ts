import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import type { TFramePoint } from "../../src/art/sheet";
import type { TBakeJob } from "./jobs";

import { invariant } from "@eoussama/core";
import {
  AnimationMixer,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  LoopOnce,
  LoopRepeat,
  Mesh,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { DIRECTION_COUNT, directionAngle, framePosition, layoutSheet, sheetFrame } from "../../src/art/sheet";
import { BAKE_JOBS, CAMERA_ELEVATION, OUTLINE, PIXELS_PER_UNIT, PORTRAIT } from "./jobs";
import { outline } from "./outline";
import { SPRITE_BAKER_ROUTE } from "./route";



/**
 * Sheets are saved as WebP: far smaller than PNG for the same look, transparency included.
 */
const IMAGE_QUALITY = 0.9;

const logElement = document.getElementById("log");
const previewElement = document.getElementById("preview");

invariant(logElement && previewElement instanceof HTMLCanvasElement, "The baker page is missing its log or preview");

const log: HTMLElement = logElement;
const preview: HTMLCanvasElement = previewElement;
const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });

renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

const loader = new GLTFLoader();

/**
 * Writes a line to the page log.
 *
 * @param message The line
 */
function write(message: string): void {
  log.textContent += `${message}\n`;
  log.scrollTop = log.scrollHeight;
}

/**
 * Builds the shared three-quarter camera: orthographic, looking down at the elevation angle,
 * so screen right is world +X and screen down is world +Z.
 *
 * @param job The job, whose view size and height frame the camera
 * @returns The camera
 */
function createCamera(job: TBakeJob): OrthographicCamera {
  const half = job.viewSize / 2;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
  const elevation = (CAMERA_ELEVATION * Math.PI) / 180;
  const focus = job.height * 0.45;

  camera.position.set(0, focus + Math.sin(elevation) * 20, Math.cos(elevation) * 20);
  camera.lookAt(0, focus, 0);
  camera.updateMatrixWorld();

  return camera;
}

/**
 * Builds a scene lit the same way for every job, with an invisible ground that only shows the
 * shadows falling on it, so baked characters carry a soft shadow at their feet.
 *
 * @returns The scene
 */
function createScene(): Scene {
  const scene = new Scene();
  // A soft sky-and-ground fill keeps the kit's flat colors; the key light comes from the
  // camera's side, so faces turned toward the player are lit.
  const key = new DirectionalLight(0xFFFFFF, 1.6);
  const ground = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.32 }));

  key.position.set(-2, 5, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  key.shadow.camera.updateProjectionMatrix();
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(new HemisphereLight(0xFFFFFF, 0x6B6157, 2.2), key, ground);

  return scene;
}

/**
 * Scales a model to a height, centers it, and stands it on the ground.
 *
 * @param gltf The loaded model
 * @param height The height to scale to, in world units
 */
function normalize(gltf: GLTF, height: number): void {
  const model = gltf.scene;
  const box = new Box3().setFromObject(model);

  model.scale.multiplyScalar(height / (box.max.y - box.min.y));

  const scaled = new Box3().setFromObject(model);
  const center = scaled.getCenter(new Vector3());

  model.position.set(-center.x, -scaled.min.y, -center.z);
}

/**
 * Finds where a point above the model's feet lands in a frame.
 *
 * @param camera The camera
 * @param frameSize The frame size, in pixels
 * @param height How far above the ground, in world units: 0 for the feet
 * @returns The point, in frame pixels
 */
function framePoint(camera: OrthographicCamera, frameSize: number, height: number): TFramePoint {
  const point = new Vector3(0, height, 0).project(camera);

  return { x: Math.round(((point.x + 1) / 2) * frameSize), y: Math.round(((1 - point.y) / 2) * frameSize) };
}

/**
 * Bakes one job into a sheet image and its layout, and saves both.
 *
 * @param job The job
 * @returns When the sheet is saved
 */
async function bake(job: TBakeJob): Promise<void> {
  const gltf = await loader.loadAsync(job.model);
  const scene = createScene();
  const camera = createCamera(job);
  const mixer = new AnimationMixer(gltf.scene);
  const frameSize = Math.round(job.viewSize * PIXELS_PER_UNIT);

  renderer.setSize(frameSize, frameSize);
  normalize(gltf, job.height);

  // Turn a pivot at the feet, not the model, whose own origin may sit anywhere.
  const pivot = new Group();

  pivot.add(gltf.scene);
  scene.add(pivot);
  gltf.scene.traverse((object) => {
    object.castShadow = true;
  });

  // The body point sits at chest height, where shots come from and land.
  const layout = layoutSheet(job.animations, frameSize, framePoint(camera, frameSize, 0), framePoint(camera, frameSize, job.height * 0.55));
  const atlas = document.createElement("canvas");
  const frame = document.createElement("canvas");

  atlas.width = layout.columns * frameSize;
  atlas.height = layout.rows * frameSize;
  frame.width = frameSize;
  frame.height = frameSize;

  const atlasContext = atlas.getContext("2d");
  const frameContext = frame.getContext("2d", { willReadFrequently: true });

  invariant(atlasContext && frameContext, "Could not create the baking canvases");

  for (const spec of job.animations) {
    const clip = gltf.animations.find(candidate => spec.clip.test(candidate.name));

    invariant(clip, `${job.name}: no clip matches ${spec.clip} (clips: ${gltf.animations.map(c => c.name).join(", ")})`);

    const placed = layout.animations[spec.name];

    invariant(placed, `${job.name}: ${spec.name} is missing from the layout`);

    mixer.stopAllAction();

    const action = mixer.clipAction(clip);

    action.setLoop(spec.loop ? LoopRepeat : LoopOnce, Infinity);
    action.clampWhenFinished = true;
    action.play();

    for (let direction = 0; direction < DIRECTION_COUNT; direction++) {
      const angle = directionAngle(direction);

      // Screen angle → world heading (x right, z toward the camera), then the yaw that faces it.
      pivot.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle)) + (job.yawOffset ?? 0);

      for (let index = 0; index < spec.frames; index++) {
        const progress = spec.loop ? index / spec.frames : index / Math.max(1, spec.frames - 1);

        mixer.setTime(clip.duration * progress);
        renderer.render(scene, camera);

        frameContext.clearRect(0, 0, frameSize, frameSize);
        frameContext.drawImage(renderer.domElement, 0, 0);

        const pixels = frameContext.getImageData(0, 0, frameSize, frameSize);

        outline(pixels.data, frameSize, frameSize, OUTLINE.thickness, OUTLINE.color);

        const position = framePosition(layout, sheetFrame(placed, direction, index));

        atlasContext.putImageData(pixels, position.x, position.y);
      }
    }
  }

  await save(job.name, atlas, [
    { path: `${job.name}.webp`, content: atlas.toDataURL("image/webp", IMAGE_QUALITY) },
    { path: `${job.name}.json`, content: `${JSON.stringify(layout, null, 2)}\n` },
  ]);
}

/**
 * Bakes the close-up still the app icon is made from.
 *
 * @returns When the portrait is saved
 */
async function bakePortrait(): Promise<void> {
  const gltf = await loader.loadAsync(PORTRAIT.model);
  const scene = createScene();
  const mixer = new AnimationMixer(gltf.scene);
  const half = PORTRAIT.viewSize / 2;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
  const elevation = (PORTRAIT.elevation * Math.PI) / 180;
  const pivot = new Group();

  normalize(gltf, PORTRAIT.height);
  pivot.add(gltf.scene);
  pivot.rotation.y = Math.atan2(Math.cos(PORTRAIT.angle), Math.sin(PORTRAIT.angle));
  scene.add(pivot);
  camera.position.set(0, PORTRAIT.focusHeight + Math.sin(elevation) * 20, Math.cos(elevation) * 20);
  camera.lookAt(0, PORTRAIT.focusHeight, 0);
  camera.updateMatrixWorld();

  const clip = gltf.animations.find(candidate => PORTRAIT.clip.test(candidate.name));

  invariant(clip, `${PORTRAIT.name}: no clip matches ${PORTRAIT.clip}`);
  mixer.clipAction(clip).play();
  mixer.setTime(clip.duration * PORTRAIT.progress);

  renderer.setSize(PORTRAIT.size, PORTRAIT.size);
  renderer.render(scene, camera);

  const image = document.createElement("canvas");

  image.width = PORTRAIT.size;
  image.height = PORTRAIT.size;

  const context = image.getContext("2d", { willReadFrequently: true });

  invariant(context, "Could not create the portrait canvas");
  context.drawImage(renderer.domElement, 0, 0);

  const pixels = context.getImageData(0, 0, PORTRAIT.size, PORTRAIT.size);

  outline(pixels.data, PORTRAIT.size, PORTRAIT.size, PORTRAIT.outline.thickness, PORTRAIT.outline.color);
  context.putImageData(pixels, 0, 0);

  await save(PORTRAIT.name, image, [{ path: `${PORTRAIT.name}.png`, content: image.toDataURL("image/png") }]);
}

/**
 * Shows a baked image and saves its files.
 *
 * @param name The job name, for the log
 * @param image The image, shown as the preview
 * @param files The files to save
 * @returns When the files are saved
 */
async function save(name: string, image: HTMLCanvasElement, files: readonly { path: string; content: string }[]): Promise<void> {
  preview.width = image.width;
  preview.height = image.height;
  preview.getContext("2d")?.drawImage(image, 0, 0);

  const response = await fetch(SPRITE_BAKER_ROUTE, { method: "POST", body: JSON.stringify(files) });

  if (!response.ok) {
    throw new Error(`${name}: saving failed: ${await response.text()}`);
  }

  write(`${name}: saved ${(await response.json() as { saved: string[] }).saved.join(", ")} (${image.width}×${image.height})`);
}

/**
 * Lists every job's animation clips, to map them in `jobs.ts`.
 *
 * @returns When every model is listed
 */
async function inspect(): Promise<void> {
  for (const job of BAKE_JOBS) {
    const gltf = await loader.loadAsync(job.model);

    write(`${job.name}: ${gltf.animations.map(clip => `${clip.name} (${clip.duration.toFixed(2)}s)`).join(", ")}`);
  }
}

/**
 * Runs an action from a button, logging any failure.
 *
 * @param action The action
 * @returns A click handler
 */
function run(action: () => Promise<void>): () => void {
  return () => {
    action().catch((error: unknown) => write(`Failed: ${error instanceof Error ? error.message : String(error)}`));
  };
}

document.getElementById("inspect")?.addEventListener("click", run(inspect));
document.getElementById("portrait")?.addEventListener("click", run(async () => {
  await bakePortrait();
  write("Done.");
}));
document.getElementById("bake")?.addEventListener("click", run(async () => {
  for (const job of BAKE_JOBS) {
    write(`${job.name}: baking…`);
    await bake(job);
  }

  write("Done.");
}));
