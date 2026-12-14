/** Painted faces: one picture per look, with a cell for each expression. */
import * as THREE from 'three';

export const CELLS = ['neutral', 'smile', 'worried', 'blink', 'talkA', 'talkO', 'talkE', 'joy'] as const;
export type Cell = (typeof CELLS)[number];
export interface FaceLook { skin: string; hair: string; lashes: boolean; bindi: boolean; facialHair?: 'moustache' | 'beard'; glasses: boolean; older: boolean }

const SIZE = 256;
const cache = new Map<string, { texture: THREE.Texture; users: number }>();

function shade(hex: string, light: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return `#${c.setHSL(hsl.h, Math.min(1, hsl.s * 1.08), Math.min(1, Math.max(0, hsl.l + light))).getHexString()}`;
}

function paint(c: CanvasRenderingContext2D, look: FaceLook, cell: Cell): void {
  const ink = '#2a1a18';
  const line = shade(look.skin, -0.2);
  const curve = (w: number, color: string, ...p: number[]) => {
    c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round';
    c.beginPath(); c.moveTo(p[0]!, p[1]!); c.quadraticCurveTo(p[2]!, p[3]!, p[4]!, p[5]!); c.stroke();
  };
  const blob = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
  };
  // Cheeks.
  for (const x of [62, 194]) {
    const g = c.createRadialGradient(x, 152, 2, x, 152, 25);
    g.addColorStop(0, 'rgba(222,92,72,0.34)'); g.addColorStop(1, 'rgba(222,92,72,0)');
    c.fillStyle = g; c.fillRect(x - 27, 125, 54, 54);
  }
  const shut = cell === 'blink' || cell === 'joy';
  for (const s of [-1, 1]) {
    const x = 128 + s * 45, y = 119;
    if (cell === 'joy') curve(5.5, ink, x - 17, y + 5, x, y - 15, x + 17, y + 5);
    else if (shut) curve(5, ink, x - 17, y + 3, x, y + 13, x + 17, y + 3);
    else {
      blob(x, y, 18.5, 18, '#fffaf2');
      c.save(); c.beginPath(); c.ellipse(x, y, 18.5, 18, 0, 0, Math.PI * 2); c.clip();
      blob(x - s * 1.5, y + 1, 13, 15, '#4a2a1c'); blob(x - s * 1.5, y + 4, 10, 10.5, '#80502f'); blob(x - s * 1.5, y, 7.5, 9, '#1c100d');
      blob(x - 5, y - 6, 4.6, 5.2, '#ffffff'); blob(x + 5, y + 6, 2.2, 2.4, 'rgba(255,255,255,.8)');
      c.restore();
      curve(6, ink, x - 19, y - 5, x, y - 27, x + 19, y - 5);
      if (look.lashes) { curve(4.5, ink, x + s * 17, y - 7, x + s * 23, y - 9, x + s * 26, y - 15); curve(3.5, ink, x + s * 13, y - 12, x + s * 18, y - 17, x + s * 19, y - 21); }
    }
    const lift = cell === 'worried' ? -7 : 0;
    curve(look.lashes ? 5 : 7.5, shade(look.hair, -0.02), x - s * 18, 83 + lift, x + s * 2, 74 + (cell === 'joy' ? -4 : 0), x + s * 20, 85 - lift * 0.7);
    if (look.older) { curve(2, line, x + s * 24, 128, x + s * 30, 130, x + s * 32, 136); curve(2, line, 128 + s * 34, 160, 128 + s * 40, 171, 128 + s * 37, 181); }
  }
  // Nose shade.
  curve(3.5, line, 120, 148, 128, 154, 136, 148);
  if (look.facialHair === 'beard') {
    c.fillStyle = look.hair; c.beginPath(); c.moveTo(40, 150); c.quadraticCurveTo(66, 176, 96, 168); c.quadraticCurveTo(128, 154, 160, 168);
    c.quadraticCurveTo(190, 176, 216, 150); c.quadraticCurveTo(214, 226, 128, 246); c.quadraticCurveTo(42, 226, 40, 150); c.fill();
    blob(128, 186, 27, 12, look.skin);
  }
  const lip = look.lashes ? '#a83f46' : '#8a3f38';
  const open = (rx: number, ry: number) => {
    blob(128, 184, rx, ry, '#5c1f22');
    c.save(); c.beginPath(); c.ellipse(128, 184, rx, ry, 0, 0, Math.PI * 2); c.clip();
    blob(128, 184 - ry, rx, ry * 0.55, '#fff6ea'); blob(128, 184 + ry, rx * 0.8, ry * 0.7, '#d9696a'); c.restore();
    c.strokeStyle = lip; c.lineWidth = 3; c.beginPath(); c.ellipse(128, 184, rx, ry, 0, 0, Math.PI * 2); c.stroke();
  };
  if (cell === 'talkA') open(17, 14);
  else if (cell === 'talkO') open(10, 12);
  else if (cell === 'talkE') open(21, 7);
  else if (cell === 'joy') {
    c.fillStyle = '#5c1f22'; c.beginPath(); c.moveTo(102, 174); c.quadraticCurveTo(128, 184, 154, 174); c.quadraticCurveTo(148, 203, 128, 203); c.quadraticCurveTo(108, 203, 102, 174); c.fill();
    c.fillStyle = '#fff6ea'; c.beginPath(); c.moveTo(106, 176); c.quadraticCurveTo(128, 185, 150, 176); c.quadraticCurveTo(128, 194, 106, 176); c.fill();
  } else if (cell === 'worried') curve(5, lip, 110, 190, 128, 178, 146, 190);
  else if (cell === 'smile') curve(5.5, lip, 102, 177, 128, 203, 154, 177);
  else curve(5, lip, 109, 181, 128, 193, 147, 181);
  if (look.facialHair) {
    c.fillStyle = look.hair; c.beginPath(); c.moveTo(128, 160); c.quadraticCurveTo(108, 157, 94, 176); c.quadraticCurveTo(110, 176, 128, 169);
    c.quadraticCurveTo(146, 176, 162, 176); c.quadraticCurveTo(148, 157, 128, 160); c.fill();
  }
  if (look.bindi) blob(128, 86, 5, 5, '#b3202e');
  if (look.glasses) {
    c.strokeStyle = '#2b2b33'; c.lineWidth = 5;
    for (const x of [83, 173]) { c.beginPath(); c.roundRect(x - 29, 95, 58, 50, 20); c.stroke(); c.fillStyle = 'rgba(220,240,255,.14)'; c.fill(); }
    curve(5, '#2b2b33', 112, 114, 128, 107, 144, 114);
    curve(5, '#2b2b33', 54, 112, 35, 109, 8, 110); curve(5, '#2b2b33', 202, 112, 221, 109, 248, 110);
  }
}

/** The face picture for a look (shared between equal looks), or null outside a browser. */
export function faceTexture(look: FaceLook): { texture: THREE.Texture; release(): void } | null {
  if (typeof document === 'undefined') return null;
  const key = JSON.stringify(look);
  let entry = cache.get(key);
  if (!entry) {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE * 4; canvas.height = SIZE * 2;
    const c = canvas.getContext('2d');
    if (!c) return null;
    // See-through skin colour behind the lines keeps their edges clean.
    const s = new THREE.Color(look.skin);
    c.fillStyle = `rgba(${s.r * 255},${s.g * 255},${s.b * 255},0.004)`; c.fillRect(0, 0, canvas.width, canvas.height);
    CELLS.forEach((cell, i) => {
      c.save(); c.translate((i % 4) * SIZE, Math.floor(i / 4) * SIZE);
      c.beginPath(); c.rect(0, 0, SIZE, SIZE); c.clip(); paint(c, look, cell); c.restore();
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    cache.set(key, (entry = { texture, users: 0 }));
  }
  entry.users++;
  const held = entry;
  return { texture: held.texture, release: () => { if (--held.users === 0) { held.texture.dispose(); cache.delete(key); } } };
}
