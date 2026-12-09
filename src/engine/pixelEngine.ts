import { ColorAdjustments, FilterPresetId } from '../types/studio';

function clamp(v: number, min = 0, max = 255): number {
  return v < min ? min : v > max ? max : v;
}

function hslToRgbFactor(hueDeg: number): [number, number, number] {
  const h = ((hueDeg % 360) + 360) % 360 / 60;
  const x = 1 - Math.abs((h % 2) - 1);
  if (h < 1) return [1, x, 0];
  if (h < 2) return [x, 1, 0];
  if (h < 3) return [0, 1, x];
  if (h < 4) return [0, x, 1];
  if (h < 5) return [x, 0, 1];
  return [1, 0, x];
}

function applyConvolution(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  kernel: number[],
  divisor = 1,
  bias = 0,
  blend = 1
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(src.length));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const sy = Math.min(h - 1, Math.max(0, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const sx = Math.min(w - 1, Math.max(0, x + kx));
          const k = kernel[(ky + 1) * 3 + (kx + 1)];
          const idx = (sy * w + sx) * 4;
          r += src[idx] * k;
          g += src[idx + 1] * k;
          b += src[idx + 2] * k;
        }
      }
      const idx = (y * w + x) * 4;
      const nr = clamp(r / divisor + bias);
      const ng = clamp(g / divisor + bias);
      const nb = clamp(b / divisor + bias);
      out[idx] = clamp(src[idx] * (1 - blend) + nr * blend);
      out[idx + 1] = clamp(src[idx + 1] * (1 - blend) + ng * blend);
      out[idx + 2] = clamp(src[idx + 2] * (1 - blend) + nb * blend);
      out[idx + 3] = src[idx + 3];
    }
  }
  return out;
}

function applyGaussianBlur5(src: Uint8ClampedArray, w: number, h: number, blend: number): Uint8ClampedArray<ArrayBuffer> {
  const weights = [1, 4, 6, 4, 1];
  const temp = new Uint8ClampedArray(new ArrayBuffer(src.length));
  const out = new Uint8ClampedArray(new ArrayBuffer(src.length));

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let k = -2; k <= 2; k++) {
        const sx = Math.min(w - 1, Math.max(0, x + k));
        const idx = (y * w + sx) * 4;
        const wt = weights[k + 2];
        r += src[idx] * wt;
        g += src[idx + 1] * wt;
        b += src[idx + 2] * wt;
      }
      const idx = (y * w + x) * 4;
      temp[idx] = r / 16;
      temp[idx + 1] = g / 16;
      temp[idx + 2] = b / 16;
      temp[idx + 3] = src[idx + 3];
    }
  }
  // Vertical pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let k = -2; k <= 2; k++) {
        const sy = Math.min(h - 1, Math.max(0, y + k));
        const idx = (sy * w + x) * 4;
        const wt = weights[k + 2];
        r += temp[idx] * wt;
        g += temp[idx + 1] * wt;
        b += temp[idx + 2] * wt;
      }
      const idx = (y * w + x) * 4;
      out[idx] = clamp(src[idx] * (1 - blend) + (r / 16) * blend);
      out[idx + 1] = clamp(src[idx + 1] * (1 - blend) + (g / 16) * blend);
      out[idx + 2] = clamp(src[idx + 2] * (1 - blend) + (b / 16) * blend);
      out[idx + 3] = src[idx + 3];
    }
  }
  return out;
}

export function isAdjustmentsDefault(adj: ColorAdjustments, filterPreset: FilterPresetId): boolean {
  if (filterPreset !== 'none') return false;
  return (
    adj.exposure === 0 &&
    adj.brightness === 0 &&
    adj.contrast === 0 &&
    adj.highlights === 0 &&
    adj.shadows === 0 &&
    adj.temperature === 0 &&
    adj.tint === 0 &&
    adj.vibrance === 0 &&
    adj.saturation === 0 &&
    adj.clarity === 0 &&
    adj.vignette === 0 &&
    adj.grain === 0 &&
    adj.shadowsSat === 0 &&
    adj.midtonesSat === 0 &&
    adj.highlightsSat === 0 &&
    adj.curveBlack === 0 &&
    adj.curveMid === 0 &&
    adj.curveWhite === 255 &&
    (adj.skinSmooth ?? 0) === 0 &&
    (adj.skinGlow ?? 0) === 0
  );
}

export function applyColorAndFilterPipeline(
  imageData: ImageData,
  adj: ColorAdjustments,
  filterPreset: FilterPresetId,
  filterIntensity: number
): ImageData {
  const { width: w, height: h } = imageData;
  let data: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(new ArrayBuffer(imageData.data.length));
  data.set(imageData.data);

  // Spatial filters first if requested
  const fAmt = filterIntensity / 100;
  if (filterPreset === 'gaussian-blur' && fAmt > 0) {
    data = applyGaussianBlur5(data, w, h, fAmt);
  } else if (filterPreset === 'sharpen' && fAmt > 0) {
    data = applyConvolution(data, w, h, [0, -1, 0, -1, 5, -1, 0, -1, 0], 1, 0, fAmt);
  } else if (filterPreset === 'emboss' && fAmt > 0) {
    data = applyConvolution(data, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128, fAmt);
  } else if (filterPreset === 'edge-detect' && fAmt > 0) {
    data = applyConvolution(data, w, h, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 1, 0, fAmt);
  }

  // Clarity unsharp mask
  if (adj.clarity > 0) {
    const cAmt = (adj.clarity / 100) * 0.55;
    data = applyConvolution(data, w, h, [0, -1, 0, -1, 5, -1, 0, -1, 0], 1, 0, cAmt);
  }

  // Automatic Skin-Tone Selective Guided Smoothing & Portrait Glow
  const skinSmooth = adj.skinSmooth ?? 0;
  const skinGlow = adj.skinGlow ?? 0;
  if (skinSmooth > 0 || skinGlow > 0) {
    const N = w * h;
    const guideGray = new Float32Array(N);
    const rArr = new Float32Array(N);
    const gArr = new Float32Array(N);
    const bArr = new Float32Array(N);
    const skinRaw = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      rArr[i] = r / 255;
      gArr[i] = g / 255;
      bArr[i] = b / 255;
      guideGray[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      if (data[idx + 3] === 0) continue;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const inRgb = r > 55 && g > 30 && b > 16 && r >= g && r > b && r - Math.min(g, b) >= 10;
      if (inRgb && lum > 35 && lum < 245) {
        const dCb = Math.max(0, Math.abs(cb - 104) - 16) / 14;
        const dCr = Math.max(0, Math.abs(cr - 152) - 14) / 14;
        skinRaw[i] = Math.max(0, 1 - (dCb * dCb + dCr * dCr));
      }
    }

    const maskRadius = Math.max(2, Math.round(Math.min(w, h) * 0.005));
    const skinMask = boxFilterFloat(skinRaw, w, h, maskRadius);

    let smoothR: Float32Array | null = null;
    let smoothG: Float32Array | null = null;
    let smoothB: Float32Array | null = null;

    if (skinSmooth > 0) {
      const gfRadius = Math.max(3, Math.round(Math.min(w, h) * 0.009));
      const eps = 0.008 + (skinSmooth / 100) * 0.032;
      smoothR = guidedFilterAlpha(guideGray, rArr, w, h, gfRadius, eps);
      smoothG = guidedFilterAlpha(guideGray, gArr, w, h, gfRadius, eps);
      smoothB = guidedFilterAlpha(guideGray, bArr, w, h, gfRadius, eps);
    }

    const smoothAmt = (skinSmooth / 100) * 0.85;
    const glowStrength = (skinGlow / 100) * 0.28;

    for (let i = 0; i < N; i++) {
      const idx = i * 4;
      if (data[idx + 3] === 0) continue;
      const m = skinMask[i];
      if (m <= 0.01) continue;

      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];

      if (smoothR && smoothG && smoothB && smoothAmt > 0) {
        const blend = m * smoothAmt;
        r = r * (1 - blend) + smoothR[i] * 255 * blend;
        g = g * (1 - blend) + smoothG[i] * 255 * blend;
        b = b * (1 - blend) + smoothB[i] * 255 * blend;
      }

      if (glowStrength > 0) {
        const gAmt = m * glowStrength;
        r += (255 - r) * gAmt * 0.42;
        g += (255 - g) * gAmt * 0.36;
        b += (255 - b) * gAmt * 0.3;
      }

      data[idx] = clamp(r);
      data[idx + 1] = clamp(g);
      data[idx + 2] = clamp(b);
    }
  }

  const expMul = Math.pow(2, adj.exposure / 55);
  const brightAdd = adj.brightness * 1.4;
  const contrastFactor = (259 * (adj.contrast * 1.6 + 255)) / (255 * (259 - adj.contrast * 1.6));
  const tempShift = adj.temperature * 0.75;
  const tintShift = adj.tint * 0.65;
  const satMul = 1 + adj.saturation / 100;
  const vibAmt = adj.vibrance / 100;

  const shColor = hslToRgbFactor(adj.shadowsHue);
  const mdColor = hslToRgbFactor(adj.midtonesHue);
  const hiColor = hslToRgbFactor(adj.highlightsHue);
  const shStrength = (adj.shadowsSat / 100) * 0.45;
  const mdStrength = (adj.midtonesSat / 100) * 0.35;
  const hiStrength = (adj.highlightsSat / 100) * 0.45;

  // Build 256-entry Curve LUT
  const curveLut = new Uint8Array(256);
  const blackIn = adj.curveBlack;
  const whiteIn = Math.max(blackIn + 10, adj.curveWhite);
  const midLift = adj.curveMid;
  for (let i = 0; i < 256; i++) {
    let t = (i - blackIn) / (whiteIn - blackIn);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    // Quadratic Bezier lift at 0.5
    const midY = 0.5 + midLift / 120;
    const curved = 2 * (1 - t) * t * midY + t * t;
    curveLut[i] = clamp(Math.round(curved * 255));
  }

  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const maxDistSq = halfW * halfW + halfH * halfH;
  const vigStrength = (adj.vignette / 100) * 0.78;
  const grainStrength = (adj.grain / 100) * 34;

  for (let y = 0; y < h; y++) {
    const dy = y - halfH;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] === 0) continue;

      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];

      // Exposure & Brightness
      r = r * expMul + brightAdd;
      g = g * expMul + brightAdd;
      b = b * expMul + brightAdd;

      // Highlights & Shadows recovery
      const lum0 = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (adj.shadows !== 0) {
        const wShadow = Math.pow(1 - Math.min(1, Math.max(0, lum0)), 1.8);
        const shift = adj.shadows * 0.65 * wShadow;
        r += shift;
        g += shift;
        b += shift;
      }
      if (adj.highlights !== 0) {
        const wHigh = Math.pow(Math.min(1, Math.max(0, lum0)), 1.8);
        const shift = adj.highlights * 0.65 * wHigh;
        r += shift;
        g += shift;
        b += shift;
      }

      // Contrast
      if (adj.contrast !== 0) {
        r = contrastFactor * (r - 128) + 128;
        g = contrastFactor * (g - 128) + 128;
        b = contrastFactor * (b - 128) + 128;
      }

      // Temperature & Tint
      r += tempShift;
      b -= tempShift;
      g += tintShift;

      // Tone Curve LUT
      r = curveLut[clamp(Math.round(r))];
      g = curveLut[clamp(Math.round(g))];
      b = curveLut[clamp(Math.round(b))];

      // Vibrance & Saturation
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      if (vibAmt !== 0) {
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const curSat = maxC > 0 ? (maxC - minC) / maxC : 0;
        const vibFactor = 1 + vibAmt * (1 - curSat);
        r = gray + (r - gray) * vibFactor;
        g = gray + (g - gray) * vibFactor;
        b = gray + (b - gray) * vibFactor;
      }
      if (satMul !== 1) {
        r = gray + (r - gray) * satMul;
        g = gray + (g - gray) * satMul;
        b = gray + (b - gray) * satMul;
      }

      // 3-way Split Toning Color Grading
      if (shStrength > 0 || mdStrength > 0 || hiStrength > 0) {
        const lum = Math.min(1, Math.max(0, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        const wS = Math.max(0, 1 - lum * 2);
        const wH = Math.max(0, lum * 2 - 1);
        const wM = 1 - Math.abs(lum - 0.5) * 2;
        if (shStrength > 0) {
          r += (shColor[0] - 0.5) * 140 * shStrength * wS;
          g += (shColor[1] - 0.5) * 140 * shStrength * wS;
          b += (shColor[2] - 0.5) * 140 * shStrength * wS;
        }
        if (mdStrength > 0) {
          r += (mdColor[0] - 0.5) * 120 * mdStrength * wM;
          g += (mdColor[1] - 0.5) * 120 * mdStrength * wM;
          b += (mdColor[2] - 0.5) * 120 * mdStrength * wM;
        }
        if (hiStrength > 0) {
          r += (hiColor[0] - 0.5) * 140 * hiStrength * wH;
          g += (hiColor[1] - 0.5) * 140 * hiStrength * wH;
          b += (hiColor[2] - 0.5) * 140 * hiStrength * wH;
        }
      }

      // Color Filter Presets
      if (fAmt > 0 && filterPreset !== 'none') {
        let fr = r, fg = g, fb = b;
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        switch (filterPreset) {
          case 'vivid':
            fr = l + (r - l) * 1.38;
            fg = l + (g - l) * 1.38;
            fb = l + (b - l) * 1.38;
            fr = 1.12 * (fr - 128) + 130;
            fg = 1.12 * (fg - 128) + 130;
            fb = 1.12 * (fb - 128) + 130;
            break;
          case 'matte':
            fr = r * 0.88 + 24;
            fg = g * 0.88 + 22;
            fb = b * 0.86 + 26;
            break;
          case 'teal-orange': {
            const t = l / 255;
            fr = r + (t > 0.45 ? 26 : -18);
            fg = g + (t > 0.45 ? 6 : 8);
            fb = b + (t > 0.45 ? -24 : 26);
            break;
          }
          case 'bw-classic':
            fr = fg = fb = l * 1.04;
            break;
          case 'noir':
            fr = fg = fb = clamp(1.45 * (l - 128) + 122);
            break;
          case 'golden-hour':
            fr = r * 1.12 + 12;
            fg = g * 1.03 + 4;
            fb = b * 0.86 - 6;
            break;
          case 'fuji-cool':
            fr = r * 0.92;
            fg = g * 1.04 + 4;
            fb = b * 1.1 + 8;
            break;
          case 'kodachrome':
            fr = 1.16 * (r - 128) + 132;
            fg = 1.12 * (g - 128) + 128;
            fb = 1.05 * (b - 128) + 120;
            break;
          case 'pastel-soft':
            fr = l + (r - l) * 0.72 + 16;
            fg = l + (g - l) * 0.72 + 16;
            fb = l + (b - l) * 0.72 + 20;
            break;
          case 'sepia':
            fr = r * 0.393 + g * 0.769 + b * 0.189;
            fg = r * 0.349 + g * 0.686 + b * 0.168;
            fb = r * 0.272 + g * 0.534 + b * 0.131;
            break;
        }
        r = r * (1 - fAmt) + fr * fAmt;
        g = g * (1 - fAmt) + fg * fAmt;
        b = b * (1 - fAmt) + fb * fAmt;
      }

      // Vignette
      if (vigStrength > 0) {
        const dx = x - halfW;
        const distNorm = (dx * dx + dy * dy) / maxDistSq;
        const falloff = Math.max(0, 1 - Math.pow(distNorm, 1.35) * vigStrength);
        r *= falloff;
        g *= falloff;
        b *= falloff;
      }

      // Film Grain (deterministic hash noise per pixel)
      if (grainStrength > 0) {
        const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        const noise = (n - 0.5) * grainStrength;
        r += noise;
        g += noise;
        b += noise;
      }

      data[idx] = clamp(r);
      data[idx + 1] = clamp(g);
      data[idx + 2] = clamp(b);
    }
  }

  return new ImageData(data, w, h);
}

export type BgRemovalMode = 'auto' | 'portrait' | 'studio';

export interface AiPoint {
  x: number; // normalized 0..1000
  y: number; // normalized 0..1000
}

export interface AiSegmentationGuidance {
  foregroundPolygons: AiPoint[][];
  holePolygons?: AiPoint[][];
  box?: { ymin: number; xmin: number; ymax: number; xmax: number };
  subjectType?: string;
}

interface ColorCluster {
  L: number;
  a: number;
  b: number;
  r: number;
  g: number;
  bl: number;
  count: number;
}

function rgbToPerceptual(r: number, g: number, b: number): [number, number, number] {
  const L = 0.299 * r + 0.587 * g + 0.114 * b;
  const a = r - g;
  const bl = 0.5 * (r + g) - b;
  return [L, a, bl];
}

function perceptualDist(
  L1: number, a1: number, b1: number,
  L2: number, a2: number, b2: number
): number {
  const dL = (L1 - L2) * 0.52;
  const da = (a1 - a2) * 1.15;
  const db = (b1 - b2) * 1.15;
  return Math.sqrt(dL * dL + da * da + db * db);
}

function buildPaletteClusters(samples: Array<[number, number, number, number, number, number]>, maxClusters = 18): ColorCluster[] {
  const clusters: ColorCluster[] = [];
  const mergeThreshold = 18;
  for (let i = 0; i < samples.length; i++) {
    const [L, a, b, r, g, bl] = samples[i];
    let bestIdx = -1;
    let bestDist = mergeThreshold;
    for (let c = 0; c < clusters.length; c++) {
      const cl = clusters[c];
      const d = perceptualDist(L, a, b, cl.L, cl.a, cl.b);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = c;
      }
    }
    if (bestIdx >= 0) {
      const cl = clusters[bestIdx];
      const nc = cl.count + 1;
      cl.L = (cl.L * cl.count + L) / nc;
      cl.a = (cl.a * cl.count + a) / nc;
      cl.b = (cl.b * cl.count + b) / nc;
      cl.r = (cl.r * cl.count + r) / nc;
      cl.g = (cl.g * cl.count + g) / nc;
      cl.bl = (cl.bl * cl.count + bl) / nc;
      cl.count = nc;
    } else if (clusters.length < maxClusters) {
      clusters.push({ L, a, b, r, g, bl, count: 1 });
    }
  }
  clusters.sort((x, y) => y.count - x.count);
  return clusters;
}

function minPaletteDist(L: number, a: number, b: number, palette: ColorCluster[]): number {
  let best = 1e9;
  for (let i = 0; i < palette.length; i++) {
    const cl = palette[i];
    const d = perceptualDist(L, a, b, cl.L, cl.a, cl.b);
    if (d < best) best = d;
  }
  return best;
}

function nearestClusterRgb(L: number, a: number, b: number, palette: ColorCluster[]): [number, number, number] {
  if (palette.length === 0) return [220, 220, 220];
  let best = 1e9;
  let bestCl = palette[0];
  for (let i = 0; i < palette.length; i++) {
    const cl = palette[i];
    const d = perceptualDist(L, a, b, cl.L, cl.a, cl.b);
    if (d < best) {
      best = d;
      bestCl = cl;
    }
  }
  return [bestCl.r, bestCl.g, bestCl.bl];
}

/**
 * Fast 2-pass Chamfer Euclidean-approx distance from pixels where binary[p] === targetVal
 */
function computeDistanceToValue(binary: Uint8Array, w: number, h: number, targetVal: 0 | 1): Float32Array {
  const N = w * h;
  const dist = new Float32Array(N);
  const INF = 1e5;
  for (let i = 0; i < N; i++) {
    dist[i] = binary[i] === targetVal ? 0 : INF;
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let d = dist[p];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[p - 1] + 1);
      if (y > 0) {
        d = Math.min(d, dist[p - w] + 1);
        if (x > 0) d = Math.min(d, dist[p - w - 1] + 1.414);
        if (x < w - 1) d = Math.min(d, dist[p - w + 1] + 1.414);
      }
      dist[p] = d;
    }
  }

  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const p = y * w + x;
      let d = dist[p];
      if (d === 0) continue;
      if (x < w - 1) d = Math.min(d, dist[p + 1] + 1);
      if (y < h - 1) {
        d = Math.min(d, dist[p + w] + 1);
        if (x > 0) d = Math.min(d, dist[p + w - 1] + 1.414);
        if (x < w - 1) d = Math.min(d, dist[p + w + 1] + 1.414);
      }
      dist[p] = d;
    }
  }
  return dist;
}

function rasterizeAiGuidance(
  guidance: AiSegmentationGuidance,
  w: number,
  h: number
): Uint8Array {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#ffffff';
  for (const poly of guidance.foregroundPolygons) {
    if (!poly || poly.length < 3) continue;
    ctx.beginPath();
    poly.forEach((pt, idx) => {
      const px = (Math.max(0, Math.min(1000, pt.x)) / 1000) * w;
      const py = (Math.max(0, Math.min(1000, pt.y)) / 1000) * h;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
  }

  if (guidance.holePolygons && guidance.holePolygons.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    for (const hole of guidance.holePolygons) {
      if (!hole || hole.length < 3) continue;
      ctx.beginPath();
      hole.forEach((pt, idx) => {
        const px = (Math.max(0, Math.min(1000, pt.x)) / 1000) * w;
        const py = (Math.max(0, Math.min(1000, pt.y)) / 1000) * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const data = ctx.getImageData(0, 0, w, h).data;
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    bin[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
  }
  return bin;
}

/**
 * O(N) Separable Moving-Sum Box Filter for Fast Guided Filter
 */
function boxFilterFloat(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius));
  const temp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    let count = 0;
    for (let kx = 0; kx <= Math.min(w - 1, r); kx++) {
      sum += src[row + kx];
      count++;
    }
    temp[row] = sum / count;
    for (let x = 1; x < w; x++) {
      const addX = x + r;
      const remX = x - r - 1;
      if (addX < w) {
        sum += src[row + addX];
        count++;
      }
      if (remX >= 0) {
        sum -= src[row + remX];
        count--;
      }
      temp[row + x] = sum / count;
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x++) {
    let sum = 0;
    let count = 0;
    for (let ky = 0; ky <= Math.min(h - 1, r); ky++) {
      sum += temp[ky * w + x];
      count++;
    }
    dst[x] = sum / count;
    for (let y = 1; y < h; y++) {
      const addY = y + r;
      const remY = y - r - 1;
      if (addY < h) {
        sum += temp[addY * w + x];
        count++;
      }
      if (remY >= 0) {
        sum -= temp[remY * w + x];
        count--;
      }
      dst[y * w + x] = sum / count;
    }
  }

  return dst;
}

/**
 * Full-Resolution Fast Guided Filter (He et al.)
 * Transfers crisp hair & silhouette boundaries from full-res guidance image onto upsampled alpha matte.
 */
function guidedFilterAlpha(
  guideGray: Float32Array,
  initAlpha: Float32Array,
  w: number,
  h: number,
  radius: number,
  eps: number
): Float32Array {
  const N = w * h;
  const meanI = boxFilterFloat(guideGray, w, h, radius);
  const meanP = boxFilterFloat(initAlpha, w, h, radius);

  const II = new Float32Array(N);
  const Ip = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    II[i] = guideGray[i] * guideGray[i];
    Ip[i] = guideGray[i] * initAlpha[i];
  }

  const corrII = boxFilterFloat(II, w, h, radius);
  const corrIp = boxFilterFloat(Ip, w, h, radius);

  const a = new Float32Array(N);
  const b = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const varI = Math.max(0, corrII[i] - meanI[i] * meanI[i]);
    const covIp = corrIp[i] - meanI[i] * meanP[i];
    a[i] = covIp / (varI + eps);
    b[i] = meanP[i] - a[i] * meanI[i];
  }

  const meanA = boxFilterFloat(a, w, h, radius);
  const meanB = boxFilterFloat(b, w, h, radius);

  const q = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const val = meanA[i] * guideGray[i] + meanB[i];
    q[i] = val < 0 ? 0 : val > 1 ? 1 : val;
  }
  return q;
}

/**
 * Pro Studio Background Removal Engine (Gemini AI Polygon Trimap + Multi-Cluster GrabCut MRF + Full-Res Guided Filter Matting + Color Decontamination)
 */
export function removeBackgroundOffline(
  sourceCanvas: HTMLCanvasElement,
  sensitivity: number, // 10..90
  feather: number, // 0..10
  mode: BgRemovalMode = 'auto',
  edgeTightness = 0, // -20..20 (negative expands, positive trims halo)
  aiGuidance?: AiSegmentationGuidance
): { cutoutCanvas: HTMLCanvasElement; opaqueRgbCanvas: HTMLCanvasElement; maskCanvas: HTMLCanvasElement } {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  // 1. Build proxy canvas (max 280px) for fast global/trimap GrabCut segmentation
  const maxProxy = 280;
  const scale = Math.min(1, maxProxy / Math.max(w, h));
  const pw = Math.max(32, Math.round(w * scale));
  const ph = Math.max(32, Math.round(h * scale));

  const proxyCanvas = document.createElement('canvas');
  proxyCanvas.width = pw;
  proxyCanvas.height = ph;
  const pCtx = proxyCanvas.getContext('2d')!;
  pCtx.imageSmoothingEnabled = true;
  pCtx.imageSmoothingQuality = 'high';
  pCtx.drawImage(sourceCanvas, 0, 0, pw, ph);
  const pData = pCtx.getImageData(0, 0, pw, ph).data;

  const pN = pw * ph;
  const pL = new Float32Array(pN);
  const pa = new Float32Array(pN);
  const pb = new Float32Array(pN);

  for (let i = 0; i < pN; i++) {
    const idx = i * 4;
    const [L, a, bl] = rgbToPerceptual(pData[idx], pData[idx + 1], pData[idx + 2]);
    pL[i] = L;
    pa[i] = a;
    pb[i] = bl;
  }

  const hasAi = Boolean(aiGuidance && aiGuidance.foregroundPolygons && aiGuidance.foregroundPolygons.length > 0);
  const prob = new Float32Array(pN);
  const dataTerm = new Float32Array(pN);
  let lockedFg: Uint8Array | null = null;
  let lockedBg: Uint8Array | null = null;
  let bgPalette: ColorCluster[] = [];
  let fgPalette: ColorCluster[] = [];
  const tol = 18 + sensitivity * 0.72;

  if (hasAi && aiGuidance) {
    const aiBin = rasterizeAiGuidance(aiGuidance, pw, ph);
    const distOut = computeDistanceToValue(aiBin, pw, ph, 1); // 0 inside AI poly, >0 outside
    const distIn = computeDistanceToValue(aiBin, pw, ph, 0);  // 0 outside AI poly, >0 inside

    const bandPx = Math.max(6, Math.round(Math.min(pw, ph) * 0.055));
    lockedFg = new Uint8Array(pN);
    lockedBg = new Uint8Array(pN);

    const bgSamples: Array<[number, number, number, number, number, number]> = [];
    const fgSamples: Array<[number, number, number, number, number, number]> = [];

    for (let i = 0; i < pN; i++) {
      const idx = i * 4;
      if (aiBin[i] === 0 && distOut[i] >= 2 && distOut[i] <= bandPx * 2.5) {
        bgSamples.push([pL[i], pa[i], pb[i], pData[idx], pData[idx + 1], pData[idx + 2]]);
      } else if (aiBin[i] === 1 && distIn[i] >= 2 && distIn[i] <= bandPx * 2.8) {
        fgSamples.push([pL[i], pa[i], pb[i], pData[idx], pData[idx + 1], pData[idx + 2]]);
      }
    }

    // Fallback outer margin / inner samples if polygon touches image border
    if (bgSamples.length < 20) {
      for (let i = 0; i < pN; i++) {
        if (aiBin[i] === 0) {
          const idx = i * 4;
          bgSamples.push([pL[i], pa[i], pb[i], pData[idx], pData[idx + 1], pData[idx + 2]]);
        }
      }
    }
    if (fgSamples.length < 20) {
      for (let i = 0; i < pN; i++) {
        if (aiBin[i] === 1) {
          const idx = i * 4;
          fgSamples.push([pL[i], pa[i], pb[i], pData[idx], pData[idx + 1], pData[idx + 2]]);
        }
      }
    }

    bgPalette = buildPaletteClusters(bgSamples, 18);
    fgPalette = buildPaletteClusters(
      fgSamples.length > 10 ? fgSamples : [[128, 15, 15, 160, 140, 120]],
      18
    );

    const tolShift = (50 - sensitivity) * 0.35;
    for (let i = 0; i < pN; i++) {
      if (distIn[i] >= bandPx * 0.85) {
        lockedFg[i] = 1;
        dataTerm[i] = 0.99;
        prob[i] = 0.99;
      } else if (distOut[i] >= bandPx * 1.05) {
        lockedBg[i] = 1;
        dataTerm[i] = 0.01;
        prob[i] = 0.01;
      } else {
        const dBg = minPaletteDist(pL[i], pa[i], pb[i], bgPalette);
        const dFg = minPaletteDist(pL[i], pa[i], pb[i], fgPalette);
        const signedDist = aiBin[i] === 1 ? distIn[i] : -distOut[i];
        const spatialNudge = (signedDist / bandPx) * 14;
        const score = dBg - dFg * 0.72 + tolShift + spatialNudge;
        const sig = 1 / (1 + Math.exp(-score / 10));
        dataTerm[i] = sig;
        prob[i] = sig;
      }
    }
  } else {
    // 2. Offline Background & Foreground Clustering (no AI guidance)
    const bgSamples: Array<[number, number, number, number, number, number]> = [];
    const marginX = Math.max(2, Math.round(pw * 0.06));
    const marginY = Math.max(2, Math.round(ph * 0.06));
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const inTop = y < marginY;
        const inLeft = x < marginX && y < ph * 0.88;
        const inRight = x >= pw - marginX && y < ph * 0.88;
        const inBottomCorner = y >= ph - marginY && (x < pw * 0.14 || x > pw * 0.86);
        if (inTop || inLeft || inRight || inBottomCorner) {
          const p = y * pw + x;
          const idx = p * 4;
          bgSamples.push([pL[p], pa[p], pb[p], pData[idx], pData[idx + 1], pData[idx + 2]]);
        }
      }
    }
    bgPalette = buildPaletteClusters(bgSamples, 18);

    const fgSamples: Array<[number, number, number, number, number, number]> = [];
    for (let y = Math.round(ph * 0.16); y < Math.round(ph * 0.88); y++) {
      for (let x = Math.round(pw * 0.28); x < Math.round(pw * 0.72); x++) {
        const dx = (x / pw - 0.5) / 0.24;
        const dy = (y / ph - 0.52) / 0.36;
        if (dx * dx + dy * dy <= 1.0) {
          const p = y * pw + x;
          const dBg = minPaletteDist(pL[p], pa[p], pb[p], bgPalette);
          if (dBg > tol * 0.55) {
            const idx = p * 4;
            fgSamples.push([pL[p], pa[p], pb[p], pData[idx], pData[idx + 1], pData[idx + 2]]);
          }
        }
      }
    }
    fgPalette = buildPaletteClusters(
      fgSamples.length > 15 ? fgSamples : [[128, 15, 15, 160, 140, 120]],
      18
    );

    for (let y = 0; y < ph; y++) {
      const ny = y / ph;
      for (let x = 0; x < pw; x++) {
        const nx = x / pw;
        const p = y * pw + x;
        const dBg = minPaletteDist(pL[p], pa[p], pb[p], bgPalette);
        const dFg = fgSamples.length > 15 ? minPaletteDist(pL[p], pa[p], pb[p], fgPalette) : tol * 1.1;

        let spatialBias = 0;
        if (mode === 'portrait') {
          const headDist = Math.hypot((nx - 0.5) / 0.22, (ny - 0.36) / 0.26);
          const torsoDist = Math.hypot((nx - 0.5) / 0.36, (ny - 0.85) / 0.32);
          if (headDist < 1 || torsoDist < 1) spatialBias = 14;
        } else if (mode === 'auto') {
          const centerDist = Math.hypot((nx - 0.5) / 0.26, (ny - 0.5) / 0.3);
          if (centerDist < 0.85) spatialBias = 10;
        }

        const isOuterEdge =
          y <= 1 || x <= 1 || x >= pw - 2 || (y >= ph - 2 && (nx < 0.2 || nx > 0.8));
        if (isOuterEdge && dBg < tol * 1.45) {
          dataTerm[p] = 0;
          prob[p] = 0;
          continue;
        }

        const score =
          mode === 'studio'
            ? (dBg - tol * 0.85) + spatialBias * 0.5
            : (dBg - dFg * 0.65 - tol * 0.32) + spatialBias;

        const sig = 1 / (1 + Math.exp(-score / 11));
        dataTerm[p] = sig;
        prob[p] = sig;
      }
    }
  }

  // 5. 5-pass Edge-Aware MRF / GrabCut Smoothing on proxy
  const nextProb = new Float32Array(pN);
  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];
  for (let iter = 0; iter < 5; iter++) {
    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const p = y * pw + x;
        if (lockedFg && lockedFg[p]) {
          nextProb[p] = 0.99;
          continue;
        }
        if (lockedBg && lockedBg[p]) {
          nextProb[p] = 0.01;
          continue;
        }
        const cL = pL[p], ca = pa[p], cb = pb[p];
        let wSum = 0;
        let pSum = 0;
        for (let d = 0; d < dirs.length; d++) {
          const np = (y + dirs[d][1]) * pw + (x + dirs[d][0]);
          const dist = perceptualDist(cL, ca, cb, pL[np], pa[np], pb[np]);
          const wEdge = Math.exp(-(dist * dist) / (2 * 24 * 24));
          pSum += prob[np] * wEdge;
          wSum += wEdge;
        }
        const neighAvg = wSum > 0 ? pSum / wSum : prob[p];
        nextProb[p] = 0.4 * dataTerm[p] + 0.6 * neighAvg;
      }
    }
    prob.set(nextProb);
  }

  // 6. Threshold & Connected Component Cleanup
  const fgBin = new Uint8Array(pN);
  for (let i = 0; i < pN; i++) {
    fgBin[i] = prob[i] >= 0.48 ? 1 : 0;
  }

  const compId = new Int32Array(pN);
  const compSizes: number[] = [0];
  const q = new Int32Array(pN);
  let curComp = 0;

  for (let i = 0; i < pN; i++) {
    if (fgBin[i] === 0 || compId[i] !== 0) continue;
    curComp++;
    let head = 0, tail = 0;
    q[tail++] = i;
    compId[i] = curComp;
    while (head < tail) {
      const p = q[head++];
      const x = p % pw;
      const y = (p / pw) | 0;
      const nbrs = [
        x > 0 ? p - 1 : -1,
        x < pw - 1 ? p + 1 : -1,
        y > 0 ? p - pw : -1,
        y < ph - 1 ? p + pw : -1,
      ];
      for (const np of nbrs) {
        if (np >= 0 && fgBin[np] === 1 && compId[np] === 0) {
          compId[np] = curComp;
          q[tail++] = np;
        }
      }
    }
    compSizes[curComp] = tail;
  }

  const minFgArea = pN * 0.01;
  for (let i = 0; i < pN; i++) {
    if (fgBin[i] === 1 && compSizes[compId[i]] < minFgArea) {
      fgBin[i] = 0;
    }
  }

  const bgComp = new Uint8Array(pN);
  let head = 0, tail = 0;
  for (let x = 0; x < pw; x++) {
    if (fgBin[x] === 0) { bgComp[x] = 1; q[tail++] = x; }
    const bot = (ph - 1) * pw + x;
    if (fgBin[bot] === 0 && bgComp[bot] === 0) { bgComp[bot] = 1; q[tail++] = bot; }
  }
  for (let y = 0; y < ph; y++) {
    const l = y * pw;
    if (fgBin[l] === 0 && bgComp[l] === 0) { bgComp[l] = 1; q[tail++] = l; }
    const r = y * pw + (pw - 1);
    if (fgBin[r] === 0 && bgComp[r] === 0) { bgComp[r] = 1; q[tail++] = r; }
  }
  while (head < tail) {
    const p = q[head++];
    const x = p % pw;
    const y = (p / pw) | 0;
    const nbrs = [
      x > 0 ? p - 1 : -1,
      x < pw - 1 ? p + 1 : -1,
      y > 0 ? p - pw : -1,
      y < ph - 1 ? p + pw : -1,
    ];
    for (const np of nbrs) {
      if (np >= 0 && fgBin[np] === 0 && bgComp[np] === 0) {
        bgComp[np] = 1;
        q[tail++] = np;
      }
    }
  }
  for (let i = 0; i < pN; i++) {
    if (fgBin[i] === 0 && bgComp[i] === 0 && (!lockedBg || !lockedBg[i])) {
      const dBg = minPaletteDist(pL[i], pa[i], pb[i], bgPalette);
      const dFg = minPaletteDist(pL[i], pa[i], pb[i], fgPalette);
      if (dBg > tol * 0.72 || dFg < dBg) {
        fgBin[i] = 1;
      }
    }
  }

  const proxyMaskCanvas = document.createElement('canvas');
  proxyMaskCanvas.width = pw;
  proxyMaskCanvas.height = ph;
  const pmCtx = proxyMaskCanvas.getContext('2d')!;
  const pmImg = pmCtx.createImageData(pw, ph);
  for (let i = 0; i < pN; i++) {
    const val = fgBin[i] ? Math.max(0.75, prob[i]) : Math.min(0.12, prob[i] * 0.25);
    const v = Math.round(val * 255);
    const idx = i * 4;
    pmImg.data[idx] = v;
    pmImg.data[idx + 1] = v;
    pmImg.data[idx + 2] = v;
    pmImg.data[idx + 3] = 255;
  }
  pmCtx.putImageData(pmImg, 0, 0);

  // 7. Upsample proxy matte to FULL RESOLUTION & run O(N) Fast Guided Filter
  const fullGuideCanvas = document.createElement('canvas');
  fullGuideCanvas.width = w;
  fullGuideCanvas.height = h;
  const fgCtx = fullGuideCanvas.getContext('2d')!;
  fgCtx.imageSmoothingEnabled = true;
  fgCtx.imageSmoothingQuality = 'high';
  fgCtx.drawImage(sourceCanvas, 0, 0);
  const srcImg = fgCtx.getImageData(0, 0, w, h);
  const srcPx = srcImg.data;

  const upMaskCanvas = document.createElement('canvas');
  upMaskCanvas.width = w;
  upMaskCanvas.height = h;
  const umCtx = upMaskCanvas.getContext('2d')!;
  umCtx.imageSmoothingEnabled = true;
  umCtx.imageSmoothingQuality = 'high';
  umCtx.drawImage(proxyMaskCanvas, 0, 0, w, h);
  const upPx = umCtx.getImageData(0, 0, w, h).data;

  const fullN = w * h;
  const guideGray = new Float32Array(fullN);
  const initAlpha = new Float32Array(fullN);
  for (let i = 0; i < fullN; i++) {
    const idx = i * 4;
    guideGray[i] = (0.299 * srcPx[idx] + 0.587 * srcPx[idx + 1] + 0.114 * srcPx[idx + 2]) / 255;
    initAlpha[i] = upPx[idx] / 255;
  }

  const gfRadius = Math.max(3, Math.round(Math.min(w, h) * 0.008 + feather * 1.5));
  const refinedAlpha = guidedFilterAlpha(guideGray, initAlpha, w, h, gfRadius, 0.006);

  // 8. Smoothstep contrast-stretch & per-pixel nearest-cluster color decontamination
  const chokeShift = edgeTightness * 0.012;
  const lowCut = Math.max(0.05, 0.36 + chokeShift - feather * 0.028);
  const highCut = Math.min(0.96, 0.64 + chokeShift + feather * 0.028);
  const span = Math.max(0.06, highCut - lowCut);

  const cutoutCanvas = document.createElement('canvas');
  cutoutCanvas.width = w;
  cutoutCanvas.height = h;
  const cCtx = cutoutCanvas.getContext('2d')!;
  const outImg = cCtx.createImageData(w, h);
  const outPx = outImg.data;

  const opaqueRgbCanvas = document.createElement('canvas');
  opaqueRgbCanvas.width = w;
  opaqueRgbCanvas.height = h;
  const opCtx = opaqueRgbCanvas.getContext('2d')!;
  const opImg = opCtx.createImageData(w, h);
  const opPx = opImg.data;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mCtx = maskCanvas.getContext('2d')!;
  const maskImg = mCtx.createImageData(w, h);
  const maskPx = maskImg.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const idx = i * 4;

      let a = (refinedAlpha[i] - lowCut) / span;
      a = a < 0 ? 0 : a > 1 ? 1 : a;
      a = a * a * (3 - 2 * a);

      const alphaByte = Math.round(a * 255);
      maskPx[idx] = 255;
      maskPx[idx + 1] = 255;
      maskPx[idx + 2] = 255;
      maskPx[idx + 3] = alphaByte;

      let r = srcPx[idx];
      let g = srcPx[idx + 1];
      let b = srcPx[idx + 2];

      if (a > 0.02 && a < 0.98) {
        const [pLVal, paVal, pbVal] = rgbToPerceptual(r, g, b);
        const [bgR, bgG, bgB] = nearestClusterRgb(pLVal, paVal, pbVal, bgPalette);
        const spill = (1 - a) * 0.36;
        r = clamp(r + (r - bgR) * spill);
        g = clamp(g + (g - bgG) * spill);
        b = clamp(b + (b - bgB) * spill);
      }

      opPx[idx] = r;
      opPx[idx + 1] = g;
      opPx[idx + 2] = b;
      opPx[idx + 3] = srcPx[idx + 3];

      outPx[idx] = r;
      outPx[idx + 1] = g;
      outPx[idx + 2] = b;
      outPx[idx + 3] = Math.round((srcPx[idx + 3] / 255) * alphaByte);
    }
  }

  cCtx.putImageData(outImg, 0, 0);
  opCtx.putImageData(opImg, 0, 0);
  mCtx.putImageData(maskImg, 0, 0);

  return { cutoutCanvas, opaqueRgbCanvas, maskCanvas };
}

/**
 * 100% Offline Content-Aware AI Object Removal (Boundary-Inward Fast Marching + Texture Diffusion)
 */
export function inpaintMaskOffline(
  sourceCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const px = imgData.data;

  const mCtx = maskCanvas.getContext('2d')!;
  const mData = mCtx.getImageData(0, 0, w, h).data;

  // Build mask (1 = needs inpaint, 0 = intact) and dilate by 1px for clean seam
  const rawMask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (mData[i * 4 + 3] > 20) rawMask[i] = 1;
  }
  const mask = new Uint8Array(rawMask);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (rawMask[p - 1] || rawMask[p + 1] || rawMask[p - w] || rawMask[p + w]) {
        mask[p] = 1;
      }
    }
  }

  // Peel boundary pixels layer-by-layer from outside in
  const offsets = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0],           [1, 0],
    [-1, 1],  [0, 1],  [1, 1],
    [-2, 0],  [2, 0],  [0, -2], [0, 2],
  ];

  let remaining = 1;
  let maxIters = 180;
  const filledThisPass: number[] = [];

  while (remaining > 0 && maxIters-- > 0) {
    remaining = 0;
    filledThisPass.length = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (mask[p] === 0) continue;
        remaining++;

        let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
        for (let k = 0; k < offsets.length; k++) {
          const nx = x + offsets[k][0];
          const ny = y + offsets[k][1];
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const np = ny * w + nx;
          if (mask[np] === 0) {
            const wt = k < 8 ? (Math.abs(offsets[k][0]) + Math.abs(offsets[k][1]) === 1 ? 1.4 : 1.0) : 0.6;
            const nIdx = np * 4;
            rSum += px[nIdx] * wt;
            gSum += px[nIdx + 1] * wt;
            bSum += px[nIdx + 2] * wt;
            wSum += wt;
          }
        }

        if (wSum > 0) {
          const idx = p * 4;
          // Add subtle micro-texture jitter so flat patches match natural photo grain
          const jitter = (((Math.sin(x * 19.3 + y * 47.1) * 43758.5) % 1) - 0.5) * 4.5;
          px[idx] = clamp(rSum / wSum + jitter);
          px[idx + 1] = clamp(gSum / wSum + jitter);
          px[idx + 2] = clamp(bSum / wSum + jitter);
          px[idx + 3] = 255;
          filledThisPass.push(p);
        }
      }
    }

    if (filledThisPass.length === 0) break;
    for (let i = 0; i < filledThisPass.length; i++) {
      mask[filledThisPass[i]] = 0;
    }
  }

  // Multi-pass harmonic diffusion inside original masked region for smooth natural gradients
  for (let pass = 0; pass < 4; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (rawMask[p] === 0) continue;
        const idx = p * 4;
        const t = (p - w) * 4, b = (p + w) * 4, l = (p - 1) * 4, r = (p + 1) * 4;
        px[idx] = (px[t] + px[b] + px[l] + px[r]) * 0.25;
        px[idx + 1] = (px[t + 1] + px[b + 1] + px[l + 1] + px[r + 1]) * 0.25;
        px[idx + 2] = (px[t + 2] + px[b + 2] + px[l + 2] + px[r + 2]) * 0.25;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/**
 * Retouch Dab (Spot Healing, Skin Smooth, Dodge, Burn, Clone Stamp, Sharpen)
 */
export function applyRetouchDab(
  canvas: HTMLCanvasElement,
  tool: 'heal' | 'smooth' | 'dodge' | 'burn' | 'clone' | 'sharpen',
  cx: number,
  cy: number,
  radius: number,
  strength: number, // 0.1..1.0
  cloneOffset?: { dx: number; dy: number }
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const r = Math.max(4, Math.round(radius));
  const x0 = Math.max(0, Math.round(cx - r));
  const y0 = Math.max(0, Math.round(cy - r));
  const x1 = Math.min(w - 1, Math.round(cx + r));
  const y1 = Math.min(h - 1, Math.round(cy + r));
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  if (bw <= 0 || bh <= 0) return;

  const fullData = ctx.getImageData(0, 0, w, h);
  const src = fullData.data;
  const out = new Uint8ClampedArray(src);

  // For spot heal, sample average color along outer perimeter ring of brush
  let ringR = 0, ringG = 0, ringB = 0, ringCount = 0;
  if (tool === 'heal') {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.25) {
      const sx = Math.min(w - 1, Math.max(0, Math.round(cx + Math.cos(angle) * (r + 2))));
      const sy = Math.min(h - 1, Math.max(0, Math.round(cy + Math.sin(angle) * (r + 2))));
      const idx = (sy * w + sx) * 4;
      ringR += src[idx];
      ringG += src[idx + 1];
      ringB += src[idx + 2];
      ringCount++;
    }
    if (ringCount > 0) {
      ringR /= ringCount;
      ringG /= ringCount;
      ringB /= ringCount;
    }
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > r) continue;
      const falloff = Math.pow(1 - dist / r, 1.5) * strength;
      const idx = (y * w + x) * 4;
      if (src[idx + 3] === 0) continue;

      if (tool === 'dodge') {
        const boost = 1 + 0.38 * falloff;
        out[idx] = clamp(src[idx] * boost + 6 * falloff);
        out[idx + 1] = clamp(src[idx + 1] * boost + 6 * falloff);
        out[idx + 2] = clamp(src[idx + 2] * boost + 6 * falloff);
      } else if (tool === 'burn') {
        const dim = 1 - 0.34 * falloff;
        out[idx] = clamp(src[idx] * dim);
        out[idx + 1] = clamp(src[idx + 1] * dim);
        out[idx + 2] = clamp(src[idx + 2] * dim);
      } else if (tool === 'heal') {
        // Blend perimeter ring color + subtle local texture
        out[idx] = clamp(src[idx] * (1 - falloff) + ringR * falloff);
        out[idx + 1] = clamp(src[idx + 1] * (1 - falloff) + ringG * falloff);
        out[idx + 2] = clamp(src[idx + 2] * (1 - falloff) + ringB * falloff);
      } else if (tool === 'smooth') {
        // Edge-preserving bilateral skin smoothing (3x3/5x5 range-weighted)
        let sr = 0, sg = 0, sb = 0, sw = 0;
        const cr = src[idx], cg = src[idx + 1], cb = src[idx + 2];
        for (let ky = -2; ky <= 2; ky++) {
          const ny = Math.min(h - 1, Math.max(0, y + ky));
          for (let kx = -2; kx <= 2; kx++) {
            const nx = Math.min(w - 1, Math.max(0, x + kx));
            const nIdx = (ny * w + nx) * 4;
            const diff = Math.abs(src[nIdx] - cr) + Math.abs(src[nIdx + 1] - cg) + Math.abs(src[nIdx + 2] - cb);
            const wt = diff < 48 ? 1 : 0.08;
            sr += src[nIdx] * wt;
            sg += src[nIdx + 1] * wt;
            sb += src[nIdx + 2] * wt;
            sw += wt;
          }
        }
        out[idx] = clamp(cr * (1 - falloff) + (sr / sw) * falloff);
        out[idx + 1] = clamp(cg * (1 - falloff) + (sg / sw) * falloff);
        out[idx + 2] = clamp(cb * (1 - falloff) + (sb / sw) * falloff);
      } else if (tool === 'clone' && cloneOffset) {
        const sx = Math.min(w - 1, Math.max(0, Math.round(x + cloneOffset.dx)));
        const sy = Math.min(h - 1, Math.max(0, Math.round(y + cloneOffset.dy)));
        const sIdx = (sy * w + sx) * 4;
        out[idx] = clamp(src[idx] * (1 - falloff) + src[sIdx] * falloff);
        out[idx + 1] = clamp(src[idx + 1] * (1 - falloff) + src[sIdx + 1] * falloff);
        out[idx + 2] = clamp(src[idx + 2] * (1 - falloff) + src[sIdx + 2] * falloff);
      } else if (tool === 'sharpen') {
        const top = (Math.max(0, y - 1) * w + x) * 4;
        const bot = (Math.min(h - 1, y + 1) * w + x) * 4;
        const lft = (y * w + Math.max(0, x - 1)) * 4;
        const rgt = (y * w + Math.min(w - 1, x + 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const sharp = 5 * src[idx + c] - src[top + c] - src[bot + c] - src[lft + c] - src[rgt + c];
          out[idx + c] = clamp(src[idx + c] * (1 - falloff * 0.6) + sharp * (falloff * 0.6));
        }
      }
    }
  }

  ctx.putImageData(new ImageData(out, w, h), 0, 0);
}

/**
 * Magic Wand BFS color-tolerance flood selection -> Mask DataURL
 */
export function magicWandMaskDataUrl(
  canvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  tolerance = 32
): string {
  const w = canvas.width;
  const h = canvas.height;
  const sx = Math.min(w - 1, Math.max(0, Math.round(startX)));
  const sy = Math.min(h - 1, Math.max(0, Math.round(startY)));
  const ctx = canvas.getContext('2d')!;
  const px = ctx.getImageData(0, 0, w, h).data;

  const sIdx = (sy * w + sx) * 4;
  const sr = px[sIdx], sg = px[sIdx + 1], sb = px[sIdx + 2], sa = px[sIdx + 3];

  const visited = new Uint8Array(w * h);
  const selected = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;

  const p0 = sy * w + sx;
  visited[p0] = 1;
  selected[p0] = 1;
  queue[tail++] = p0;

  const tolSq = tolerance * tolerance * 3.2;

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p / w) | 0;
    const neighbors = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];
    for (const np of neighbors) {
      if (np < 0 || visited[np]) continue;
      visited[np] = 1;
      const idx = np * 4;
      const dr = px[idx] - sr;
      const dg = px[idx + 1] - sg;
      const db = px[idx + 2] - sb;
      const da = px[idx + 3] - sa;
      if (dr * dr + dg * dg + db * db + da * da <= tolSq) {
        selected[np] = 1;
        queue[tail++] = np;
      }
    }
  }

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mCtx = maskCanvas.getContext('2d')!;
  const mImg = mCtx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    if (selected[i]) {
      mImg.data[idx] = 255;
      mImg.data[idx + 1] = 255;
      mImg.data[idx + 2] = 255;
      mImg.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  return maskCanvas.toDataURL('image/png');
}
