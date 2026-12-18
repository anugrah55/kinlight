// Chiptune sound made live with WebAudio: pulse-wave lead, triangle bass, noise drums, plus sound
// effects. Nothing is loaded from files. The AudioContext starts on the first key press (browsers
// require a gesture), and `?mute=1` turns everything off for test runs.
import { TRACKS, type Track } from './music.ts';

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteFreq(n: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
  if (!m) return 0;
  let semi = NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const midi = (Number(m[3]) + 1) * 12 + semi;
  semi = midi - 69;
  return 440 * Math.pow(2, semi / 12);
}

interface Chord { root: number; tones: number[] } // midi numbers around octave 3

function parseChord(c: string): Chord {
  const m = /^([A-G])([#b]?)(.*)$/.exec(c)!;
  const root = 48 + NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const q = m[3];
  const third = q.startsWith('m') && !q.startsWith('maj') ? 3 : q.startsWith('sus') ? 5 : 4;
  const fifth = q.includes('dim') ? 6 : 7;
  const seventh = q.includes('maj7') ? 11 : q.includes('7') ? 10 : 12;
  return { root, tones: [0, third, fifth, seventh, 12] };
}

function degree(ch: Chord, d: string): number {
  const map: Record<string, number> = { R: 0, '1': 0, '3': 1, '5': 2, '7': 3, '8': 4 };
  return ch.root + ch.tones[map[d] ?? 0];
}

const midiFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface Ev { step: number; len: number; freq: number }

interface Compiled {
  track: Track;
  steps: number;
  lead: Ev[];
  bass: Ev[];
  arp: Ev[];
  drums: { step: number; kind: string }[];
}

function parseRuns(s: string): { tok: string; len: number }[] {
  return s.replace(/\|/g, ' ').split(/\s+/).filter(Boolean).map((t) => {
    const [tok, len] = t.split(':');
    return { tok, len: Number(len || 1) };
  });
}

function compile(track: Track): Compiled {
  const chords = track.chords.map(parseChord);
  const steps = chords.length * 16;
  const lead: Ev[] = [];
  let at = 0;
  for (const { tok, len } of parseRuns(track.lead)) {
    if (tok !== 'r') lead.push({ step: at, len, freq: noteFreq(tok) });
    at += len;
  }
  const perBar = (pattern: string | undefined, octave: number): Ev[] => {
    if (!pattern) return [];
    const runs = parseRuns(pattern);
    const out: Ev[] = [];
    chords.forEach((ch, bar) => {
      let s = 0;
      for (const { tok, len } of runs) {
        if (tok !== 'r' && s < 16) out.push({ step: bar * 16 + s, len, freq: midiFreq(degree(ch, tok) + octave * 12) });
        s += len;
      }
    });
    return out;
  };
  const drums: { step: number; kind: string }[] = [];
  if (track.drums) {
    const pat = track.drums.replace(/\s/g, '');
    for (let bar = 0; bar < chords.length; bar++) [...pat].forEach((k, i) => { if (k !== '.' && i < 16) drums.push({ step: bar * 16 + i, kind: k }); });
  }
  return { track, steps, lead, bass: perBar(track.bass, -1), arp: perBar(track.arp, 1), drums };
}

export type Sfx =
  | 'blip' | 'tick' | 'ok' | 'back' | 'bump' | 'door' | 'jump' | 'spot' | 'menu' | 'hit' | 'hitStrong' | 'hitWeak'
  | 'faint' | 'throw' | 'lanternTick' | 'caught' | 'fail' | 'coin' | 'save' | 'statUp' | 'statDown' | 'run' | 'heal'
  | 'evolve' | 'sparkle' | 'error' | 'grass' | 'whoosh';

export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private pulses: Record<string, PeriodicWave> = {};
  private compiled = new Map<string, Compiled>();
  private current: string | null = null;
  private song: Compiled | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  private resumeAfterJingle: string | null = null;
  private jingleTimer: number | null = null;
  readonly muted: boolean;
  musicVol = 0.6;
  sfxVol = 0.8;

  constructor(muted: boolean) {
    this.muted = muted;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  /** create the AudioContext; call from a key press */
  unlock(): void {
    if (this.ctx || this.muted) return;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    this.ctx = c;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(c.destination);
    this.musicBus = c.createGain();
    this.sfxBus = c.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.setVolumes(this.musicVol, this.sfxVol);
    const len = Math.floor(c.sampleRate * 0.5);
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    for (const duty of [0.125, 0.25, 0.5]) {
      const n = 32, real = new Float32Array(n), imag = new Float32Array(n);
      for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
      this.pulses[duty] = c.createPeriodicWave(real, imag);
    }
    if (this.current) { const name = this.current; this.current = null; this.music(name); }
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (!this.ctx) return;
    this.musicBus.gain.value = music * 0.55;
    this.sfxBus.gain.value = sfx * 0.7;
  }

  // ---------------------------------------------------------------- music
  music(name: string | null): void {
    if (name === this.current && (this.timer !== null || !this.ctx)) return;
    this.stopSong();
    this.current = name;
    if (!name || !this.ctx || !TRACKS[name]) return;
    let comp = this.compiled.get(name);
    if (!comp) { comp = compile(TRACKS[name]); this.compiled.set(name, comp); }
    this.song = comp;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  /** play a one-shot jingle, then go back to the music that was playing */
  jingle(name: string): Promise<void> {
    if (!this.ctx || !TRACKS[name]) return new Promise((r) => setTimeout(r, 400));
    const back = this.resumeAfterJingle ?? this.current;
    const comp = this.compiled.get(name) ?? compile(TRACKS[name]);
    this.compiled.set(name, comp);
    const dur = (comp.steps * 60) / comp.track.bpm / 4;
    this.music(name);
    this.resumeAfterJingle = back;
    if (this.jingleTimer) clearTimeout(this.jingleTimer);
    return new Promise((r) => {
      this.jingleTimer = window.setTimeout(() => {
        this.jingleTimer = null;
        const to = this.resumeAfterJingle;
        this.resumeAfterJingle = null;
        if (this.current === name) this.music(to);
        r();
      }, dur * 1000 + 80);
    });
  }

  private stopSong(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.song = null;
  }

  private schedule(): void {
    const c = this.ctx, song = this.song;
    if (!c || !song) return;
    const stepDur = 60 / song.track.bpm / 4;
    while (this.nextTime < c.currentTime + 0.15) {
      const s = this.step;
      if (s >= song.steps) {
        if (song.track.loop === false) { this.stopSong(); return; }
        this.step = 0;
        continue;
      }
      const t = this.nextTime;
      const duty = song.track.duty ?? 0.25;
      for (const e of song.lead) if (e.step === s) this.voice(t, e.freq, e.len * stepDur, this.pulses[duty], 0.085, true);
      for (const e of song.bass) if (e.step === s) this.voice(t, e.freq, e.len * stepDur, 'triangle', 0.2, false);
      for (const e of song.arp) if (e.step === s) this.voice(t, e.freq, e.len * stepDur * 0.9, this.pulses[0.125], 0.03, false);
      for (const d of song.drums) if (d.step === s) this.drum(t, d.kind);
      this.step++;
      this.nextTime += stepDur;
    }
  }

  private voice(t: number, freq: number, dur: number, wave: OscillatorType | PeriodicWave, vol: number, vibrato: boolean): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    if (typeof wave === 'string') o.type = wave as OscillatorType;
    else o.setPeriodicWave(wave);
    o.frequency.setValueAtTime(freq, t);
    const g = c.createGain();
    const end = t + Math.max(0.04, dur - 0.012);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(vol * 0.62, t + Math.min(0.12, dur * 0.5));
    g.gain.setValueAtTime(vol * 0.62, end - 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    if (vibrato && dur > 0.3) {
      const lfo = c.createOscillator(), depth = c.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(freq * 0.006, t + 0.25);
      lfo.connect(depth).connect(o.frequency);
      lfo.start(t); lfo.stop(end + 0.02);
    }
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(end + 0.02);
  }

  private drum(t: number, kind: string): void {
    const c = this.ctx!;
    if (kind === 'k') {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.35, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g).connect(this.musicBus);
      o.start(t); o.stop(t + 0.16);
      return;
    }
    const len = kind === 's' ? 0.13 : kind === 'o' ? 0.16 : 0.035;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = kind === 's' ? 'bandpass' : 'highpass';
    f.frequency.value = kind === 's' ? 1900 : 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(kind === 's' ? 0.22 : 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(t, Math.random() * 0.3);
    src.stop(t + len + 0.02);
  }

  // ---------------------------------------------------------------- effects
  private tone(freq: number, dur: number, o: { wave?: OscillatorType | 'pulse'; vol?: number; slide?: number; at?: number } = {}): void {
    const c = this.ctx!;
    const t = c.currentTime + (o.at ?? 0);
    const osc = c.createOscillator();
    if (o.wave === 'pulse' || !o.wave) osc.setPeriodicWave(this.pulses[0.25]);
    else osc.type = o.wave;
    osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    const g = c.createGain();
    const v = o.vol ?? 0.18;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, o: { vol?: number; at?: number; freq?: number; type?: BiquadFilterType; sweep?: number } = {}): void {
    const c = this.ctx!;
    const t = c.currentTime + (o.at ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'lowpass';
    f.frequency.setValueAtTime(o.freq ?? 2000, t);
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(o.vol ?? 0.25, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private arp(notes: string[], gap: number, len: number, vol = 0.14): void {
    notes.forEach((n, i) => this.tone(noteFreq(n), len, { at: i * gap, vol }));
  }

  sfx(name: Sfx): void {
    if (!this.ctx) return;
    switch (name) {
      case 'blip': this.tone(990, 0.025, { vol: 0.045 }); break;
      case 'tick': this.tone(1320, 0.03, { vol: 0.07 }); break;
      case 'ok': this.arp(['B5', 'E6'], 0.05, 0.07, 0.1); break;
      case 'back': this.arp(['E5', 'A4'], 0.045, 0.07, 0.1); break;
      case 'error': this.tone(180, 0.18, { vol: 0.12, wave: 'square', slide: 140 }); break;
      case 'bump': this.tone(120, 0.08, { vol: 0.14, wave: 'square', slide: 70 }); break;
      case 'door': this.noise(0.14, { vol: 0.2, freq: 900 }); this.tone(196, 0.12, { wave: 'triangle', vol: 0.2, at: 0.03 }); break;
      case 'jump': this.tone(260, 0.16, { vol: 0.12, slide: 720 }); break;
      case 'spot': this.arp(['G6', 'C7'], 0.06, 0.1, 0.12); break;
      case 'menu': this.arp(['G5', 'D6'], 0.04, 0.06, 0.09); break;
      case 'hit': this.noise(0.12, { vol: 0.35, freq: 1700, sweep: 300 }); this.tone(160, 0.1, { wave: 'square', vol: 0.12, slide: 60 }); break;
      case 'hitStrong': this.noise(0.22, { vol: 0.45, freq: 3200, sweep: 200 }); this.tone(240, 0.2, { wave: 'sawtooth', vol: 0.13, slide: 45 }); break;
      case 'hitWeak': this.noise(0.08, { vol: 0.22, freq: 700, sweep: 200 }); break;
      case 'faint': this.tone(620, 0.55, { vol: 0.12, slide: 70 }); break;
      case 'throw': this.tone(380, 0.22, { wave: 'triangle', vol: 0.18, slide: 980 }); break;
      case 'lanternTick': this.tone(1760, 0.05, { wave: 'triangle', vol: 0.12 }); this.tone(2640, 0.04, { wave: 'sine', vol: 0.05, at: 0.02 }); break;
      case 'caught': this.arp(['C6', 'E6', 'G6', 'C7'], 0.07, 0.12, 0.12); break;
      case 'fail': this.tone(520, 0.2, { vol: 0.12, slide: 180 }); break;
      case 'coin': this.arp(['E6', 'A6'], 0.05, 0.12, 0.1); break;
      case 'save': this.arp(['C6', 'G6', 'E6', 'C7'], 0.06, 0.09, 0.1); break;
      case 'statUp': for (let i = 0; i < 4; i++) this.tone(500 + i * 180, 0.09, { at: i * 0.05, vol: 0.09, slide: 700 + i * 180 }); break;
      case 'statDown': for (let i = 0; i < 4; i++) this.tone(900 - i * 150, 0.09, { at: i * 0.05, vol: 0.09, slide: 600 - i * 120 }); break;
      case 'run': this.noise(0.35, { vol: 0.2, freq: 400, sweep: 3000, type: 'bandpass' }); break;
      case 'heal': this.arp(['C6', 'E6', 'G6', 'C7', 'E7'], 0.06, 0.1, 0.08); break;
      case 'evolve': for (let i = 0; i < 8; i++) this.tone(600 + i * 120, 0.12, { at: i * 0.07, vol: 0.06, wave: 'triangle' }); break;
      case 'sparkle': this.tone(2400, 0.06, { wave: 'sine', vol: 0.08 }); this.tone(3200, 0.08, { wave: 'sine', vol: 0.06, at: 0.05 }); break;
      case 'grass': this.noise(0.06, { vol: 0.06, freq: 3000, type: 'highpass' }); break;
      case 'whoosh': this.noise(0.25, { vol: 0.18, freq: 300, sweep: 2400, type: 'bandpass' }); break;
    }
  }
}
