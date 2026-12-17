// Prepares a screenshot for Tesseract, on the phone (canvas). Two versions:
//  * plain: the picture in grey, enlarged when small;
//  * bubbles: only light text inside dark shapes, as black on white. Instagram and TikTok story
//    text sits in dark bubbles over a photo, and without the photo Tesseract reads it far better.

const DARK = 60
const LIGHT = 110

export async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    // The decoded image stays usable after the URL is revoked.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas')
  return [c, ctx]
}

/** Grey levels of the picture at most `maxSide` pixels long (phones limit canvas size). */
function grey(img: HTMLImageElement, maxSide = 2400): { w: number; h: number; L: Uint8Array } {
  const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * s)
  const h = Math.round(img.naturalHeight * s)
  const [, ctx] = canvasOf(w, h)
  ctx.drawImage(img, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h).data
  const L = new Uint8Array(w * h)
  for (let i = 0, p = 0; p < L.length; i += 4, p++) L[p] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8
  return { w, h, L }
}

function toCanvas(w: number, h: number, L: Uint8Array, scale: number): HTMLCanvasElement {
  const [src, sctx] = canvasOf(w, h)
  const out = sctx.createImageData(w, h)
  for (let p = 0, i = 0; p < L.length; p++, i += 4) {
    out.data[i] = out.data[i + 1] = out.data[i + 2] = L[p]
    out.data[i + 3] = 255
  }
  sctx.putImageData(out, 0, 0)
  if (scale === 1) return src
  const [big, bctx] = canvasOf(Math.round(w * scale), Math.round(h * scale))
  bctx.imageSmoothingQuality = 'high'
  bctx.drawImage(src, 0, 0, big.width, big.height)
  return big
}

/** Tesseract does best with text about 30px high: enlarge narrow phone screenshots. */
const scaleFor = (w: number) => Math.min(2, Math.max(1, 1600 / w))

export function plainVersion(img: HTMLImageElement): HTMLCanvasElement {
  const { w, h, L } = grey(img)
  return toCanvas(w, h, L, scaleFor(w))
}

/** Share of very dark pixels: a story with text bubbles has many. */
export function darkShare(img: HTMLImageElement): number {
  const { L } = grey(img, 600)
  let n = 0
  for (const v of L) if (v < DARK) n++
  return n / L.length
}

/**
 * Keeps light pixels that have dark pixels close by on all four sides (text inside a bubble),
 * as black on white. Distances are scaled to the picture: tuned on a 920px-wide phone screenshot.
 */
export function bubblesVersion(img: HTMLImageElement): HTMLCanvasElement {
  const { w, h, L } = grey(img)
  const rh = Math.max(8, Math.round((20 * w) / 920))
  const rv = Math.max(16, Math.round((40 * w) / 920))
  // Distances only matter up to rv, so they are capped at 255 (bytes keep memory low on phones).
  const near = (len: number) => new Uint8Array(len)
  const cap = (n: number) => (n > 255 ? 255 : n)
  const left = near(w * h)
  const right = near(w * h)
  const up = near(w * h)
  const down = near(w * h)
  const FAR = 1 << 20
  for (let y = 0; y < h; y++) {
    let last = -FAR
    for (let x = 0; x < w; x++) {
      const k = y * w + x
      if (L[k] < DARK) last = x
      left[k] = cap(x - last)
    }
    last = FAR
    for (let x = w - 1; x >= 0; x--) {
      const k = y * w + x
      if (L[k] < DARK) last = x
      right[k] = cap(last - x)
    }
  }
  for (let x = 0; x < w; x++) {
    let last = -FAR
    for (let y = 0; y < h; y++) {
      const k = y * w + x
      if (L[k] < DARK) last = y
      up[k] = cap(y - last)
    }
    last = FAR
    for (let y = h - 1; y >= 0; y--) {
      const k = y * w + x
      if (L[k] < DARK) last = y
      down[k] = cap(last - y)
    }
  }
  const out = new Uint8Array(w * h).fill(255)
  for (let k = 0; k < out.length; k++)
    if (L[k] > LIGHT && left[k] <= rh && right[k] <= rh && up[k] <= rv && down[k] <= rv) out[k] = 255 - L[k]
  return toCanvas(w, h, out, scaleFor(w) * 1.25)
}
