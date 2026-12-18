// Keyboard input as edge-triggered virtual buttons. A press is seen by exactly one update step and can
// be consumed, so the key that closes a text box does not also talk to the NPC again.

export type Button = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'menu' | 'run';
export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

const KEYMAP: Record<string, Button> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', Space: 'a', KeyJ: 'a',
  KeyX: 'b', KeyK: 'b', Backspace: 'b', Escape: 'b',
  Enter: 'menu', KeyM: 'menu', Tab: 'menu',
  ShiftLeft: 'run', ShiftRight: 'run',
};

const REPEAT_DELAY = 0.28;
const REPEAT_EVERY = 0.075;

export class Input {
  private held = new Set<Button>();
  private downQueue: Button[] = [];
  private pressedNow = new Set<Button>();
  private heldTime = new Map<Button, number>();
  private repeatFired = new Set<Button>();
  private dirOrder: Dir[] = [];
  /** fires once on the first key press (used to unlock audio) */
  onFirstInput: (() => void) | null = null;
  /** raw typed characters for name entry */
  typed: string[] = [];
  textMode = false;

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      if (this.onFirstInput) { const f = this.onFirstInput; this.onFirstInput = null; f(); }
      if (e.metaKey || e.ctrlKey) return; // leave browser shortcuts alone
      if (this.textMode) {
        if (e.key.length === 1) { this.typed.push(e.key); e.preventDefault(); return; }
        if (e.key === 'Backspace') { this.typed.push('\b'); e.preventDefault(); return; }
        if (e.key === 'Enter') { this.typed.push('\n'); e.preventDefault(); return; }
        if (e.key === 'Escape') { this.typed.push('\x1b'); e.preventDefault(); return; }
      }
      const b = KEYMAP[e.code];
      if (!b) return;
      e.preventDefault();
      if (e.repeat) return;
      if (!this.held.has(b)) this.downQueue.push(b);
      this.held.add(b);
      if (isDir(b)) { this.dirOrder = this.dirOrder.filter((d) => d !== b); this.dirOrder.push(b); }
    });
    target.addEventListener('keyup', (e) => {
      const b = KEYMAP[e.code];
      if (!b) return;
      // another key may map to the same button and still be down; good enough to release on any keyup
      this.held.delete(b);
      if (isDir(b)) this.dirOrder = this.dirOrder.filter((d) => d !== b);
    });
    target.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  releaseAll(): void {
    this.held.clear();
    this.dirOrder = [];
  }

  /** call once at the start of each fixed update step */
  step(dt: number): void {
    this.pressedNow.clear();
    for (const b of this.downQueue) this.pressedNow.add(b);
    this.downQueue.length = 0;
    this.repeatFired.clear();
    for (const b of ['up', 'down', 'left', 'right', 'a', 'b'] as Button[]) {
      if (!this.held.has(b)) { this.heldTime.delete(b); continue; }
      const prev = this.heldTime.get(b) ?? -dt;
      const t = prev + dt;
      this.heldTime.set(b, t);
      if (t >= REPEAT_DELAY) {
        const a = Math.floor((prev - REPEAT_DELAY) / REPEAT_EVERY), c = Math.floor((t - REPEAT_DELAY) / REPEAT_EVERY);
        if (c > a || prev < REPEAT_DELAY) this.repeatFired.add(b);
      }
    }
  }

  /** went down this step (and not yet consumed) */
  pressed(b: Button): boolean {
    return this.pressedNow.has(b);
  }

  /** pressed, or held long enough to auto-repeat (menus) */
  repeat(b: Button): boolean {
    return this.pressedNow.has(b) || this.repeatFired.has(b);
  }

  isHeld(b: Button): boolean {
    return this.held.has(b);
  }

  /** forget a press so nothing else this step reacts to it */
  consume(b?: Button): void {
    if (b) this.pressedNow.delete(b);
    else this.pressedNow.clear();
  }

  /** the most recently pressed direction that is still held */
  heldDir(): Dir | null {
    return this.dirOrder.length ? this.dirOrder[this.dirOrder.length - 1] : null;
  }

  takeTyped(): string[] {
    const t = this.typed;
    this.typed = [];
    return t;
  }
}

function isDir(b: Button): b is Dir {
  return b === 'up' || b === 'down' || b === 'left' || b === 'right';
}

export function dirDelta(d: Dir): [number, number] {
  switch (d) {
    case 'up': return [0, -1];
    case 'down': return [0, 1];
    case 'left': return [-1, 0];
    case 'right': return [1, 0];
  }
}

export function opposite(d: Dir): Dir {
  return d === 'up' ? 'down' : d === 'down' ? 'up' : d === 'left' ? 'right' : 'left';
}
