import { CHARACTERS, type CharacterId } from '../sim/characters';
import { formatRupees } from './format';
import type { Route } from './routes';
import type { GameState } from '../sim/save';

/** How each character is described in the UI, on top of the id. */
const ROLE_LABEL: Record<CharacterId, string> = {
  student: 'Student',
  engineer: 'Engineer',
  homemaker: 'Homemaker',
};

/** What the current view needs to know about the player. */
export interface ViewContext {
  /** The character already chosen, if any. */
  characterId?: CharacterId | null;
  /** The saved game, if any. */
  game?: GameState | null;
}

const nameOf = (id: CharacterId) => CHARACTERS.find((c) => c.id === id)!.name;

/** The line under the Enter button, warning before progress is replaced. */
export function storyNote(chosen: CharacterId | null, game: GameState | null): string {
  if (!chosen) return 'Choose a character to unlock the town.';
  if (game && game.character !== chosen) {
    return `Entering as ${nameOf(chosen)} replaces ${nameOf(game.character)}'s saved progress.`;
  }
  return game ? 'Your progress is saved. Carry on where you stopped.' : 'The town is open. Walk in and look around.';
}

let revealObserver: IntersectionObserver | null = null;

/** Reveal `.reveal` sections once as they scroll into view. */
export function observeReveals(scope: ParentNode = document): void {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  revealObserver?.disconnect();
  const nodes = Array.from(scope.querySelectorAll<HTMLElement>('.reveal'));
  if (!nodes.length) return;

  const thresholdY = window.innerHeight * 0.92;
  const pending: HTMLElement[] = [];
  for (const el of nodes) {
    if (el.getBoundingClientRect().top > thresholdY) {
      el.classList.add('is-reveal-pending');
      pending.push(el);
    }
  }
  if (!pending.length) return;

  revealObserver = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove('is-reveal-pending');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
  );
  for (const el of pending) revealObserver.observe(el);
}

/** Smoothly close and remove a panel, or remove immediately under reduced motion. */
export function closePanel(el: HTMLElement): void {
  if (!el.isConnected) return;
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    el.remove();
    return;
  }
  el.setAttribute('data-closing', '');
  const finish = () => {
    if (el.isConnected) el.remove();
  };
  const anims = typeof el.getAnimations === 'function' ? el.getAnimations() : [];
  if (anims.length === 0) {
    finish();
    return;
  }
  Promise.race([
    Promise.allSettled(anims.map((a) => a.finished)),
    new Promise<void>((r) => window.setTimeout(r, 260)),
  ]).then(finish, finish);
}

/** Render the whole shell for a route. */
export function renderRoute(route: Route, ctx: ViewContext = {}): string {
  if (route === 'home' || route === 'story' || route === 'lessons') {
    if (typeof queueMicrotask === 'function' && typeof document !== 'undefined') {
      queueMicrotask(() => observeReveals(document));
    }
  }
  switch (route) {
    case 'story':
      return storyView(ctx);
    case 'lessons':
      return lessonsView();
    case 'batch':
      return '<h1 class="sr-only">BatchCall lesson</h1><div id="returns-root"></div>';
    case 'returns':
      return '<h1 class="sr-only">ReturnsDesk lesson</h1><div id="returns-root"></div>';
    case 'town':
      return townView(ctx);
    default:
      return homeView(ctx);
  }
}

/** The site header shared by the website pages. */
function siteNav(current: 'home' | 'story' | 'lessons'): string {
  const link = (href: string, id: string, label: string) =>
    `<a class="site-nav__link${current === id ? ' is-current' : ''}" href="${href}"${current === id ? ' aria-current="page"' : ''}>${label}</a>`;
  return `
    <header class="site-nav">
      <a class="site-nav__brand" href="#/"><span class="site-nav__seal" aria-hidden="true">₹</span>First Rupee</a>
      <nav class="site-nav__links" aria-label="Site">
        ${link('#/story', 'story', 'Play')}
        ${link('#/lessons', 'lessons', 'Money lessons')}
      </nav>
    </header>`;
}

function siteFoot(): string {
  return `
    <footer class="site-foot">
      <p><span class="site-foot__seal" aria-hidden="true">₹</span> First Rupee is a free, cozy game about starting small.</p>
      <p>Runs in your browser: no account, no tracking, no server. Character voices were recorded offline with OmniVoice (non-commercial licence); everything else is made in code.</p>
    </footer>`;
}

function homeView(ctx: ViewContext): string {
  const resume = ctx.game
    ? `<a class="btn btn--ghost" href="#/town">Continue as ${nameOf(ctx.game.character)}</a>`
    : '';
  const steps: [string, string, string][] = [
    ['Listen', 'Wander the town and talk to six neighbours over chai, at the college gate and outside the courier office.', '01'],
    ['Decide', 'Weigh what you heard. Go ahead, change the idea, or stop before you spend a rupee.', '02'],
    ['Build & fund', 'Pick a supplier at the workshop, order your first boxes, then bootstrap or pitch an investor.', '03'],
    ['Sell & learn', 'Set a price, answer honestly, handle a leaky lid and 100 boxes already in production.', '04'],
  ];
  return `
    ${siteNav('home')}
    <main id="main">
      <section class="hero">
        <div class="hero__scene" id="hero-scene" aria-hidden="true"></div>
        <div class="hero__veil" aria-hidden="true"></div>
        <div class="hero__copy">
          <p class="hero__eyebrow">A cozy business story in a small Indian town</p>
          <h1 class="hero__title">First Rupee</h1>
          <p class="hero__lede">Walk the lanes, listen to the people who live there, and turn one lunch-box idea into your very first sale.</p>
          <div class="hero__actions">
            <a class="btn btn--big" href="#/story">${ctx.game ? 'New story' : 'Start your story'}</a>
            ${resume}
            <a class="btn btn--ghost" href="#/lessons">Money lessons</a>
          </div>
          <p class="hero__note">Keyboard, mouse or touch · about 40 minutes · saves as you play</p>
        </div>
      </section>

      <section class="band reveal" aria-labelledby="how">
        <h2 class="band__title" id="how">How a story plays</h2>
        <ol class="steps">
          ${steps.map(([title, body, n]) => `
            <li class="step">
              <span class="step__n" aria-hidden="true">${n}</span>
              <h3 class="step__title">${title}</h3>
              <p class="step__body">${body}</p>
            </li>`).join('')}
        </ol>
      </section>

      <section class="band band--alt reveal" aria-labelledby="town">
        <h2 class="band__title" id="town">A town worth walking</h2>
        <div class="feats">
          <article class="feat">
            <h3 class="feat__title">People who talk back</h3>
            <p>Every neighbour has their own voice, and their words appear as they speak. Your founder listens; the town does the talking.</p>
          </article>
          <article class="feat">
            <h3 class="feat__title">Look around, notice things</h3>
            <p>Autos waiting at the crossing, tiffins going cold at the bus stop, a temple bell at the west end. What you notice becomes evidence.</p>
          </article>
          <article class="feat">
            <h3 class="feat__title">Real money decisions</h3>
            <p>Savings, supplier costs, margins and returns behave like they would for a first-time founder. No grind, no tricks.</p>
          </article>
        </div>
      </section>

      <section class="band reveal" aria-labelledby="new">
        <h2 class="band__title" id="new">What's new</h2>
        <ul class="news">
          <li><time datetime="2026-11-29">29 Nov 2026</time> Create your founder: outfit, colours, hair and skin, with a live preview.</li>
          <li><time datetime="2026-11-29">29 Nov 2026</time> Start by exploring: twelve things to notice about how the town eats lunch.</li>
          <li><time datetime="2026-11-29">29 Nov 2026</time> Every neighbour has their own voice, with captions that keep pace as they speak.</li>
          <li><time datetime="2026-11-29">29 Nov 2026</time> A bigger town: an outer ring road, flats, buses, autos and cycle-rickshaws, and calm music.</li>
        </ul>
      </section>
    </main>
    ${siteFoot()}
  `;
}

function storyView(ctx: ViewContext): string {
  const cards = CHARACTERS.map(
    (c) => `
        <label class="life${c.id === ctx.characterId ? ' is-selected' : ''}">
          <input class="life__pick" type="radio" name="character" id="char-${c.id}" value="${c.id}" ${c.id === ctx.characterId ? 'checked' : ''} />
          <span class="life__name">${c.name}</span>
          <span class="life__role">${ROLE_LABEL[c.id]}</span>
          <span class="life__facts">
            <span><b>${formatRupees(c.savings)}</b> savings</span>
            <span><b>${c.freeHours} h</b> free a day</span>
          </span>
          <span class="life__strength">${c.strength}</span>
        </label>`,
  ).join('');

  return `
    ${siteNav('story')}
    <main id="main" class="maker">
      <div class="maker__stage">
        <div class="maker__preview" id="look-preview" aria-hidden="true"></div>
        <p class="maker__caption" id="look-name">${ctx.characterId ? nameOf(ctx.characterId) : 'Choose a founder'}</p>
      </div>
      <div class="maker__panel">
        <h1 class="maker__title">Create your founder</h1>
        <p class="maker__lede">Who you start as decides your money and your time. How you look is up to you.</p>

        <fieldset class="maker__group reveal">
          <legend class="maker__legend"><span>1</span> Choose a starting life</legend>
          <div class="lives">${cards}</div>
        </fieldset>

        <fieldset class="maker__group reveal" id="look-group" ${ctx.characterId ? '' : 'disabled'}>
          <legend class="maker__legend"><span>2</span> Make them yours</legend>
          <div id="look-controls" class="looks"></div>
        </fieldset>

        <div class="cta">
          <button class="btn btn--big" type="button" id="enter-town" ${ctx.characterId ? '' : 'disabled'} aria-describedby="cta-note">Enter the town</button>
          <p class="cta__note" id="cta-note">${storyNote(ctx.characterId ?? null, ctx.game ?? null)}</p>
          ${ctx.game ? '<button class="btn btn--small btn--quiet" type="button" id="start-over">Erase saved progress</button>' : ''}
        </div>
      </div>
    </main>
  `;
}

function townView(ctx: ViewContext): string {
  const who = ctx.game ? `Walking in as <strong>${nameOf(ctx.game.character)}</strong>` : '';

  return `
    <h1 class="sr-only">The town of First Rupee</h1>

    <div class="town">
      <div class="town__bar" aria-label="Town information">
        <a class="back" href="#/story">&larr; Back to story</a>
        <p class="town__who">${who}</p>
        <p class="town__who" id="town-meters" role="status"></p>
        <p class="town__objective" id="town-objective" role="status"></p>
        <p class="town__hint" id="town-hint">WASD walk · drag to look · Shift run · E talk · M map · Esc settings</p>
      </div>
      <div class="town__stage" id="town-stage">
        <nav class="town__controls" aria-label="Town controls">
          <p class="town__clock" id="town-clock" aria-label="Day, hours left and cash"></p>
          <button class="town__action" type="button" id="town-overview" aria-pressed="false" aria-label="Open town map (M)" title="Town map · M"><span aria-hidden="true">⌖</span><b>Map</b></button>
          <button class="town__action" type="button" id="town-journal" aria-label="Open journal (J)" title="Journal · J"><span aria-hidden="true">▤</span><b>Journal</b></button>
          <button class="town__action town__action--day" type="button" id="town-endday" aria-label="End the day" title="End the day · N"><span aria-hidden="true">☼</span><b>End day</b></button>
          <button class="town__action" type="button" id="town-settings" aria-label="Open settings" title="Settings · Esc"><span aria-hidden="true">⚙</span><b>Settings</b></button>
          <button class="town__action town__action--fullscreen" type="button" id="town-fullscreen" aria-label="Enter fullscreen" title="Fullscreen"><span aria-hidden="true">⛶</span><b>Fullscreen</b></button>
        </nav>
        <div class="town__minimap" aria-label="Town minimap"><canvas id="town-minimap-canvas" width="128" height="128" aria-hidden="true"></canvas><small>YOU ARE HERE</small></div>
        <div class="town__prompt" id="town-context-prompt" aria-live="polite">WASD to walk <span>·</span> E to interact</div>
      </div>
    </div>
  `;
}

function lessonsView(): string {
  return `
    ${siteNav('lessons')}
    <main id="main" class="lessons-page">
      <h1 class="page-hero__title">Money lessons</h1>
      <p class="page-hero__lede">Short, standalone cases from the game. Each one is a single decision a small founder really faces.</p>
      <ul class="lesson-cards">
        <li class="lesson-card reveal">
          <span class="lesson-card__tag">12 cases · 10 min</span>
          <h2 class="lesson-card__title">ReturnsDesk</h2>
          <p>A customer wants to send stock back. Decide what to accept, what to refuse, and what it does to your cash.</p>
          <a class="btn" href="#/lessons/returns">Open ReturnsDesk</a>
        </li>
        <li class="lesson-card lesson-card--alt reveal">
          <span class="lesson-card__tag">8 cases · 8 min</span>
          <h2 class="lesson-card__title">BatchCall</h2>
          <p>Customers report a fault while 100 more are being made. Stop, fix, discount, ship or recall?</p>
          <a class="btn" href="#/lessons/batch">Open BatchCall</a>
        </li>
      </ul>
    </main>
    ${siteFoot()}
  `;
}
