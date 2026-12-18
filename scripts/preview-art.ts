// Renders art sheets to art-preview/*.png so the procedural art can be checked without a browser.
// Usage: node scripts/preview-art.ts [scene|chars|all]
import { mkdirSync } from 'node:fs';
import { PixelBuffer } from '../src/engine/pixel.ts';
import { LEGEND, drawGround, makeProp, T, type Ground, type PropKind } from '../src/art/tiles.ts';
import { makeBuilding, type BuildingKind } from '../src/art/buildings.ts';
import { charFrames, NPC_LOOKS, defaultPlayerLook } from '../src/art/chars.ts';
import { writePng } from './png.ts';
import { creatureBuffer, KS } from '../src/art/creatures.ts';
import { SPECIES_ORDER } from '../shared/species.ts';

const which = process.argv[2] || 'all';
mkdirSync('art-preview', { recursive: true });

function renderScene(rows: string[], buildings: { kind: BuildingKind; x: number; y: number; w: number; h: number; roof?: string; lit?: boolean }[], chars: { look: keyof typeof NPC_LOOKS | 'p0' | 'p1'; x: number; y: number; dir: 'down' | 'up' | 'left' | 'right'; f?: number }[], frame = 0): PixelBuffer {
  const h = rows.length, w = rows[0].length;
  const b = new PixelBuffer(w * T, h * T);
  const g = (x: number, y: number): Ground => {
    const r = rows[Math.max(0, Math.min(h - 1, y))];
    return LEGEND[r[Math.max(0, Math.min(w - 1, x))]]?.g ?? 'grass';
  };
  const p = (x: number, y: number): PropKind | null => {
    if (y < 0 || y >= h || x < 0 || x >= w) return null;
    return LEGEND[rows[y][x]]?.prop ?? null;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) drawGround(b, x * T, y * T, g(x, y), { tx: x, ty: y, frame, at: (dx, dy) => g(x + dx, y + dy) });
  type D = { y: number; draw: () => void };
  const list: D[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = p(x, y);
    if (!k) continue;
    const s = makeProp(k, (x * 7 + y * 13) % 5, (dx, dy) => p(x + dx, y + dy));
    list.push({ y: y + 0.5, draw: () => b.draw(s.buf, x * T + s.ox, y * T + s.oy) });
  }
  for (const bd of buildings) {
    const s = makeBuilding(bd.kind, bd.w, bd.h, { roof: bd.roof, lit: bd.lit });
    list.push({ y: bd.y + bd.h - 0.5, draw: () => b.draw(s.buf, bd.x * T + s.ox, bd.y * T + s.oy) });
  }
  for (const c of chars) {
    const look = c.look === 'p0' ? defaultPlayerLook(0) : c.look === 'p1' ? defaultPlayerLook(1) : NPC_LOOKS[c.look];
    const fr = charFrames(look)[c.dir][c.f ?? 0];
    list.push({ y: c.y + 0.6, draw: () => b.draw(fr, c.x * T, c.y * T - 4) });
  }
  list.sort((a, b2) => a.y - b2.y);
  for (const d of list) d.draw();
  return b;
}

if (which === 'scene' || which === 'all') {
  const rows = [
    'TTTTTTTTTTTTTTTTTTTTTTTTTT',
    'T.......:...........^^^^^T',
    'T.....,,,,,.........^^^^^T',
    'T..b..,,,,,....:....^^^^^T',
    'T.....,,,,,.........LLLLLT',
    'T...........==========...T',
    'T..o........=.......:=...T',
    'T....:......=........=...T',
    'Tfffffff..S.=..l.....=...T',
    'T...........=........=...T',
    'T.====================...T',
    'T.=.......ssssss.........T',
    'T.=.....sssssssss..ppppp.T',
    'T.=...ssss~~~~~ss..p~~~p.T',
    'T....sss~~~~~~~~sssp~~~psT',
    'T...ss~~~~~~~~~~~~~~~~~~~T',
    'TYYYs~~~~~~~~~~~~~~~~~~~~T',
  ];
  const buildings = [
    { kind: 'house' as const, x: 2, y: 1, w: 5, h: 4, roof: 'red' },
    { kind: 'waystation' as const, x: 13, y: 1, w: 6, h: 4 },
    { kind: 'lighthouse' as const, x: 21, y: 9, w: 3, h: 3 },
  ];
  const chars = [
    { look: 'p0' as const, x: 12, y: 9, dir: 'down' as const },
    { look: 'p1' as const, x: 13, y: 10, dir: 'right' as const, f: 1 },
    { look: 'wren' as const, x: 8, y: 6, dir: 'down' as const },
    { look: 'marlo' as const, x: 16, y: 7, dir: 'left' as const },
    { look: 'kid' as const, x: 6, y: 9, dir: 'up' as const },
    { look: 'fisher' as const, x: 20, y: 12, dir: 'down' as const },
  ];
  writePng('art-preview/scene.png', renderScene(rows, buildings, chars, 0), 3);
  console.log('wrote art-preview/scene.png');
}

if (which === 'chars' || which === 'all') {
  const looks = ['p0', 'p1', ...Object.keys(NPC_LOOKS)] as const;
  const cols = 12; // 4 dirs x 3 frames
  const sheet = new PixelBuffer(cols * 18 + 2, looks.length * 22 + 2);
  sheet.rect(0, 0, sheet.w, sheet.h, 0xb4e88aff);
  looks.forEach((lk, row) => {
    const look = lk === 'p0' ? defaultPlayerLook(0) : lk === 'p1' ? defaultPlayerLook(1) : NPC_LOOKS[lk as keyof typeof NPC_LOOKS];
    const f = charFrames(look);
    (['down', 'up', 'left', 'right'] as const).forEach((d, di) => {
      for (let k = 0; k < 3; k++) sheet.draw(f[d][k], 2 + (di * 3 + k) * 18, 2 + row * 22);
    });
  });
  writePng('art-preview/chars.png', sheet, 4);
  console.log('wrote art-preview/chars.png');
}

if (which === 'kin' || which === 'all') {
  const cols = 8, pad = 4, cell = KS + pad * 2;
  const ids = process.argv[3] ? process.argv[3].split(',') : SPECIES_ORDER;
  const rows = Math.ceil(ids.length / cols);
  const sheet = new PixelBuffer(cols * cell, rows * cell);
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    sheet.set(x, y, (cx + cy) % 2 ? 0xe8ecf4ff : 0xf6f2e8ff);
  }
  ids.forEach((id, i) => sheet.draw(creatureBuffer(id), (i % cols) * cell + pad, Math.floor(i / cols) * cell + pad));
  writePng('art-preview/kin.png', sheet, 3);
  if (!process.argv[3]) {
    const rad = new PixelBuffer(cols * cell, cell);
    ids.slice(0, cols).forEach((id, i) => rad.draw(creatureBuffer(id, true), i * cell + pad, pad));
    writePng('art-preview/kin-radiant.png', rad, 3);
  }
  console.log('kin sheet:', ids.join(' '));
}
