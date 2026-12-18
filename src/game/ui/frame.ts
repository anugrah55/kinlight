// Window frames and small UI pieces. Kinlight's windows: ink border with clipped corners, warm paper
// fill, and little lantern-gold rivets in the corners.
import { drawText } from '../../engine/font.ts';

export const INK = '#2b2440';
export const INK2 = '#4a3f63';
export const PAPER = '#fbf5e6';
export const PAPER2 = '#efe3c8';
export const PAPER3 = '#d9c8a6';
export const GOLD = '#f2b544';
export const GOLD_D = '#c98a2c';
export const MUTED = '#8a7f9a';

export function drawWindow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, opts: { fill?: string; rivets?: boolean; shadow?: boolean } = {}): void {
  x = Math.round(x); y = Math.round(y);
  const fill = opts.fill || PAPER;
  if (opts.shadow !== false) {
    ctx.fillStyle = 'rgba(20,16,32,0.35)';
    ctx.fillRect(x + 2, y + 2, w, h);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(x + 2, y, w - 4, h);
  ctx.fillRect(x, y + 2, w, h - 4);
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 2, y + 1, w - 4, h - 2);
  ctx.fillRect(x + 1, y + 2, w - 2, h - 4);
  // bevel
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(x + 2, y + 2, w - 4, 1);
  ctx.fillStyle = 'rgba(120,90,50,0.18)';
  ctx.fillRect(x + 2, y + h - 3, w - 4, 1);
  if (opts.rivets !== false) {
    ctx.fillStyle = GOLD;
    for (const [rx, ry] of [[x + 2, y + 2], [x + w - 4, y + 2], [x + 2, y + h - 4], [x + w - 4, y + h - 4]]) ctx.fillRect(rx, ry, 2, 2);
    ctx.fillStyle = GOLD_D;
    for (const [rx, ry] of [[x + 3, y + 3], [x + w - 3, y + 3], [x + 3, y + h - 3], [x + w - 3, y + h - 3]]) ctx.fillRect(rx, ry, 1, 1);
  }
}

/** a small tab with a label, used for speaker names and screen titles */
export function drawTab(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, color = GOLD): number {
  const w = Math.max(24, label.length * 6 + 10);
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, 12);
  ctx.fillRect(x + 1, y - 1, w - 2, 1);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, w - 2, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(x + 1, y + 1, w - 2, 1);
  drawText(ctx, label, x + 5, y + 2, INK);
  return w;
}

export function drawCursor(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const bob = Math.floor(t * 4) % 2;
  drawText(ctx, '▶', x + bob, y, INK);
}

/** a horizontal bar: hp/sp/xp */
export function drawBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frac: number, color: string, back = '#3a3350'): void {
  frac = Math.max(0, Math.min(1, frac));
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  const fw = Math.round(w * frac);
  if (fw > 0) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, y, fw, 1);
  }
}

export function hpColor(frac: number): string {
  return frac > 0.5 ? '#5ccf6a' : frac > 0.2 ? '#f2c534' : '#e8534a';
}

export function drawPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
}
