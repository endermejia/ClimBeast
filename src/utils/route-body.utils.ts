import { DetectedHold, FootRule, TopoPoint, WallPanel } from '../models';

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
 * hand-holds-only may reuse earlier hand holds, marked feet may only use the
 * marked foot holds. A foot must sit below the hands it supports and not too
 * far sideways from the body's line, or the move barn-doors.
 */
export function planFootSequence(
  sequence: readonly DetectedHold[],
  allHolds: readonly DetectedHold[],
  markedFeet: readonly DetectedHold[],
  footRule: FootRule,
  startCount: number,
  aspectRatio = 1,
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
      footRule === 'marked_feet'
        ? [...markedFeet]
        : footRule === 'hand_holds_only'
          ? sequence.slice(0, i)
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

/** Inclination of the panel a point falls in, or the topo default. */
export function angleAtPoint(
  point: { x: number; y: number },
  panels: readonly WallPanel[] | undefined,
  defaultAngle: number | null | undefined,
): number | null {
  if (panels) {
    for (const panel of panels) {
      if (
        point.x >= panel.x &&
        point.x <= panel.x + panel.w &&
        point.y >= panel.y &&
        point.y <= panel.y + panel.h
      ) {
        return panel.angle_degrees;
      }
    }
  }
  return defaultAngle ?? null;
}

/**
 * Extra difficulty when a hold's informed type or pull direction fights the
 * move: a sidepull pulled from the wrong side, an undercling used high, a
 * sloper on a steep panel. Unknown type/orientation adds nothing.
 */
export function holdTypeMovePenalty(
  hold: DetectedHold,
  moveDxH: number,
  angleDegrees: number | null | undefined,
): number {
  let penalty = 0;
  const angle = angleDegrees ?? 0;
  switch (hold.hold_type) {
    case 'sloper':
      if (angle > 15) penalty += 0.22;
      break;
    case 'undercling':
      penalty += 0.12;
      break;
    case 'sidepull': {
      const orientation = hold.orientation_degrees;
      if (orientation !== null && orientation !== undefined) {
        // Pull direction pointing away from the incoming move is awkward.
        const pullSide = Math.sin((orientation * Math.PI) / 180);
        if (pullSide * moveDxH < -0.02) penalty += 0.25;
      }
      break;
    }
    case 'crimp':
      if (angle > 30) penalty += 0.15;
      break;
    default:
      break;
  }
  if (
    hold.orientation_degrees !== null &&
    hold.orientation_degrees !== undefined &&
    Math.abs(hold.orientation_degrees) > 130 &&
    hold.hold_type !== 'undercling'
  ) {
    penalty += 0.18;
  }
  return penalty;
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
): number {
  switch (footRule) {
    case 'marked_feet':
      return 0.28;
    case 'hand_holds_only':
      return 0.16;
    default:
      return 0;
  }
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
