// The game draws into a fixed 320x180 buffer; each frame that buffer is scaled onto the visible
// canvas by the largest whole number that fits, in device pixels, so pixels stay square and sharp on
// Retina screens.

export const W = 320;
export const H = 180;

export class Screen {
  readonly view: HTMLCanvasElement;
  readonly viewCtx: CanvasRenderingContext2D;
  readonly buffer: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  scale = 1;

  constructor(view: HTMLCanvasElement) {
    this.view = view;
    this.viewCtx = view.getContext('2d', { alpha: false })!;
    this.buffer = document.createElement('canvas');
    this.buffer.width = W;
    this.buffer.height = H;
    this.ctx = this.buffer.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const availW = innerWidth * dpr, availH = innerHeight * dpr;
    let s = Math.floor(Math.min(availW / W, availH / H));
    if (s < 1) s = Math.min(availW / W, availH / H); // tiny windows: allow a fractional scale
    this.scale = s;
    this.view.width = Math.round(W * s);
    this.view.height = Math.round(H * s);
    this.view.style.width = `${this.view.width / dpr}px`;
    this.view.style.height = `${this.view.height / dpr}px`;
    this.viewCtx.imageSmoothingEnabled = false;
  }

  present(): void {
    this.viewCtx.imageSmoothingEnabled = false;
    this.viewCtx.drawImage(this.buffer, 0, 0, this.view.width, this.view.height);
  }
}
