// Waiting inside scripts: timers and conditions checked once per fixed update step.

interface Waiter { t: number; cond?: () => boolean; resolve: () => void }
let waiters: Waiter[] = [];

export function tickTasks(dt: number): void {
  if (!waiters.length) return;
  const list = waiters;
  waiters = [];
  const done: Waiter[] = [];
  for (const w of list) {
    if (w.cond ? w.cond() : (w.t -= dt) <= 0) done.push(w);
    else waiters.push(w);
  }
  for (const w of done) w.resolve();
}

export function wait(sec: number): Promise<void> {
  return new Promise((resolve) => waiters.push({ t: sec, resolve }));
}

export function until(cond: () => boolean): Promise<void> {
  if (cond()) return Promise.resolve();
  return new Promise((resolve) => waiters.push({ t: Infinity, cond, resolve }));
}
