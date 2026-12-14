import { describe, expect, it } from 'vitest';
import {
  VOICES_KEY,
  createVoice,
  type Store,
  type SynthesisLike,
  type UtteranceLike,
  type VoiceLike,
} from './voice';

class FakeUtterance implements UtteranceLike {
  text = '';
  lang = '';
  pitch = 1;
  rate = 1;
  volume = 1;
  voice: VoiceLike | null = null;

  constructor(text = '') {
    this.text = text;
  }
}

class FakeSynthesis implements SynthesisLike {
  spoken: FakeUtterance[] = [];
  cancels = 0;
  voices: VoiceLike[] = [];
  throwOnSpeak = false;

  speak(utterance: UtteranceLike): void {
    if (this.throwOnSpeak) throw new Error('no speech today');
    this.spoken.push(utterance as FakeUtterance);
  }

  cancel(): void {
    this.cancels++;
  }

  getVoices(): VoiceLike[] {
    return this.voices;
  }
}

function fakeVoice(name: string, lang: string): VoiceLike {
  return { name, lang, voiceURI: `${lang}:${name}` };
}

function memoryStore(): Store {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

const INDIAN_VOICES: VoiceLike[] = [
  fakeVoice('Google US English', 'en-US'),
  fakeVoice('Google UK English Female', 'en-GB'),
  fakeVoice('Google English India', 'en-IN'),
  fakeVoice('Google Hindi', 'hi-IN'),
];

describe('voice', () => {
  it('never throws when speech synthesis is missing', () => {
    const voice = createVoice({ synthesis: null, store: memoryStore() });
    expect(voice.available).toBe(false);
    expect(() => {
      voice.setEnabled(true);
      voice.speak('Namaste', 'priya');
      voice.stop();
    }).not.toThrow();
  });

  it('survives a speech engine that throws', () => {
    const synth = new FakeSynthesis();
    synth.throwOnSpeak = true;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);
    expect(() => voice.speak('Namaste', 'priya')).not.toThrow();
  });

  it('is off by default and stays quiet', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });

    expect(voice.enabled).toBe(false);
    voice.speak('The canteen closes at two.', 'priya');
    expect(synth.spoken).toHaveLength(0);
  });

  it('speaks once turned on and remembers the choice', () => {
    const store = memoryStore();
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store });

    voice.setEnabled(true);
    expect(voice.enabled).toBe(true);
    expect(store.getItem(VOICES_KEY)).toBe('true');

    voice.speak('The canteen closes at two.', 'priya');
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]?.text).toBe('The canteen closes at two.');
  });

  it('remembers the choice in a later session', () => {
    const store = memoryStore();
    store.setItem(VOICES_KEY, 'true');
    expect(createVoice({ synthesis: new FakeSynthesis(), store }).enabled).toBe(true);

    const off = memoryStore();
    off.setItem(VOICES_KEY, 'false');
    expect(createVoice({ synthesis: new FakeSynthesis(), store: off }).enabled).toBe(false);
    expect(VOICES_KEY).toBe('first-rupee:voices');
  });

  it('survives blocked storage', () => {
    const blocked: Store = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    const voice = createVoice({ synthesis: new FakeSynthesis(), store: blocked });
    expect(voice.enabled).toBe(false);
    expect(() => voice.setEnabled(true)).not.toThrow();
    expect(voice.enabled).toBe(true);
  });

  it('cancels the previous line before a new one', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);

    voice.speak('First line.', 'priya');
    expect(synth.cancels).toBe(1);
    voice.speak('Second line.', 'priya');
    expect(synth.cancels).toBe(2);
    expect(synth.spoken).toHaveLength(2);
    expect(synth.spoken[1]?.text).toBe('Second line.');
  });

  it('stops the talking and goes quiet when turned off', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);
    voice.speak('A line.', 'priya');

    voice.setEnabled(false);
    expect(voice.enabled).toBe(false);
    expect(synth.cancels).toBe(2); // once for the new line, once for the switch off
    voice.speak('Another line.', 'priya');
    expect(synth.spoken).toHaveLength(1);
  });

  it('stops on demand', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);
    voice.speak('A line.', 'priya');

    voice.stop();
    expect(synth.cancels).toBe(2);
  });

  it('gives one speaker a stable voice, pitch and rate', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);

    voice.speak('One.', 'priya');
    voice.speak('Two.', 'Priya');
    const first = synth.spoken[0];
    const second = synth.spoken[1];
    expect(second?.voice?.voiceURI).toBe(first?.voice?.voiceURI);
    expect(second?.pitch).toBe(first?.pitch);
    expect(second?.rate).toBe(first?.rate);
    expect(first?.pitch).toBeGreaterThan(0.8);
    expect(first?.pitch).toBeLessThan(1.2);
    expect(first?.rate).toBeGreaterThan(0.9);
    expect(first?.rate).toBeLessThan(1.1);
  });

  it('gives different speakers different voices', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);

    for (const who of ['priya', 'rao', 'lakshmi', 'iqbal']) voice.speak('Hello.', who);
    const used = new Set(synth.spoken.map((u) => u.voice?.voiceURI));
    expect(used.size).toBeGreaterThan(1);
  });

  it('prefers an Indian voice when one is installed', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);

    for (const who of ['priya', 'rao', 'lakshmi']) {
      voice.speak('Hello.', who);
      const lang = synth.spoken.at(-1)?.voice?.lang ?? '';
      expect(['en-IN', 'hi-IN']).toContain(lang);
    }
  });

  it('falls back to English when no Indian voice is installed', () => {
    const synth = new FakeSynthesis();
    synth.voices = [fakeVoice('Google Français', 'fr-FR'), fakeVoice('Google UK English', 'en-GB')];
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);

    voice.speak('Hello.', 'priya');
    expect(synth.spoken[0]?.voice?.lang).toBe('en-GB');
  });

  it('speaks with the browser default when no voice is installed', () => {
    const synth = new FakeSynthesis();
    synth.voices = [];
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);

    expect(() => voice.speak('Hello.', 'priya')).not.toThrow();
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]?.voice).toBeNull();
    expect(synth.spoken[0]?.lang).toBe('en-IN');
  });

  it('ignores an empty line', () => {
    const synth = new FakeSynthesis();
    synth.voices = INDIAN_VOICES;
    const voice = createVoice({ synthesis: synth, store: memoryStore() });
    voice.setEnabled(true);

    voice.speak('   ', 'priya');
    expect(synth.spoken).toHaveLength(0);
  });
});
