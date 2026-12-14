/**
 * Story cards: the opening, a chapter beat, a night card, a morning event and
 * errand steps. One small dialog that shows narration and, when asked, a few
 * choices. All text goes in as text. Cards are never spoken: they are read.
 */
import './storyCards.css';

export interface StoryCardChoice {
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface StoryCard {
  kicker?: string;
  title: string;
  paragraphs: string[];
  list?: string[];
  /** Shown as a quiet note at the end, such as a lesson. */
  note?: string;
  choices?: StoryCardChoice[];
  /** Label of the main button when there are no choices. */
  next?: string;
  /** A second button that skips the rest of a sequence. */
  skip?: string;
  /** Escape closes the card even when it has choices (reported as skipped). */
  dismissible?: boolean;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

/** Show one card. `onDone` gets the picked choice index, or null for continue or skip. */
export function openStoryCard(
  container: HTMLElement,
  card: StoryCard,
  onDone: (choice: number | null, skipped: boolean) => void,
): { dispose(): void } {
  const section = make('section', 'story-card');
  section.setAttribute('role', 'dialog');
  section.setAttribute('aria-modal', 'true');
  section.setAttribute('aria-label', card.title);
  if (card.kicker) section.append(make('p', 'story-card__kicker', card.kicker));
  section.append(make('h2', 'story-card__title', card.title));
  for (const text of card.paragraphs) section.append(make('p', 'story-card__text', text));
  if (card.list?.length) {
    const ul = make('ul', 'story-card__list');
    card.list.forEach((item) => ul.append(make('li', '', item)));
    section.append(ul);
  }
  if (card.note) section.append(make('p', 'story-card__note', card.note));
  let finished = false;
  const done = (choice: number | null, skipped: boolean) => {
    if (finished) return;
    finished = true;
    dispose();
    onDone(choice, skipped);
  };
  const actions = make('div', 'story-card__actions');
  if (card.choices?.length) {
    card.choices.forEach((choice, index) => {
      const button = make('button', 'story-card__choice', `${index + 1}. ${choice.label}`);
      button.type = 'button';
      if (choice.hint) {
        button.append(make('span', 'story-card__hint', choice.hint));
      }
      if (choice.disabled) {
        button.disabled = true;
        button.setAttribute('aria-disabled', 'true');
      }
      button.addEventListener('click', () => done(index, false));
      actions.append(button);
    });
  } else {
    const next = make('button', 'story-card__next', card.next ?? 'Continue');
    next.type = 'button';
    next.addEventListener('click', () => done(null, false));
    actions.append(next);
  }
  if (card.skip) {
    const skip = make('button', 'story-card__skip', card.skip);
    skip.type = 'button';
    skip.addEventListener('click', () => done(null, true));
    actions.append(skip);
  }
  section.append(actions);
  container.append(section);
  actions.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });

  const onKey = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (event.key === 'Escape' && (!card.choices?.length || card.dismissible)) {
      event.preventDefault();
      done(null, Boolean(card.skip) || Boolean(card.dismissible));
      return;
    }
    const index = Number(event.key) - 1;
    if (card.choices && Number.isInteger(index) && index >= 0 && index < card.choices.length && !card.choices[index]!.disabled) {
      event.preventDefault();
      done(index, false);
    }
  };
  window.addEventListener('keydown', onKey);
  function dispose(): void {
    window.removeEventListener('keydown', onKey);
    section.remove();
  }
  return { dispose };
}
