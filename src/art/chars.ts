// Overworld characters: 16x20 chibis. Head and torso are hand-drawn grids, legs are drawn by code so
// walking is easy, hair/hats are overlays, and the outline is added automatically at the end.
import { PixelBuffer, type RGBA, hex, shade, light } from '../engine/pixel.ts';
import { P } from './palette.ts';
import type { Dir } from '../engine/input.ts';

export type HairStyle = 'short' | 'spiky' | 'long' | 'bun' | 'cap' | 'bandana' | 'hat' | 'hood' | 'elder';

export interface Look {
  style: HairStyle;
  hair: string;
  skin: string;
  shirt: string;
  pants: string;
  /** hat / hood colour where the style has one */
  hat?: string;
}

export const CW = 16, CH = 20;

const BODY: Record<'down' | 'up' | 'side', string[]> = {
  down: [
    '................',
    '................',
    '....ssssssss....',
    '...ssssssssss...',
    '..ssssssssssss..',
    '..ssssssssssss..',
    '..ssssssssssss..',
    '..sswesssswess..',
    '..sseesssseess..',
    '..skssssssssks..',
    '...zssssssssz...',
    '....zzzzzzzz....',
    '...cccccccccc...',
    '..cccccccccccc..',
    '..cCccccccccCc..',
    '..sCccccccccCs..',
    '...CCCCCCCCCC...',
  ],
  up: [
    '................',
    '................',
    '....ssssssss....',
    '...ssssssssss...',
    '..ssssssssssss..',
    '..ssssssssssss..',
    '..ssssssssssss..',
    '..ssssssssssss..',
    '..ssssssssssss..',
    '..ssssssssssss..',
    '...zssssssssz...',
    '....zzzzzzzz....',
    '...cccccccccc...',
    '..cccccccccccc..',
    '..cCccccccccCc..',
    '..sCccccccccCs..',
    '...CCCCCCCCCC...',
  ],
  side: [
    '................',
    '................',
    '.....sssssss....',
    '....sssssssss...',
    '...sssssssssss..',
    '...sssssssssss..',
    '...sssssssssss..',
    '...ssssssswes...',
    '...sssssssees...',
    '...sssssskss....',
    '....zsssssss....',
    '.....zzzzzz.....',
    '.....cccccc.....',
    '....cccccccc....',
    '....ccCCcccc....',
    '....ccCscccc....',
    '.....CCCCCC.....',
  ],
};

type Grids = { down: string[]; up: string[]; side: string[] };

const HAIR: Record<HairStyle, Grids> = {
  short: {
    down: ['', '.....hhhhhh.....', '...hhhLLhhhhh...', '..hhhLLhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhh.hh.hh.hh..', '..hH........Hh..', '..h..........h..'],
    up: ['', '.....hhhhhh.....', '...hhhLLhhhhh...', '..hhhLLhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hHhhhhhhhhHh..', '...hhhhhhhhhh...'],
    side: ['', '......hhhhh.....', '....hhhhLLhh....', '...hhhhhLLhhh...', '...hhhhhhhhhhh..', '...hhhhhhhhhhh..', '...hhhhhhhh.h...', '...hhhh.........', '...hhh..........', '...hh...........'],
  },
  spiky: {
    down: ['...h...hh...h...', '..hhh.hhhh.hhh..', '..hhhhhhhhhhhh..', '.hhhhLLhhhhhhhh.', '.hhhhhhhhhhhhhh.', '..hhhhhhhhhhhh..', '..hhh.hhhh.hhh..', '..hh........hh..', '..h..........h..'],
    up: ['...h...hh...h...', '..hhh.hhhh.hhh..', '..hhhhhhhhhhhh..', '.hhhhLLhhhhhhhh.', '.hhhhhhhhhhhhhh.', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hHhhhhhhhhHh..', '...hhhhhhhhhh...'],
    side: ['....h..h........', '...hhhhhh.h.....', '..hhhhhhhLhh....', '.hhhhhhhhLLhhh..', '..hhhhhhhhhhhh..', '...hhhhhhhhhhh..', '...hhhhhhh.hh...', '..hhhhh.........', '...hhh..........', '...hh...........'],
  },
  long: {
    down: ['', '.....hhhhhh.....', '...hhhLLhhhhh...', '..hhhLLhhhhhhh..', '..hhhhhhhhhhhh..', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '.hh..........hh.', '.hh..........hh.', '.hH..........Hh.', '.hH..........Hh.', '.hh..........hh.', '.hH..........Hh.', '..H..........H..'],
    up: ['', '.....hhhhhh.....', '...hhhLLhhhhh...', '..hhhLLhhhhhhh..', '..hhhhhhhhhhhh..', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '.hHhhhhhhhhhhHh.', '.hhhhhhhhhhhhhh.', '.hHhhhhhhhhhhHh.', '..HhhhhhhhhhhH..'],
    side: ['', '......hhhhh.....', '....hhhhLLhh....', '...hhhhhLLhhh...', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhh.hh..', '..hhhhh.........', '..hhhh..........', '..hhhh..........', '..hhHh..........', '..hhhh..........', '..hHh...........', '...H............'],
  },
  bun: {
    down: ['......hhhh......', '.....hHLLHh.....', '....hhhhhhhh....', '...hhhLhhhhhh...', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hh.hhhhhh.hh..', '..h..........h..'],
    up: ['......hhhh......', '.....hHhhHh.....', '....hhhhhhhh....', '...hhhLhhhhhh...', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hHhhhhhhhhHh..', '...hhhhhhhhhh...'],
    side: ['...hhh..........', '..hHLhh.........', '...hhhhhhhh.....', '...hhhhhhLhhh...', '...hhhhhhhhhhh..', '...hhhhhhhhhhh..', '...hhhhhhhhh....', '...hhh..........', '...hh...........'],
  },
  cap: {
    down: ['', '.....aaaaaa.....', '...aaaaaaaaaa...', '..aaaaabbaaaaa..', '..aaaaabbaaaaa..', '..AAAAAAAAAAAA..', '.AAAAAAAAAAAAAA.', '..hh........hh..', '..h..........h..'],
    up: ['', '.....aaaaaa.....', '...aaaaaaaaaa...', '..aaaaaaaaaaaa..', '..aaaaaaaaaaaa..', '..aaaaaaaaaaaa..', '..AAAAAAAAAAAA..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hHhhhhhhhhHh..', '...hhhhhhhhhh...'],
    side: ['', '......aaaaa.....', '....aaaaaaaa....', '...aaaaaaabba...', '...aaaaaaaaaa...', '...AAAAAAAAAAAA.', '...hhhhhhhAAAA..', '...hhhh.........', '...hhh..........', '...hh...........'],
  },
  bandana: {
    down: ['', '.....aaaaaa.....', '...aaaaaaaaaa...', '..aaaaaaaaaaaa..', '..abaabaabaaba..', '..AAAAAAAAAAAA..', '..hh.hhhhhh.hh..', '..h..........h..'],
    up: ['', '.....aaaaaa.....', '...aaaaaaaaaa...', '..aaaaaaaaaaaa..', '..abaabaabaaba..', '..AAAAAAAAAAAA..', '..hhhhhAAhhhhh..', '..hhhhAAAAhhhh..', '..hhhhhAAhhhhh..', '..hHhhhhhhhhHh..', '...hhhhhhhhhh...'],
    side: ['', '......aaaaa.....', '....aaaaaaaa....', '...aaaaaaaaaa...', '..Aaabaabaaba...', '.AAAAAAAAAAAA...', '..Ahhhhhhhh.h...', '...hhhh.........', '...hhh..........'],
  },
  hat: {
    down: ['....aaaaaaaa....', '...aaaaaaaaaa...', '...aabbbbbbaa...', '...aaaaaaaaaa...', '.AAAAAAAAAAAAAA.', '..AAAAAAAAAAAA..', '..hhh......hhh..', '..h..........h..'],
    up: ['....aaaaaaaa....', '...aaaaaaaaaa...', '...aabbbbbbaa...', '...aaaaaaaaaa...', '.AAAAAAAAAAAAAA.', '..AAAAAAAAAAAA..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '...hhhhhhhhhh...'],
    side: ['.....aaaaaaa....', '....aaaaaaaaa...', '....abbbbbbba...', '....aaaaaaaaa...', '.AAAAAAAAAAAAAA.', '..AAAAAAAAAAAA..', '...hhhhhhh......', '...hhh..........'],
  },
  hood: {
    down: ['', '.....aaaaaa.....', '...aaaaaaaaaa...', '..aaaaaaaaaaaa..', '.aaaaaaaaaaaaaa.', '.aaaAAAAAAAAaaa.', '.aaA........Aaa.', '.aa..........aa.', '.aa..........aa.', '.aA..........Aa.', '.aa..........aa.', '..a..........a..'],
    up: ['', '.....aaaaaa.....', '...aaaaaaaaaa...', '..aaaaaaaaaaaa..', '.aaaaaaaaaaaaaa.', '.aaaaaaaaaaaaaa.', '.aaaaaaaaaaaaaa.', '.aaaaaaaaaaaaaa.', '.aaaaaaaaaaaaaa.', '.aAaaaaaaaaaaAa.', '.aaaaaaaaaaaaaa.', '..aaaaaaaaaaaa..', '...AAAAAAAAAA...'],
    side: ['', '......aaaaa.....', '....aaaaaaaa....', '...aaaaaaaaaa...', '..aaaaaaaaaaaa..', '..aaaaaaaAAAA...', '..aaaaaaA.......', '..aaaaaA........', '..aaaaa.........', '..aaaaa.........', '..aAaaa.........', '..aaaa..........', '...aa...........'],
  },
  elder: {
    down: ['', '', '', '', '', '..h..........h..', '..hh........hh..', '..hh........hh..', '..h..........h..', '', '......hhhh......'],
    up: ['', '', '', '', '', '..h..........h..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '..hhhhhhhhhhhh..', '...hhhhhhhhhh...'],
    side: ['', '', '', '', '', '...h............', '...hh...........', '...hhh..........', '...hh...........', '', '..........hh....'],
  },
};

function legs(b: PixelBuffer, dir: 'down' | 'up' | 'side', phase: number, pants: RGBA, pantsSh: RGBA, shoe: RGBA): void {
  const put = (x: number, y: number, c: RGBA) => b.set(x, y, c);
  if (dir === 'side') {
    // phase 0 stand, 1 stride, 2 stride with the other leg forward
    const front = phase === 0 ? 8 : phase === 1 ? 9 : 7;
    const back = phase === 0 ? 6 : phase === 1 ? 5 : 7;
    for (let y = 16; y < 18; y++) { put(back, y, pantsSh); put(back + 1, y, pantsSh); }
    put(back, 18, shoe); put(back + 1, 18, shoe);
    for (let y = 16; y < 18; y++) { put(front, y, pants); put(front + 1, y, pants); }
    put(front, 18, shoe); put(front + 1, 18, shoe); put(front + 2, 18, shoe);
    return;
  }
  const leftUp = phase === 1, rightUp = phase === 2;
  const leg = (x0: number, up: boolean) => {
    const bottom = up ? 17 : 18;
    for (let y = 16; y < bottom; y++) for (let x = x0; x < x0 + 3; x++) put(x, y, x === x0 + 2 ? pantsSh : pants);
    for (let x = x0; x < x0 + 3; x++) put(x, bottom, shoe);
  };
  leg(4, leftUp);
  leg(9, rightUp);
}

const frameCache = new Map<string, Record<Dir, PixelBuffer[]>>();

function lookKey(l: Look): string {
  return [l.style, l.hair, l.skin, l.shirt, l.pants, l.hat || ''].join('|');
}

/** frames: [stand, stepA, stepB] for each direction */
export function charFrames(look: Look): Record<Dir, PixelBuffer[]> {
  const key = lookKey(look);
  const hit = frameCache.get(key);
  if (hit) return hit;
  const skin = hex(look.skin), shirt = hex(look.shirt), pants = hex(look.pants), hair = hex(look.hair);
  const hat = hex(look.hat || look.shirt);
  const pal: Record<string, RGBA> = {
    s: skin, z: shade(skin, 0.22), k: 0xf4a0a0ff, e: P.ink, w: P.white,
    c: shirt, C: shade(shirt, 0.28),
    h: hair, H: shade(hair, 0.3), L: light(hair, 0.35),
    a: hat, A: shade(hat, 0.3), b: look.style === 'hat' ? P.gold2 : light(hat, 0.55),
  };
  const pantsSh = shade(pants, 0.3), shoe = shade(pants, 0.62);
  const out = {} as Record<Dir, PixelBuffer[]>;
  for (const view of ['down', 'up', 'side'] as const) {
    const frames: PixelBuffer[] = [];
    for (let phase = 0; phase < 3; phase++) {
      const b = new PixelBuffer(CW, CH);
      legs(b, view, phase, pants, pantsSh, shoe);
      const bob = phase === 0 ? 0 : 0;
      b.grid(0, bob, BODY[view], pal);
      const hairGrid = HAIR[look.style][view];
      b.grid(0, bob, hairGrid, pal);
      if (look.style === 'elder' && view === 'down') {
        // bald crown gets a highlight so it reads as a head, not a hole
        b.set(6, 3, light(skin, 0.3)); b.set(7, 3, light(skin, 0.3));
      }
      b.outline(P.ink);
      frames.push(b);
    }
    if (view === 'side') {
      out.right = frames;
      out.left = frames.map((f) => mirror(f));
    } else out[view] = frames;
  }
  frameCache.set(key, out);
  return out;
}

function mirror(src: PixelBuffer): PixelBuffer {
  const b = new PixelBuffer(src.w, src.h);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) b.set(src.w - 1 - x, y, src.get(x, y));
  return b;
}

// ---------------------------------------------------------------- looks used by the game

export const HAIR_COLORS = ['#3a2a24', '#6b4430', '#c9893c', '#e8c86a', '#2c2c3c', '#b8483c', '#6a7cc8'];
export const SKIN_TONES = ['#ffe0c4', '#f3c69e', '#d9a074', '#a8704c', '#7a4e34'];
export const SHIRT_COLORS = ['#e0584c', '#4f84d8', '#3fb0a0', '#f2b544', '#9068cc', '#5eae5c', '#ec8e3e', '#e8e0d0'];
export const PLAYER_STYLES: HairStyle[] = ['short', 'spiky', 'long', 'cap'];

export const NPC_LOOKS: Record<string, Look> = {
  wren: { style: 'bun', hair: '#d8d4dc', skin: '#f3c69e', shirt: '#6a4aa6', pants: '#4a3f63' },
  marlo: { style: 'spiky', hair: '#2c2c3c', skin: '#f3c69e', shirt: '#2a2a3a', pants: '#3c62b0' },
  fern: { style: 'long', hair: '#5eae5c', skin: '#ffe0c4', shirt: '#e8e0d0', pants: '#418a4a' },
  brann: { style: 'elder', hair: '#b8483c', skin: '#d9a074', shirt: '#7e5434', pants: '#383c56' },
  skye: { style: 'cap', hair: '#e8c86a', skin: '#ffe0c4', shirt: '#4f84d8', pants: '#e8e0d0', hat: '#f2b544' },
  morrow: { style: 'hood', hair: '#2c2c3c', skin: '#d9c8e8', shirt: '#463272', pants: '#2b2440', hat: '#463272' },
  grieve: { style: 'hat', hair: '#3a2a24', skin: '#d9a074', shirt: '#782a34', pants: '#2b2440', hat: '#2b2440' },
  wrecker: { style: 'bandana', hair: '#3a2a24', skin: '#f3c69e', shirt: '#3c3c4c', pants: '#2c2c3c', hat: '#b03c3e' },
  kid: { style: 'cap', hair: '#6b4430', skin: '#f3c69e', shirt: '#3fb0a0', pants: '#4f84d8', hat: '#e0584c' },
  girl: { style: 'long', hair: '#c9893c', skin: '#ffe0c4', shirt: '#f48fb1', pants: '#9068cc' },
  man: { style: 'short', hair: '#6b4430', skin: '#d9a074', shirt: '#5eae5c', pants: '#7e5434' },
  woman: { style: 'long', hair: '#3a2a24', skin: '#a8704c', shirt: '#ec8e3e', pants: '#4a3f63' },
  elder: { style: 'elder', hair: '#e8e0d0', skin: '#f3c69e', shirt: '#727a9a', pants: '#4a3f63' },
  fisher: { style: 'hat', hair: '#6b4430', skin: '#d9a074', shirt: '#3c62b0', pants: '#e8c86a', hat: '#e8c86a' },
  hiker: { style: 'cap', hair: '#3a2a24', skin: '#a8704c', shirt: '#c0682e', pants: '#545a7a', hat: '#418a4a' },
  keeper: { style: 'short', hair: '#e8c86a', skin: '#ffe0c4', shirt: '#3fb0a0', pants: '#2c8680' },
  scholar: { style: 'short', hair: '#2c2c3c', skin: '#ffe0c4', shirt: '#e8e0d0', pants: '#545a7a' },
};

export function defaultPlayerLook(i: number): Look {
  return i % 2 === 0
    ? { style: 'short', hair: HAIR_COLORS[1], skin: SKIN_TONES[1], shirt: SHIRT_COLORS[0], pants: '#3c62b0' }
    : { style: 'spiky', hair: HAIR_COLORS[0], skin: SKIN_TONES[1], shirt: SHIRT_COLORS[1], pants: '#2a427a' };
}
