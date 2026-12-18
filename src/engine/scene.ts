// A stack of scenes. Only the top scene updates; scenes that are overlays (menus, text boxes) let the
// scene below keep drawing. Fixed 60 Hz update steps so 120 Hz ProMotion screens don't double speed.

export interface Scene {
  /** draw the scene beneath this one first (overlays) */
  overlay?: boolean;
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  /** called when this scene becomes the top again after a scene above it closed */
  resume?(): void;
  /** called once when the scene leaves the stack */
  exit?(): void;
}

export const STEP = 1 / 60;

export class SceneStack {
  private stack: Scene[] = [];

  get top(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  get size(): number {
    return this.stack.length;
  }

  has(s: Scene): boolean {
    return this.stack.includes(s);
  }

  push(s: Scene): void {
    this.stack.push(s);
  }

  pop(s?: Scene): void {
    if (s && this.top !== s) {
      const i = this.stack.indexOf(s);
      if (i >= 0) { this.stack.splice(i, 1); s.exit?.(); }
      return;
    }
    const gone = this.stack.pop();
    gone?.exit?.();
    this.top?.resume?.();
  }

  replace(s: Scene): void {
    const gone = this.stack.pop();
    gone?.exit?.();
    this.stack.push(s);
  }

  /** remove everything and start fresh with one scene */
  reset(s: Scene): void {
    while (this.stack.length) this.stack.pop()?.exit?.();
    this.stack.push(s);
  }

  update(dt: number): void {
    this.top?.update(dt);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    let start = this.stack.length - 1;
    while (start > 0 && this.stack[start].overlay) start--;
    for (let i = Math.max(0, start); i < this.stack.length; i++) this.stack[i].draw(ctx);
  }
}

/** run fixed steps from requestAnimationFrame */
export function runLoop(step: (dt: number) => void, render: () => void): void {
  let last = performance.now();
  let acc = 0;
  const frame = (now: number) => {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    let n = 0;
    while (acc >= STEP && n < 5) { step(STEP); acc -= STEP; n++; }
    if (n === 5) acc = 0;
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** simple tweening helpers */
export const ease = {
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t: number) => 1 - (1 - t) * (1 - t),
  in: (t: number) => t * t,
};

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
