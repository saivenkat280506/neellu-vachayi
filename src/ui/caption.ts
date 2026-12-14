/**
 * Live captions: a line types out in step with the voice saying it, a little
 * slower at commas and full stops, like a transcript scrolling as someone
 * talks. Text goes in as text. With reduced motion it appears at once.
 */

/** How much longer the pause after a character is than a plain letter. */
function weightOf(ch: string): number {
  if (ch === ',' || ch === ';' || ch === ':') return 5;
  if (ch === '.' || ch === '!' || ch === '?') return 9;
  if (ch === ' ') return 1.4;
  return 1;
}

/** When (0..1 of the line) each character should appear. Pure, for tests. */
export function revealTimes(text: string): number[] {
  const weights = [...text].map(weightOf);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let run = 0;
  return weights.map((w) => {
    const at = run / total;
    run += w;
    return at;
  });
}

export interface Caption {
  /** Show the whole line now. */
  finish(): void;
  readonly done: boolean;
  dispose(): void;
}

export function typeCaption(el: HTMLElement, text: string, seconds: number, onDone?: () => void): Caption {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chars = [...text];
  const times = revealTimes(text);
  // Captions lead the voice a touch, so reading never lags behind hearing.
  const span = Math.max(0.4, seconds * 0.92) * 1000;
  const shown = document.createElement('span');
  const rest = document.createElement('span');
  rest.className = 'caption__rest';
  rest.setAttribute('aria-hidden', 'true');
  el.replaceChildren(shown, rest);
  el.setAttribute('aria-label', text);
  let done = false;
  let frame = 0;
  const start = performance.now();
  let count = -1;

  function finish(): void {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    shown.textContent = text;
    rest.textContent = '';
    el.classList.remove('is-typing');
    onDone?.();
  }

  function step(now: number): void {
    const t = (now - start) / span;
    let n = 0;
    while (n < chars.length && times[n]! <= t) n++;
    if (n !== count) {
      count = n;
      shown.textContent = chars.slice(0, n).join('');
      // The rest is laid out but invisible, so the box does not jump.
      rest.textContent = chars.slice(n).join('');
    }
    if (n >= chars.length) finish();
    else frame = requestAnimationFrame(step);
  }

  if (calm) finish();
  else {
    el.classList.add('is-typing');
    frame = requestAnimationFrame(step);
  }
  return {
    finish,
    get done() { return done; },
    dispose() { done = true; cancelAnimationFrame(frame); },
  };
}
