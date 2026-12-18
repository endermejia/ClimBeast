import {
  footRuleDrawsFeet,
  INDOOR_ROUTE_COLORS,
  type FootRule,
  type FootType,
  type GeneratedRouteMetadata,
  type TopoPath,
  type TopoPoint,
} from '../models';

/** Foot rule + types resolved for a route, wherever they were stored. */
export interface ResolvedFootRule {
  rule: FootRule;
  footTypes: FootType[];
}

const FOOT_RULES: readonly FootRule[] = ['free', 'marked', 'type', 'campus'];

function asFootRule(value: unknown): FootRule | null {
  return FOOT_RULES.includes(value as FootRule) ? (value as FootRule) : null;
}

function asFootTypes(value: unknown): FootType[] {
  return Array.isArray(value)
    ? value.filter((t): t is string => typeof t === 'string')
    : [];
}

/**
 * Resolves the foot rule of a saved route. The path JSON wins (it is what
 * the editor last saved, manual or generated); generated_metadata is the
 * fallback for routes generated before the rule was stored in the path.
 * Returns null when the route carries no rule at all (legacy manual route):
 * its drawn foot points, if any, keep showing as marked feet.
 */
export function resolveFootRule(
  path: TopoPath | null | undefined,
  metadata?: GeneratedRouteMetadata | null,
): ResolvedFootRule | null {
  const fromPath = asFootRule(path?.foot_rule);
  if (fromPath) {
    return {
      rule: fromPath,
      footTypes:
        fromPath === 'type'
          ? asFootTypes(path?.foot_types).length > 0
            ? asFootTypes(path?.foot_types)
            : asFootTypes(metadata?.foot_types)
          : [],
    };
  }
  const fromMetadata = asFootRule(metadata?.foot_rule);
  if (fromMetadata) {
    return {
      rule: fromMetadata,
      footTypes:
        fromMetadata === 'type' ? asFootTypes(metadata?.foot_types) : [],
    };
  }
  return null;
}

/**
 * Points that may be drawn on the image for a route. Only marked feet draw
 * foot points; by type/colour, free and campus hide any foot points already
 * stored (routes saved before this semantics), without touching the data.
 */
export function visiblePathPoints(
  path: TopoPath | null | undefined,
  metadata?: GeneratedRouteMetadata | null,
): TopoPoint[] {
  const points = path?.points ?? [];
  const resolved = resolveFootRule(path, metadata);
  if (!resolved || footRuleDrawsFeet(resolved.rule)) return points;
  return points.filter((pt) => pt.state !== 'foot');
}

/** One chip of the foot-rule indication: label key plus optional colour dot. */
export interface FootRuleHintChip {
  labelKey: string;
  color?: string;
}

/**
 * Indication shown instead of drawn feet: which feet the climber must use.
 * Marked feet need no indication (they are drawn), so they return no chips.
 */
export function footRuleHintChips(
  resolved: ResolvedFootRule | null,
): FootRuleHintChip[] {
  if (!resolved || resolved.rule === 'marked') return [];
  if (resolved.rule === 'free') {
    return [{ labelKey: 'autoRoutes.footRule.free' }];
  }
  if (resolved.rule === 'campus') {
    return [{ labelKey: 'autoRoutes.footRule.campus' }];
  }
  const chips = resolved.footTypes.map((type) => {
    if (type === 'wooden' || type === 'small') {
      return { labelKey: `autoRoutes.footRule.${type}` };
    }
    const name = INDOOR_ROUTE_COLORS[type];
    return name
      ? { labelKey: `autoRoutes.footOnly.${name}`, color: type }
      : { labelKey: 'autoRoutes.footByType', color: type };
  });
  return chips.length > 0 ? chips : [{ labelKey: 'autoRoutes.footByType' }];
}
