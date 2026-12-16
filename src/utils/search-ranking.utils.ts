import { SearchItem } from '../models';

export const SEARCH_GROUP_PAGE_SIZE = 5;

const GROUP_TIEBREAKER_PRIORITY: Record<string, number> = {
  'indoor.title': 7,
  areas: 6,
  crags: 5,
  topos: 4,
  routes: 3,
  users: 2,
  equippers: 1,
  'search.shop.title': 0,
};

export function normalizeSearchText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function lengthClosenessBonus(queryLen: number, titleLen: number): number {
  if (titleLen <= 0) return 0;
  return Math.round((Math.min(queryLen, titleLen) / titleLen) * 40);
}

/**
 * Scores how closely a candidate search item matches the user's query.
 * Higher score = closer match.
 */
export function scoreSearchMatch(
  query: string,
  title: string,
  subtitle?: string,
): number {
  const normQuery = normalizeSearchText(query);
  const normTitle = normalizeSearchText(title);
  const normSubtitle = normalizeSearchText(subtitle);

  if (!normQuery || !normTitle) return 0;

  if (normTitle === normQuery) {
    return 1000;
  }

  const closeness = lengthClosenessBonus(normQuery.length, normTitle.length);

  if (normTitle.startsWith(normQuery)) {
    return 850 + closeness;
  }

  const wordBoundaryRegex = new RegExp(
    `(?:^|\\s)${escapeRegExp(normQuery)}(?:\\s|$)`,
  );
  if (wordBoundaryRegex.test(normTitle)) {
    return 750 + closeness;
  }

  if (normTitle.includes(normQuery)) {
    return 650 + closeness;
  }

  const tokens = normQuery.split(' ').filter((t) => t.length > 0);
  if (tokens.length > 1) {
    const titleWords = normTitle.split(' ');
    const matchedTitleTokens = tokens.filter((tok) => normTitle.includes(tok));

    if (matchedTitleTokens.length === tokens.length) {
      // Check whether tokens appear in order
      let cursor = 0;
      let inOrder = true;
      for (const tok of tokens) {
        const idx = normTitle.indexOf(tok, cursor);
        if (idx === -1) {
          inOrder = false;
          break;
        }
        cursor = idx + tok.length;
      }
      return (inOrder ? 580 : 520) + closeness;
    }

    const combined = normSubtitle ? `${normTitle} ${normSubtitle}` : normTitle;
    const matchedCombined = tokens.filter((tok) => combined.includes(tok));
    if (matchedCombined.length === tokens.length) {
      const titleRatio = matchedTitleTokens.length / tokens.length;
      return 420 + Math.round(titleRatio * 60);
    }

    if (matchedTitleTokens.length > 0) {
      const wholeWordHits = tokens.filter((tok) =>
        titleWords.includes(tok),
      ).length;
      const ratio = matchedTitleTokens.length / tokens.length;
      return (
        Math.round(180 * ratio) + wholeWordHits * 25 + Math.round(closeness / 2)
      );
    }
  } else if (tokens.length === 1) {
    const tok = tokens[0];
    if (normSubtitle.includes(tok)) {
      return 120;
    }
  }

  if (normSubtitle) {
    const matchedSub = tokens.filter((tok) => normSubtitle.includes(tok));
    if (matchedSub.length > 0) {
      return Math.round(90 * (matchedSub.length / tokens.length));
    }
  }

  return 40;
}

/**
 * Quantizes a match score into semantic relevance tiers so routes with
 * equivalent match quality break ties by ascent count first.
 */
export function getSearchMatchTier(score: number): number {
  if (score >= 1000) return 1000;
  if (score >= 850) return 850;
  if (score >= 750) return 750;
  if (score >= 650) return 650;
  if (score >= 520) return 520;
  if (score >= 420) return 420;
  if (score >= 180) return 180;
  if (score >= 90) return 90;
  return 40;
}

export function isFallbackSearchAction(item: SearchItem): boolean {
  return Boolean(
    item.type?.startsWith('create-') || item.type?.startsWith('import-'),
  );
}

/**
 * Scores and sorts items within a single search group.
 * - Non-route groups: sorted by relevance score DESC, then title ASC.
 * - Routes group: sorted by match tier DESC, then ascentCount DESC,
 *   then fine score DESC, then title ASC.
 */
export function rankSearchItems(
  items: readonly SearchItem[],
  query: string,
  options?: { isRoute?: boolean },
): SearchItem[] {
  const isRoute = Boolean(options?.isRoute);
  const scored = items.map((item) => {
    if (isFallbackSearchAction(item)) {
      return { ...item, score: 0 };
    }
    const score =
      item.score !== undefined
        ? item.score
        : scoreSearchMatch(query, item.title, item.subtitle);
    return { ...item, score };
  });

  return scored.sort((a, b) => {
    const aFallback = isFallbackSearchAction(a);
    const bFallback = isFallbackSearchAction(b);
    if (aFallback !== bFallback) return aFallback ? 1 : -1;

    const scoreA = a.score ?? 0;
    const scoreB = b.score ?? 0;

    if (isRoute) {
      const tierDiff = getSearchMatchTier(scoreB) - getSearchMatchTier(scoreA);
      if (tierDiff !== 0) return tierDiff;
      const ascentsDiff = (b.ascentCount ?? 0) - (a.ascentCount ?? 0);
      if (ascentsDiff !== 0) return ascentsDiff;
    }

    if (scoreB !== scoreA) return scoreB - scoreA;
    return (a.title || '').localeCompare(b.title || '');
  });
}

export interface RankedSearchGroup {
  key: string;
  items: readonly SearchItem[];
  topScore: number;
}

/**
 * Orders search groups by their highest-scoring real match so the group with
 * the closest match (e.g. an exact indoor center match) always appears first.
 */
export function sortSearchGroups(
  groups: readonly { key: string; items: readonly SearchItem[] }[],
  query: string,
): RankedSearchGroup[] {
  return groups
    .map((group) => {
      const isRoute = group.key === 'routes';
      const rankedItems = rankSearchItems(group.items, query, { isRoute });
      const topScore = rankedItems.reduce((max, item) => {
        if (isFallbackSearchAction(item)) return max;
        return Math.max(max, item.score ?? 0);
      }, 0);
      return {
        key: group.key,
        items: rankedItems,
        topScore,
      };
    })
    .sort((a, b) => {
      if (b.topScore !== a.topScore) return b.topScore - a.topScore;
      const prioA = GROUP_TIEBREAKER_PRIORITY[a.key] ?? 0;
      const prioB = GROUP_TIEBREAKER_PRIORITY[b.key] ?? 0;
      return prioB - prioA;
    });
}
