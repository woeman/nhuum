// Makes the planet in a painting turn. The planet's outline is measured once
// (an ellipse: the painting sees it at an angle) and everything inside it is
// treated as the near face of a sphere. Each update rotates that face a little
// about the sphere's axis and resamples the painting, so the surface, its
// craters and the burning rift slide slowly across the globe and back again.
// The swing is small (a few degrees), so the painted lighting still reads true.
//
// The heavy maths is done once into lookup tables; an update is then a handful
// of multiplications and one pixel copy per pixel, with no trigonometry.

export interface SphereSpec {
  /** Ellipse in original-image pixels (the painting at 1672 px wide). */
  cx: number;
  cy: number;
  a: number;
  b: number;
  /** Rotation of the ellipse's major axis, degrees. */
  angle: number;
  /** Bounding box to process, in original-image pixels [x0, y0, x1, y1]. */
  box: [number, number, number, number];
  /** True where the planet is actually visible (inside the window, in front of nothing). */
  visible?: (x: number, y: number) => boolean;
  /** Width of the original image the numbers refer to. */
  ref: number;
  /** Working resolution relative to the loaded image (1 = full). */
  res?: number;
}

export class TurningPlanet {
  readonly canvas: HTMLCanvasElement;
  readonly ember: HTMLCanvasElement;
  /** Working resolution relative to the loaded image. */
  readonly res: number;
  /** Patch position in working pixels (natural-image pixels × res). */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  private src: Uint8ClampedArray;
  private out: ImageData;
  private emOut: ImageData;
  // Per pixel: where it sits on the unit sphere, or -1 when outside.
  private qy: Float32Array;
  private rho: Float32Array;
  private sin0: Float32Array;
  private cos0: Float32Array;
  private alpha: Float32Array;
  private ca: number;
  private sa: number;
  private A: number;
  private B: number;
  private cxN: number;
  private cyN: number;

  constructor(img: HTMLImageElement, spec: SphereSpec) {
    this.res = spec.res ?? 1;
    const k = (img.naturalWidth / spec.ref) * this.res;
    this.x = Math.max(0, Math.floor(spec.box[0] * k));
    this.y = Math.max(0, Math.floor(spec.box[1] * k));
    this.w = Math.min(Math.floor(img.naturalWidth * this.res) - this.x, Math.ceil((spec.box[2] - spec.box[0]) * k));
    this.h = Math.min(Math.floor(img.naturalHeight * this.res) - this.y, Math.ceil((spec.box[3] - spec.box[1]) * k));
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, -this.x, -this.y, img.naturalWidth * this.res, img.naturalHeight * this.res);
    this.src = g.getImageData(0, 0, this.w, this.h).data;
    this.canvas = c;
    this.ember = document.createElement('canvas');
    this.ember.width = this.w;
    this.ember.height = this.h;
    this.out = g.createImageData(this.w, this.h);
    this.emOut = g.createImageData(this.w, this.h);
    const n = this.w * this.h;
    this.qy = new Float32Array(n);
    this.rho = new Float32Array(n);
    this.sin0 = new Float32Array(n);
    this.cos0 = new Float32Array(n);
    this.alpha = new Float32Array(n);
    const th = (spec.angle * Math.PI) / 180;
    this.ca = Math.cos(th);
    this.sa = Math.sin(th);
    this.A = spec.a * k;
    this.B = spec.b * k;
    this.cxN = spec.cx * k;
    this.cyN = spec.cy * k;
    const feather = 1.5 / Math.min(this.A, this.B);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        const px = x + this.x - this.cxN;
        const py = y + this.y - this.cyN;
        // Into the ellipse's own frame, then onto the unit disc.
        const ex = (px * this.ca + py * this.sa) / this.A;
        const ey = (-px * this.sa + py * this.ca) / this.B;
        const d2 = ex * ex + ey * ey;
        const vis = !spec.visible || spec.visible((x + this.x) / k, (y + this.y) / k);
        if (d2 >= 1 || !vis) {
          this.alpha[i] = 0;
          continue;
        }
        const rho = Math.sqrt(1 - ey * ey);
        const s = ex / rho;
        this.qy[i] = ey;
        this.rho[i] = rho;
        this.sin0[i] = s;
        this.cos0[i] = Math.sqrt(Math.max(0, 1 - s * s));
        this.alpha[i] = Math.min(1, (1 - Math.sqrt(d2)) / feather);
      }
    }
  }

  /** Turn the near face by `delta` radians and redraw the patch and its glowing rift. */
  update(delta: number, burn: number) {
    const cd = Math.cos(delta);
    const sd = Math.sin(delta);
    const { w, h, src } = this;
    const o = this.out.data;
    const e = this.emOut.data;
    for (let i = 0, n = w * h; i < n; i++) {
      const al = this.alpha[i];
      const j = i * 4;
      if (al <= 0) {
        o[j + 3] = 0;
        e[j + 3] = 0;
        continue;
      }
      let s = this.sin0[i] * cd - this.cos0[i] * sd;
      const c = this.cos0[i] * cd + this.sin0[i] * sd;
      if (c < 0.02) {
        // Swung past the limb: leave the painting itself showing there.
        o[j + 3] = 0;
        e[j + 3] = 0;
        continue;
      }
      const ex = this.rho[i] * s;
      const ey = this.qy[i];
      // Back to painting pixels.
      const fx = ex * this.A;
      const fy = ey * this.B;
      const sx = Math.round(this.cxN + fx * this.ca - fy * this.sa) - this.x;
      const sy = Math.round(this.cyN + fx * this.sa + fy * this.ca) - this.y;
      const k = (Math.min(h - 1, Math.max(0, sy)) * w + Math.min(w - 1, Math.max(0, sx))) * 4;
      const r = src[k];
      const g = src[k + 1];
      const b = src[k + 2];
      o[j] = r;
      o[j + 1] = g;
      o[j + 2] = b;
      o[j + 3] = al * 255;
      // The rift: warm, bright pixels travel with the surface and glow.
      const warm = Math.max(0, Math.min(1, (r - 110) / 100)) * Math.max(0, Math.min(1, (r - b - 25) / 70));
      e[j] = Math.min(255, r * 1.15 + 12);
      e[j + 1] = g * 0.85;
      e[j + 2] = b * 0.55;
      e[j + 3] = warm * al * 255 * burn;
    }
    this.canvas.getContext('2d')!.putImageData(this.out, 0, 0);
    this.ember.getContext('2d')!.putImageData(this.emOut, 0, 0);
  }

  /** True when a working-resolution pixel lies on the visible turning face (its embers are drawn here, not by the still mask). */
  covers(nx: number, ny: number): boolean {
    const x = Math.floor(nx) - this.x;
    const y = Math.floor(ny) - this.y;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.alpha[y * this.w + x] > 0;
  }
}
