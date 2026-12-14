/** The conversation panel. All text goes in as text, never as markup. */
import { choose, lineText, settle, type Dialogue } from '../sim/dialogue';
import { voice } from '../audio/shared';
import { typeCaption, type Caption } from './caption';
import type { GameState } from '../sim/save';

export function openTalk(
  container: HTMLElement,
  dialogue: Dialogue,
  before: GameState,
  onClose: (state: GameState) => void,
) {
  let state = before;
  let lineId = dialogue.start(before);
  let finished = false;

  const panel = document.createElement('section');
  panel.className = 'talk';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Conversation');
  container.appendChild(panel);

  function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  }

  let caption: Caption | null = null;

  function show(): void {
    const line = dialogue.lines[lineId]!;
    const text = lineText(line, state.character);
    const said = make('div', 'talk__said', '');
    said.setAttribute('aria-live', 'polite');
    const words = make('p', 'talk__text', '');
    said.append(make('p', 'talk__who', line.speaker), words);
    const lesson = line.lesson ? make('p', 'talk__lesson', line.lesson) : null;
    if (lesson) {
      lesson.hidden = true;
      said.append(lesson);
    }
    // The line types out in step with the voice; replies arrive when it ends.
    const seconds = voice.speak(text, line.speaker);
    caption?.dispose();
    caption = typeCaption(words, text, seconds, () => {
      if (lesson) lesson.hidden = false;
      replies.classList.remove('is-waiting');
    });
    said.addEventListener('click', () => caption?.finish());

    const replies = make('div', 'talk__replies is-waiting', '');
    line.choices.forEach((choice, i) => {
      const button = make('button', 'talk__reply', `${i + 1}. ${choice.text}`);
      button.type = 'button';
      button.addEventListener('click', () => pick(i));
      replies.append(button);
    });

    const leave = make('button', 'talk__close', 'Close');
    leave.type = 'button';
    leave.addEventListener('click', close);
    panel.replaceChildren(leave, said, replies);
    panel.scrollTop = 0;
    replies.querySelector('button')?.focus({ preventScroll: true });
  }

  function pick(index: number): void {
    const result = choose(dialogue, state, lineId, index);
    state = result.state;
    if (result.next === null) return close();
    lineId = result.next;
    show();
  }

  function onKey(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (event.key === 'Escape') return close();
    // Space finishes the caption, like tapping a dialogue box.
    if (event.key === ' ' && caption && !caption.done) {
      event.preventDefault();
      caption.finish();
      return;
    }
    const index = Number(event.key) - 1;
    if (Number.isInteger(index) && index >= 0 && index < dialogue.lines[lineId]!.choices.length) {
      event.preventDefault();
      pick(index);
    }
  }

  function dispose(): void {
    caption?.dispose();
    voice.stop();
    window.removeEventListener('keydown', onKey);
    panel.remove();
  }

  function close(): void {
    if (finished) return;
    finished = true;
    dispose();
    onClose(settle(before, state));
  }

  window.addEventListener('keydown', onKey);
  show();
  return { dispose };
}
