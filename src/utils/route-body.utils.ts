import {
  DetectedHold,
  footColorsFromTypes,
  FootRule,
  FootType,
  TopoPoint,
} from '../models';

import { getEffectiveHoldDifficulty } from './yolo-holds.utils';

export type HandSide = 'left' | 'right';

export interface HandAssignment {
  /** One entry per hand hold in the sequence. */
  hands: HandSide[];
  /** Moves where the same hand must move twice in a row (a match first). */
  sameHandMoves: number;
  /** Cross-through moves that are possible but awkward. */
  crosses: number;
  /** True when no assignment avoids an impossible cross or double move. */
  feasible: boolean;
}

/**
 * Assigns left/right hands to a hand-hold sequence with a small DP over the
 * two hand positions. A move is impossible when the moving hand would have
 * to pass through the other hand's hold far beyond it, or when both hands
 * would end on the same hold without a match state. Start holds are taken
 * one per hand when there are two.
 */
export function assignHands(
  sequence: readonly DetectedHold[],
  startCount: number,
  aspectRatio = 1,
): HandAssignment {
  const aspect = aspectRatio > 0 ? aspectRatio : 1;
  if (sequence.length === 0) {
    return { hands: [], sameHandMoves: 0, crosses: 0, feasible: true };
  }
  interface State {
    left: number;
    right: number;
    cost: number;
    sameHand: number;
    crosses: number;
    hands: HandSide[];
    lastMoved: HandSide | null;
  }
  const xH = (idx: number): number => sequence[idx].x * aspect;
  let states: State[] = [];
  if (startCount >= 2 && sequence.length >= 2) {
    const [a, b] = xH(0) <= xH(1) ? [0, 1] : [1, 0];
    const hands: HandSide[] = new Array(sequence.length) as HandSide[];
    hands[a] = 'left';
    hands[b] = 'right';
    states = [
      {
        left: a,
        right: b,
        cost: 0,
        sameHand: 0,
        crosses: 0,
        hands,
        lastMoved: null,
      },
    ];
  } else {
    const hands: HandSide[] = new Array(sequence.length) as HandSide[];
    hands[0] = 'left';
    states = [
      {
        left: 0,
        right: -1,
        cost: 0,
        sameHand: 0,
        crosses: 0,
        hands,
        lastMoved: 'left',
      },
      {
        left: -1,
        right: 0,
        cost: 0,
        sameHand: 0,
        crosses: 0,
        hands: hands.map((h) => (h === 'left' ? 'right' : h)),
        lastMoved: 'right',
      },
    ];
  }

  const firstMove = Math.max(1, startCount);
  for (let i = firstMove; i < sequence.length; i++) {
    const next: State[] = [];
    for (const st of states) {
      for (const side of ['left', 'right'] as HandSide[]) {
        const otherIdx = side === 'left' ? st.right : st.left;
        const ownIdx = side === 'left' ? st.left : st.right;
        let cost = st.cost;
        let crosses = st.crosses;
        let sameHand = st.sameHand;
        if (st.lastMoved === side && ownIdx >= 0) {
          // Moving the same hand twice means matching first: possible on a
          // big hold, costly on a small one.
          sameHand++;
          cost +=
            getEffectiveHoldDifficulty(sequence[ownIdx]) >= 3.5 ? 2.4 : 1.1;
        }
        if (otherIdx >= 0) {
          const targetX = xH(i);
          const otherX = xH(otherIdx);
          const crossAmount =
            side === 'left' ? targetX - otherX : otherX - targetX;
          if (crossAmount > 0.16) continue; // impossible cross-through
          if (crossAmount > 0.03) {
            crosses++;
            cost += 0.55 + crossAmount * 2;
          }
          // Hands ending far apart vertically with the low hand stuck is a
          // barn-door risk unless the low hand is on a jug.
          const dy = sequence[otherIdx].y - sequence[i].y;
          if (
            dy > 0.34 &&
            getEffectiveHoldDifficulty(sequence[otherIdx]) > 2.5
          ) {
            cost += 0.8;
          }
        }
        const hands = [...st.hands];
        hands[i] = side;
        next.push({
          left: side === 'left' ? i : st.left,
          right: side === 'right' ? i : st.right,
          cost,
          sameHand,
          crosses,
          hands,
          lastMoved: side,
        });
      }
    }
    if (next.length === 0) {
      return {
        hands: states[0]?.hands ?? [],
        sameHandMoves: states[0]?.sameHand ?? 0,
        crosses: states[0]?.crosses ?? 0,
        feasible: false,
      };
    }
    next.sort((a, b) => a.cost - b.cost);
    states = next.slice(0, 6);
  }
  const best = states[0];
  return {
    hands: best.hands,
    sameHandMoves: best.sameHand,
    crosses: best.crosses,
    feasible: best.cost < 6,
  };
}

/** Small foothold: a foot-capable hold with a tiny footprint on the board. */
export function isSmallFootHold(hold: DetectedHold): boolean {
  return hold.role !== 'hand' && hold.w * hold.h <= 0.0012;
}

/**
 * Whether a hold may be a marked foot under the rule. Delimiting by type
 * checks the real, verifiable property: wooden means a foot-only hold and
 * small means a small foot hold. Colour types cannot be verified (identified
 * holds carry no colour), so marked feet qualify and are painted in the
 * chosen colours instead.
 */
export function footHoldFitsRule(
  hold: DetectedHold,
  footRule: FootRule,
  footTypes: readonly FootType[] = [],
): boolean {
  if (footRule !== 'type' || footTypes.length === 0) return true;
  return footTypes.some((type) => {
    if (type === 'wooden') return hold.role === 'foot';
    if (type === 'small') return isSmallFootHold(hold);
    return true;
  });
}

export interface FootStep {
  /** Index into the hand sequence this foot placement supports. */
  forMove: number;
  hold: DetectedHold;
  foot: 'left' | 'right';
}

export interface FootSequenceResult {
  steps: FootStep[];
  /** Moves with no viable foot support under the active foot rule. */
  unsupportedMoves: number;
  feasible: boolean;
}

/**
 * Works out a foot sequence under the foot rule: free feet may use any hold,
 * marked feet may only use the marked feet plus earlier hand holds, and
 * delimiting by type unions the selected types (wooden = foot-only holds,
 * small = small holds, colours = marked feet painted in those colours, as
 * identified holds carry no colour). A foot must sit below the hands it supports
 * and not too far sideways from the body's line, or the move barn-doors.
 */
export function planFootSequence(
  sequence: readonly DetectedHold[],
  allHolds: readonly DetectedHold[],
  markedFeet: readonly DetectedHold[],
  footRule: FootRule,
  startCount: number,
  aspectRatio = 1,
  footTypes: readonly FootType[] = [],
): FootSequenceResult {
  const aspect = aspectRatio > 0 ? aspectRatio : 1;
  const steps: FootStep[] = [];
  let unsupportedMoves = 0;
  let currentFoot: DetectedHold | null = markedFeet[0] ?? null;
  let footSide: 'left' | 'right' = 'left';

  for (let i = Math.max(1, startCount); i < sequence.length; i++) {
    const hand = sequence[i];
    const prevHand = sequence[i - 1];
    const bodyX = ((hand.x + prevHand.x) / 2) * aspect;
    const pool: DetectedHold[] =
      footRule === 'marked'
        ? [...markedFeet, ...sequence.slice(0, i)]
        : footRule === 'type'
          ? [
              ...new Map(
                [
                  ...(footTypes.includes('wooden')
                    ? allHolds.filter((h) => h.role === 'foot')
                    : []),
                  ...(footTypes.includes('small')
                    ? allHolds.filter((h) => isSmallFootHold(h))
                    : []),
                  ...(footColorsFromTypes(footTypes).length > 0 ||
                  footTypes.length === 0
                    ? [...markedFeet, ...sequence.slice(0, i)]
                    : []),
                ].map((h) => [h.id, h] as const),
              ).values(),
            ]
          : allHolds.filter((h) => h.id !== hand.id);
    const viable = pool
      .filter((h) => h.y >= hand.y + 0.04 && h.y <= hand.y + 0.62)
      .map((h) => ({
        hold: h,
        dx: Math.abs(h.x * aspect - bodyX),
        dy: h.y - hand.y,
      }))
      .filter((c) => c.dx <= 0.34)
      .sort(
        (a, b) =>
          a.dx +
          Math.abs(a.dy - 0.34) * 0.7 +
          getEffectiveHoldDifficulty(a.hold) * 0.02 -
          (b.dx +
            Math.abs(b.dy - 0.34) * 0.7 +
            getEffectiveHoldDifficulty(b.hold) * 0.02),
      );
    if (viable.length === 0) {
      unsupportedMoves++;
      continue;
    }
    const chosen = viable[0].hold;
    if (!currentFoot || chosen.id !== currentFoot.id) {
      footSide = footSide === 'left' ? 'right' : 'left';
      steps.push({ forMove: i, hold: chosen, foot: footSide });
      currentFoot = chosen;
    }
  }
  return {
    steps,
    unsupportedMoves,
    feasible: unsupportedMoves === 0,
  };
}

/**
 * Difficulty adjustment from wall inclination. Overhangs load the arms and
 * make feet worse; slabs unload the arms but punish poor footwork, so the
 * slab discount is smaller. Returns an additive delta on the 1..5 scale.
 */
export function wallAngleDifficultyDelta(
  angleDegrees: number | null | undefined,
): number {
  if (
    angleDegrees === null ||
    angleDegrees === undefined ||
    !Number.isFinite(angleDegrees)
  ) {
    return 0;
  }
  const angle = Math.max(-35, Math.min(60, angleDegrees));
  if (angle >= 0) return Math.min(0.85, angle * 0.018);
  return Math.max(-0.35, angle * 0.011);
}

export interface CheatBetaResult {
  /** 0..1, how much an unmarked easier beta undermines the grade. */
  risk: number;
  /** Holds that would shortcut or soften the route if used. */
  cheatHoldIds: string[];
}

/**
 * Looks for a cheat beta: unmarked holds near the line that are much easier
 * than the route holds around them, or that bridge two route holds and skip
 * the crux. Spray walls are dense, so only holds clearly easier than both
 * neighbours and close to the line count.
 */
export function detectCheatBeta(
  sequence: readonly DetectedHold[],
  allHolds: readonly DetectedHold[],
  aspectRatio = 1,
): CheatBetaResult {
  const aspect = aspectRatio > 0 ? aspectRatio : 1;
  const used = new Set(sequence.map((h) => h.id));
  const cheatHoldIds: string[] = [];
  let worstSoftening = 0;

  for (let i = 1; i < sequence.length; i++) {
    const from = sequence[i - 1];
    const to = sequence[i];
    const segmentDifficulty = Math.max(
      getEffectiveHoldDifficulty(from),
      getEffectiveHoldDifficulty(to),
    );
    for (const hold of allHolds) {
      if (used.has(hold.id) || hold.role === 'foot') continue;
      const diff = getEffectiveHoldDifficulty(hold);
      if (diff > segmentDifficulty - 1.1) continue;
      // Distance from the hold to the from-to segment, in height units.
      const ax = from.x * aspect;
      const ay = from.y;
      const bx = to.x * aspect;
      const by = to.y;
      const px = hold.x * aspect;
      const py = hold.y;
      const abx = bx - ax;
      const aby = by - ay;
      const len2 = abx * abx + aby * aby;
      const t =
        len2 > 0
          ? Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2))
          : 0;
      const distToLine = Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
      if (distToLine > 0.055) continue;
      if (t < 0.15 || t > 0.9) continue;
      const softening = segmentDifficulty - diff;
      if (softening > worstSoftening) worstSoftening = softening;
      if (!cheatHoldIds.includes(hold.id)) cheatHoldIds.push(hold.id);
    }
  }
  const risk = Math.max(0, Math.min(1, (worstSoftening - 1.0) / 2.2));
  return { risk, cheatHoldIds };
}

/** Foot-rule difficulty delta: stricter feet make the same line harder. */
export function footRuleDifficultyDelta(
  footRule: FootRule | undefined,
  footTypes: readonly FootType[] = [],
): number {
  if (footRule === 'marked') return 0.18;
  if (footRule !== 'type') return 0;
  const parts: number[] = [];
  if (footTypes.includes('small')) parts.push(0.38);
  if (footTypes.includes('wooden')) parts.push(0.3);
  if (footColorsFromTypes(footTypes).length > 0) parts.push(0.22);
  if (parts.length === 0) return 0.18;
  parts.sort((a, b) => b - a);
  // The strictest selected type dominates; extra types add a little.
  return Math.min(0.5, parts[0] + 0.04 * (parts.length - 1));
}

/** Applies hand/foot suggestions onto generated points, in place order. */
export function annotatePointsWithBody(
  points: TopoPoint[],
  hands: readonly HandSide[],
  footSteps: readonly FootStep[],
): TopoPoint[] {
  let handIdx = 0;
  const footSideByHold = new Map<string, 'left' | 'right'>();
  for (const step of footSteps) footSideByHold.set(step.hold.id, step.foot);
  return points.map((pt) => {
    if (pt.state === 'foot') {
      const foot = pt.hold_id ? footSideByHold.get(pt.hold_id) : undefined;
      return foot ? { ...pt, foot } : { ...pt };
    }
    const hand = hands[handIdx++];
    return hand ? { ...pt, hand } : { ...pt };
  });
}

export interface ApplyFootRuleResult {
  points: TopoPoint[];
  /** Foot points taken away by the free rule, to restore them if re-delimited. */
  removedFeet: TopoPoint[];
}

/**
 * Applies a foot rule to the route currently in the editor, without touching
 * the hand sequence. Free feet make every foot point disappear (they are
 * returned so the editor can restore them in the same session). Delimiting
 * keeps or restores the marked feet, filtered by the selected types when
 * delimiting by type, and paints them cycling the chosen colours. When no
 * marked feet are available, a foot sequence is planned from the identified
 * holds. Identified holds carry no colour, so colour types delimit which
 * marked feet are shown and saved, painted in those colours.
 */
export function applyFootRuleToPoints(
  points: readonly TopoPoint[],
  footRule: FootRule,
  holds: readonly DetectedHold[],
  options: {
    footTypes?: readonly FootType[] | null;
    aspectRatio?: number;
    rememberedFeet?: readonly TopoPoint[];
  } = {},
): ApplyFootRuleResult {
  const hands = points.filter((pt) => pt.state !== 'foot');
  const currentFeet = points.filter((pt) => pt.state === 'foot');
  if (footRule === 'free') {
    return {
      points: hands.map((pt) => ({ ...pt })),
      removedFeet: currentFeet.map((pt) => ({ ...pt })),
    };
  }

  const holdById = new Map(holds.map((h) => [h.id, h]));
  const footTypes = options.footTypes ?? [];
  const fitsRule = (pt: TopoPoint): boolean => {
    if (footRule !== 'type' || footTypes.length === 0) return true;
    const hold = pt.hold_id ? holdById.get(pt.hold_id) : undefined;
    if (!hold) {
      // Colour-only delimiting cannot be verified against a hold.
      return footTypes.every((type) => type.startsWith('#'));
    }
    return footHoldFitsRule(hold, footRule, footTypes);
  };
  let paintIndex = 0;
  const paint = (pt: TopoPoint): TopoPoint => {
    const next = { ...pt, state: 'foot' as const };
    const colors = footColorsFromTypes(footTypes);
    if (footRule === 'type' && colors.length > 0) {
      // Identified holds carry no colour, so marked feet are painted cycling
      // through the chosen colours to show the allowed set on the route.
      next.color = colors[paintIndex++ % colors.length];
    } else {
      delete next.color;
    }
    return next;
  };

  let feet = (
    currentFeet.length > 0 ? currentFeet : (options.rememberedFeet ?? [])
  ).filter(fitsRule);

  if (feet.length === 0 && holds.length > 0) {
    const sequence = hands
      .map((pt) => (pt.hold_id ? holdById.get(pt.hold_id) : undefined))
      .filter((h): h is DetectedHold => !!h);
    if (sequence.length >= 2) {
      const startCount = Math.max(
        1,
        hands.filter((pt) => pt.state === 'start').length,
      );
      const plan = planFootSequence(
        sequence,
        holds,
        [],
        footRule,
        startCount,
        options.aspectRatio ?? 1,
        footTypes,
      );
      const seen = new Set<string>();
      feet = plan.steps
        .filter((step) => {
          if (seen.has(step.hold.id)) return false;
          seen.add(step.hold.id);
          return true;
        })
        .map((step) => ({
          x: step.hold.x,
          y: step.hold.y,
          hold_id: step.hold.id,
          state: 'foot' as const,
          foot: step.foot,
        }));
    }
  }

  return {
    points: [...hands.map((pt) => ({ ...pt })), ...feet.map(paint)],
    removedFeet: [],
  };
}
