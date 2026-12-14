/**
 * Player settings: stored in localStorage, edited in a small panel over the
 * town. All text goes in as text, never as markup.
 */
export interface GameSettings {
  controls: 'free' | 'classic';
  camera: 'close' | 'normal' | 'far';
  quality: 'high' | 'low';
  guide: boolean;
  alwaysRun: boolean;
  /** 0..1 */
  voiceVolume: number;
  /** 0..1 */
  musicVolume: number;
}

export const SETTINGS_KEY = 'first-rupee:settings';

export const DEFAULT_SETTINGS: GameSettings = {
  controls: 'free',
  camera: 'normal',
  quality: 'high',
  guide: true,
  alwaysRun: false,
  voiceVolume: 0.9,
  musicVolume: 0.45,
};

export const CAMERA_SCALE: Record<GameSettings['camera'], number> = { close: 0.75, normal: 1, far: 1.35 };

export function loadSettings(store: Pick<Storage, 'getItem'> | null): GameSettings {
  try {
    const raw = JSON.parse(store?.getItem(SETTINGS_KEY) ?? 'null') as Partial<GameSettings> | null;
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
    const pick = <K extends keyof GameSettings>(key: K, ok: (v: unknown) => boolean): GameSettings[K] =>
      ok(raw[key]) ? (raw[key] as GameSettings[K]) : DEFAULT_SETTINGS[key];
    return {
      controls: pick('controls', (v) => v === 'free' || v === 'classic'),
      camera: pick('camera', (v) => v === 'close' || v === 'normal' || v === 'far'),
      quality: pick('quality', (v) => v === 'high' || v === 'low'),
      guide: pick('guide', (v) => typeof v === 'boolean'),
      alwaysRun: pick('alwaysRun', (v) => typeof v === 'boolean'),
      voiceVolume: pick('voiceVolume', (v) => typeof v === 'number' && v >= 0 && v <= 1),
      musicVolume: pick('musicVolume', (v) => typeof v === 'number' && v >= 0 && v <= 1),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(store: Pick<Storage, 'setItem'> | null, settings: GameSettings): void {
  try {
    store?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* Blocked storage: the settings last for this visit only. */
  }
}

/** The keyboard and mouse controls, for the help panel and the settings. */
export function controlsHelp(controls: GameSettings['controls']): [string, string][] {
  return [
    controls === 'free' ? ['W A S D, ↑ ↓', 'Walk (relative to the camera)'] : ['W / S, ↑ ↓', 'Walk forward and back'],
    controls === 'free' ? ['← → / drag', 'Turn the camera'] : ['A / D, ← →', 'Turn'],
    ['Mouse wheel', 'Zoom in and out'],
    ['Shift', 'Run'],
    ['E or Enter', 'Talk, or enter a place'],
    ['J', 'Journal'],
    ['M', 'Town map'],
    ['1 – 9', 'Pick an answer'],
    ['Esc', 'Close / settings'],
    ['H or ?', 'This help'],
  ];
}

export interface SettingsHooks {
  settings: GameSettings;
  voiceMode: string;
  voiceModes: { id: string; label: string }[];
  soundOn: boolean;
  musicOn: boolean;
  onMusic(on: boolean): void;
  onChange(settings: GameSettings): void;
  onVoiceMode(mode: string): void;
  onSound(on: boolean): void;
  onTestVoice(): void;
  onClose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** A row of exclusive choices, shown as toggle buttons. */
function choiceRow<T extends string>(label: string, options: { id: T; label: string }[], current: T, pick: (id: T) => void): HTMLElement {
  const row = el('div', 'settings__row');
  const name = el('p', 'settings__label', label);
  const group = el('div', 'settings__choices');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const option of options) {
    const button = el('button', 'settings__choice', option.label);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(option.id === current));
    button.addEventListener('click', () => {
      for (const other of group.querySelectorAll('button')) other.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      pick(option.id);
    });
    group.append(button);
  }
  row.append(name, group);
  return row;
}

/** Open the settings panel over `stage`. */
export function openSettings(stage: HTMLElement, hooks: SettingsHooks): { dispose(): void } {
  const s = { ...hooks.settings };
  const change = () => hooks.onChange({ ...s });
  const panel = el('section', 'settings');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Settings');

  const close = el('button', 'talk__close', '← Back to town');
  close.type = 'button';
  close.setAttribute('aria-label', 'Back to town');
  close.addEventListener('click', hooks.onClose);
  const title = el('h2', 'settings__title', 'Settings');

  const sound = el('div', 'settings__group');
  sound.append(el('h3', 'settings__heading', 'Sound'));
  sound.append(choiceRow('Voices', hooks.voiceModes, hooks.voiceMode, (id) => hooks.onVoiceMode(id)));
  const volumeRow = el('div', 'settings__row');
  const volumeLabel = el('label', 'settings__label', 'Voice volume');
  const volume = el('input', 'settings__range');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '100';
  volume.value = String(Math.round(s.voiceVolume * 100));
  volume.id = 'settings-volume';
  volumeLabel.htmlFor = volume.id;
  volume.addEventListener('input', () => { s.voiceVolume = Number(volume.value) / 100; change(); });
  const test = el('button', 'settings__choice', 'Test voice');
  test.type = 'button';
  test.addEventListener('click', hooks.onTestVoice);
  volumeRow.append(volumeLabel, volume, test);
  sound.append(volumeRow);
  sound.append(choiceRow('Music', [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }], hooks.musicOn ? 'on' : 'off', (id) => hooks.onMusic(id === 'on')));
  const musicRow = el('div', 'settings__row');
  const musicLabel = el('label', 'settings__label', 'Music volume');
  const musicVolume = el('input', 'settings__range');
  musicVolume.type = 'range';
  musicVolume.min = '0';
  musicVolume.max = '100';
  musicVolume.value = String(Math.round(s.musicVolume * 100));
  musicVolume.id = 'settings-music';
  musicLabel.htmlFor = musicVolume.id;
  musicVolume.addEventListener('input', () => { s.musicVolume = Number(musicVolume.value) / 100; change(); });
  musicRow.append(musicLabel, musicVolume);
  sound.append(musicRow);
  sound.append(choiceRow('Sound effects', [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }], hooks.soundOn ? 'on' : 'off', (id) => hooks.onSound(id === 'on')));

  const play = el('div', 'settings__group');
  play.append(el('h3', 'settings__heading', 'Controls & camera'));
  const keys = el('dl', 'settings__keys');
  const renderKeys = () => {
    keys.replaceChildren();
    for (const [key, what] of controlsHelp(s.controls)) keys.append(el('dt', '', key), el('dd', '', what));
  };
  play.append(choiceRow('Movement', [{ id: 'free', label: 'Camera-relative' }, { id: 'classic', label: 'Classic (A/D turn)' }], s.controls, (id) => { s.controls = id; renderKeys(); change(); }));
  play.append(choiceRow('Camera', [{ id: 'close', label: 'Close' }, { id: 'normal', label: 'Normal' }, { id: 'far', label: 'Far' }], s.camera, (id) => { s.camera = id; change(); }));
  play.append(choiceRow('Always run', [{ id: 'off', label: 'Off' }, { id: 'on', label: 'On' }], s.alwaysRun ? 'on' : 'off', (id) => { s.alwaysRun = id === 'on'; change(); }));
  play.append(choiceRow('Guide pin', [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }], s.guide ? 'on' : 'off', (id) => { s.guide = id === 'on'; change(); }));
  play.append(choiceRow('Graphics', [{ id: 'high', label: 'High' }, { id: 'low', label: 'Low (faster)' }], s.quality, (id) => { s.quality = id; change(); }));
  renderKeys();
  play.append(keys);

  panel.append(close, title, sound, play);
  stage.append(panel);
  close.focus({ preventScroll: true });
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); hooks.onClose(); }
  };
  window.addEventListener('keydown', onKey);
  return {
    dispose() {
      window.removeEventListener('keydown', onKey);
      panel.remove();
    },
  };
}
