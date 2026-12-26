"use client";

/*
 * Synthesised, so there is nothing to download. Browsers only start audio after
 * a press, so turning it on is also what unlocks it.
 */

let context: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Context =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Context) return null;
    context = new Context();
    const tone = context.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    master = context.createGain();
    master.gain.value = 0.35;
    master.connect(tone).connect(context.destination);
  }
  return context;
}

function bell(frequency: number, { at = 0, ring = 1.1, volume = 0.1 } = {}) {
  const ctx = audio();
  if (!ctx || !master || ctx.state !== "running") return;
  const start = ctx.currentTime + at;
  const partials = [
    { ratio: 1, level: 1, ring },
    { ratio: 2, level: 0.18, ring: ring * 0.45 },
  ];
  for (const partial of partials) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency * partial.ratio, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(
      volume * partial.level,
      start + 0.02,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, start + partial.ring);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + partial.ring + 0.05);
  }
}

const G4 = 392;
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

export const stageAudio = {
  /** Call from a press: browsers keep audio suspended until one. */
  async unlock() {
    const ctx = audio();
    if (ctx && ctx.state !== "running") await ctx.resume();
  },
  answersOpen() {
    bell(C5, { volume: 0.08 });
    bell(G5, { at: 0.14, volume: 0.07 });
  },
  timeUp() {
    bell(G4, { ring: 1.4, volume: 0.08 });
  },
  reveal() {
    bell(C5, { volume: 0.08 });
    bell(E5, { at: 0.12, volume: 0.08 });
    bell(G5, { at: 0.24, ring: 1.6, volume: 0.08 });
  },
  standings() {
    bell(G4, { volume: 0.07 });
    bell(C5, { at: 0.16, ring: 1.4, volume: 0.07 });
  },
  place(rank: number) {
    if (rank === 1) {
      [C5, E5, G5, C6].forEach((frequency, index) =>
        bell(frequency, { at: index * 0.16, ring: 1.8, volume: 0.08 }),
      );
    } else {
      bell(rank === 2 ? E5 : C5, { ring: 1.3, volume: 0.07 });
    }
  },
};

const SOUND_KEY = "hermes_screen_sound";
const listeners = new Set<() => void>();
let soundOn: boolean | null = null;

function readSound(): boolean {
  if (soundOn === null) {
    try {
      soundOn = localStorage.getItem(SOUND_KEY) === "on";
    } catch {
      soundOn = false;
    }
  }
  return soundOn;
}

export const soundSetting = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: readSound,
  getServer: () => false,
  async set(on: boolean) {
    if (on) await stageAudio.unlock();
    soundOn = on;
    try {
      localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {
      // Storage refused: the choice lasts until the page closes.
    }
    listeners.forEach((listener) => listener());
  },
};
