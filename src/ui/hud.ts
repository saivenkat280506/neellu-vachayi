/**
 * The mission card in the corner of the town, and a short toast for what just
 * happened or where to go next. All text goes in as text.
 */
import type { Mission } from '../sim/missions';

export interface Hud {
  show(mission: Mission, where: string | null): void;
  toast(text: string): void;
  dispose(): void;
}

export function createHud(stage: HTMLElement): Hud {
  const card = document.createElement('aside');
  card.className = 'mission';
  card.setAttribute('aria-label', 'Current mission');
  const toastEl = document.createElement('div');
  toastEl.className = 'town__toast';
  toastEl.setAttribute('role', 'status');
  toastEl.hidden = true;
  stage.append(card, toastEl);
  let collapsed = typeof window !== 'undefined' && window.matchMedia('(max-width: 600px)').matches;
  let timer = 0;
  let collapseTimer = 0;
  let last = '';

  function show(mission: Mission, where: string | null): void {
    const key = JSON.stringify([mission, where, collapsed]);
    if (key === last) return;
    last = key;
    card.replaceChildren();
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'mission__head';
    head.setAttribute('aria-expanded', String(!collapsed));
    const chapter = document.createElement('span');
    chapter.className = 'mission__chapter';
    chapter.textContent = `Chapter ${mission.number}`;
    const title = document.createElement('span');
    title.className = 'mission__title';
    title.textContent = mission.title;
    head.append(chapter, title);
    head.addEventListener('click', () => {
      window.clearTimeout(collapseTimer);
      collapsed = !collapsed;
      show(mission, where);
    });
    card.append(head);
    window.clearTimeout(collapseTimer);
    if (!collapsed) collapseTimer = window.setTimeout(() => {
      collapsed = true;
      last = '';
      show(mission, where);
    }, 6000);
    if (collapsed) return;
    const goal = document.createElement('p');
    goal.className = 'mission__goal';
    goal.textContent = mission.goal;
    card.append(goal);
    if (mission.steps.length) {
      const list = document.createElement('ul');
      list.className = 'mission__steps';
      for (const step of mission.steps) {
        const item = document.createElement('li');
        item.className = step.done ? 'is-done' : '';
        item.textContent = step.label;
        list.append(item);
      }
      card.append(list);
    }
    if (where) {
      const go = document.createElement('p');
      go.className = 'mission__where';
      go.textContent = where;
      card.append(go);
    }
  }

  function toast(text: string): void {
    toastEl.textContent = text;
    toastEl.hidden = false;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { toastEl.hidden = true; }, 6500);
  }

  return {
    show,
    toast,
    dispose() {
      window.clearTimeout(timer);
      window.clearTimeout(collapseTimer);
      card.remove();
      toastEl.remove();
    },
  };
}
