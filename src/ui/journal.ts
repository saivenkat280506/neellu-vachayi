/**
 * The journal panel: current objective, evidence, trust, and who you have
 * talked to. All text goes in as text, never as markup.
 */
import './journal.css';
import type { GameState } from '../sim/save';
import { customerJournal } from '../sim/customers';
import { clockText, errandLines, FAIR_DAY, promiseStatus } from '../sim/story';

/** The six people you need to interview, and the flag that records talking to each. */
const INTERVIEWS: ReadonlyArray<{ name: string; flag: string }> = [
  { name: 'Lakshmi', flag: 'talked-lakshmi' },
  { name: 'Priya', flag: 'talked-priya' },
  { name: 'Ramesh', flag: 'talked-ramesh' },
  { name: 'Iqbal', flag: 'talked-iqbal' },
  { name: 'Devi', flag: 'talked-devi' },
  { name: 'Mrs Rao', flag: 'talked-rao' },
];

/** Who you have talked to, in a stable order. Pure. */
export function journalEntries(game: GameState): { name: string; done: boolean }[] {
  return INTERVIEWS.map(({ name, flag }) => ({ name, done: game.flags.includes(flag) }));
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** Open the journal in `container`. Returns a disposer; Escape or Close calls `onClose`. */
export function openJournal(
  container: HTMLElement,
  game: GameState,
  objective: string,
  onClose: () => void,
): { dispose(): void } {
  let finished = false;

  const panel = document.createElement('section');
  panel.className = 'journal';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Journal');

  const closeButton = make('button', 'journal__close', 'Close');
  closeButton.type = 'button';
  closeButton.addEventListener('click', close);

  const title = make('h2', 'journal__title', 'Journal');

  const objectiveSection = make('section', 'journal__objective', '');
  objectiveSection.append(
    make('h3', 'journal__heading', 'Objective'),
    make('p', 'journal__objective-text', objective),
  );

  const stats = make('dl', 'journal__stats', '');
  stats.append(
    make('dt', 'journal__stat-label', 'Evidence'),
    make('dd', 'journal__stat-value', String(game.evidence)),
    make('dt', 'journal__stat-label', 'Trust'),
    make('dd', 'journal__stat-value', String(game.trust)),
  );

  const promise = promiseStatus(game);
  const promiseText = promise.state === 'kept' ? `Promise to Amma kept on day ${promise.day}.`
    : promise.state === 'late' ? `First profit came on day ${promise.day}, after the fair.`
      : promise.state === 'missed' ? 'The fair has passed. The promise is still open, and the story goes on.'
        : `Promise to Amma: earn your first real rupee of profit before the fair on day ${FAIR_DAY}.`;
  const promiseSection = make('section', 'journal__objective', '');
  promiseSection.append(make('h3', 'journal__heading', 'Promise'), make('p', 'journal__objective-text', promiseText),
    make('p', 'journal__objective-text', clockText(game)));
  const because = (game.story?.log ?? []).slice(-3);
  if (because.length) because.forEach((line) => promiseSection.append(make('p', 'business-panel__finding', line)));
  const side = make('section', 'journal__interviews', '');
  side.append(make('h3', 'journal__heading', 'Side stories (optional)'));
  for (const line of errandLines(game)) {
    const row = make('p', 'journal__side', '');
    row.append(make('span', 'journal__name', line.title), make('span', 'journal__status', line.done ? 'Done' : line.status));
    side.append(row);
  }
  const list = make('ul', 'journal__list', '');
  for (const entry of journalEntries(game)) {
    const item = make('li', `journal__entry${entry.done ? ' journal__entry--done' : ''}`, '');
    item.append(
      make('span', 'journal__name', entry.name),
      make('span', 'journal__status', entry.done ? 'Done' : 'Not yet'),
    );
    list.append(item);
  }

  const interviews = make('section', 'journal__interviews', '');
  interviews.append(make('h3', 'journal__heading', 'Interviews'), list);
  const customerNotes = customerJournal(game);
  if (customerNotes.length) {
    const feedback = make('section', 'journal__interviews', '');
    feedback.append(make('h3', 'journal__heading', 'Customer feedback'));
    customerNotes.forEach((note) => feedback.append(make('p', 'business-panel__finding', note)));
    panel.append(closeButton, title, objectiveSection, promiseSection, stats, interviews, side, feedback);
  } else panel.append(closeButton, title, objectiveSection, promiseSection, stats, interviews, side);
  container.appendChild(panel);

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') close();
  }

  function close(): void {
    if (finished) return;
    finished = true;
    dispose();
    onClose();
  }

  function dispose(): void {
    window.removeEventListener('keydown', onKey);
    closeButton.removeEventListener('click', close);
    panel.remove();
  }

  window.addEventListener('keydown', onKey);
  closeButton.focus({ preventScroll: true });

  return { dispose };
}
