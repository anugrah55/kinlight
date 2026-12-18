// Screen-wide effects drawn over everything: fades, flashes and shakes.
import { W, H } from '../engine/screen.ts';

class Fx {
  private a = 0;
  private target = 0;
  private speed = 0;
  private color = '#0d0b1a';
  private done: (() => void) | null = null;
  private flashA = 0;
  private flashColor = '#ffffff';
  shakeT = 0;
  private shakeMag = 0;

  get faded(): boolean {
    return this.a >= 1;
  }

  fadeTo(target: number, sec: number, color = '#0d0b1a'): Promise<void> {
    this.target = target;
    this.color = color;
    this.done?.();
    if (sec <= 0) { this.a = target; return Promise.resolve(); }
    this.speed = Math.abs(target - this.a) / sec;
    return new Promise((r) => { this.done = r; });
  }

  flash(color = '#ffffff', strength = 1): void {
    this.flashColor = color;
    this.flashA = strength;
  }

  shake(sec: number, mag = 2): void {
    this.shakeT = sec;
    this.shakeMag = mag;
  }

  /** pixel offset to apply to the world while shaking */
  offset(): [number, number] {
    if (this.shakeT <= 0) return [0, 0];
    return [Math.round((Math.random() * 2 - 1) * this.shakeMag), Math.round((Math.random() * 2 - 1) * this.shakeMag)];
  }

  update(dt: number): void {
    if (this.a !== this.target) {
      const step = this.speed * dt;
      this.a = this.a < this.target ? Math.min(this.target, this.a + step) : Math.max(this.target, this.a - step);
      if (this.a === this.target && this.done) { const d = this.done; this.done = null; d(); }
    }
    if (this.flashA > 0) this.flashA = Math.max(0, this.flashA - dt * 4);
    if (this.shakeT > 0) this.shakeT -= dt;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.flashA > 0) {
      ctx.globalAlpha = Math.min(1, this.flashA);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.a > 0) {
      ctx.globalAlpha = this.a;
      ctx.fillStyle = this.color;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalAlpha = 1;
  }
}

export const fx = new Fx();
