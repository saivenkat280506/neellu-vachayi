/**
 * Small 3D views for the website pages: the founder preview on the story page
 * (turns slowly, waves now and then) and the town diorama behind the home
 * page title (the real town, circled slowly from above, like a tiny model).
 *
 * Both draw only while on screen and stop with reduced motion.
 */
import * as THREE from 'three';
import { createPlayer, type Look } from './player';
import { createTownWorld, toonRamp } from './world';
import { createSky, createTraffic, HORIZON } from './life';
import { createAmbient } from './ambient';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A renderer sized to its container, kept in step with it. */
function stageFor(container: HTMLElement, alpha: boolean, redraw: () => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 2000);
  const fit = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Resizing clears the canvas, so paint it again before the screen shows it.
    redraw();
  };
  const observer = new ResizeObserver(fit);
  observer.observe(container);
  fit();
  let visible = true;
  const seen = new IntersectionObserver(([entry]) => { visible = Boolean(entry?.isIntersecting); });
  seen.observe(container);
  return {
    renderer,
    camera,
    get visible() { return visible; },
    dispose() {
      observer.disconnect();
      seen.disconnect();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export interface Preview {
  setLook(look: Look): void;
  dispose(): void;
}

/** The founder on a little round plinth, turning slowly. */
export function createPreview(container: HTMLElement, look: Look): Preview {
  const scene = new THREE.Scene();
  let painted = false;
  const stage = stageFor(container, true, () => {
    if (painted) stage.renderer.render(scene, stage.camera);
  });
  const ramp = toonRamp();
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.0);
  sun.position.set(3, 6, 5);
  scene.add(sun);
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.18, 40),
    new THREE.MeshToonMaterial({ color: '#e9dcc0', gradientMap: ramp }),
  );
  plinth.position.y = -0.09;
  scene.add(plinth);
  stage.camera.position.set(0, 1.35, 4.9);
  stage.camera.lookAt(0, 0.95, 0);

  let person = createPlayer(ramp, look);
  scene.add(person.group);
  let frame = 0;
  const start = performance.now();
  /** How far the visitor has dragged the founder round. */
  let turned = 0;
  let dragX: number | null = null;
  const canvas = stage.renderer.domElement;
  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (e) => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (dragX === null) return;
    turned += (e.clientX - dragX) * 0.012;
    dragX = e.clientX;
  });
  canvas.addEventListener('pointerup', () => { dragX = null; });
  canvas.addEventListener('pointercancel', () => { dragX = null; });

  function tick(now: number): void {
    frame = requestAnimationFrame(tick);
    if (!stage.visible) return;
    const t = (now - start) / 1000;
    // Faces the visitor, swaying a little to show the sides.
    const yaw = turned + (calm() ? 0.35 : Math.sin(t * 0.5) * 0.7);
    person.place(0, 0, Math.sin(yaw), Math.cos(yaw));
    // A friendly wave every few seconds.
    const wave = (t % 6) < 1.4 ? 2.4 + Math.sin(t * 14) * 0.25 : 0;
    person.gesture(calm() ? 0 : wave, 0);
    person.bob(null);
    stage.renderer.render(scene, stage.camera);
    painted = true;
  }
  frame = requestAnimationFrame(tick);

  return {
    setLook(next) {
      scene.remove(person.group);
      person.dispose();
      person = createPlayer(ramp, next);
      scene.add(person.group);
    },
    dispose() {
      cancelAnimationFrame(frame);
      person.dispose();
      plinth.geometry.dispose();
      (plinth.material as THREE.Material).dispose();
      ramp.dispose();
      stage.dispose();
    },
  };
}

/** The whole town as a slowly circling model, for the home page. */
export function createDiorama(container: HTMLElement): { dispose(): void } {
  const scene = new THREE.Scene();
  let painted = false;
  const stage = stageFor(container, false, () => {
    if (painted) stage.renderer.render(scene, stage.camera);
  });
  scene.background = new THREE.Color(HORIZON);
  scene.fog = new THREE.Fog(HORIZON, 260, 520);
  const ramp = toonRamp();
  const world = createTownWorld(ramp);
  scene.add(...world.objects);
  const sky = createSky();
  scene.add(sky.mesh);
  const traffic = createTraffic(ramp);
  scene.add(...traffic.objects);
  const ambient = createAmbient(ramp);
  if (ambient.objects.length) scene.add(...ambient.objects);
  /** Far from every road, so no car stops for a walker. */
  const nobody = { x: 1e4, z: 1e4 };
  scene.add(new THREE.AmbientLight(0xe9f0fb, 0.95));
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.1);
  sun.position.set(-80, 120, 60);
  scene.add(sun);
  stage.camera.fov = 32;
  stage.camera.far = 1500;
  stage.camera.updateProjectionMatrix();

  let angle = 0.7;
  let frame = 0;
  let last = performance.now();
  function tick(now: number): void {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!stage.visible) return;
    if (!calm()) {
      angle += dt * 0.045;
      traffic.update(dt, nobody);
      ambient.update(now / 1000);
    } else if (!painted) traffic.update(0, nobody);
    const distance = stage.camera.aspect < 1 ? 330 : 250;
    stage.camera.position.set(Math.sin(angle) * distance, distance * 0.62, Math.cos(angle) * distance);
    stage.camera.lookAt(8, 0, 0);
    sky.mesh.position.copy(stage.camera.position);
    stage.renderer.render(scene, stage.camera);
    if (!painted) {
      painted = true;
      container.classList.add('is-ready');
    }
  }
  frame = requestAnimationFrame(tick);
  return {
    dispose() {
      cancelAnimationFrame(frame);
      world.dispose();
      traffic.dispose();
      ambient.dispose();
      sky.dispose();
      ramp.dispose();
      stage.dispose();
    },
  };
}
