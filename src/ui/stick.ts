/** An on-screen thumb stick for touch screens. */
import { stickInput, type Vec2 } from '../sim/movement';

const RADIUS = 46;

export function createStick(container: HTMLElement, onChange: () => void) {
  const base = document.createElement('div');
  base.className = 'stick';
  base.setAttribute('aria-hidden', 'true');
  const knob = document.createElement('div');
  knob.className = 'stick__knob';
  base.appendChild(knob);
  container.appendChild(base);

  let value: Vec2 = { x: 0, z: 0 };
  let pointer: number | null = null;

  function move(event: PointerEvent): void {
    if (event.pointerId !== pointer) return;
    const box = base.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const reach = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
    knob.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`;
    value = stickInput(dx, dy, RADIUS);
    onChange();
  }

  function release(): void {
    pointer = null;
    value = { x: 0, z: 0 };
    knob.style.transform = '';
    onChange();
  }

  const up = (event: PointerEvent) => {
    if (event.pointerId === pointer) release();
  };

  base.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    pointer = event.pointerId;
    base.setPointerCapture(pointer);
    move(event);
  });
  base.addEventListener('pointermove', move);
  base.addEventListener('pointerup', up);
  base.addEventListener('pointercancel', up);
  base.addEventListener('lostpointercapture', up);

  return {
    get value(): Vec2 {
      return value;
    },
    release,
    dispose(): void {
      base.remove();
    },
  };
}
