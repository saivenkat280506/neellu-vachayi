/** A small card for something noticed in town. Text goes in as text. */
import type { Notice } from '../content/notices';

export function openNotice(stage: HTMLElement, notice: Notice, count: number, needed: number, onClose: () => void): { dispose(): void } {
  const card = document.createElement('section');
  card.className = 'notice';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', notice.title);
  const tag = document.createElement('p');
  tag.className = 'notice__tag';
  tag.textContent = `Noticed ${count} of ${needed}${count >= needed ? ' · notebook' : ''}`;
  const title = document.createElement('h2');
  title.className = 'notice__title';
  title.textContent = notice.title;
  const text = document.createElement('p');
  text.className = 'notice__text';
  text.textContent = notice.text;
  const insight = document.createElement('p');
  insight.className = 'notice__insight';
  insight.textContent = notice.insight;
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'btn';
  done.textContent = 'Noted';
  done.addEventListener('click', onClose);
  card.append(tag, title, text, insight, done);
  stage.append(card);
  done.focus({ preventScroll: true });
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
  };
  window.addEventListener('keydown', onKey);
  return { dispose() { window.removeEventListener('keydown', onKey); card.remove(); } };
}
