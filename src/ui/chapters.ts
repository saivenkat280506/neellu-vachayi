import './chapters.css';
type AngleId = 'hot' | 'leakproof' | 'style';

function button(text: string, action: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.className = 'chapter-panel__choice';
  el.type = 'button';
  el.textContent = text;
  el.addEventListener('click', action);
  return el;
}

function panel(container: HTMLElement, titleText: string): HTMLElement {
  const section = document.createElement('section');
  section.className = 'chapter-panel';
  section.setAttribute('role', 'dialog');
  section.setAttribute('aria-modal', 'true');
  section.setAttribute('aria-label', titleText);
  const title = document.createElement('h2');
  title.className = 'chapter-panel__title';
  title.textContent = titleText;
  section.append(title);
  container.append(section);
  return section;
}

export function openAngles(
  container: HTMLElement,
  angles: ReadonlyArray<{ id: AngleId; title: string; pitch: string }>,
  onChoose: (id: AngleId) => void,
): { dispose(): void } {
  const section = panel(container, 'Choose a problem angle');
  const intro = document.createElement('p');
  intro.className = 'chapter-panel__intro';
  intro.textContent = 'What should your lunch box solve first? Choose one angle to explore.';
  section.append(intro);
  angles.forEach((angle, index) => {
    const choice = button(`${index + 1}. ${angle.title} — ${angle.pitch}`, () => onChoose(angle.id));
    section.append(choice);
  });
  section.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

export function openDecision(
  container: HTMLElement,
  onChoose: (choice: 'go' | 'change' | 'stop') => void,
): { dispose(): void } {
  const section = panel(container, 'Decide what to do next');
  const intro = document.createElement('p');
  intro.className = 'chapter-panel__intro';
  intro.textContent = 'Use what you heard to choose your next step.';
  section.append(
    intro,
    button('Go ahead', () => onChoose('go')),
    button('Change the idea', () => onChoose('change')),
    button('Stop', () => onChoose('stop')),
  );
  section.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

export function openDebrief(
  container: HTMLElement,
  review: { verdict: string; strong: boolean; lessons: string[] },
  onStartOver: () => void,
  onClose: () => void,
  onBuild?: () => void,
): { dispose(): void } {
  const section = panel(container, 'What you learned');
  const close = document.createElement('button');
  close.className = 'chapter-panel__close';
  close.type = 'button';
  close.textContent = 'Close';
  close.addEventListener('click', onClose);
  const verdict = document.createElement('p');
  verdict.className = 'chapter-panel__intro';
  verdict.textContent = review.verdict;
  const lessons = document.createElement('ul');
  lessons.className = 'chapter-panel__lessons';
  review.lessons.forEach((text) => {
    const item = document.createElement('li');
    item.textContent = text;
    lessons.append(item);
  });
  const restart = button('Start over', onStartOver);
  section.prepend(close);
  section.append(verdict, lessons);
  if (onBuild) section.append(button('Build the first product', onBuild));
  section.append(restart);
  close.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}
