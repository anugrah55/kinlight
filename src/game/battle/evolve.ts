// A kin growing into its next form: it glows, flickers between shapes, then bursts into the new one.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, wrap, LINE_H } from '../../engine/font.ts';
import { drawWindow, INK } from '../ui/frame.ts';
import { kinImg, kinSilhouette } from '../kinimg.ts';
import { g } from '../game.ts';
import { fx } from '../fx.ts';
import { wait } from '../tasks.ts';
import { species } from '../../../shared/species.ts';
import { evolve, kinName, type Kin } from '../../../shared/creature.ts';
import { MOVES } from '../../../shared/moves.ts';

export class EvolveScene implements Scene {
  private t = 0;
  private phase: 'intro' | 'morph' | 'done' | 'stopped' = 'intro';
  private text = '';
  private shown = 0;
  private wait: (() => void) | null = null;
  private showNew = false;
  private flick = 0;
  private readonly k: Kin;
  private readonly to: string;
  private readonly from: string;
  private stopped = false;

  constructor(k: Kin, to: string) {
    this.k = k;
    this.to = to;
    this.from = k.species;
  }

  private say(s: string): Promise<void> {
    this.text = s;
    this.shown = 0;
    return new Promise((r) => { this.wait = r; });
  }

  async run(): Promise<boolean> {
    const name = kinName(this.k);
    await this.say(`${name} is glowing with a strange light...`);
    this.phase = 'morph';
    g.audio.sfx('evolve');
    const start = this.t;
    while (this.t - start < 4.2) {
      if (g.input.isHeld('b')) { this.stopped = true; break; }
      await wait(0.03);
    }
    if (this.stopped) {
      this.phase = 'stopped';
      this.showNew = false;
      await this.say(`${name} settled back down. It stayed as it is.`);
      return false;
    }
    fx.flash('#ffffff', 1.2);
    const learned = evolve(this.k, this.to);
    this.phase = 'done';
    this.showNew = true;
    void g.audio.jingle('j_caught');
    await this.say(`${name} grew into ${species(this.to).name}!`);
    for (const m of learned) await this.say(`${kinName(this.k)} learned ${MOVES[m].name}!`);
    return true;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.phase === 'morph') {
      const elapsed = this.t;
      const rate = 2 + elapsed * 3;
      this.flick += dt * rate;
      this.showNew = Math.floor(this.flick) % 2 === 1;
    }
    if (this.wait) {
      if (this.shown < this.text.length) {
        this.shown = Math.min(this.text.length, this.shown + 70 * dt);
        if (g.input.pressed('a')) { g.input.consume(); this.shown = this.text.length; }
      } else if (g.input.pressed('a') || g.input.pressed('b')) {
        g.input.consume();
        const w = this.wait;
        this.wait = null;
        w();
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#1a1430';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 12; i++) {
      const a = this.t * 0.4 + (i / 12) * Math.PI * 2;
      ctx.strokeStyle = i % 2 ? 'rgba(255,214,106,0.12)' : 'rgba(142,200,255,0.10)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(W / 2, 64);
      ctx.lineTo(W / 2 + Math.cos(a) * 260, 64 + Math.sin(a) * 260);
      ctx.stroke();
    }
    const id = this.showNew ? this.to : this.from;
    const img = this.phase === 'morph' ? kinSilhouette(id, '#fff6d8') : kinImg(id, this.k.radiant);
    ctx.drawImage(img, W / 2 - 48, 64 - 50, 96, 96);
    drawWindow(ctx, 4, 134, 312, 44);
    wrap(this.text.slice(0, Math.floor(this.shown)), 290).slice(0, 3).forEach((l, i) => drawText(ctx, l, 14, 141 + i * LINE_H, INK));
    if (this.phase === 'morph') drawText(ctx, 'Hold X to stop it', 220, 120, '#c8c0e0');
  }
}
