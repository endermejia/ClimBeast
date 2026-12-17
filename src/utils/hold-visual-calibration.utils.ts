import type { DetectedHold, HoldRole } from '../models';

import { estimateWallGeometry } from './route-generator.utils';
import { LOW_FOOT_HOLD_Y_THRESHOLD } from './yolo-holds.utils';

export interface PixelBuffer {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

interface HoldVisualFeatures {
  areaCm2: number;
  minDimCm: number;
  aspectHold: number;
  relY: number;
  undercutShadow: number;
  internalContrast: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function quantile(sortedAsc: number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const idx = clamp(q, 0, 1) * (sortedAsc.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac;
}

function percentileRank(sortedAsc: number[], value: number): number {
  if (sortedAsc.length <= 1) return 0.5;
  let lo = 0;
  let hi = sortedAsc.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedAsc[mid] < value) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return clamp(lo / (sortedAsc.length - 1), 0, 1);
}

function sampleLuminances(
  pixels: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  maxSamplesPerAxis = 8,
): number[] {
  const sx0 = clamp(Math.floor(x0), 0, pixels.width - 1);
  const sy0 = clamp(Math.floor(y0), 0, pixels.height - 1);
  const sx1 = clamp(Math.ceil(x1), sx0 + 1, pixels.width);
  const sy1 = clamp(Math.ceil(y1), sy0 + 1, pixels.height);

  const w = sx1 - sx0;
  const h = sy1 - sy0;
  const stepX = Math.max(1, Math.floor(w / maxSamplesPerAxis));
  const stepY = Math.max(1, Math.floor(h / maxSamplesPerAxis));

  const out: number[] = [];
  const data = pixels.data;
  const stride = pixels.width;

  for (let y = sy0; y < sy1; y += stepY) {
    const rowOffset = y * stride;
    for (let x = sx0; x < sx1; x += stepX) {
      const idx = (rowOffset + x) * 4;
      const lum =
        (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) /
        255;
      out.push(lum);
    }
  }
  return out;
}

function extractVisualRelief(
  hold: DetectedHold,
  pixels: PixelBuffer,
): { undercutShadow: number; internalContrast: number } {
  const cx = hold.x * pixels.width;
  const cy = hold.y * pixels.height;
  const bw = Math.max(4, hold.w * pixels.width);
  const bh = Math.max(4, hold.h * pixels.height);

  // Interior of the hold (inner 80% to avoid background bleed)
  const innerLums = sampleLuminances(
    pixels,
    cx - bw * 0.4,
    cy - bh * 0.4,
    cx + bw * 0.4,
    cy + bh * 0.4,
  ).sort((a, b) => a - b);

  const internalContrast =
    innerLums.length >= 3
      ? clamp(quantile(innerLums, 0.88) - quantile(innerLums, 0.12), 0, 1)
      : 0;

  // Strip directly beneath the hold where jugs/incuts cast a sharp dark shadow
  const belowLums = sampleLuminances(
    pixels,
    cx - bw * 0.42,
    cy + bh * 0.42,
    cx + bw * 0.42,
    cy + bh * 0.9,
  ).sort((a, b) => a - b);
  const p20Below = belowLums.length > 0 ? quantile(belowLums, 0.2) : 0.5;

  // Surrounding wall background sampled to the left and right of the hold
  const leftBg = sampleLuminances(
    pixels,
    cx - bw * 0.95,
    cy - bh * 0.35,
    cx - bw * 0.58,
    cy + bh * 0.35,
    4,
  );
  const rightBg = sampleLuminances(
    pixels,
    cx + bw * 0.58,
    cy - bh * 0.35,
    cx + bw * 0.95,
    cy + bh * 0.35,
    4,
  );
  const bgLums = [...leftBg, ...rightBg].sort((a, b) => a - b);
  const wallBgLum = bgLums.length > 0 ? quantile(bgLums, 0.5) : 0.5;

  // Strong dark shadow beneath the hold relative to local wall brightness
  // indicates high relief / deep incut; smooth slopers and flat crimps score low.
  const undercutShadow = clamp(wallBgLum - p20Below, 0, 1);

  return { undercutShadow, internalContrast };
}

/**
 * Calibrates detected holds locally (zero API cost) using:
 * 1. Perspective-corrected physical size (cm²) via per-zone `WallGeometry`
 *    so distant panels aren't penalized vs close panels.
 * 2. Aspect ratio & thin-edge (crimp/rail) detection.
 * 3. Canvas luminance analysis: undercut shadow beneath the hold + internal
 *    cavity/incut contrast, distinguishing deep jugs from large smooth slopers.
 */
export function calibrateHoldsVisually(
  holds: DetectedHold[],
  pixels?: PixelBuffer | null,
  aspectRatio?: number,
): DetectedHold[] {
  if (holds.length === 0) return [];

  const resolvedAspect =
    aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0
      ? aspectRatio
      : pixels && pixels.height > 0
        ? pixels.width / pixels.height
        : 1;

  const geometry = estimateWallGeometry(holds, resolvedAspect);
  const hasPixels =
    !!pixels &&
    pixels.width >= 16 &&
    pixels.height >= 16 &&
    pixels.data.length >= pixels.width * pixels.height * 4;

  const features: HoldVisualFeatures[] = holds.map((hold) => {
    const mPerY = geometry.metersPerYAt(hold.x, hold.y);
    const wCm = Math.max(0.5, hold.w * resolvedAspect * mPerY * 100);
    const hCm = Math.max(0.5, hold.h * mPerY * 100);
    const areaCm2 = wCm * hCm;
    const minDimCm = Math.min(wCm, hCm);
    const maxDimCm = Math.max(wCm, hCm);
    const aspectHold = maxDimCm / Math.max(0.5, minDimCm);
    const relY = geometry.relativeYAt(hold.x, hold.y);

    const relief = hasPixels
      ? extractVisualRelief(hold, pixels)
      : { undercutShadow: 0, internalContrast: 0 };

    return {
      areaCm2,
      minDimCm,
      aspectHold,
      relY,
      undercutShadow: relief.undercutShadow,
      internalContrast: relief.internalContrast,
    };
  });

  const sortedAreas = features.map((f) => f.areaCm2).sort((a, b) => a - b);
  const sortedMinDims = features.map((f) => f.minDimCm).sort((a, b) => a - b);
  const sortedShadows = features
    .map((f) => f.undercutShadow)
    .sort((a, b) => a - b);
  const sortedContrasts = features
    .map((f) => f.internalContrast)
    .sort((a, b) => a - b);

  // Check if the pixel buffer actually has meaningful visual variance
  const shadowSpread =
    quantile(sortedShadows, 0.9) - quantile(sortedShadows, 0.1);
  const contrastSpread =
    quantile(sortedContrasts, 0.9) - quantile(sortedContrasts, 0.1);
  const useVisualRelief =
    hasPixels && (shadowSpread > 0.03 || contrastSpread > 0.03);

  const easeScores = features.map((f) => {
    const pArea = percentileRank(sortedAreas, f.areaCm2);
    const pMinDim = percentileRank(sortedMinDims, f.minDimCm);

    // Thin elongated holds (crimps/rails) are harder than chunky holds of equal area.
    const thinCrimpPenalty =
      f.minDimCm < 4.5 && f.aspectHold > 1.75
        ? clamp(((4.5 - f.minDimCm) / 3.0) * 0.25, 0, 0.28)
        : 0;
    const sizeEase = clamp(
      pArea * 0.65 + pMinDim * 0.35 - thinCrimpPenalty,
      0,
      1,
    );

    if (!useVisualRelief) {
      return sizeEase;
    }

    const pShadow = percentileRank(sortedShadows, f.undercutShadow);
    const pCavity = percentileRank(sortedContrasts, f.internalContrast);
    const reliefEase = pShadow * 0.55 + pCavity * 0.45;

    // Large smooth domes/slopers have big area but very little undercut shadow
    // or internal cavity contrast -> penalize so they aren't rated as easy jugs.
    const sloperPenalty =
      pArea >= 0.65 && reliefEase < 0.35
        ? clamp((0.35 - reliefEase) * 1.15, 0, 0.38)
        : 0;

    return clamp(sizeEase * 0.58 + reliefEase * 0.42 - sloperPenalty, 0, 1);
  });

  const sortedEase = [...easeScores].sort((a, b) => a - b);

  return holds.map((hold, idx) => {
    const f = features[idx];
    const pArea = percentileRank(sortedAreas, f.areaCm2);
    const pEase = percentileRank(sortedEase, easeScores[idx]);

    let difficulty: number;
    if (pEase >= 0.8) {
      difficulty = 1;
    } else if (pEase >= 0.58) {
      difficulty = 2;
    } else if (pEase >= 0.34) {
      difficulty = 3;
    } else if (pEase >= 0.15) {
      difficulty = 4;
    } else {
      difficulty = 5;
    }

    const role: HoldRole =
      f.relY >= LOW_FOOT_HOLD_Y_THRESHOLD ||
      pArea < 0.1 ||
      (difficulty >= 4 && f.relY > 0.75)
        ? 'foot'
        : 'both';

    return {
      ...hold,
      difficulty,
      role,
    };
  });
}
