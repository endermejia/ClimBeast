import type { DetectedHold, HoldRole } from '../models';

import { POINT_STATE_COLORS } from './topo-styles.utils';

export const YOLO_HOLDS_INPUT_SIZE = 2560;
/** Normalized vertical threshold below which detected/new holds default to foot-only. */
export const LOW_FOOT_HOLD_Y_THRESHOLD = 0.82;

export interface LetterboxMetrics {
  scale: number;
  padX: number;
  padY: number;
  scaledW: number;
  scaledH: number;
}

export interface RawHoldBox {
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
}

export interface DecodeYoloOptions {
  srcWidth: number;
  srcHeight: number;
  inputSize?: number;
  confThreshold?: number;
  iouThreshold?: number;
  maxDetections?: number;
}

export function computeLetterbox(
  srcWidth: number,
  srcHeight: number,
  targetSize = YOLO_HOLDS_INPUT_SIZE,
): LetterboxMetrics {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale = Math.min(targetSize / safeW, targetSize / safeH);
  const scaledW = Math.round(safeW * scale);
  const scaledH = Math.round(safeH * scale);
  const padX = Math.floor((targetSize - scaledW) / 2);
  const padY = Math.floor((targetSize - scaledH) / 2);
  return { scale, padX, padY, scaledW, scaledH };
}

export function boxIoU(a: RawHoldBox, b: RawHoldBox): number {
  const ax1 = a.x - a.w / 2;
  const ay1 = a.y - a.h / 2;
  const ax2 = a.x + a.w / 2;
  const ay2 = a.y + a.h / 2;

  const bx1 = b.x - b.w / 2;
  const by1 = b.y - b.h / 2;
  const bx2 = b.x + b.w / 2;
  const by2 = b.y + b.h / 2;

  const interX1 = Math.max(ax1, bx1);
  const interY1 = Math.max(ay1, by1);
  const interX2 = Math.min(ax2, bx2);
  const interY2 = Math.min(ay2, by2);

  const interW = Math.max(0, interX2 - interX1);
  const interH = Math.max(0, interY2 - interY1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;

  const unionArea = a.w * a.h + b.w * b.h - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

export function nonMaxSuppression(
  boxes: RawHoldBox[],
  iouThreshold = 0.45,
  maxDetections = 600,
): RawHoldBox[] {
  const sorted = [...boxes].sort((a, b) => b.confidence - a.confidence);
  const kept: RawHoldBox[] = [];

  for (const candidate of sorted) {
    let suppressed = false;
    for (const existing of kept) {
      if (boxIoU(candidate, existing) >= iouThreshold) {
        suppressed = true;
        break;
      }
    }
    if (!suppressed) {
      kept.push(candidate);
      if (kept.length >= maxDetections) break;
    }
  }
  return kept;
}

/**
 * Decodes a YOLOv8 single-class output tensor `[1, 5, N]` (channels: cx, cy, w, h, conf)
 * into normalized `[0, 1]` hold boxes relative to the original image dimensions.
 */
export function decodeYoloHoldsOutput(
  data: Float32Array,
  numPredictions: number,
  options: DecodeYoloOptions,
): DetectedHold[] {
  const inputSize = options.inputSize ?? YOLO_HOLDS_INPUT_SIZE;
  const confThreshold = options.confThreshold ?? 0.25;
  const iouThreshold = options.iouThreshold ?? 0.45;
  const maxDetections = options.maxDetections ?? 600;

  const { scale, padX, padY } = computeLetterbox(
    options.srcWidth,
    options.srcHeight,
    inputSize,
  );

  const candidates: RawHoldBox[] = [];
  const offCx = 0;
  const offCy = numPredictions;
  const offW = numPredictions * 2;
  const offH = numPredictions * 3;
  const offConf = numPredictions * 4;

  for (let i = 0; i < numPredictions; i++) {
    const conf = data[offConf + i];
    if (conf < confThreshold) continue;

    const cxPx = (data[offCx + i] - padX) / scale;
    const cyPx = (data[offCy + i] - padY) / scale;
    const wPx = data[offW + i] / scale;
    const hPx = data[offH + i] / scale;

    const x = cxPx / options.srcWidth;
    const y = cyPx / options.srcHeight;
    const w = wPx / options.srcWidth;
    const h = hPx / options.srcHeight;

    if (
      x < 0 ||
      x > 1 ||
      y < 0 ||
      y > 1 ||
      w < 0.004 ||
      h < 0.004 ||
      w > 0.45 ||
      h > 0.45
    ) {
      continue;
    }

    candidates.push({ x, y, w, h, confidence: conf });
  }

  const kept = nonMaxSuppression(candidates, iouThreshold, maxDetections);
  return estimateInitialHoldProperties(kept);
}

/**
 * Estimates initial hold difficulty (1..5) and role ('both' | 'foot') from
 * relative area percentiles across the wall. Later refined by manual calibration
 * and Phase C empirical recalibration from real routes & ascents.
 */
export function estimateInitialHoldProperties(
  boxes: RawHoldBox[],
): DetectedHold[] {
  if (boxes.length === 0) return [];

  const areas = boxes.map((b) => b.w * b.h).sort((a, b) => a - b);
  const percentile = (area: number): number => {
    let idx = 0;
    while (idx < areas.length && areas[idx] < area) idx++;
    return areas.length > 1 ? idx / (areas.length - 1) : 0.5;
  };

  return boxes.map((box, index) => {
    const p = percentile(box.w * box.h);
    let difficulty: number;
    if (p >= 0.8) {
      difficulty = 1;
    } else if (p >= 0.6) {
      difficulty = 2;
    } else if (p >= 0.35) {
      difficulty = 3;
    } else if (p >= 0.15) {
      difficulty = 4;
    } else {
      difficulty = 5;
    }

    const role: HoldRole =
      box.y >= LOW_FOOT_HOLD_Y_THRESHOLD ||
      p < 0.12 ||
      (difficulty >= 4 && box.y > 0.76)
        ? 'foot'
        : 'both';

    return {
      id: `hold-${index + 1}`,
      x: Number(box.x.toFixed(4)),
      y: Number(box.y.toFixed(4)),
      w: Number(box.w.toFixed(4)),
      h: Number(box.h.toFixed(4)),
      confidence: Number(box.confidence.toFixed(3)),
      source: 'yolo',
      role,
      difficulty,
      calibrated_difficulty: null,
      route_samples: 0,
      ascent_samples: 0,
    };
  });
}

/**
 * Effective difficulty blending prior (initial/manual) with Phase C empirical
 * calibrated_difficulty using Bayesian smoothing.
 */
export function getEffectiveHoldDifficulty(hold: DetectedHold): number {
  const prior = Math.min(5, Math.max(1, Math.round(hold.difficulty || 3)));
  const calibrated = hold.calibrated_difficulty;
  const samples = (hold.route_samples ?? 0) + (hold.ascent_samples ?? 0) * 0.5;
  if (calibrated == null || samples <= 0) return prior;
  const priorWeight = 2;
  const blended =
    (prior * priorWeight + calibrated * samples) / (priorWeight + samples);
  return Math.min(5, Math.max(1, Math.round(blended)));
}

export const HOLD_DIFFICULTY_COLORS: Record<number, string> = {
  1: '#22c55e',
  2: '#84cc16',
  3: '#eab308',
  4: '#f97316',
  5: '#ef4444',
};

export interface CalibratedHoldOverlayItem {
  id: string;
  cx: number;
  cy: number;
  r: number;
  stroke: string;
  strokeW: number;
  dash: string | null;
  label: string;
  fontSize: number;
  labelX: number;
  labelY: number;
  labelFontSize: number;
  circleOpacity: number;
  labelOpacity: number;
}

/**
 * Computes SVG overlay items for displaying a board's detected holds along
 * with their effective calibration (difficulty 1-5 or foot-only).
 * When `offsetUsedLabels` is true (e.g. while editing a traverse), labels on
 * holds used by the route are shifted to the top-right edge of the circle so
 * they don't collide with the centered traverse move number.
 */
export function computeCalibratedHoldOverlayItems(
  holds: readonly DetectedHold[],
  viewWidth: number,
  viewHeight: number,
  usedPoints?: readonly { x: number; y: number }[],
  offsetUsedLabels = false,
): CalibratedHoldOverlayItem[] {
  if (viewWidth <= 0 || viewHeight <= 0 || holds.length === 0) return [];
  const scaleRef = Math.min(viewWidth, viewHeight);
  const hasUsedPoints = Boolean(usedPoints && usedPoints.length > 0);
  const matchThreshold = 0.025;
  return holds.map((hold) => {
    const effDiff = getEffectiveHoldDifficulty(hold);
    const roundedDiff = Math.min(5, Math.max(1, Math.round(effDiff)));
    const isFoot = hold.role === 'foot';
    const stroke = isFoot
      ? POINT_STATE_COLORS.foot
      : (HOLD_DIFFICULTY_COLORS[roundedDiff] ?? HOLD_DIFFICULTY_COLORS[3]);
    const r = Number(
      Math.max(
        scaleRef * 0.008,
        Math.min(
          scaleRef * 0.11,
          (hold.w * viewWidth + hold.h * viewHeight) / 4,
        ),
      ).toFixed(2),
    );
    const strokeW = Number(
      Math.min(Math.max(2, scaleRef * 0.003), Math.max(1, r * 0.35)).toFixed(2),
    );
    const label = isFoot ? 'F' : String(roundedDiff);
    const fontSize = Number(
      Math.max(8, Math.min(r * 1.05, scaleRef * 0.022)).toFixed(1),
    );
    const isUsed =
      !hasUsedPoints ||
      usedPoints!.some(
        (pt) => Math.hypot(hold.x - pt.x, hold.y - pt.y) <= matchThreshold,
      );
    const cx = Math.round(hold.x * viewWidth);
    const cy = Math.round(hold.y * viewHeight);
    const shouldOffset = offsetUsedLabels && hasUsedPoints && isUsed;
    const labelFontSize = shouldOffset
      ? Number(Math.max(7, fontSize * 0.8).toFixed(1))
      : fontSize;
    const labelX = shouldOffset ? Math.round(cx + r * 0.78) : cx;
    const labelY = shouldOffset
      ? Number((cy - r * 0.78 + labelFontSize * 0.35).toFixed(1))
      : Number((cy + fontSize * 0.35).toFixed(1));
    return {
      id: hold.id,
      cx,
      cy,
      r,
      stroke,
      strokeW,
      dash: isFoot ? '6 4' : null,
      label,
      fontSize,
      labelX,
      labelY,
      labelFontSize,
      circleOpacity: isUsed ? 0.85 : 0.3,
      labelOpacity: isUsed ? 0.9 : 0.55,
    };
  });
}

/**
 * Finds the nearest detected hold to normalized coordinates `(x, y)`,
 * accounting for the image aspect ratio so horizontal and vertical distances
 * are measured uniformly.
 */
export function findNearestDetectedHold(
  x: number,
  y: number,
  holds: readonly DetectedHold[],
  aspectRatio = 1,
): DetectedHold | null {
  if (holds.length === 0) return null;
  const aspect = aspectRatio > 0 ? aspectRatio : 1;
  let best: DetectedHold | null = null;
  let bestDistSq = Infinity;
  for (const hold of holds) {
    const dx = (hold.x - x) * aspect;
    const dy = hold.y - y;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = hold;
    }
  }
  return best;
}
