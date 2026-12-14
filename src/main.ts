import './ui/styles.css';
import './ui/site.css';
import { parseRoute, type Route } from './ui/routes';
import { renderRoute, storyNote, type ViewContext } from './ui/render';
import { openTalk } from './ui/talk';
import { openJournal } from './ui/journal';
import { openCustomerConversation, openCustomerRetry, openCustomerStoryPanel } from './ui/customerStory';
import { openAngles, openDebrief, openDecision } from './ui/chapters';
import { openStoryCard, type StoryCard } from './ui/storyCards';
import {
  ackBeat, ackMorning, ackOpening, clockText, doErrandStep, endDay, endingReflection, ensureStory, errandAt,
  errandChoiceAffordable, errandProgress, eventOptionAffordable, morningCard, newBecause, nextErrandStep, pendingBeat,
  pendingOpening, resolveEvent, tickStory, type NightCard, type MorningCard,
} from './sim/story';
import type { ErrandPlace } from './content/errands';
import { openFirstProduct } from './ui/firstProduct';
import {
  openBankruptPanel as renderBankruptPanel,
  openEndingPanel as renderEndingPanel,
  openFundingPanel as renderFundingPanel,
  openReturnsPanel as renderReturnsPanel,
} from './ui/business';
import { CHARACTERS, type CharacterId } from './sim/characters';
import { clearGame, loadGame, newGame, saveGame, type GameState, type Store } from './sim/save';
import { ANGLES, chapterOf, chooseAngle, decide, debrief, objective, type Chapter } from './sim/chapters';
import { startProduct } from './sim/chapter4';
import {
  acceptOffer,
  attemptPitch,
  beginReturns,
  bootstrapBusiness,
  decideReturn,
  inspectReturn,
  nextStepAdvice,
  retrySalesChapter,
  startMoneyChapter,
  timelineFor,
} from './sim/business';
import { advanceStoryWeek, beginCustomerStory, canOfferCustomer, chooseBatchResponse, complainingBuyer, customerRoundImpossible, markComplaintArrived, resolveComplaint, resolveCustomerSale, retryCustomerSales, STORY_CUSTOMERS, type CustomerId } from './sim/customers';
import { LAKSHMI } from './content/lakshmi';
import { PRIYA } from './content/priya';
import { RAMESH } from './content/ramesh';
import { IQBAL } from './content/iqbal';
import { DEVI } from './content/devi';
import { RAO } from './content/rao';
import type { Dialogue } from './sim/dialogue';
import { PEOPLE, PLACES, SHOPPERS, type PersonId, type PlaceId } from './world/map';
import { missionOf, noticedCount } from './sim/missions';
import { NOTICES, NOTICES_TO_DECIDE } from './content/notices';
import { openNotice } from './ui/noticeCard';
import { createHud, type Hud } from './ui/hud';
import { BAGS, CLOTHES, HAIR_COLOURS, HAIRS, loadLook, OUTFITS, saveLook, SKINS } from './ui/look';
import type { Look } from './world/player';
import { CAMERA_SCALE, loadSettings, openSettings, saveSettings, type GameSettings } from './ui/settings';
import type { TownHandle } from './world/townScene';
import { TALK_RANGE } from './sim/movement';
import { createSound } from './audio/sound';
import { createMusic } from './audio/music';
import { voice } from './audio/shared';
import { formatRupees } from './ui/format';

const TITLES: Record<Route, string> = {
  home: 'First Rupee',
  story: 'Story Mission · First Rupee',
  lessons: 'Direct Lessons · First Rupee',
  returns: 'ReturnsDesk · First Rupee',
  batch: 'BatchCall · First Rupee',
  town: 'Town · First Rupee',
};

const root = document.querySelector<HTMLElement>('#app');
document.addEventListener('fullscreenchange', () => {
  const button = root?.querySelector<HTMLButtonElement>('#town-fullscreen');
  const active = document.fullscreenElement === root;
  button?.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
  button?.setAttribute('title', active ? 'Exit fullscreen' : 'Fullscreen');
  const label = button?.querySelector('b');
  if (label) label.textContent = active ? 'Exit' : 'Fullscreen';
});

/** localStorage, or null where the browser blocks it. */
const store: Store | null = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

/** The saved game, if there is one. */
let game: GameState | null = (() => { const saved = loadGame(store); return saved ? ensureStory(saved) : null; })();
/** The character picked on the story page. */
let chosen: CharacterId | null = game?.character ?? null;
/** False once saving has failed, so the player can be told. */
let saving = true;
/** The live town scene, while the town route is on screen. */
let town: TownHandle | null = null;
let talk: { dispose(): void } | null = null;
let panel: { dispose(): void } | null = null;
let visitor: { dispose(): void } | null = null;
let panelKind: 'angles' | 'decision' | 'debrief' | 'journal' | 'product' | 'funding' | 'selling' | 'returns' | 'bankrupt' | 'ending' | 'story' | null = null;
const sound = createSound();
voice.setMuted(sound.muted);
/** Player settings, remembered between visits. */
let settings: GameSettings = loadSettings(store);
voice.setVolume(settings.voiceVolume);
/** Calm generated background music, in town only. */
const music = createMusic();
music.setVolume(settings.musicVolume);
/** Music begins with the first key or click in town (browsers need a gesture). */
for (const type of ['pointerdown', 'keydown'] as const) {
  window.addEventListener(type, () => { if (town) music.start(); }, { capture: true });
}
/** The mission card and toasts over the town. */
let hud: Hud | null = null;
/** The place the walker is standing at, if any. */
let atPlace: PlaceId | null = null;
let settingsPanel: { dispose(): void } | null = null;
/** True once the aerial opening shot has played this visit. */
let introPlayed = false;
/** The thing to notice the walker is standing at, if any. */
let atMarker: string | null = null;

/** Show sparkles over everything not yet noticed. */
function refreshMarkers(): void {
  if (!town || !game) return;
  const state = game;
  town.setMarkers(NOTICES.filter((n) => !state.flags.includes(`noticed-${n.id}`)));
}

/** Look closer at a thing in town, and note it. */
function openNoticeCard(id: string): void {
  const stage = root?.querySelector<HTMLElement>('#town-stage');
  const notice = NOTICES.find((n) => n.id === id);
  if (!stage || !game || !notice || panel || talk) return;
  const flag = `noticed-${id}`;
  if (!game.flags.includes(flag)) keep({ ...game, flags: [...game.flags, flag] });
  sound.success();
  town?.setPaused(true);
  atMarker = null;
  refreshMarkers();
  talk = openNotice(stage, notice, noticedCount(game), NOTICES_TO_DECIDE, () => {
    talk?.dispose();
    talk = null;
    town?.setPaused(false);
    if (game && chapterOf(game) === 'spark' && noticedCount(game) === NOTICES_TO_DECIDE) {
      hud?.toast('That is enough to start. Head home and choose your idea (follow the yellow pin).');
    }
    refreshSellTarget?.();
    updateHud();
  });
}
/** The ReturnsDesk lesson, while its route is on screen. */
let lesson: { dispose(): void } | null = null;
let lessonToken = 0;
/** Watches the walker so footsteps follow real movement. */
let steps: number | undefined;
/** Bumped whenever the town is torn down, so a late import is ignored. */
let townToken = 0;

function keep(next: GameState): void {
  // Time, hours and "because you" lines come from one pure rule for every kept change.
  const previous = game;
  next = previous && previous.character === next.character ? tickStory(previous, next) : ensureStory(next);
  const because = newBecause(previous, next);
  // Chime when the player learns something new or reaches a new chapter.
  if (game && (next.evidence > game.evidence || chapterOf(next) !== chapterOf(game))) sound.success();
  const before = game ? chapterOf(game) : null;
  game = next;
  saving = saveGame(store, next);
  showProgress();
  const mission = missionOf(next);
  const changed = Boolean(before && before !== mission.chapter);
  if (because.length || changed) {
    hud?.toast([because[because.length - 1], changed ? `New mission: ${mission.title}` : ''].filter(Boolean).join(' '));
  }
  // A new chapter or morning may have a card waiting; show it once nothing else is open.
  window.setTimeout(() => { showNextStoryCard(); }, 0);
}

function showProgress(): void {
  const meters = root?.querySelector('#town-meters');
  if (!game) return;
  const chapter = chapterOf(game);
  const businessChapters = ['product', 'product-done', 'money', 'sell', 'complaint', 'batch', 'aftermath', 'returns', 'bankrupt', 'ending'];
  const money = businessChapters.includes(chapter)
    ? ` · Money ${formatRupees(game.money ?? 0)}${chapter !== 'product' && chapter !== 'product-done' ? ` · Founder ${game.founderPercent ?? 100}%` : ''}`
    : '';
  if (meters) meters.textContent = `Evidence ${game.evidence} · Trust ${game.trust}${money}${saving ? '' : ' · not saved'}`;
  const clock = root?.querySelector('#town-clock');
  if (clock) clock.textContent = clockText(game);
  const objectiveLine = root?.querySelector('#town-objective');
  if (objectiveLine) objectiveLine.textContent = objective(game);
  updateHud();
  const journalButton = root?.querySelector<HTMLButtonElement>('#town-journal');
  if (journalButton) {
    const labels: Record<Chapter, { text: string; aria: string }> = {
      spark: { text: 'Journal (J)', aria: 'Open journal' },
      ask: { text: 'Journal (J)', aria: 'Open journal' },
      decide: { text: 'Decide', aria: 'Decide what to do next' },
      debrief: { text: 'Review', aria: 'Review your decision' },
      product: { text: 'Build product', aria: 'Build the first product' },
      'product-done': { text: 'Continue', aria: 'Continue to the money chapter' },
      money: { text: 'Money', aria: 'Open funding choices' },
      sell: { text: 'Journal (J)', aria: 'Open customer feedback journal' },
      complaint: { text: 'Lid complaint', aria: 'Respond to the customer complaint' },
      batch: { text: 'Supplier batch', aria: 'Choose what to do with the batch' },
      aftermath: { text: 'Weeks ahead', aria: 'Review the batch outcome' },
      returns: { text: 'Returns', aria: 'Open returns cases' },
      bankrupt: { text: 'Retry sales', aria: 'Retry the selling chapter' },
      ending: { text: 'Ending', aria: 'Review the ending' },
    };
    const label = journalButton.querySelector('b');
    if (label) label.textContent = labels[chapter].text;
    journalButton.setAttribute('aria-label', labels[chapter].aria);
    journalButton.title = labels[chapter].text;
  }
}

/** The 3D founder preview on the story page, and the town diorama at home. */
let showcase: { dispose(): void } | null = null;
let preview: { setLook(look: Look): void; dispose(): void } | null = null;

/** Build the "make them yours" controls for the chosen character. */
function renderLookControls(scope: HTMLElement, character: CharacterId): void {
  const host = scope.querySelector<HTMLElement>('#look-controls');
  const group = scope.querySelector<HTMLFieldSetElement>('#look-group');
  if (!host || !group) return;
  group.disabled = false;
  let look = loadLook(store, character);
  const apply = () => {
    saveLook(store, character, look);
    preview?.setLook(look);
  };
  const row = (label: string, build: (opts: HTMLElement) => void) => {
    const r = document.createElement('div');
    r.className = 'look-row';
    const name = document.createElement('span');
    name.className = 'look-row__label';
    name.textContent = label;
    const opts = document.createElement('div');
    opts.className = 'look-row__opts';
    opts.setAttribute('role', 'group');
    opts.setAttribute('aria-label', label);
    build(opts);
    r.append(name, opts);
    host.append(r);
  };
  const press = (opts: HTMLElement, chosen: HTMLButtonElement) => {
    for (const b of opts.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === chosen));
  };
  const swatches = (opts: HTMLElement, colours: string[], current: string | undefined, set: (c: string | undefined) => void, allowNone = false) => {
    const list: (string | undefined)[] = allowNone ? [...colours, undefined] : colours;
    for (const colour of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = colour ? 'swatch' : 'swatch swatch--none';
      if (colour) b.style.background = colour;
      b.setAttribute('aria-label', colour ? `Colour ${colour}` : 'None');
      b.setAttribute('aria-pressed', String(colour === current));
      b.addEventListener('click', () => { set(colour); press(opts, b); apply(); });
      opts.append(b);
    }
  };
  const chips = <T extends string>(opts: HTMLElement, items: { id: T; label: string }[], current: T | undefined, set: (v: T) => void) => {
    for (const item of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = item.label;
      b.setAttribute('aria-pressed', String(item.id === current));
      b.addEventListener('click', () => { set(item.id); press(opts, b); apply(); });
      opts.append(b);
    }
  };
  host.replaceChildren();
  row('Outfit', (o) => chips(o, OUTFITS, look.outfit, (v) => { look = { ...look, outfit: v }; }));
  row('Clothes', (o) => swatches(o, CLOTHES, look.shirt, (c) => { look = { ...look, shirt: c ?? look.shirt }; }));
  row('Hair', (o) => chips(o, HAIRS, look.hairStyle, (v) => { look = { ...look, hairStyle: v }; }));
  row('Hair colour', (o) => swatches(o, HAIR_COLOURS, look.hair, (c) => { look = { ...look, hair: c ?? look.hair }; }));
  row('Skin', (o) => swatches(o, SKINS, look.skin, (c) => { look = { ...look, skin: c ?? look.skin }; }));
  row('Bag', (o) => swatches(o, BAGS, look.bag, (c) => { look = { ...look, bag: c }; }, true));
  preview?.setLook(look);
}

/** Start the founder preview once three.js has loaded. */
async function mountPreview(scope: HTMLElement): Promise<void> {
  const host = scope.querySelector<HTMLElement>('#look-preview');
  if (!host) return;
  const { createPreview } = await import('./world/showcase');
  if (!host.isConnected) return;
  const { isWebGLAvailable } = await import('./world/townScene');
  if (!isWebGLAvailable()) return;
  showcase?.dispose();
  preview = createPreview(host, loadLook(store, chosen ?? 'student'));
  showcase = preview;
}

/** The slowly circling town behind the home page title. */
async function mountDiorama(scope: HTMLElement): Promise<void> {
  const host = scope.querySelector<HTMLElement>('#hero-scene');
  if (!host) return;
  const { createDiorama } = await import('./world/showcase');
  const { isWebGLAvailable } = await import('./world/townScene');
  if (!host.isConnected || !isWebGLAvailable()) return;
  showcase?.dispose();
  showcase = createDiorama(host);
}

function bindStory(scope: HTMLElement): void {
  const button = scope.querySelector<HTMLButtonElement>('#enter-town');
  void mountPreview(scope);
  if (chosen) renderLookControls(scope, chosen);
  const picks = scope.querySelectorAll<HTMLInputElement>('input[name="character"]');
  picks.forEach((pick) => {
    pick.addEventListener('change', () => {
      chosen = CHARACTERS.find((c) => c.id === pick.value)?.id ?? null;
      scope.querySelectorAll('.char').forEach((card) => card.classList.remove('is-selected'));
      pick.closest('.char')?.classList.add('is-selected');
      if (button) button.disabled = !chosen;
      if (chosen) renderLookControls(scope, chosen);
      const name = scope.querySelector('#look-name');
      if (name && chosen) name.textContent = CHARACTERS.find((c) => c.id === chosen)!.name;
      const note = scope.querySelector('#cta-note');
      if (note) note.textContent = storyNote(chosen, game);
    });
  });
  button?.addEventListener('click', () => {
    if (!chosen) return;
    if (game?.character !== chosen) keep(newGame(chosen));
    window.location.hash = '#/town';
  });
  scope.querySelector('#start-over')?.addEventListener('click', () => {
    clearGame(store);
    game = null;
    chosen = null;
    render('story', true);
  });
}

function showNoWebGL(stage: HTMLElement): void {
  stage.innerHTML =
    '<p class="town__fallback">This browser cannot draw the 3D town, because WebGL is unavailable. Try another browser or device.</p>';
}

/**
 * The Overview button switches between the camera that follows the player and
 * the whole-town view.
 */
function bindOverviewButton(scope: HTMLElement): void {
  const button = scope.querySelector<HTMLButtonElement>('#town-overview');
  button?.addEventListener('click', () => {
    if (!town || talk || panel) return;
    town.setOverview(!town.overview);
    button.setAttribute('aria-pressed', String(town.overview));
    // Give the keys back to the walker.
    button.blur();
  });
}

/**
 * Where the story wants the walker next, for the guide pin: the nearest
 * person not yet interviewed while asking, or the nearest customer who can
 * still be offered a box while selling. Null when nobody needs a visit.
 */
function guideTarget(): { x: number; z: number; label: string } | null {
  if (!town || !game) return null;
  const state = game;
  const pos = town.position;
  const chapter = chapterOf(state);
  const mission = missionOf(state);
  if (chapter === 'spark' && !mission.place) {
    spotsFor: {
      let best: { x: number; z: number; label: string } | null = null;
      let bestDistance = Infinity;
      for (const n of NOTICES) {
        if (state.flags.includes(`noticed-${n.id}`)) continue;
        const d = Math.hypot(n.x - pos.x, n.z - pos.z);
        if (d < bestDistance) { best = { x: n.x, z: n.z, label: n.title }; bestDistance = d; }
      }
      if (best) return best;
      break spotsFor;
    }
  }
  if (mission.place) {
    const place = PLACES.find((p) => p.id === mission.place);
    if (place && atPlace !== place.id) return { x: place.x, z: place.z + place.d / 2 + 1, label: place.shortLabel };
    return null;
  }
  let spots: { x: number; z: number; label: string }[] = [];
  if (chapter === 'ask') {
    spots = PEOPLE.filter((p) => !state.flags.includes(`talked-${p.id}`)).map((p) => ({ x: p.x, z: p.z, label: p.name }));
  } else if (chapter === 'sell') {
    spots = STORY_CUSTOMERS.filter((c) => canOfferCustomer(state, c.id)).map((c) => {
      const spot = PEOPLE.find((p) => p.id === c.id) ?? SHOPPERS.find((p) => p.name === c.name) ?? c;
      return { x: spot.x, z: spot.z, label: c.name };
    });
  }
  let best: { x: number; z: number; label: string } | null = null;
  let bestDistance = Infinity;
  for (const spot of spots) {
    const d = Math.hypot(spot.x - pos.x, spot.z - pos.z);
    if (d < bestDistance) { best = spot; bestDistance = d; }
  }
  return best;
}

/** A new story for the same founder, keeping what they noticed in town. */
function freshStart(state: GameState): GameState {
  const fresh = newGame(state.character);
  return { ...fresh, flags: state.flags.filter((f) => f.startsWith('noticed-')), story: { ...fresh.story!, opening: true } };
}

/** Refresh the mission card, with how far away the mission's place is. */
function updateHud(): void {
  if (!hud || !game) return;
  const playerDot = root?.querySelector<HTMLElement>('#town-minimap-player');
  const goalDot = root?.querySelector<HTMLElement>('#town-minimap-goal');
  const toPercent = (value: number, extent: number) => `${Math.max(5, Math.min(95, ((value + extent) / (extent * 2)) * 100))}%`;
  if (town && playerDot) {
    playerDot.style.left = toPercent(town.position.x, 150);
    playerDot.style.top = toPercent(town.position.z, 110);
  }
  const target = guideTarget();
  if (goalDot) {
    goalDot.hidden = !target;
    if (target) {
      goalDot.style.left = toPercent(target.x, 150);
      goalDot.style.top = toPercent(target.z, 110);
    }
  }
  const mission = missionOf(game);
  let where: string | null = null;
  if (mission.place && mission.action) {
    const place = PLACES.find((p) => p.id === mission.place);
    if (place && town) {
      const metres = Math.round(Math.hypot(place.x - town.position.x, place.z - town.position.z) / 5) * 5;
      where = atPlace === place.id ? `You are here: press E to ${mission.action.toLowerCase()}` : `Go to the ${place.label} · ${metres} m`;
    }
  }
  hud.show(mission, where);
}

/**
 * After a chapter ends: open the next one here if it is played here or
 * nowhere in particular; otherwise point the way to its place.
 */
function continueStory(): void {
  if (!game) return;
  if (showNextStoryCard()) return;
  const mission = missionOf(game);
  if (mission.chapter === 'spark' && !mission.place) {
    hud?.toast('Welcome to town! Walk around and notice how people carry and eat lunch. Look for the gold sparkles.');
    updateHud();
    return;
  }
  if (!mission.place || mission.place === atPlace) {
    openCurrentChapterPanel();
    return;
  }
  const place = PLACES.find((p) => p.id === mission.place);
  hud?.toast(`Next: ${mission.action ?? mission.title} at the ${place?.label ?? 'next place'}. Follow the yellow pin.`);
  updateHud();
  refreshSellTarget?.();
}

/** Push the settings into the town, the voices and the hint line. */
function applySettings(): void {
  voice.setVolume(settings.voiceVolume);
  music.setVolume(settings.musicVolume);
  town?.configure({
    controls: settings.controls,
    camera: CAMERA_SCALE[settings.camera],
    quality: settings.quality,
    guide: settings.guide,
    run: settings.alwaysRun,
  });
  const hint = root?.querySelector('#town-hint');
  if (hint) {
    hint.textContent = settings.controls === 'free'
      ? 'WASD walk · ← → or drag to look · Shift run · E talk · J journal · M map · Esc settings'
      : 'W/S walk · A/D turn · Shift run · E talk · J journal · M map · Esc settings';
  }
}

function openSettingsPanel(): void {
  const stage = root?.querySelector<HTMLElement>('#town-stage');
  if (!stage || settingsPanel || talk || panel) return;
  town?.setPaused(true);
  settingsPanel = openSettings(stage, {
    settings,
    voiceMode: voice.mode,
    voiceModes: voice.choices,
    soundOn: !sound.muted,
    musicOn: music.enabled,
    onMusic: (on) => music.setEnabled(on),
    onChange: (next) => {
      settings = next;
      saveSettings(store, settings);
      applySettings();
    },
    onVoiceMode: (mode) => voice.setMode(mode as typeof voice.mode),
    onSound: (on) => {
      sound.setMuted(!on);
      voice.setMuted(!on);
    },
    onTestVoice: () => voice.speak('Hello, like this?', 'Lakshmi'),
    onClose: closeSettingsPanel,
  });
}

function closeSettingsPanel(): void {
  settingsPanel?.dispose();
  settingsPanel = null;
  voice.stop();
  town?.setPaused(false);
}

function bindVoiceButton(scope: HTMLElement): void {
  const button = scope.querySelector<HTMLButtonElement>('#town-voices');
  if (!button) return;
  if (!voice.available) { button.hidden = true; return; }
  const names = { voiced: 'Voices on', blips: 'Chatter', spoken: 'Browser voice', off: 'Voices off' } as const;
  const show = () => {
    button.textContent = names[voice.mode];
    button.title = 'Voices on: recorded voices for every person. Chatter: short sung sounds. Browser voice: your browser reads aloud. Off: silent.';
    button.setAttribute('aria-pressed', String(voice.enabled));
  };
  button.addEventListener('click', () => {
    const mode = voice.cycle();
    show();
    button.blur();
    if (mode !== 'off') voice.speak('Hello, like this?', 'Lakshmi');
  });
  show();
}

function bindSoundButton(scope: HTMLElement): void {
  const button = scope.querySelector<HTMLButtonElement>('#town-sound');
  if (!button) return;
  const show = () => {
    button.textContent = sound.muted ? 'Sound off' : 'Sound on';
    button.setAttribute('aria-pressed', String(!sound.muted));
  };
  button.addEventListener('click', () => {
    sound.setMuted(!sound.muted);
    voice.setMuted(sound.muted);
    show();
    button.blur();
  });
  show();
}

/** Load the lesson on demand, like the town. */
async function mountLesson(which: 'returns' | 'batch'): Promise<void> {
  const token = ++lessonToken;
  const open = which === 'returns'
    ? (await import('./lessons/returns/view')).openReturnsDesk
    : (await import('./lessons/batch/view')).openBatchCall;
  const host = root?.querySelector<HTMLElement>('#returns-root');
  if (token !== lessonToken || !host) return;
  lesson = open(host, () => {
    lesson = null;
    window.location.hash = '#/lessons';
  });
}

function disposeLesson(): void {
  lessonToken += 1;
  lesson?.dispose();
  lesson = null;
}

/** Browsers only allow audio after the player does something. */
for (const type of ['pointerdown', 'keydown'] as const) {
  window.addEventListener(type, () => sound.unlock(), { capture: true });
}

/** The talk button, and the E key, when any named person is close. */
const DIALOGUES: Record<PersonId, Dialogue> = {
  lakshmi: LAKSHMI,
  priya: PRIYA,
  ramesh: RAMESH,
  iqbal: IQBAL,
  devi: DEVI,
  rao: RAO,
};
let nearPerson: CustomerId | null = null;
let talkButton: HTMLButtonElement | null = null;
let refreshSellTarget: (() => void) | null = null;

function closePanel(): void {
  const open = panel;
  panel = null;
  panelKind = null;
  open?.dispose();
  root?.querySelector('#town-stage')?.classList.remove('is-panel-open');
  town?.setPaused(false);
  window.setTimeout(() => { showNextStoryCard(); }, 0);
}

function preparePanel(kind: NonNullable<typeof panelKind>): HTMLElement | null {
  const stage = root?.querySelector<HTMLElement>('#town-stage');
  if (!stage || !town || !game || panel || talk) return null;
  // Never stack a panel on the settings sheet.
  if (settingsPanel) closeSettingsPanel();
  panelKind = kind;
  sound.blip();
  town.setPaused(true);
  stage.classList.add('is-panel-open');
  return stage;
}

function openAnglePanel(): void {
  const stage = preparePanel('angles');
  if (!stage || !game) return;
  panel = openAngles(stage, ANGLES, (id) => {
    closePanel();
    if (game) keep(chooseAngle(game, id));
  });
}

function openDecisionPanel(): void {
  const stage = preparePanel('decision');
  if (!stage || !game) return;
  panel = openDecision(stage, (choice) => {
    closePanel();
    if (!game) return;
    keep(decide(game, choice));
    if (choice === 'change') continueStory();
    else openDebriefPanel();
  });
}

function openDebriefPanel(): void {
  const stage = preparePanel('debrief');
  if (!stage || !game) return;
  const canBuild = game.flags.includes('decision-go');
  panel = openDebrief(stage, debrief(game), () => {
    closePanel();
    if (!game) return;
    keep(freshStart(game));
    continueStory();
  }, closePanel, canBuild ? () => {
    closePanel();
    if (!game) return;
    keep(startProduct(game));
    continueStory();
  } : undefined);
}

function openProductPanel(): void {
  const stage = preparePanel('product');
  if (!stage || !game) return;
  panel = openFirstProduct(stage, game, keep, () => {
    const completed = Boolean(game && chapterOf(game) !== 'product');
    closePanel();
    if (completed) continueStory();
  });
}

function openFundingPanel(): void {
  const stage = preparePanel('funding');
  if (!stage || !game) return;
  const initial = game;
  panel = renderFundingPanel(stage, initial, {
    onPitch: (ask) => {
      if (!game) return attemptPitch(initial, -1);
      const result = attemptPitch(game, ask);
      keep(result.state);
      return result;
    },
    onBootstrap: () => {
      if (!game) return;
      const next = bootstrapBusiness(game);
      closePanel();
      keep(next);
      continueStory();
    },
    onAccept: (offerId) => {
      if (!game) return;
      const next = acceptOffer(game, offerId);
      if (next === game) return;
      closePanel();
      keep(next);
      continueStory();
    },
    onClose: closePanel,
  });
}

function openCustomerPanel(): void {
  if (!game) return;
  const progress = game.customerStory;
  if (!progress || !customerRoundImpossible(game)) return;
  const stage = preparePanel('selling');
  if (!stage || !game) return;
  panel = openCustomerRetry(stage, progress, () => {
    closePanel();
    if (game) keep(retryCustomerSales(game));
  }, closePanel);
}

function openCustomerDecisionPanel(): void {
  const stage = preparePanel('selling');
  if (!stage || !game) return;
  panel = openCustomerStoryPanel(stage, game,
    (choice) => { if (game) { const next = resolveComplaint(game, choice); closePanel(); keep(next); continueStory(); } },
    (choice) => { if (game) { const next = chooseBatchResponse(game, choice); if (next === game) return; closePanel(); keep(next); continueStory(); } },
    () => { if (game) { const next = advanceStoryWeek(game); closePanel(); keep(next); continueStory(); } },
    closePanel);
}

function openReturnsPanel(): void {
  if (!game) return;
  const ready = beginReturns(game);
  if (ready !== game) keep(ready);
  const stage = preparePanel('returns');
  if (!stage || !game) return;
  const initial = game;
  panel = renderReturnsPanel(
    stage,
    initial,
    (inspectionId) => {
      if (!game) return initial;
      const next = inspectReturn(game, inspectionId);
      keep(next);
      return next;
    },
    (decision) => {
      if (!game) return;
      const result = decideReturn(game, decision);
      if (!result.ok) return;
      closePanel();
      keep(result.state);
      continueStory();
    },
    closePanel,
  );
}

function openBankruptPanel(): void {
  const stage = preparePanel('bankrupt');
  if (!stage || !game) return;
  panel = renderBankruptPanel(stage, () => {
    if (!game) return;
    const next = retrySalesChapter(game);
    closePanel();
    keep(next);
    continueStory();
  }, closePanel);
}

function openEndingPanel(): void {
  const stage = preparePanel('ending');
  if (!stage || !game) return;
  panel = renderEndingPanel(stage, game, timelineFor(game), nextStepAdvice(game), () => {
    closePanel();
    if (!game) return;
    keep(freshStart(game));
    continueStory();
  }, endingReflection(game));
}

function openCurrentChapterPanel(): void {
  if (!game || panel || talk) return;
  const chapter = chapterOf(game);
  if (chapter === 'spark') {
    if (noticedCount(game) < NOTICES_TO_DECIDE) {
      hud?.toast(`Notice a few more things around town first (${noticedCount(game)} of ${NOTICES_TO_DECIDE}). Follow the gold sparkles.`);
      return;
    }
    openAnglePanel();
  }
  else if (chapter === 'decide') openDecisionPanel();
  else if (chapter === 'debrief') openDebriefPanel();
  else if (chapter === 'product') openProductPanel();
  else if (chapter === 'product-done') {
    const next = startMoneyChapter(game);
    keep(next);
    continueStory();
  }
  else if (chapter === 'money') openFundingPanel();
  else if (chapter === 'sell') {
    const next = beginCustomerStory(game);
    if (next !== game) keep(next);
    else if (customerRoundImpossible(game)) openCustomerPanel();
    else openJournalPanel();
  }
  else if (chapter === 'complaint' || chapter === 'batch' || chapter === 'aftermath') openCustomerDecisionPanel();
  else if (chapter === 'returns') openReturnsPanel();
  else if (chapter === 'bankrupt') openBankruptPanel();
  else if (chapter === 'ending') openEndingPanel();
  else openJournalPanel();
}

function openJournalPanel(): void {
  const returnToAngles = panelKind === 'angles';
  if (panelKind === 'angles') closePanel();
  const stage = preparePanel('journal');
  if (!stage || !game) return;
  panel = openJournal(stage, game, objective(game), () => {
    closePanel();
    if (returnToAngles) openAnglePanel();
  });
}

function openChapterControl(): void {
  if (!game || panel || talk) return;
  openCurrentChapterPanel();
}


/* ---- story cards: opening, beats, the night, mornings and errands ---- */

/** After a card: the next card, or the chapter's own prompt. Free-roaming chapters are left alone. */
function afterCard(): void {
  if (!game) return;
  if (showNextStoryCard()) return;
  if (['ask', 'sell', 'complaint'].includes(chapterOf(game))) {
    updateHud();
    refreshSellTarget?.();
    return;
  }
  continueStory();
}

/** Show a card in the town's panel slot. Returns false when something else is open. */
function showCard(card: StoryCard, onDone: (choice: number | null, skipped: boolean) => void): boolean {
  const stage = preparePanel('story');
  if (!stage) return false;
  panel = openStoryCard(stage, card, (choice, skipped) => {
    closePanel();
    onDone(choice, skipped);
  });
  return true;
}

/** The next waiting card, if any: opening, morning, then the chapter beat. */
function showNextStoryCard(): boolean {
  if (!game || !town || panel || talk || settingsPanel) return false;
  const opening = pendingOpening(game);
  if (opening) return showOpening(opening, 0);
  const morning = morningCard(game);
  if (morning) return showMorning(morning);
  const beat = pendingBeat(game);
  if (beat) {
    return showCard({ kicker: 'The story so far', title: beat.title, paragraphs: [beat.text], next: 'Continue' }, () => {
      if (game) keep(ackBeat(game));
      afterCard();
    });
  }
  return false;
}

function showOpening(cards: { title: string; text: string }[], index: number): boolean {
  const name = CHARACTERS.find((c) => c.id === game?.character)?.name ?? '';
  const last = index === cards.length - 1;
  return showCard(
    { kicker: `${name} · ${index + 1} of ${cards.length}`, title: cards[index]!.title, paragraphs: [cards[index]!.text], next: last ? 'Begin' : 'Next', skip: last ? undefined : 'Skip' },
    (_choice, skipped) => {
      if (skipped || last) {
        if (game) keep(ackOpening(game));
        afterCard();
      } else showOpening(cards, index + 1);
    },
  );
}

function showMorning(morning: MorningCard): boolean {
  const event = morning.event;
  const options = event?.options ?? [];
  return showCard({
    kicker: morning.title,
    title: event?.title ?? 'A new day',
    paragraphs: [...morning.lines, ...(event ? [event.text] : [])],
    choices: options.map((o) => ({
      label: o.label,
      hint: [(o.effect?.cash ?? 0) < 0 ? `Costs ₹${-o.effect!.cash!}` : '', o.hoursLost ? `Takes an hour` : ''].filter(Boolean).join(' · ') || undefined,
      disabled: !game || !eventOptionAffordable(game, o),
    })),
    next: 'Start the day',
  }, (choice) => {
    if (!game) return;
    if (!event || choice === null) {
      keep(ackMorning(game));
      afterCard();
      return;
    }
    const result = resolveEvent(game, choice);
    if (!result) return;
    keep(result.state);
    showCard({ kicker: event.title, title: 'What happened', paragraphs: [result.because], note: event.options[choice]!.delayed ? 'This is not over. Watch the coming days for what follows.' : undefined, next: 'Continue' }, () => afterCard());
  });
}

function showNight(night: NightCard): void {
  const shown = showCard({
    kicker: 'End of the day',
    title: night.title,
    paragraphs: [`Living costs: ₹${night.living} from your cash.`, ...night.notes],
    list: night.did,
    note: night.hint,
    next: 'Sleep',
  }, () => {
    if (!showNextStoryCard()) afterCard();
  });
  void shown;
}

/** End the day from anywhere. Hours running out never forces it. */
function endTheDay(): void {
  if (!game || !town || panel || talk || settingsPanel) return;
  const result = endDay(game);
  keep(result.state);
  showNight(result.night);
}

/** The errand a visit to this place can start or continue. */
function openErrand(): void {
  if (!game || !town || !atPlace || panel || talk || settingsPanel) return;
  const place = atPlace as ErrandPlace;
  const errand = errandAt(game, place);
  const step = errand ? nextErrandStep(game, errand) : null;
  if (!errand || !step) return;
  const progress = errandProgress(game, errand.id);
  const state = game;
  showCard({
    kicker: `Errand · ${errand.title} · step ${progress.step + 1} of ${errand.steps.length}`,
    title: errand.title,
    paragraphs: [step.text],
    note: step.hours > 0 ? `Takes ${step.hours} hour${step.hours === 1 ? '' : 's'}. This is optional.` : 'Takes no time. This is optional.',
    choices: step.choices?.map((c) => ({
      label: c.label,
      hint: (c.effect?.cash ?? 0) < 0 ? `Costs ₹${-c.effect!.cash!}` : undefined,
      disabled: !errandChoiceAffordable(state, c),
    })),
    next: 'Do it',
    skip: 'Not now',
    dismissible: true,
  }, (choice, skipped) => {
    if (skipped || !game) return;
    const picked = step.choices ? step.choices[choice ?? -1]?.id : undefined;
    const result = doErrandStep(game, errand.id, place, picked);
    if (!result.ok) return;
    keep(result.state);
    sound.success();
    const lines = [result.text, result.reward].filter((x): x is string => Boolean(x));
    if (lines.length) {
      showCard({ kicker: `Errand · ${errand.title}`, title: result.done ? 'Errand finished' : 'Done', paragraphs: lines, note: result.lesson ? `Lesson: ${result.lesson}` : undefined, next: 'Continue' }, () => { refreshSide(); });
    } else refreshSide();
  });
}

let sideErrandButton: HTMLButtonElement | null = null;
let sideDayButton: HTMLButtonElement | null = null;

/** Show the place actions that fit where the walker stands. Cheap enough to call often. */
function refreshSide(): void {
  if (!game || !town) return;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const errand = atPlace ? errandAt(game, atPlace as ErrandPlace) : null;
  const errandText = errand ? `Errand: ${errand.title}${touch ? '' : ' (F)'}` : null;
  if (sideErrandButton) {
    if (sideErrandButton.hidden !== (errandText === null)) sideErrandButton.hidden = errandText === null;
    if (errandText !== null && sideErrandButton.textContent !== errandText) sideErrandButton.textContent = errandText;
  }
  if (sideDayButton) {
    const showDay = atPlace === 'home';
    if (sideDayButton.hidden !== !showDay) sideDayButton.hidden = !showDay;
  }
}

function startTalk(): void {
  const stage = root?.querySelector<HTMLElement>('#town-stage');
  if (!stage || !town || !game || talk || panel || settingsPanel) return;
  if (!nearPerson && atMarker) {
    openNoticeCard(atMarker);
    return;
  }
  if (!nearPerson) {
    // At the mission's place: play its chapter here.
    const mission = missionOf(game);
    if (mission.place && mission.place === atPlace) {
      sound.blip();
      openCurrentChapterPanel();
    }
    return;
  }
  sound.blip();
  if (chapterOf(game) === 'sell' && (
    !STORY_CUSTOMERS.some((person) => person.id === nearPerson) || !canOfferCustomer(game, nearPerson as CustomerId)
  )) return;
  if (chapterOf(game) === 'sell') {
    const id = nearPerson as CustomerId;
    town.setPaused(true);
    town.setSpeaker(PEOPLE.some((p) => p.id === id) ? (id as PersonId) : null);
    music.duck(true);
  sound.duck(true);
    stage.classList.add('is-talking');
    talk = openCustomerConversation(stage, id, game, (offer) => {
      talk = null;
      town?.setSpeaker(null);
      music.duck(false);
    sound.duck(false);
      stage.classList.remove('is-talking');
      if (offer && game) keep(resolveCustomerSale({ ...game, pos: town?.position ?? game.pos }, id, offer.price, offer.answer));
      town?.setPaused(false);
      if (game && chapterOf(game) === 'complaint') {
        if (talkButton) talkButton.hidden = true;
        launchComplaintVisitor();
      } else if (game && customerRoundImpossible(game)) {
        refreshSellTarget?.();
        openCustomerPanel();
      } else {
        refreshSellTarget?.();
      }
    });
    return;
  }
  town.setPaused(true);
  town.setSpeaker(nearPerson as PersonId);
  music.duck(true);
  sound.duck(true);
  stage.classList.add('is-talking');
  talk = openTalk(stage, DIALOGUES[nearPerson as PersonId], { ...game, pos: town.position }, (next) => {
    talk = null;
    town?.setSpeaker(null);
    music.duck(false);
    sound.duck(false);
    stage.classList.remove('is-talking');
    keep(next);
    town?.setPaused(false);
  });
}

function launchComplaintVisitor(): void {
  if (!town || !game || chapterOf(game) !== 'complaint' || visitor) return;
  if (game.customerStory?.complaint === 'arrived') { openCustomerDecisionPanel(); return; }
  const buyerId = game.customerStory ? complainingBuyer(game.customerStory) : undefined;
  const shirt = buyerId === 'lakshmi' ? '#c2417a' : buyerId === 'priya' ? '#e3a92f' : buyerId === 'ramesh' ? '#3f7fbf' : buyerId === 'iqbal' ? '#6a58a8' : buyerId === 'devi' ? '#2f8c72' : buyerId === 'stroller-east' ? '#d9573f' : buyerId === 'stroller-west' ? '#6a58a8' : '#d9573f';
  visitor = town.visitor({ shirt, outfit: 'kurta', hairStyle: 'short' }, { x: -22, z: 0 }, () => {
    visitor?.dispose(); visitor = null;
    if (!game) return;
    keep(markComplaintArrived(game));
    openCustomerDecisionPanel();
  });
}

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
  const key = event.key.toLowerCase();
  const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
  if (!town || typing) return;
  if (key === 'e' || (key === 'enter' && !(event.target instanceof HTMLButtonElement))) startTalk();
  if (key === 'f' && !talk && !panel && !settingsPanel) openErrand();
  if (key === 'n' && !talk && !panel && !settingsPanel && atPlace === 'home') endTheDay();
  if (key === 'm' && !talk && !panel && !settingsPanel) {
    town.setOverview(!town.overview);
    root?.querySelector('#town-overview')?.setAttribute('aria-pressed', String(town.overview));
  }
  if ((key === 'escape' || key === 'h' || key === '?') && !talk && !panel && !settingsPanel) {
    event.preventDefault();
    openSettingsPanel();
    return;
  }
  if (event.key.toLowerCase() === 'j' && (!panel || panelKind === 'angles') && !talk && game) {
    event.preventDefault();
    openJournalPanel();
  }
});

/** Remember where the walker is when the page is closed or hidden. */
window.addEventListener('pagehide', () => {
  if (town && game) saveGame(store, { ...game, pos: town.position });
});

/** Load three.js on demand, so the landing page stays small. */
async function mountTown(): Promise<void> {
  const token = ++townToken;
  const stage = root?.querySelector<HTMLElement>('#town-stage');
  if (!stage || !game) return;

  const { createTown, isWebGLAvailable } = await import('./world/townScene');
  if (token !== townToken || !stage.isConnected || !game) return;

  if (!isWebGLAvailable()) {
    showNoWebGL(stage);
    return;
  }
  try {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn town__talk';
    // The key hint means nothing on a touch screen.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    button.textContent = touch ? 'Talk' : 'Talk (E)';
    button.hidden = true;
    button.addEventListener('click', startTalk);
    let sceneNearPerson: PersonId | null = null;
    // Called many times a second: only touch the button when it changes.
    const showTalk = (text: string | null) => {
      if (button.hidden !== (text === null)) button.hidden = text === null;
      if (text !== null && button.textContent !== text) button.textContent = text;
    };
    refreshSellTarget = () => {
      if (!town || !game) return;
      let person: CustomerId | null = sceneNearPerson;
      if (chapterOf(game) === 'sell') {
        const pos = town.position;
        const nearest = STORY_CUSTOMERS
          .map((candidate) => {
            // Stand where the town actually draws them, not the old small-town spot.
            const spot = PEOPLE.find((p) => p.id === candidate.id) ?? SHOPPERS.find((p) => p.name === candidate.name) ?? candidate;
            return { candidate, distance: Math.hypot(pos.x - spot.x, pos.z - spot.z) };
          })
          .filter((entry) => entry.distance <= TALK_RANGE)
          .sort((a, b) => a.distance - b.distance)[0]?.candidate;
        person = nearest?.id ?? null;
      }
      nearPerson = person;
      if (!person && atMarker) {
        showTalk(touch ? 'Look closer' : 'Look closer (E)');
        return;
      }
      if (!person) {
        // No one to talk to: maybe the mission's place is right here.
        const mission = missionOf(game);
        const here = Boolean(mission.place && mission.action && mission.place === atPlace);
        showTalk(here ? (touch ? mission.action! : `${mission.action} (E)`) : null);
        return;
      }
      const canSell = Boolean(person && chapterOf(game) === 'sell' && canOfferCustomer(game, person));
      const label = STORY_CUSTOMERS.find((customer) => customer.id === person)?.name ?? (person === 'rao' ? 'Mrs Rao' : person ? person[0]!.toUpperCase() + person.slice(1) : '');
      const words = `${canSell ? 'Sell to' : 'Talk to'} ${label}`;
      showTalk(chapterOf(game) === 'sell' && !canSell ? null : touch ? words : `${words} (E)`);
    };
    // Dev only: ?at=x,z starts the walker there, for testing far districts.
    const at = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('at')?.split(',').map(Number) : undefined;
    const start = at && at.length === 2 && at.every(Number.isFinite) ? { x: at[0]!, z: at[1]! } : game.pos;
    town = createTown(stage, {
      start,
      look: loadLook(store, game.character),
      // The aerial opening plays once per visit.
      intro: !introPlayed,
      onRest: (pos) => game && keep({ ...game, pos }),
      onNear: (person) => {
        sceneNearPerson = person;
        const prompt = stage.querySelector<HTMLElement>('#town-context-prompt');
        if (prompt) prompt.innerHTML = person ? 'E <span>·</span> talk' : atPlace ? 'E <span>·</span> enter or interact' : 'WASD <span>·</span> walk &nbsp; E <span>·</span> interact';
        refreshSellTarget?.();
      },
      guide: () => guideTarget(),
      speechLevel: () => voice.level(),
      onMarker: (id) => {
        atMarker = id;
        refreshSellTarget?.();
      },
      onPlace: (place) => {
        atPlace = place;
        const prompt = stage.querySelector<HTMLElement>('#town-context-prompt');
        if (prompt) prompt.innerHTML = place ? 'E <span>·</span> enter or interact' : sceneNearPerson ? 'E <span>·</span> talk' : 'WASD <span>·</span> walk &nbsp; E <span>·</span> interact';
        refreshSellTarget?.();
        updateHud();
      },
      settings: {
        controls: settings.controls,
        camera: CAMERA_SCALE[settings.camera],
        quality: settings.quality,
        guide: settings.guide,
        run: settings.alwaysRun,
      },
    });
    introPlayed = true;
    hud = createHud(stage);
    applySettings();
    refreshMarkers();
    root?.querySelector('#town-settings')?.addEventListener('click', openSettingsPanel);
    talkButton = button;
    stage.appendChild(talkButton);
    sideErrandButton = document.createElement('button');
    sideErrandButton.type = 'button';
    sideErrandButton.className = 'btn town__side';
    sideErrandButton.hidden = true;
    sideErrandButton.addEventListener('click', openErrand);
    sideDayButton = document.createElement('button');
    sideDayButton.type = 'button';
    sideDayButton.className = 'btn town__side';
    sideDayButton.style.bottom = '132px';
    sideDayButton.hidden = true;
    sideDayButton.textContent = touch ? 'End the day' : 'End the day (N)';
    sideDayButton.addEventListener('click', endTheDay);
    stage.append(sideErrandButton, sideDayButton);
    root?.querySelector('#town-endday')?.addEventListener('click', endTheDay);
    const fullscreenButton = root?.querySelector<HTMLButtonElement>('#town-fullscreen');
    fullscreenButton?.addEventListener('click', () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else if (root?.requestFullscreen) void root.requestFullscreen();
    });
    const chapterButton = root?.querySelector<HTMLButtonElement>('#town-journal');
    chapterButton?.addEventListener('click', openChapterControl);
    if (root) bindOverviewButton(root);
    if (root) bindSoundButton(root);
    if (root) bindVoiceButton(root);
    let last = town.position;
    steps = window.setInterval(() => {
      if (!town) return;
      const now = town.position;
      const moved = Math.hypot(now.x - last.x, now.z - last.z);
      sound.setPlace(now.x, now.z, moved / 0.12);
      if (moved > 0.2) sound.step();
      last = now;
      refreshSellTarget?.();
      refreshSide();
      updateHud();
    }, 120);
    if (game) {
      const chapter = chapterOf(game);
      showNextStoryCard();
      if (panel) { /* a story card is waiting: the chapter prompts follow it */ }
      else if (chapter === 'spark') continueStory();
      else if (['product', 'product-done', 'money', 'returns', 'bankrupt', 'ending', 'decide', 'debrief'].includes(chapter)) continueStory();
      // While selling, only start the round or show the retry; the journal stays closed so E can talk.
      if (chapter === 'sell') {
        const next = beginCustomerStory(game);
        if (next !== game) keep(next);
        if (customerRoundImpossible(game)) openCustomerPanel();
      }
      else if (chapter === 'complaint') {
        if (game?.customerStory?.complaint === 'arrived') openCustomerDecisionPanel();
        else launchComplaintVisitor();
      } else if (chapter === 'batch' || chapter === 'aftermath') continueStory();
    }
  } catch {
    showNoWebGL(stage);
  }
}

function disposeTown(): void {
  townToken += 1;
  window.clearInterval(steps);
  closePanel();
  talk?.dispose();
  talk = null;
  if (town && game) keep({ ...game, pos: town.position });
  visitor?.dispose();
  visitor = null;
  refreshSellTarget = null;
  town?.dispose();
  town = null;
  nearPerson = null;
  talkButton?.remove();
  talkButton = null;
  settingsPanel?.dispose();
  settingsPanel = null;
  music.stop();
  hud?.dispose();
  hud = null;
  atPlace = null;
  atMarker = null;
}

function render(route: Route, moveFocus: boolean): void {
  if (!root) return;

  // The town needs a character: send newcomers to choose one.
  if (route === 'town' && !game) {
    window.location.replace('#/story');
    return;
  }
  disposeTown();
  disposeLesson();
  voice.stop();
  showcase?.dispose();
  showcase = null;
  preview = null;

  const ctx: ViewContext = { characterId: chosen, game };

  root.innerHTML = renderRoute(route, ctx);
  root.classList.toggle('app--town', route === 'town');
  root.classList.toggle('app--site', route === 'home' || route === 'story' || route === 'lessons');
  if (route === 'home') void mountDiorama(root);
  document.title = TITLES[route];
  if (route === 'story') bindStory(root);
  if (route === 'town') {
    showProgress();
    void mountTown();
  }
  if (route === 'returns' || route === 'batch') void mountLesson(route);

  if (moveFocus) {
    // The old view is gone, so move focus to the new heading for keyboard users.
    const heading = root.querySelector<HTMLElement>('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
}

window.addEventListener('hashchange', () => {
  render(parseRoute(window.location.hash), true);
});

render(parseRoute(window.location.hash), false);
