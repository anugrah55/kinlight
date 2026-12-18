// Kinlight's palette: warm seaside light, purple-ink outlines, lantern gold accents.
import { hex } from '../engine/pixel.ts';

export const P = {
  ink: hex('#2b2440'), ink2: hex('#4a3f63'), ink3: hex('#6d6188'),
  paper: hex('#fbf5e6'), paper2: hex('#efe3c8'), paper3: hex('#d9c8a6'),
  gold0: hex('#fff1b0'), gold1: hex('#ffd56a'), gold2: hex('#f2b544'), gold3: hex('#c98a2c'), gold4: hex('#8a5a22'),
  // grass
  g0: hex('#b4e88a'), g1: hex('#86d063'), g2: hex('#62b553'), g3: hex('#479648'), g4: hex('#337440'), g5: hex('#25563a'),
  // tall grass
  t0: hex('#c8f29a'), t1: hex('#74c45a'), t2: hex('#4c9e4a'), t3: hex('#357c42'), t4: hex('#255c3a'),
  // dirt
  d0: hex('#f6e0b2'), d1: hex('#e8c892'), d2: hex('#d0a872'), d3: hex('#ad8558'), d4: hex('#7f5e40'),
  // sand
  s0: hex('#fff4d0'), s1: hex('#f6e3b0'), s2: hex('#e4c992'), s3: hex('#c8a874'),
  // water
  w0: hex('#e6f8ff'), w1: hex('#9edcf6'), w2: hex('#5cb4e6'), w3: hex('#3e8fd2'), w4: hex('#2e6cb4'), w5: hex('#244e8a'),
  // leaves
  l0: hex('#a2de76'), l1: hex('#6cbc5c'), l2: hex('#4a9a52'), l3: hex('#337846'), l4: hex('#24583c'), l5: hex('#1a4032'),
  bark0: hex('#a8764c'), bark1: hex('#805234'), bark2: hex('#5a3824'),
  // stone
  r0: hex('#e2dfe9'), r1: hex('#bdb7cc'), r2: hex('#9790ab'), r3: hex('#716a88'), r4: hex('#504a66'),
  // wood
  wd0: hex('#f0c48c'), wd1: hex('#d39d62'), wd2: hex('#aa7646'), wd3: hex('#7c5232'), wd4: hex('#553622'),
  // plaster walls
  wl0: hex('#fffaf0'), wl1: hex('#f6e8cc'), wl2: hex('#e2cda6'), wl3: hex('#bca47e'),
  // cave
  c0: hex('#a8927c'), c1: hex('#8a745f'), c2: hex('#6c5948'), c3: hex('#4e3f35'), c4: hex('#342a26'),
  // interior
  fl0: hex('#e8bd86'), fl1: hex('#d3a26c'), fl2: hex('#b38254'), fl3: hex('#8a6040'),
  // flowers
  pink: hex('#f48fb1'), pinkD: hex('#d0607e'), white: hex('#ffffff'), sky: hex('#8ec8ff'), skyD: hex('#5a90d8'),
  red: hex('#e0524a'), redD: hex('#a8343a'), redL: hex('#ff8a72'),
  black: hex('#141020'),
};

export interface Ramp { hl: number; base: number; sh: number; dk: number }

export const ROOFS: Record<string, Ramp> = {
  red: { hl: hex('#ff8f76'), base: hex('#e0584c'), sh: hex('#b03c3e'), dk: hex('#782a34') },
  blue: { hl: hex('#8fb8ff'), base: hex('#5584d8'), sh: hex('#3c62b0'), dk: hex('#2a427a') },
  teal: { hl: hex('#86e6d4'), base: hex('#3fb0a0'), sh: hex('#2c8680'), dk: hex('#1f5a5c') },
  purple: { hl: hex('#c8a2ff'), base: hex('#9068cc'), sh: hex('#6a4aa6'), dk: hex('#463272') },
  green: { hl: hex('#a8e486'), base: hex('#5eae5c'), sh: hex('#418a4a'), dk: hex('#2c6038') },
  orange: { hl: hex('#ffc27a'), base: hex('#ec8e3e'), sh: hex('#c0682e'), dk: hex('#83442a') },
  slate: { hl: hex('#a8aec8'), base: hex('#727a9a'), sh: hex('#545a7a'), dk: hex('#383c56') },
  brown: { hl: hex('#d6a676'), base: hex('#a87448'), sh: hex('#7e5434'), dk: hex('#563826') },
};

export const TYPE_COLORS: Record<string, string> = {
  plain: '#b8ab98', ember: '#f07a3a', tide: '#4d9be8', bloom: '#5cbf5a', volt: '#f2c534',
  stone: '#b0905c', gale: '#8fc6e8', frost: '#8ee6ec', shade: '#7a5aa8', glow: '#ffd86a',
};
