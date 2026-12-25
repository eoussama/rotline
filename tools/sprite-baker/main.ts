import type { TNullable } from "@eoussama/core";
import type { Material, Object3D } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import type { TLookFrame } from "../../src/art/look-sheet";
import type { TFramePoint, TSheetData, TSheetFrame } from "../../src/art/sheet";
import type { TFrontStep } from "../../src/core/props";
import type { TBakeJob, TClipSpec, TDefenseJob, TIconJob, TPortraitJob } from "./jobs";
import type { THeldArt } from "./kit";
import type { TCarJob } from "./map-jobs";
import type { TCrop } from "./reach";
import type { TPieceBuilder } from "./set-pieces";

import type { TPixelBox } from "./trim";
import type { TWallModel } from "./wall-pieces";
import { invariant, isDefined } from "@eoussama/core";
import {
  AnimationMixer,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  PropertyBinding,
  Quaternion,
  Scene,
  ShadowMaterial,
  Sphere,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from "three";

import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MTLLoader } from "three/addons/loaders/MTLLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { directionAngle, FRAME_PADDING, layoutAnimations, MAX_SHEET_SIZE, packFrames, sheetFrame } from "../../src/art/sheet";
import { CHARACTER_SCALE } from "../../src/art/wardrobe";
import { WALL_TIERS } from "../../src/content/building";
import { PART_IDS } from "../../src/content/getaway";
import { GORE_POSES, goreNames } from "../../src/content/gore";
import { EDGES } from "../../src/core/building";
import { CAR_FACES } from "../../src/core/car-marks";
import { writeSteps } from "../../src/core/props";
import { CAMERA_ELEVATION, SLANT } from "../../src/core/slant";
import { SETTINGS } from "../../src/settings";
import { CAR_HEADINGS } from "../../src/world/cars";
import { partModel } from "./boat-parts";
import { findSpots } from "./car-spots";
import { BAKE_JOBS, DEFENSE_JOBS, GORE_MODELS, GORE_PIXELS_PER_UNIT, GORE_TURNS, ICON_JOBS, OUTLINE, PIXELS_PER_UNIT, PORTRAITS } from "./jobs";
import { HELD, MADE, WEAPONS } from "./kit";
import { CAR_JOBS, GROUND_PIECES, MAP_ART_FOLDER, MAP_PIXELS_PER_UNIT, MAP_TILE_PIXELS, PROP_JOBS, STREET_TILES } from "./map-jobs";
import { dress, WORN } from "./outfits";
import { outline } from "./outline";
import { crownOf, tipOf } from "./reach";
import { SPRITE_BAKER_ROUTE } from "./route";
import { heldModel } from "./set-pieces";

import { frontSteps } from "./steps";
import { touchesEdge, visibleBox } from "./trim";
import { gateModels, TILE_UNITS, wallModels } from "./wall-pieces";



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
const textures = new TextureLoader();

/**
 * The name of the invisible ground that catches shadows, to find it in a scene.
 */
const SHADOW_GROUND = "shadow-ground";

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
 * Builds a scene lit the same way for every job, optionally with an invisible ground that only
 * shows the shadows falling on it, so baked characters carry a soft shadow at their feet.
 *
 * @param shadow Whether to catch a ground shadow
 * @param extent How wide the shadow-catching ground is, in world units
 * @returns The scene
 */
function createScene(shadow = true, extent = 8): Scene {
  const scene = new Scene();
  // A soft sky-and-ground fill keeps the kit's flat colors; the key light comes from the
  // camera's side, so faces turned toward the player are lit.
  const key = new DirectionalLight(0xFFFFFF, 1.6);
  const ground = new Mesh(new PlaneGeometry(extent, extent), new ShadowMaterial({ opacity: 0.32 }));

  key.position.set(-2, 5, 6);
  key.castShadow = true;
  // The same shadow sharpness at any extent: 128 shadow pixels per world unit.
  key.shadow.mapSize.set(extent * 128, extent * 128);
  key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -extent / 2, right: extent / 2, top: extent / 2, bottom: -extent / 2 });
  key.shadow.camera.updateProjectionMatrix();
  ground.name = SHADOW_GROUND;
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(new HemisphereLight(0xFFFFFF, 0x6B6157, 2.2), key);

  if (shadow) {
    scene.add(ground);
  }

  return scene;
}

/**
 * Scales a model to a height, centers it, and stands it on the ground.
 *
 * @param gltf The loaded model
 * @param height The height to scale to, in world units
 * @param measure The mesh that sets the scale and placement; defaults to the whole model
 */
function normalize(gltf: GLTF, height: number, measure?: string): void {
  const model = gltf.scene;
  const reference = isDefined(measure) ? model.getObjectByName(measure) : model;

  invariant(reference, `The model has no "${measure}" mesh to measure`);

  const box = new Box3().setFromObject(reference);

  model.scale.multiplyScalar(height / (box.max.y - box.min.y));
  model.updateMatrixWorld(true);

  const scaled = new Box3().setFromObject(reference);
  const center = scaled.getCenter(new Vector3());

  model.position.set(-center.x, -scaled.min.y, -center.z);
}

/**
 * Finds the first ancestor of an object, itself included, whose name is in a list.
 *
 * @param object The object
 * @param names The names to look for
 * @returns The matching name, or `null`
 */
function namedAncestor(object: Object3D, names: readonly string[]): TNullable<string> {
  for (let current: TNullable<Object3D> = object; current; current = current.parent) {
    if (names.includes(current.name)) {
      return current.name;
    }
  }

  return null;
}

/**
 * Shows only the job's meshes, and turns its occluders invisible but still in the way: they
 * write depth without color, so they hide whatever is drawn behind them.
 *
 * @param root The model
 * @param job The job
 */
function selectMeshes(root: Object3D, job: Pick<TBakeJob, "meshes" | "occluders">): void {
  if (!isDefined(job.meshes)) {
    return;
  }

  const occluders = job.occluders ?? [];
  const kept = [...job.meshes, ...occluders, WORN];

  root.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }

    const owner = namedAncestor(object, kept);

    object.visible = isDefined(owner);

    if (isDefined(owner) && occluders.includes(owner)) {
      const materials = (Array.isArray(object.material) ? object.material : [object.material]) as Material[];
      const hidden = materials.map((material) => {
        const copy = material.clone();

        copy.colorWrite = false;

        return copy;
      });

      object.material = Array.isArray(object.material) ? hidden : hidden[0] ?? object.material;
      object.renderOrder = -1;
    }
  });
}

/**
 * Writes a sheet layout as JSON, one frame per line and its other points on one, so the file stays
 * readable.
 *
 * @param sheet The layout
 * @returns The JSON text
 */
function sheetJson(sheet: TSheetData): string {
  const { tips, hands, ...rest } = sheet;
  const frames = sheet.frames.map(frame => `    ${JSON.stringify(frame)}`).join(",\n");
  const points = Object.entries({ tips, hands }).flatMap(([name, found]) => (found ? [`"${name}": ${JSON.stringify(found)},\n  `] : [])).join("");

  return `${JSON.stringify({ ...rest, frames: [] }, null, 2).replace("\"frames\": []", `${points}"frames": [\n${frames}\n  ]`)}\n`;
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
 * Turns bones to point set ways, over whatever the clip posed: each bone's length runs along its
 * own y axis, which is swung onto the way it should point.
 *
 * @param model The model
 * @param reach Each bone's name and the way it points, in the model's space, parents first
 */
function reachBones(model: Object3D, reach: NonNullable<TClipSpec["reach"]>): void {
  const modelTurn = model.getWorldQuaternion(new Quaternion());

  for (const [name, [x, y, z]] of Object.entries(reach)) {
    // The loader strips dots and such from node names.
    const bone = model.getObjectByName(PropertyBinding.sanitizeNodeName(name));

    invariant(bone?.parent, `No bone named ${name}`);
    model.updateMatrixWorld(true);

    const turned = bone.getWorldQuaternion(new Quaternion());
    const along = new Vector3(0, 1, 0).applyQuaternion(turned);
    const wanted = new Vector3(x, y, z).normalize().applyQuaternion(modelTurn);
    const world = new Quaternion().setFromUnitVectors(along, wanted).multiply(turned);

    bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(world));
  }

  model.updateMatrixWorld(true);
}

/**
 * Bakes one job into a sheet image and its layout, and saves both.
 *
 * @param job The job
 * @returns When the sheet is saved
 */
async function bake(job: TBakeJob): Promise<void> {
  const gltf = await loader.loadAsync(job.model);
  const scene = createScene(job.shadow ?? true);
  const camera = createCamera(job);
  const mixer = new AnimationMixer(gltf.scene);
  const frameSize = Math.round(job.viewSize * PIXELS_PER_UNIT);

  renderer.setSize(frameSize, frameSize);
  normalize(gltf, job.height, job.measure);

  if (job.outfit) {
    await dress(gltf.scene, job.outfit, loadModel);
  }

  if (job.holds) {
    await hold(gltf.scene, job.holds);
  }

  selectMeshes(gltf.scene, job);

  // Turn a pivot at the feet, not the model, whose own origin may sit anywhere.
  const pivot = new Group();

  pivot.add(gltf.scene);
  scene.add(pivot);
  gltf.scene.traverse((object) => {
    object.castShadow = true;
  });

  const feet = framePoint(camera, frameSize, 0);
  // The body point sits at chest height, where shots come from and land.
  const chest = framePoint(camera, frameSize, job.height * 0.55);
  const { animations, frameCount } = layoutAnimations(job.animations, job.directions);
  const crops: { pixels: ImageData; left: number; top: number }[] = [];
  const clipped: string[] = [];
  const frame = document.createElement("canvas");

  frame.width = frameSize;
  frame.height = frameSize;

  const frameContext = frame.getContext("2d", { willReadFrequently: true });

  invariant(frameContext, "Could not create the baking canvas");

  for (const spec of job.animations) {
    const clip = gltf.animations.find(candidate => spec.clip.test(candidate.name));

    invariant(clip, `${job.name}: no clip matches ${spec.clip} (clips: ${gltf.animations.map(c => c.name).join(", ")})`);

    const placed = animations[spec.name];

    invariant(placed, `${job.name}: ${spec.name} is missing from the layout`);

    mixer.stopAllAction();

    const action = mixer.clipAction(clip);
    let clippedFrames = 0;

    action.setLoop(spec.loop ? LoopRepeat : LoopOnce, Infinity);
    action.clampWhenFinished = true;

    for (let direction = 0; direction < job.directions; direction++) {
      const angle = directionAngle(direction, job.directions);

      // Screen angle → world heading (x right, z toward the camera), then the yaw that faces it.
      pivot.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle)) + (job.yawOffset ?? 0);

      for (let index = 0; index < spec.frames; index++) {
        const progress = spec.loop ? index / spec.frames : index / Math.max(1, spec.frames - 1);

        // Restart the clip for every frame: a one-shot clip that reached its end stays paused,
        // which would freeze every later direction on its last pose.
        action.reset().play();
        mixer.setTime(clip.duration * progress);

        if (spec.reach) {
          reachBones(gltf.scene, spec.reach);
        }

        renderer.render(scene, camera);

        frameContext.clearRect(0, 0, frameSize, frameSize);
        frameContext.drawImage(renderer.domElement, 0, 0);

        const pixels = frameContext.getImageData(0, 0, frameSize, frameSize);

        outline(pixels.data, frameSize, frameSize, OUTLINE.thickness, OUTLINE.color);
        frameContext.putImageData(pixels, 0, 0);

        // Keep only the visible pixels; a frame showing nothing keeps one empty pixel at the feet.
        const box = visibleBox(pixels.data, frameSize, frameSize) ?? { x: feet.x, y: feet.y, width: 1, height: 1 };

        if (touchesEdge(box, frameSize, frameSize)) {
          clippedFrames++;
        }

        crops[sheetFrame(placed, direction, index)] = {
          pixels: frameContext.getImageData(box.x, box.y, box.width, box.height),
          left: box.x - feet.x,
          top: box.y - feet.y,
        };
      }
    }

    if (clippedFrames > 0) {
      clipped.push(`${spec.name} (${clippedFrames} frames)`);
    }
  }

  invariant(crops.length === frameCount, `${job.name}: baked ${crops.length} of ${frameCount} frames`);

  const packed = packFrames(crops.map(crop => crop.pixels), MAX_SHEET_SIZE, FRAME_PADDING);

  invariant(packed.height <= MAX_SHEET_SIZE, `${job.name}: the sheet is ${packed.height} px tall, over the ${MAX_SHEET_SIZE} px limit`);

  const atlas = document.createElement("canvas");

  atlas.width = packed.width;
  atlas.height = packed.height;

  const atlasContext = atlas.getContext("2d");

  invariant(atlasContext, "Could not create the sheet canvas");

  const frames: TSheetFrame[] = crops.map((crop, index) => {
    const { x, y } = packed.positions[index] ?? { x: 0, y: 0 };

    atlasContext.putImageData(crop.pixels, x, y);

    return { x, y, width: crop.pixels.width, height: crop.pixels.height, left: crop.left, top: crop.top };
  });

  // Where a gun shoots from, and where what a survivor carries rests, in each direction.
  const points = (pose: string, find: (crop: TCrop, angle: number) => TFramePoint): TFramePoint[] | undefined => {
    const placed = animations[pose];

    return placed && Array.from({ length: job.directions }, (_, direction) => {
      const crop = crops[sheetFrame(placed, direction, 0)];

      invariant(crop, `${job.name}: ${pose} is missing direction ${direction}`);

      return find(crop, directionAngle(direction, job.directions));
    });
  };

  if (clipped.length > 0) {
    write(`${job.name}: cut off at the frame edge in ${clipped.join(", ")}; raise its viewSize`);
  }

  await save(job.name, atlas, [
    { path: `${job.name}.webp`, content: atlas.toDataURL("image/webp", IMAGE_QUALITY) },
    { path: `${job.name}.json`, content: sheetJson({ width: packed.width, height: packed.height, body: { x: chest.x - feet.x, y: chest.y - feet.y }, directions: job.directions, tips: job.occluders && points("idle", tipOf), hands: points("carryIdle", crownOf), frames, animations }) },
  ]);
}

/**
 * Where the kit's weapons sit on the finger bone they hang from, for characters it gives none.
 */
const KIT_GRIP = { bone: "Middle1.L", position: new Vector3(0.0116, 0.1046, -0.0458), quaternion: new Quaternion(0.43, 0.56, 0.44, 0.56).normalize() };

/**
 * How a held model is turned to lie as the kit's own do. The gun pack's guns stand with their top
 * along y and the kit's lie with it along z; a blade's length runs along z with its edge along x.
 */
const GRIPS: Readonly<Record<NonNullable<THeldArt["grip"]>, Quaternion>> = {
  gun: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2),
  blade: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0))),
};

/**
 * Puts a weapon from outside the kit in a character's hand, where the kit weapon it's held like
 * sits: on the same finger bone, at the same grip, turned so its top lies the way the kit's
 * weapons' does, and scaled to the length it's held at.
 *
 * @param root The character's model
 * @param art The weapon
 * @returns When it's in hand
 */
async function hold(root: Object3D, art: THeldArt): Promise<void> {
  const kit = root.getObjectByName(art.like);
  const hand = kit?.parent ?? root.getObjectByName(PropertyBinding.sanitizeNodeName(KIT_GRIP.bone));

  invariant(hand, `The character has no hand to hold ${art.like} in`);

  const model = await heldModel(art, loadModel);
  const held = new Group();

  // Parts fitted to a gun don't shrink it.
  const span: unknown = model.userData.span;

  model.scale.setScalar(art.length / (typeof span === "number" ? span : new Box3().setFromObject(model).getSize(new Vector3()).x));
  model.quaternion.copy(GRIPS[art.grip ?? "gun"]);
  held.name = HELD;
  held.position.copy(kit?.position ?? KIT_GRIP.position);
  held.quaternion.copy(kit?.quaternion ?? KIT_GRIP.quaternion);
  held.scale.copy(kit?.scale ?? new Vector3(1, 1, 1));
  held.add(model);
  hand.add(held);
}

/**
 * Bakes a weapon icon: the model seen down its thinnest side, its length running across the
 * image, outlined like the characters.
 *
 * @param job The job
 * @returns When the icon is saved
 */
async function bakeIcon(job: TIconJob): Promise<void> {
  const model = typeof job.art === "string" ? (await loader.loadAsync(`${WEAPONS}/${job.art}.gltf`)).scene : await heldModel(job.art, loadModel);
  const scene = createScene(false);
  const box = new Box3().setFromObject(model);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  // Axes from thinnest to longest: look down the thinnest, with the middle one pointing up. A gun with
  // parts fitted lies along x and stands along y, however wide a bipod's legs make it.
  const axes = ([new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(1, 0, 0)] as const)
    .map(axis => ({ axis, extent: Math.abs(axis.dot(size)) }));

  if (typeof job.art === "string" || !job.art.parts) {
    axes.sort((a, b) => a.extent - b.extent);
  }

  const [thinnest, middle, longest] = axes;

  invariant(thinnest && middle && longest, "Could not sort the model's axes");

  const half = (longest.extent / 2) * 1.12;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.01, 100);

  // Models from outside the kit point along +x: keep that way pointing right, whichever side is thinnest.
  const right = thinnest.axis.clone().negate().cross(middle.axis);

  camera.position.copy(center).addScaledVector(thinnest.axis, job.turned ? -10 : 10);
  camera.up.copy(middle.axis).multiplyScalar(typeof job.art !== "string" && right.dot(longest.axis) < 0 ? -1 : 1);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  scene.add(model);

  renderer.setSize(job.size, job.size);
  renderer.render(scene, camera);

  const image = document.createElement("canvas");

  image.width = job.size;
  image.height = job.size;

  const context = image.getContext("2d", { willReadFrequently: true });

  invariant(context, "Could not create the icon canvas");
  context.drawImage(renderer.domElement, 0, 0);

  const pixels = context.getImageData(0, 0, job.size, job.size);

  outline(pixels.data, job.size, job.size, 2, OUTLINE.color);
  context.putImageData(pixels, 0, 0);

  await save(job.name, image, [{ path: `${job.name}.png`, content: image.toDataURL("image/png") }]);
}

/**
 * Bakes a close-up still of a character.
 *
 * @param job The portrait
 * @returns When the portrait is saved
 */
async function bakePortrait(job: TPortraitJob): Promise<void> {
  const gltf = await loader.loadAsync(job.model);
  const scene = createScene();
  const mixer = new AnimationMixer(gltf.scene);
  const half = job.viewSize / 2;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
  const elevation = (job.elevation * Math.PI) / 180;
  const pivot = new Group();

  normalize(gltf, job.height);

  if (job.outfit) {
    await dress(gltf.scene, job.outfit, loadModel);
  }

  selectMeshes(gltf.scene, job);
  pivot.add(gltf.scene);
  pivot.rotation.y = Math.atan2(Math.cos(job.angle), Math.sin(job.angle));
  scene.add(pivot);
  const side = job.focusSide ?? 0;

  camera.position.set(side, job.focusHeight + Math.sin(elevation) * 20, Math.cos(elevation) * 20);
  camera.lookAt(side, job.focusHeight, 0);
  camera.updateMatrixWorld();

  const clip = gltf.animations.find(candidate => job.clip.test(candidate.name));

  invariant(clip, `${job.name}: no clip matches ${job.clip}`);
  mixer.clipAction(clip).play();
  mixer.setTime(clip.duration * job.progress);

  renderer.setSize(job.size, job.size);
  renderer.render(scene, camera);

  const image = document.createElement("canvas");

  image.width = job.size;
  image.height = job.size;

  const context = image.getContext("2d", { willReadFrequently: true });

  invariant(context, "Could not create the portrait canvas");
  context.drawImage(renderer.domElement, 0, 0);

  const pixels = context.getImageData(0, 0, job.size, job.size);

  outline(pixels.data, job.size, job.size, job.outline.thickness, job.outline.color);
  context.putImageData(pixels, 0, 0);

  await save(job.name, image, [{ path: `${job.name}.png`, content: image.toDataURL("image/png") }]);
}

/**
 * Bakes every gore piece the gore cutter made, each in a few tumbled poses, outlined like the
 * characters, into one sheet: `gore.png`, with `gore.json` listing each piece's poses in it.
 *
 * @returns When the sheet is saved
 */
async function bakeGore(): Promise<void> {
  const elevation = (CAMERA_ELEVATION * Math.PI) / 180;
  const names = goreNames();
  const crops: ImageData[] = [];
  const frame = document.createElement("canvas");
  const frameContext = frame.getContext("2d", { willReadFrequently: true });

  invariant(frameContext, "Could not create the gore canvas");

  for (const name of names) {
    const gltf = await loader.loadAsync(`${GORE_MODELS}/${name}.glb`);

    for (const [x, y, z] of GORE_TURNS.slice(0, GORE_POSES)) {
      const scene = createScene(false);
      const holder = new Group();

      holder.add(gltf.scene);
      holder.rotation.set(x, y, z);
      scene.add(holder);

      const { center, radius } = new Box3().setFromObject(holder).getBoundingSphere(new Sphere());
      const half = radius * 1.1 + 0.02;
      const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
      const size = Math.ceil(half * 2 * GORE_PIXELS_PER_UNIT);

      camera.position.set(center.x, center.y + Math.sin(elevation) * 20, center.z + Math.cos(elevation) * 20);
      camera.lookAt(center);
      camera.updateMatrixWorld();
      renderer.setSize(size, size);
      renderer.render(scene, camera);
      frame.width = size;
      frame.height = size;
      frameContext.drawImage(renderer.domElement, 0, 0);

      const pixels = frameContext.getImageData(0, 0, size, size);

      outline(pixels.data, size, size, OUTLINE.thickness * 1.5, OUTLINE.color);
      frameContext.putImageData(pixels, 0, 0);

      const box = visibleBox(pixels.data, size, size) ?? { x: 0, y: 0, width: 1, height: 1 };

      crops.push(frameContext.getImageData(box.x, box.y, box.width, box.height));
    }
  }

  const packed = packFrames(crops, MAX_SHEET_SIZE, FRAME_PADDING);
  const atlas = document.createElement("canvas");

  atlas.width = packed.width;
  atlas.height = packed.height;

  const atlasContext = atlas.getContext("2d");

  invariant(atlasContext, "Could not create the gore sheet");

  const rects = crops.map((crop, index) => {
    const { x, y } = packed.positions[index] ?? { x: 0, y: 0 };

    atlasContext.putImageData(crop, x, y);

    return { x, y, width: crop.width, height: crop.height };
  });
  const pieces = Object.fromEntries(names.map((name, index) => [name, rects.slice(index * GORE_POSES, (index + 1) * GORE_POSES)]));

  await save("gore", atlas, [
    { path: "gore.png", content: atlas.toDataURL("image/png") },
    { path: "gore.json", content: `${JSON.stringify({ detail: GORE_PIXELS_PER_UNIT / PIXELS_PER_UNIT, pieces }, null, 2)}\n` },
  ]);
}

/**
 * Finds how to turn a model about its vertical axis so what points along x shows on the screen at
 * an angle: the slanted view squeezes the ground, so it's turned farther than it shows.
 *
 * @param degrees The angle on the screen, clockwise
 * @returns The turn, in radians
 */
function turnShowing(degrees: number): number {
  const angle = (degrees * Math.PI) / 180;

  return -Math.atan2(Math.sin(angle) / SLANT, Math.cos(angle));
}

/**
 * Draws a defense's look turned one way: what shows, where it sits from the middle of the ground
 * it stands on, and where its shots leave from.
 *
 * @param job The look
 * @param model Its model
 * @param turn How it's turned on the screen, in degrees
 * @returns The crop and its frame, not yet placed in the sheet
 */
function drawDefense(job: TDefenseJob, model: Object3D, turn: number): { crop: ImageData; frame: Omit<TLookFrame, "x" | "y"> } {
  const mounted = isDefined(job.mount);
  const scene = createScene(!mounted);
  const holder = new Group();
  const elevation = (CAMERA_ELEVATION * Math.PI) / 180;

  model.traverse((object) => {
    object.castShadow = true;
  });
  holder.add(model);
  holder.position.y = job.mount ?? 0;
  holder.rotation.y = turnShowing(turn);
  scene.add(holder);
  holder.updateMatrixWorld(true);

  const { center, radius } = new Box3().setFromObject(holder).getBoundingSphere(new Sphere());
  // Room for its shadow too.
  const half = radius * (mounted ? 1.1 : 1.6) + 0.1;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
  const size = Math.ceil(half * 2 * GORE_PIXELS_PER_UNIT);

  camera.position.set(center.x, center.y + Math.sin(elevation) * 20, center.z + Math.cos(elevation) * 20);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  renderer.setSize(size, size);
  renderer.render(scene, camera);

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  invariant(context, "Could not create the defense canvas");
  canvas.width = size;
  canvas.height = size;
  context.drawImage(renderer.domElement, 0, 0);

  const pixels = context.getImageData(0, 0, size, size);

  outline(pixels.data, size, size, OUTLINE.thickness * 1.5, OUTLINE.color);
  context.putImageData(pixels, 0, 0);

  const box = visibleBox(pixels.data, size, size);

  invariant(box && !touchesEdge(box, size, size), `${job.look}: it doesn't fit its frame`);

  const onScreen = (point: Vector3): TFramePoint => {
    const { x, y } = point.project(camera);

    return { x: ((x + 1) / 2) * size, y: ((1 - y) / 2) * size };
  };
  const middle = onScreen(new Vector3(0, 0, 0));
  const tip = job.tip ? onScreen(new Vector3(...job.tip).applyMatrix4(holder.matrixWorld)) : null;

  return {
    crop: context.getImageData(box.x, box.y, box.width, box.height),
    frame: {
      width: box.width,
      height: box.height,
      left: Math.round(box.x - middle.x),
      top: Math.round(box.y - middle.y),
      ...(tip && { tip: { x: Math.round(tip.x - middle.x), y: Math.round(tip.y - middle.y) } }),
    },
  };
}

/**
 * Draws a piece of the player's walls: the piece itself, outlined, over the shadow it and the walls it
 * joins cast on its tile. The shadow is cut off at the edges of the tile it carries on over, where the
 * next piece's takes over, so a row of them never doubles up.
 *
 * @param model The piece
 * @param model.body What shows
 * @param model.shade What only casts a shadow
 * @param model.joined The sides it carries on from, as edge bits
 * @param name What it's called, for errors
 * @param shaded Whether its shadow is drawn too
 * @returns The crop and its frame, not yet placed in the sheet
 */
function drawWall({ body, shade, joined }: TWallModel, name: string, shaded = true): { crop: ImageData; frame: Omit<TLookFrame, "x" | "y"> } {
  const scene = createScene(true);
  const ground = scene.getObjectByName(SHADOW_GROUND);
  const elevation = (CAMERA_ELEVATION * Math.PI) / 180;
  const half = TILE_UNITS * 1.6;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
  const size = Math.ceil(half * 2 * GORE_PIXELS_PER_UNIT / 2) * 2;
  const middle = size / 2;
  const tile = (TILE_UNITS / 2 / (half * 2)) * size;

  invariant(ground, "The wall scene has no shadow ground");
  camera.position.set(0, Math.sin(elevation) * 20, Math.cos(elevation) * 20);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  renderer.setSize(size, size);
  scene.add(body);

  const shoot = (): CanvasRenderingContext2D => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    invariant(context, "Could not create the wall canvas");
    canvas.width = size;
    canvas.height = size;
    renderer.render(scene, camera);
    context.drawImage(renderer.domElement, 0, 0);

    return context;
  };

  ground.visible = false;

  const shown = shoot();
  const pixels = shown.getImageData(0, 0, size, size);

  outline(pixels.data, size, size, OUTLINE.thickness * 1.5, OUTLINE.color);
  shown.putImageData(pixels, 0, 0);

  // Its shadow alone, with its neighbors': everything still casts one, but draws nothing itself.
  ground.visible = true;
  scene.add(shade);

  for (const part of [body, shade]) {
    part.traverse((object) => {
      if (object instanceof Mesh) {
        const hide = (material: Material): Material => Object.assign(material.clone(), { colorWrite: false, depthWrite: false });

        object.material = Array.isArray(object.material) ? object.material.map(hide) : hide(object.material);
      }
    });
  }

  const shadow = shoot();

  for (const [edge, x, y] of [[EDGES.left, 0, 0], [EDGES.right, middle + tile, 0], [EDGES.up, 0, 0], [EDGES.down, 0, middle + tile]] as const) {
    if ((joined & edge) !== 0) {
      const sideways = edge === EDGES.left || edge === EDGES.right;

      shadow.clearRect(x, y, sideways ? middle - tile : size, sideways ? size : middle - tile);
    }
  }

  if (!shaded) {
    shadow.clearRect(0, 0, size, size);
  }

  shadow.drawImage(shown.canvas, 0, 0);

  const whole = shadow.getImageData(0, 0, size, size);
  const box = visibleBox(whole.data, size, size);

  invariant(box && !touchesEdge(box, size, size), `${name}: it doesn't fit its frame`);

  return {
    crop: shadow.getImageData(box.x, box.y, box.width, box.height),
    frame: { width: box.width, height: box.height, left: Math.round(box.x - middle), top: Math.round(box.y - middle) },
  };
}

/**
 * Packs looks into one sheet and saves it, with a layout listing where each look's frames sit in it.
 *
 * @param name The file name
 * @param drawn Every frame, in order, by the look it belongs to
 * @param detail How many times the characters' detail they're drawn at
 * @returns When the sheet is saved
 */
async function saveLooks(name: string, drawn: readonly { readonly look: string; readonly crop: ImageData; readonly frame: Omit<TLookFrame, "x" | "y"> }[], detail = GORE_PIXELS_PER_UNIT / PIXELS_PER_UNIT): Promise<void> {
  const packed = packFrames(drawn.map(({ crop }) => crop), MAX_SHEET_SIZE / 2, FRAME_PADDING);
  const atlas = document.createElement("canvas");

  atlas.width = packed.width;
  atlas.height = packed.height;

  const context = atlas.getContext("2d");

  invariant(context, `Could not create the ${name} sheet`);

  const looks: Record<string, TLookFrame[]> = {};

  for (const [index, { look, crop, frame }] of drawn.entries()) {
    const { x, y } = packed.positions[index] ?? { x: 0, y: 0 };

    context.putImageData(crop, x, y);
    (looks[look] ??= []).push({ x, y, ...frame });
  }

  await save(name, atlas, [
    { path: `${name}.webp`, content: atlas.toDataURL("image/webp", IMAGE_QUALITY) },
    { path: `${name}.json`, content: `${JSON.stringify({ detail, looks }, null, 2)}\n` },
  ]);
}

/**
 * Bakes every look the defenses have into one sheet: `defenses.webp` and `defenses.json`.
 *
 * @returns When the sheet is saved
 */
async function bakeDefenses(): Promise<void> {
  const drawn: { look: string; crop: ImageData; frame: Omit<TLookFrame, "x" | "y"> }[] = [];

  for (const job of DEFENSE_JOBS) {
    const model = await loadModel(`${MADE}/${job.model}.glb`);

    drawn.push(...job.turns.map(turn => ({ look: job.look, ...drawDefense(job, model, turn) })));
  }

  await saveLooks("defenses", drawn);
}

/**
 * Bakes the walls and gates the player builds into one sheet: `building.webp` and `building.json`.
 *
 * @returns When the sheet is saved
 */
async function bakeWalls(): Promise<void> {
  await saveLooks("building", WALL_TIERS.flatMap(tier => [
    ...wallModels(tier).map((model, index) => ({ look: tier, ...drawWall(model, `${tier} wall ${index}`) })),
    ...gateModels(tier).map((model, index) => ({ look: `${tier}Gate`, ...drawWall(model, `${tier} gate ${index}`) })),
  ]));
}

/**
 * Bakes the parts the boat out of town needs into one sheet, each lying on the ground and held up:
 * `parts.webp` and `parts.json`.
 *
 * @returns When the sheet is saved
 */
async function bakeParts(): Promise<void> {
  await saveLooks("parts", PART_IDS.flatMap(part => [true, false].map(shaded => ({ look: part, ...drawWall(partModel(part), part, shaded) }))));
}

/**
 * Has a model cast its shadow, but draw nothing itself.
 *
 * @param holder The model
 */
function castOnly(holder: Object3D): void {
  holder.traverse((object) => {
    if (object instanceof Mesh) {
      const hide = (material: Material): Material => Object.assign(material.clone(), { colorWrite: false });

      object.material = Array.isArray(object.material) ? object.material.map(hide) : hide(object.material);
    }
  });
}

/**
 * Shows a baked image and saves its files.
 *
 * @param name The job name, for the log
 * @param image The image, shown as the preview
 * @param files The files to save
 * @returns When the files are saved
 */
async function save(name: string, image: HTMLCanvasElement, files: readonly { path: string; content: string; folder?: "baked" | "maps" }[]): Promise<void> {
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
 * Reads which jobs to bake from the page address: `?only=survivor-body` bakes just the ones whose
 * names match, such as after changing one, and keeps everything else as it was.
 *
 * @returns Whether a job is picked, by its name
 */
function pickedByAddress(): (name: string) => boolean {
  const only = new URLSearchParams(location.search).get("only");

  return (name: string): boolean => !isDefined(only) || new RegExp(only).test(name);
}

/**
 * Loads an image.
 *
 * @param url Its URL
 * @returns The image, once it's loaded
 */
async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();

  image.src = url;
  await image.decode();

  return image;
}

/**
 * Paints a model with another texture laid out like its own, such as one of a pack's color
 * variations.
 *
 * @param model The model
 * @param url The texture's URL
 * @returns When it's painted
 */
async function retexture(model: Object3D, url: string): Promise<void> {
  const texture = await textures.loadAsync(url);

  // Laid out the way glTF lays textures out.
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  model.traverse((object) => {
    if (object instanceof Mesh) {
      const swap = (material: Material): Material => {
        const copy = material.clone();

        if ("map" in copy && copy.map) {
          texture.magFilter = (copy.map as typeof texture).magFilter;
          texture.minFilter = (copy.map as typeof texture).minFilter;
          copy.map = texture;
        }

        return copy;
      };

      object.material = Array.isArray(object.material) ? object.material.map(swap) : swap(object.material);
    }
  });
}

/**
 * Loads a model: glTF, or OBJ with the material file beside it, its colors made matte like the
 * kit's. The material file's colors are linear, as Blender writes them, though the loader reads
 * them as sRGB, which would darken them.
 *
 * @param url The model's URL
 * @returns The model
 */
async function loadModel(url: string): Promise<Object3D> {
  if (!url.endsWith(".obj")) {
    return (await loader.loadAsync(url)).scene;
  }

  const materials = await new MTLLoader().loadAsync(url.replace(/\.obj$/, ".mtl"));

  materials.preload();

  const model = await new OBJLoader().setMaterials(materials).loadAsync(url);

  model.traverse((object) => {
    if (object instanceof Mesh) {
      for (const material of [object.material].flat()) {
        if ("specular" in material && "shininess" in material) {
          Object.assign(material, { shininess: 0 });
          (material.specular as { setScalar: (value: number) => void }).setScalar(0);
        }

        if ("color" in material) {
          (material.color as { convertLinearToSRGB: () => void }).convertLinearToSRGB();
        }
      }
    }
  });

  return model;
}

/**
 * Loads a kit model and wraps it so it can be turned about its own middle, resting on the ground.
 *
 * @param url The model's URL
 * @param turns Quarter turns clockwise, seen from above
 * @param scale How much larger than its own units to make it
 * @param texture Another texture to paint it with, laid out like its own
 * @returns The wrapper and the model's size
 */
async function placeModel(url: string, turns: number, scale = 1, texture?: string): Promise<{ holder: Group; size: Vector3 }> {
  const model = await loadModel(url);

  if (isDefined(texture)) {
    await retexture(model, texture);
  }

  model.scale.multiplyScalar(scale);
  model.updateMatrixWorld(true);

  const box = new Box3().setFromObject(model);
  const center = box.getCenter(new Vector3());
  const holder = new Group();

  model.position.set(-center.x, -box.min.y, -center.z);
  model.traverse((object) => {
    object.castShadow = true;
  });
  holder.add(model);
  // Seen from above with screen y running toward the camera, a negative turn about y is clockwise.
  holder.rotation.y = (-turns * Math.PI) / 2;

  return { holder, size: box.getSize(new Vector3()) };
}

/**
 * Builds a set piece and stands it on the ground at the origin, centered, turned by quarter turns.
 *
 * @param build Builds the piece
 * @param turns Quarter turns about the vertical axis
 * @returns The turned piece and its size before turning
 */
async function placeBuilt(build: TPieceBuilder, turns: number): Promise<{ holder: Group; size: Vector3 }> {
  const piece = await build(loadModel);
  const box = new Box3().setFromObject(piece);
  const center = box.getCenter(new Vector3());
  const holder = new Group();

  piece.position.set(-center.x, -box.min.y, -center.z);
  holder.add(piece);
  holder.rotation.y = (-turns * Math.PI) / 2;

  return { holder, size: box.getSize(new Vector3()) };
}

/**
 * Writes a Tiled tileset file.
 *
 * @param tileset The tileset's fields
 * @returns The JSON text
 */
function tilesetJson(tileset: Record<string, unknown>): string {
  return `${JSON.stringify({ type: "tileset", version: "1.10", tiledversion: "1.11.0", margin: 0, spacing: 0, ...tileset }, null, 2)}\n`;
}

/**
 * Paints a plain ground piece: a flat color with faint speckles, so large areas don't look flat.
 *
 * @param context The canvas context
 * @param left The piece's left edge
 * @param top The piece's top edge
 * @param size The piece's size
 * @param color The ground color
 */
function paintFiller(context: CanvasRenderingContext2D, left: number, top: number, size: number, color: string): void {
  context.fillStyle = color;
  context.fillRect(left, top, size, size);

  // A fixed pattern, so rebaking gives the same image.
  for (let speck = 0; speck < 260; speck++) {
    const value = Math.sin(speck * 12.9898) * 43758.5453;
    const noise = value - Math.floor(value);

    context.fillStyle = noise > 0.5 ? "rgb(255 255 255 / 5%)" : "rgb(0 0 0 / 7%)";
    context.fillRect(left + ((noise * 7919) % size), top + ((noise * 104729) % size), 3, 2);
  }
}

/**
 * Bakes the street pieces seen from straight above into one tileset image, each piece a 6 by 6
 * block of map tiles, and writes the Tiled tileset for it.
 *
 * @param picked Whether a piece or prop is baked, by its name: the rest stay as they were
 * @returns When the tileset is saved
 */
async function bakeGround(picked: (name: string) => boolean): Promise<void> {
  const pieceSize = STREET_TILES * MAP_TILE_PIXELS;
  const columns = 5;
  const atlas = document.createElement("canvas");
  const half = pieceSize / MAP_PIXELS_PER_UNIT / 2;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
  const everything = GROUND_PIECES.every(piece => picked(piece.name));

  atlas.width = columns * pieceSize;
  atlas.height = Math.ceil(GROUND_PIECES.length / columns) * pieceSize;
  camera.position.set(0, 20, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  renderer.setSize(pieceSize, pieceSize);

  const context = atlas.getContext("2d");

  invariant(context, "Could not create the ground canvas");

  // Baking only some pieces keeps the rest as they were.
  if (!everything) {
    context.drawImage(await loadImage(`/maps/${MAP_ART_FOLDER}/streets.png`), 0, 0);
  }

  for (const [index, piece] of GROUND_PIECES.entries()) {
    const left = (index % columns) * pieceSize;
    const top = Math.floor(index / columns) * pieceSize;

    if (!picked(piece.name)) {
      continue;
    }

    context.clearRect(left, top, pieceSize, pieceSize);

    if (isDefined(piece.model)) {
      const scene = createScene(false);
      const { holder } = await placeModel(piece.model, piece.turns);

      scene.add(holder);
      renderer.render(scene, camera);
      context.drawImage(renderer.domElement, left, top);
    }
    else {
      paintFiller(context, left, top, pieceSize, piece.fill);
    }
  }

  const tileColumns = atlas.width / MAP_TILE_PIXELS;

  await save("streets", atlas, [
    { folder: "maps", path: `${MAP_ART_FOLDER}/streets.png`, content: atlas.toDataURL("image/png") },
    {
      folder: "maps",
      path: "streets.tsj",
      content: tilesetJson({
        name: "streets",
        class: "streets",
        tilewidth: MAP_TILE_PIXELS,
        tileheight: MAP_TILE_PIXELS,
        columns: tileColumns,
        tilecount: tileColumns * (atlas.height / MAP_TILE_PIXELS),
        image: `${MAP_ART_FOLDER}/streets.png`,
        imagewidth: atlas.width,
        imageheight: atlas.height,
        // Each piece's name on its top-left tile, so maps can be laid out by piece.
        tiles: GROUND_PIECES.map((piece, index) => ({
          id: Math.floor(index / columns) * STREET_TILES * tileColumns + (index % columns) * STREET_TILES,
          properties: [{ name: "piece", type: "string", value: piece.name }],
        })),
      }),
    },
  ]);
}

/**
 * Renders a scene into a canvas and crops it to its visible pixels.
 *
 * @param scene The scene
 * @param camera The camera
 * @param pixels The render's width and height
 * @param outlined Whether to outline what's drawn, like the characters
 * @param look A CSS filter for its colors, such as muting a pack brighter than the kit
 * @returns The crop and where it sat in the render, or `null` when nothing shows
 */
function renderCropped(scene: Scene, camera: OrthographicCamera, pixels: number, outlined: boolean, look = "none"): TNullable<{ image: HTMLCanvasElement; box: TPixelBox }> {
  const frame = document.createElement("canvas");
  const context = frame.getContext("2d", { willReadFrequently: true });

  invariant(context, "Could not create the prop canvas");
  renderer.setSize(pixels, pixels);
  renderer.render(scene, camera);
  frame.width = pixels;
  frame.height = pixels;
  context.filter = look;
  context.drawImage(renderer.domElement, 0, 0);
  context.filter = "none";

  const full = context.getImageData(0, 0, pixels, pixels);

  if (outlined) {
    outline(full.data, pixels, pixels, OUTLINE.thickness, OUTLINE.color);
    context.putImageData(full, 0, 0);
  }

  const box = visibleBox(full.data, pixels, pixels);

  if (!box) {
    return null;
  }

  invariant(!touchesEdge(box, pixels, pixels), "The prop doesn't fit its frame");

  const image = document.createElement("canvas");

  image.width = box.width;
  image.height = box.height;
  image.getContext("2d")?.putImageData(context.getImageData(box.x, box.y, box.width, box.height), 0, 0);

  return { image, box };
}

/**
 * How tall a prop is, in model units, before it's framed with more room for its long shadow.
 */
const TALL_PROP = 4;

/**
 * How far a prop's shadow reaches out across the ground for each model unit of its height, from
 * the key light's angle.
 */
const SHADOW_LENGTH = 1.3;

/**
 * The widest shadow-catching ground, in model units: its shadow map grows with it.
 */
const MOST_SHADOW_GROUND = 64;

/**
 * A tile in a Tiled image-collection tileset.
 */
interface TTilesetTile {
  readonly id: number;
  readonly image: string;
  readonly imagewidth: number;
  readonly imageheight: number;
  readonly properties: readonly { readonly name: string; readonly type: string; readonly value: unknown }[];
}

/**
 * Finds the box round what of a model stands low enough, such as a lamp post's foot under its arm.
 *
 * @param holder The model, placed
 * @param height How high up to look, in model units
 * @returns The box
 */
function footBox(holder: Object3D, height: number): Box3 {
  const box = new Box3();
  const point = new Vector3();

  holder.updateMatrixWorld(true);
  holder.traverse((object) => {
    if (object instanceof Mesh) {
      const position = object.geometry.getAttribute("position");

      for (let index = 0; index < position.count; index++) {
        point.fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld);

        if (point.y <= height) {
          box.expandByPoint(point);
        }
      }
    }
  });

  invariant(!box.isEmpty(), "A model has nothing standing at its foot");

  return box;
}

/**
 * How big a prop's base is before its front is looked at for steps, in tiles: a building's.
 */
const STEPPED = { width: 4, depth: 2 } as const;

/**
 * Finds the steps in a building's front, from its picture.
 *
 * @param image The picture
 * @param foot Where its base sits in it, in shares of its size
 * @param foot.footx The base's left edge
 * @param foot.footy Its back edge
 * @param foot.footw Its width
 * @param foot.footh Its depth
 * @returns Its steps, none for anything smaller than a building
 */
function stepsOf(image: HTMLCanvasElement, { footx, footy, footw, footh }: { readonly footx: number; readonly footy: number; readonly footw: number; readonly footh: number }): TFrontStep[] {
  const depth = footh * image.height;

  if (footw * image.width < STEPPED.width * MAP_TILE_PIXELS || depth < STEPPED.depth * MAP_TILE_PIXELS) {
    return [];
  }

  const { data, width, height } = image.getContext("2d")!.getImageData(0, 0, image.width, image.height);
  const front = Math.min(height - 1, Math.round((footy + footh) * height));
  const left = Math.ceil(footx * width);
  const right = Math.min(width, Math.floor((footx + footw) * width));
  const lowest = Array.from({ length: right - left }, (_, column) => {
    let row = front;

    while (row > 0 && (data[(row * width + left + column) * 4 + 3] ?? 0) < 128) {
      row--;
    }

    return row;
  });

  return frontSteps(lowest, front, depth);
}

/**
 * Stands something on its own ground, which catches its shadow, before a camera at the game's angle.
 *
 * @param holder What to stand
 * @param tall How tall it is
 * @param half How far from its middle to show
 * @param shadow How much ground is in light that casts a shadow
 * @returns The scene, its ground, its camera, and how many pixels across it's drawn
 */
function standOnGround(holder: Object3D, tall: number, half: number, shadow: number): { scene: Scene; ground: Object3D; camera: OrthographicCamera; pixels: number } {
  const elevation = (CAMERA_ELEVATION * Math.PI) / 180;
  const scene = createScene(true, shadow);
  const ground = scene.getObjectByName(SHADOW_GROUND);
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 100);

  invariant(ground, "The scene has no shadow ground");
  camera.position.set(0, tall / 2 + Math.sin(elevation) * 20, Math.cos(elevation) * 20);
  camera.lookAt(0, tall / 2, 0);
  camera.updateMatrixWorld();
  scene.add(holder);
  holder.updateMatrixWorld(true);

  return { scene, ground, camera, pixels: Math.ceil(half * 2 * MAP_PIXELS_PER_UNIT) };
}

/**
 * Bakes each prop at the game's camera angle, trimmed and outlined like the characters, with its
 * shadow as a separate image drawn on the ground under everyone. Each prop records where its base
 * sits in its image, so the game can make it solid there and sort it by where it stands. Writes
 * the Tiled image-collection tileset listing props first, then their shadows.
 *
 * @param picked Whether a piece or prop is baked, by its name: the rest stay as they were
 * @returns When the tileset is saved
 */
async function bakeProps(picked: (name: string) => boolean): Promise<void> {
  const tiles: TTilesetTile[] = [];
  const shadows: TTilesetTile[] = [];
  const files: { folder: "maps"; path: string; content: string }[] = [];
  const jobs = PROP_JOBS.filter(job => picked(job.name));

  for (const [id, job] of jobs.entries()) {
    const { holder, size } = job.build ? await placeBuilt(job.build, job.turns) : await placeModel(job.model, job.turns, job.scale, job.texture);
    // Room for the prop, and for its shadow, which reaches well past anything tall: a water tower,
    // a tree or a building.
    const shadowReach = Math.max(size.x, size.z) / 2 + size.y * SHADOW_LENGTH;
    const half = Math.max(Math.max(size.x, size.y, size.z) * (size.y > TALL_PROP ? 1.2 : 0.75), shadowReach) + 0.5;
    const { scene, ground, camera, pixels } = standOnGround(holder, size.y, half, Math.min(half * 2, MOST_SHADOW_GROUND));

    // The prop alone, without the ground that catches its shadow.
    ground.visible = false;

    const prop = renderCropped(scene, camera, pixels, true, job.look);

    invariant(prop, `${job.name}: the prop doesn't show`);

    // Its base: the turned model's ground rectangle, as the camera sees it, or for a post only
    // what stands at its foot.
    const base = isDefined(job.foot) ? footBox(holder, job.foot) : new Box3().setFromObject(holder);
    const corners = [new Vector3(base.min.x, 0, base.min.z), new Vector3(base.max.x, 0, base.max.z)]
      .map(corner => corner.project(camera))
      .map(point => ({ x: ((point.x + 1) / 2) * pixels - prop.box.x, y: ((1 - point.y) / 2) * pixels - prop.box.y }));
    const [near, far] = corners as [{ x: number; y: number }, { x: number; y: number }];
    const footprint = {
      footx: Math.min(near.x, far.x) / prop.box.width,
      footy: Math.min(near.y, far.y) / prop.box.height,
      footw: Math.abs(far.x - near.x) / prop.box.width,
      footh: Math.abs(far.y - near.y) / prop.box.height,
    };
    const kind = job.webp ? "webp" : "png";
    const drawn = (image: HTMLCanvasElement): string => image.toDataURL(`image/${kind}`, IMAGE_QUALITY);
    const path = `${MAP_ART_FOLDER}/props/${job.name}.${kind}`;
    const properties: { name: string; type: string; value: unknown }[] = [
      { name: "prop", type: "string", value: job.name },
      { name: "solid", type: "bool", value: job.solid },
      { name: "flat", type: "bool", value: job.flat },
      { name: "low", type: "bool", value: job.low },
      ...Object.entries(footprint).map(([name, value]) => ({ name, type: "float", value: Math.round(value * 1000) / 1000 })),
    ];
    const steps = job.solid && !job.low && !isDefined(job.foot) ? stepsOf(prop.image, footprint) : [];

    if (steps.length > 0) {
      properties.push({ name: "steps", type: "string", value: writeSteps(steps) });
    }

    files.push({ folder: "maps", path, content: drawn(prop.image) });

    // Its shadow alone: the model still casts it, but draws nothing itself.
    if (!job.flat) {
      ground.visible = true;
      castOnly(holder);

      const shadow = renderCropped(scene, camera, pixels, false);

      if (shadow) {
        const shadowPath = `${MAP_ART_FOLDER}/props/${job.name}-shadow.${kind}`;

        files.push({ folder: "maps", path: shadowPath, content: drawn(shadow.image) });
        shadows.push({ id: 0, image: shadowPath, imagewidth: shadow.box.width, imageheight: shadow.box.height, properties: [{ name: "shadowof", type: "string", value: job.name }] });
        properties.push(
          { name: "shadowx", type: "int", value: shadow.box.x - prop.box.x },
          { name: "shadowy", type: "int", value: shadow.box.y - prop.box.y },
        );
      }
    }

    tiles.push({ id, image: path, imagewidth: prop.box.width, imageheight: prop.box.height, properties });
    preview.width = prop.image.width;
    preview.height = prop.image.height;
    preview.getContext("2d")?.drawImage(prop.image, 0, 0);
  }

  // Shadows come after every prop, so adding a prop never moves another prop's tile. Baking only
  // some props keeps every other tile, and adds the new ones after them.
  const baked = new Set(jobs.map(job => job.name));
  const kept = jobs.length === PROP_JOBS.length
    ? []
    : ((await (await fetch("/maps/props.tsj")).json()) as { tiles: TTilesetTile[] }).tiles.filter(tile => !tile.properties.some(property => (property.name === "prop" || property.name === "shadowof") && baked.has(String(property.value))));
  const first = Math.max(-1, ...kept.map(tile => tile.id)) + 1;
  const all = [...kept, ...[...tiles, ...shadows].map((tile, index) => ({ ...tile, id: first + index }))];
  const widest = Math.max(...all.map(tile => tile.imagewidth));
  const tallest = Math.max(...all.map(tile => tile.imageheight));
  const sheet = document.createElement("canvas");

  sheet.width = widest;
  sheet.height = tallest;

  await save("props", sheet, [
    ...files,
    {
      folder: "maps",
      path: "props.tsj",
      content: tilesetJson({
        name: "props",
        class: "props",
        tilewidth: widest,
        tileheight: tallest,
        columns: 0,
        tilecount: all.length,
        grid: { orientation: "orthogonal", width: 1, height: 1 },
        tiles: all,
      }),
    },
  ]);
}

/**
 * Bakes a car pointing every way it can be driven, evenly round over the ground, into a sheet: the car itself, and
 * the shadow it casts, which the sun keeps to one side whichever way it points.
 *
 * @param job The car
 * @returns When the sheet is saved
 */
async function bakeCar(job: TCarJob): Promise<void> {
  const drawn: { look: string; crop: ImageData; frame: Omit<TLookFrame, "x" | "y"> }[] = [];

  for (let heading = 0; heading < CAR_HEADINGS; heading++) {
    // Its model faces the viewer, a quarter turn on from pointing right.
    const { holder, size } = await placeModel(job.model, (heading / CAR_HEADINGS) * 4 - 1);
    const half = Math.hypot(size.x, size.z) / 2 + size.y * SHADOW_LENGTH + 0.5;
    const { scene, ground, camera, pixels } = standOnGround(holder, size.y, half, half * 2);
    const middle = new Vector3().project(camera);

    for (const look of ["body", "shade"] as const) {
      ground.visible = look === "shade";

      if (look === "shade") {
        castOnly(holder);
      }

      const crop = renderCropped(scene, camera, pixels, look === "body");

      invariant(crop, `${job.name}: its ${look} doesn't show`);
      drawn.push({
        look,
        crop: crop.image.getContext("2d")!.getImageData(0, 0, crop.box.width, crop.box.height),
        frame: {
          width: crop.box.width,
          height: crop.box.height,
          left: Math.round(crop.box.x - ((middle.x + 1) / 2) * pixels),
          top: Math.round(crop.box.y - ((1 - middle.y) / 2) * pixels),
        },
      });
    }
  }

  await saveLooks(job.name, drawn, (CHARACTER_SCALE * MAP_TILE_PIXELS) / SETTINGS.tileSize);
}

/**
 * Finds the spots marks go on for every car, and saves them all.
 *
 * @returns When they're saved
 */
async function bakeCarSpots(): Promise<void> {
  const unit = (MAP_PIXELS_PER_UNIT * SETTINGS.tileSize) / MAP_TILE_PIXELS;
  const lines: string[] = [];

  for (const job of CAR_JOBS) {
    // Pointing right, its middle on the ground at the origin.
    const { holder, size } = await placeModel(job.model, -1);

    holder.updateMatrixWorld(true);

    const spots = findSpots(holder, size.length(), unit);

    write(`${job.name}: ${(size.z * unit).toFixed(0)} by ${(size.x * unit).toFixed(0)}, ${CAR_FACES.map((face, side) => `${spots.filter(([on]) => on === side).length} ${face}`).join(", ")}`);
    lines.push(`  ${JSON.stringify(job.name)}: ${JSON.stringify(spots).replaceAll(",", ", ")}`);
  }

  await save("car-spots", preview, [{ path: "mark-spots.json", content: `{\n${lines.join(",\n")}\n}\n` }]);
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
  const picked = pickedByAddress();

  for (const job of PORTRAITS.filter(job => picked(job.name))) {
    await bakePortrait(job);
  }

  write("Done.");
}));
document.getElementById("gore")?.addEventListener("click", run(async () => {
  await bakeGore();
  write("Done.");
}));
document.getElementById("defenses")?.addEventListener("click", run(async () => {
  await bakeDefenses();
  write("Done.");
}));
document.getElementById("walls")?.addEventListener("click", run(async () => {
  await bakeWalls();
  write("Done.");
}));
document.getElementById("parts")?.addEventListener("click", run(async () => {
  await bakeParts();
  write("Done.");
}));
document.getElementById("cars")?.addEventListener("click", run(async () => {
  const picked = pickedByAddress();

  for (const job of CAR_JOBS.filter(job => picked(job.name))) {
    await bakeCar(job);
  }

  write("Done.");
}));
document.getElementById("car-spots")?.addEventListener("click", run(async () => {
  await bakeCarSpots();
  write("Done.");
}));
document.getElementById("map-art")?.addEventListener("click", run(async () => {
  const picked = pickedByAddress();

  await bakeGround(picked);
  await bakeProps(picked);
  write("Done.");
}));
document.getElementById("bake")?.addEventListener("click", run(async () => {
  const picked = pickedByAddress();

  for (const job of BAKE_JOBS.filter(job => picked(job.name))) {
    write(`${job.name}: baking…`);
    await bake(job);
  }

  for (const job of ICON_JOBS.filter(job => picked(job.name))) {
    await bakeIcon(job);
  }

  write("Done.");
}));
