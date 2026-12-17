/* =========================================================
   ALMA SKIN – gold 3D "A" monogram (three.js r186, WebGLRenderer)

   Rendered on demand from the GSAP master timeline: render(t) is a
   pure function of clip time, so seeking and the MP4 export show
   exactly the same frame. No free-running animation loop.

   Bundled to a classic script (the page must also work from file://,
   where browsers refuse ES modules):
     npx esbuild src/logo3d.js --bundle --minify --format=iife \
       --outfile=vendor/logo3d.bundle.js
   ========================================================= */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Shape, Path,
  ExtrudeGeometry, MeshPhysicalMaterial, DirectionalLight, PMREMGenerator,
  NeutralToneMapping, Color, MathUtils,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const { clamp, smoothstep } = MathUtils;

/* A Didone-style capital A: thin left stroke, heavy right stroke,
   bracketed serifs, a slim crossbar. Units: height 2, centred. */
function letterA() {
  const s = new Shape();
  s.moveTo(-1.04, -1.0);
  s.lineTo(-0.44, -1.0);
  s.lineTo(-0.44, -0.94);
  s.lineTo(-0.56, -0.94);
  s.quadraticCurveTo(-0.67, -0.94, -0.643, -0.87);   // bracket, inner left foot
  s.lineTo(-0.396, -0.22);                            // inner left leg
  s.lineTo(0.246, -0.22);                             // under the crossbar
  s.lineTo(0.493, -0.87);                             // inner right leg
  s.quadraticCurveTo(0.52, -0.94, 0.41, -0.94);
  s.lineTo(0.30, -0.94);
  s.lineTo(0.30, -1.0);
  s.lineTo(1.10, -1.0);
  s.lineTo(1.10, -0.94);
  s.lineTo(0.98, -0.94);
  s.quadraticCurveTo(0.88, -0.94, 0.853, -0.87);     // bracket, outer right foot
  s.lineTo(0.14, 1.0);                                // heavy right stroke
  s.lineTo(-0.06, 1.0);                               // flat apex
  s.lineTo(-0.773, -0.87);                            // hairline left stroke
  s.quadraticCurveTo(-0.80, -0.94, -0.92, -0.94);
  s.lineTo(-1.04, -0.94);
  s.closePath();

  const counter = new Path();                         // triangle above the crossbar
  counter.moveTo(-0.342, -0.08);
  counter.lineTo(0.192, -0.08);
  counter.lineTo(-0.075, 0.622);
  counter.closePath();
  s.holes.push(counter);
  return s;
}

let renderer, scene, camera, logo, material, geometry, envTexture, observer;
let lastT = 0;
let px = 0, py = 0;   // pointer offset in [-1,1] (hover only; 0 in the MP4 export)

function init(container) {
  try {
    const canvas = document.createElement('canvas');
    canvas.className = 'logo3d';
    canvas.setAttribute('aria-hidden', 'true');
    renderer = new WebGLRenderer({
      canvas, antialias: true, alpha: true,
      preserveDrawingBuffer: true,   // frames are rendered on demand and screenshotted for the MP4
    });
    container.append(canvas);
  } catch (err) {
    console.warn('[logo3d] WebGL unavailable, keeping the 2D monogram', err);
    return Promise.resolve(false);
  }

  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;      // keeps the gold's hue in the highlights
  renderer.toneMappingExposure = 1.0;

  scene = new Scene();

  // image-based lighting: the room gives the metal something to reflect
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  envTexture = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  scene.environment = envTexture;
  scene.environmentIntensity = 0.9;

  const key = new DirectionalLight(0xfff1d6, 2.4);    // warm key from top right
  key.position.set(2.5, 3, 4);
  const rim = new DirectionalLight(0x0095a1, 3.2);    // brand-teal rim from behind left
  rim.position.set(-3.5, 1.5, -2.5);
  scene.add(key, rim);

  geometry = new ExtrudeGeometry(letterA(), {
    depth: 0.34, curveSegments: 10,
    bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.035, bevelSegments: 5,
  });
  geometry.center();

  material = new MeshPhysicalMaterial({
    color: new Color().setRGB(1.0, 0.70, 0.27),      // a touch deeper than measured gold (1, .77, .34)
    metalness: 1,
    roughness: 0.2,
    clearcoat: 0.5,
    clearcoatRoughness: 0.08,
  });

  logo = new Group();
  logo.add(new Mesh(geometry, material));
  scene.add(logo);

  camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 8.9);

  const canvas = renderer.domElement;
  observer = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw(lastT);
  });
  observer.observe(canvas);

  return renderer.compileAsync(scene, camera)
    .catch(() => {})
    .then(() => { draw(lastT); return true; });
}

/* Pose as a pure function of clip time t (seconds). The intro runs 0–3s. */
function draw(t) {
  // spin in: 1¼ turns easing out between 0.35s and 1.85s
  const p = clamp((t - 0.35) / 1.5, 0, 1);
  const spin = -Math.PI * 2.5 * (1 - (1 - (1 - p) ** 3));
  // then a slow sway so the light keeps travelling over the bevels
  const sway = 0.34 * Math.sin((t - 1.85) * 1.7) * smoothstep(t, 1.7, 2.3);

  logo.rotation.set(-0.08 + 0.05 * Math.sin(t * 1.3) + py * 0.35, spin + sway + px * 0.6, 0);
  logo.position.y = 0.04 * Math.sin(t * 2.1);
  scene.environmentRotation.y = t * 0.9;              // glints slide across the metal
  renderer.render(scene, camera);
}

function render(t) {
  lastT = t;
  if (!renderer || t > 3.6) return;                   // the intro scene is covered after ~3.5s
  draw(t);
}

/* hover: the letter turns toward the pointer; redraw when the clip is paused */
function point(mx, my) {
  px = mx; py = my;
  if (renderer && lastT <= 3.6) draw(lastT);
}

function dispose() {
  observer?.disconnect();
  geometry?.dispose();
  material?.dispose();
  envTexture?.dispose();
  renderer?.dispose();
  renderer?.forceContextLoss();
  renderer?.domElement.remove();
  renderer = null;
}

window.AlmaLogo3D = { init, render, point, dispose };
