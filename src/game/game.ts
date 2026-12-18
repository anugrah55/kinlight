// The shared game object every module reaches for: input, scenes, screen, audio and the open save.
import type { Input } from '../engine/input.ts';
import type { SceneStack } from '../engine/scene.ts';
import type { Screen } from '../engine/screen.ts';
import type { Audio } from './audio.ts';
import type { SaveData } from './save.ts';

export interface Game {
  input: Input;
  scenes: SceneStack;
  screen: Screen;
  audio: Audio;
  save: SaveData | null;
  slot: number;
  /** seconds since the page loaded, advanced in fixed steps */
  time: number;
  params: URLSearchParams;
}

export const g = { save: null, slot: 0, time: 0 } as unknown as Game;

/** the open save; only call once a game is loaded */
export function sv(): SaveData {
  if (!g.save) throw new Error('no save loaded');
  return g.save;
}

export function flag(f: string): boolean {
  const s = g.save;
  if (!s) return false;
  return !!s.flags[f] || (s.bag[f] ?? 0) > 0;
}

export function setFlag(f: string, on = true): void {
  if (on) sv().flags[f] = true;
  else delete sv().flags[f];
}

/** 'a&!b&c': every term must hold; '!' negates; a term is a flag or an item the player has */
export function cond(s: string | undefined): boolean {
  if (!s) return true;
  return s.split('&').every((term) => {
    const t = term.trim();
    return t.startsWith('!') ? !flag(t.slice(1)) : flag(t);
  });
}
