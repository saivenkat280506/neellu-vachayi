import { describe, expect, it } from 'vitest';
import {
  MUTE_KEY,
  createSound,
  type AudioContextLike,
  type BufferLike,
  type BufferSourceLike,
  type FilterLike,
  type GainLike,
  type OscillatorLike,
  type Store,
} from './sound';

class FakeParam {
  value = 1;
  setValueAtTime(value: number, _time: number): void {
    this.value = value;
  }
  linearRampToValueAtTime(value: number, _time: number): void {
    this.value = value;
  }
  exponentialRampToValueAtTime(value: number, _time: number): void {
    this.value = value;
  }
  cancelScheduledValues(_time: number): void {
    /* Nothing to cancel in the fake. */
  }
}

class FakeNode {
  connected: unknown[] = [];
  connect(destination: unknown): unknown {
    this.connected.push(destination);
    return destination;
  }
}

class FakeOscillator extends FakeNode implements OscillatorLike {
  type = 'sine';
  frequency = new FakeParam();
  started: number[] = [];
  stopped: number[] = [];
  start(when?: number): void {
    this.started.push(when ?? 0);
  }
  stop(when?: number): void {
    this.stopped.push(when ?? 0);
  }
}

class FakeGain extends FakeNode implements GainLike {
  gain = new FakeParam();
}

class FakeFilter extends FakeNode implements FilterLike {
  type = 'lowpass';
  frequency = new FakeParam();
  Q = new FakeParam();
}

class FakeBuffer implements BufferLike {
  constructor(readonly length: number) {}
  getChannelData(_channel: number): Float32Array {
    return new Float32Array(this.length);
  }
}

class FakeBufferSource extends FakeNode implements BufferSourceLike {
  buffer: FakeBuffer | null = null;
  started: number[] = [];
  stopped: number[] = [];
  start(when?: number): void {
    this.started.push(when ?? 0);
  }
  stop(when?: number): void {
    this.stopped.push(when ?? 0);
  }
}

class FakeContext implements AudioContextLike {
  currentTime = 0;
  sampleRate = 48000;
  state = 'running';
  destination = { name: 'destination' };
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  filters: FakeFilter[] = [];
  sources: FakeBufferSource[] = [];
  buffers: FakeBuffer[] = [];
  closed = false;

  createOscillator(): FakeOscillator {
    const osc = new FakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }
  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createBiquadFilter(): FakeFilter {
    const filter = new FakeFilter();
    this.filters.push(filter);
    return filter;
  }
  createBufferSource(): FakeBufferSource {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }
  createBuffer(_channels: number, length: number, _sampleRate: number): FakeBuffer {
    const buffer = new FakeBuffer(length);
    this.buffers.push(buffer);
    return buffer;
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.closed = true;
    this.state = 'closed';
    return Promise.resolve();
  }
}

function memoryStore(): Store {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

describe('sound', () => {
  it('never throws when Web Audio is missing', () => {
    const sound = createSound();
    expect(() => {
      sound.unlock();
      sound.step();
      sound.blip();
      sound.success();
      sound.dispose();
    }).not.toThrow();
  });

  it('ignores a broken audio context', () => {
    const sound = createSound({
      createContext: () => {
        throw new Error('boom');
      },
    });
    expect(() => sound.unlock()).not.toThrow();
    expect(() => sound.step()).not.toThrow();
    expect(() => sound.blip()).not.toThrow();
  });

  it('creates the context only when unlocked', () => {
    const ctx = new FakeContext();
    let created = 0;
    const sound = createSound({
      createContext: () => {
        created++;
        return ctx;
      },
    });
    sound.step();
    sound.blip();
    sound.success();
    expect(created).toBe(0);
    expect(ctx.oscillators).toHaveLength(0);
    expect(ctx.sources).toHaveLength(0);

    sound.unlock();
    expect(created).toBe(1);
    sound.unlock();
    expect(created).toBe(1);
  });

  it('limits footsteps to about three per second', () => {
    const ctx = new FakeContext();
    const sound = createSound({ createContext: () => ctx });
    sound.unlock();

    sound.step();
    sound.step();
    sound.step();
    expect(ctx.sources).toHaveLength(1);

    ctx.currentTime = 0.2;
    sound.step();
    expect(ctx.sources).toHaveLength(1);

    ctx.currentTime = 0.34;
    sound.step();
    expect(ctx.sources).toHaveLength(2);

    ctx.currentTime = 0.68;
    sound.step();
    expect(ctx.sources).toHaveLength(3);
  });

  it('uses the supplied walking speed for stride cadence', () => {
    const ctx = new FakeContext();
    const sound = createSound({ createContext: () => ctx });
    sound.unlock();
    sound.setPlace(0, 0, 0);
    sound.step();
    ctx.currentTime = 0.5;
    sound.step();
    expect(ctx.sources).toHaveLength(1);
    ctx.currentTime = 0.69;
    sound.step();
    expect(ctx.sources).toHaveLength(2);
  });

  it('plays a dialogue blip and a short chime', () => {
    const ctx = new FakeContext();
    const sound = createSound({ createContext: () => ctx });
    sound.unlock();
    const ambienceOscillators = ctx.oscillators.length;

    sound.blip();
    expect(ctx.oscillators).toHaveLength(ambienceOscillators + 1);
    expect(ctx.oscillators.at(-1)?.type).toBe('triangle');

    sound.success();
    expect(ctx.oscillators).toHaveLength(ambienceOscillators + 4);
    const last = ctx.oscillators.at(-1);
    expect(last?.type).toBe('sine');
    expect(last && last.stopped[0] !== undefined && last.started[0] !== undefined).toBe(true);
    expect((last?.stopped[0] ?? 0) - (last?.started[0] ?? 0)).toBeLessThan(0.5);
  });

  it('mutes, goes quiet and remembers the choice', () => {
    const store = memoryStore();
    const ctx = new FakeContext();
    const sound = createSound({ store, createContext: () => ctx });
    sound.unlock();

    sound.setMuted(true);
    expect(sound.muted).toBe(true);
    expect(store.getItem(MUTE_KEY)).toBe('true');

    const before = ctx.oscillators.length + ctx.sources.length;
    sound.step();
    sound.blip();
    sound.success();
    expect(ctx.oscillators.length + ctx.sources.length).toBe(before);
    expect(ctx.gains[0]?.gain.value).toBe(0);

    sound.setMuted(false);
    expect(sound.muted).toBe(false);
    expect(store.getItem(MUTE_KEY)).toBe('false');
    expect(ctx.gains[0]?.gain.value).toBe(1);

    sound.blip();
    expect(ctx.oscillators.length).toBe(before + 1);
  });

  it('remembers mute in a later session', () => {
    const store = memoryStore();
    store.setItem(MUTE_KEY, 'true');
    expect(createSound({ store }).muted).toBe(true);
    expect(MUTE_KEY).toBe('first-rupee:muted');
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
    const sound = createSound({ store: blocked });
    expect(sound.muted).toBe(false);
    expect(() => sound.setMuted(true)).not.toThrow();
    expect(sound.muted).toBe(true);
  });

  it('closes the context on dispose and stays quiet', () => {
    const ctx = new FakeContext();
    const sound = createSound({ createContext: () => ctx });
    sound.unlock();
    sound.blip();
    const count = ctx.oscillators.length;

    sound.dispose();
    expect(ctx.closed).toBe(true);
    sound.step();
    sound.blip();
    sound.success();
    expect(ctx.oscillators.length).toBe(count);
    expect(() => sound.dispose()).not.toThrow();
  });
});
