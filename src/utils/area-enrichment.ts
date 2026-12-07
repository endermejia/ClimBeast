import { AreaCragSummary, AreaTopoSummary } from '../models';

export interface AreaCardSummaryRow {
  area_id: number;
  area_slug?: string;
  crags: unknown;
  topos: unknown;
}

function isAreaCragSummary(value: unknown): value is AreaCragSummary {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as AreaCragSummary).id === 'number' &&
    typeof (value as AreaCragSummary).name === 'string' &&
    typeof (value as AreaCragSummary).slug === 'string'
  );
}

function isAreaTopoSummary(value: unknown): value is AreaTopoSummary {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as AreaTopoSummary).id === 'number' &&
    typeof (value as AreaTopoSummary).name === 'string' &&
    typeof (value as AreaTopoSummary).slug === 'string' &&
    typeof (value as AreaTopoSummary).crag_slug === 'string'
  );
}

/**
 * Adjunta los sectores (ordenados por encadenes descendente y nombre)
 * y croquis (priorizando los de los sectores con más encadenes y luego por nombre)
 * devueltos por `get_area_cards_summary` a cada área por `id`.
 */
export function enrichAreasWithCragsAndTopos<
  T extends {
    id: number;
    crags?: AreaCragSummary[];
    topos?: AreaTopoSummary[];
  },
>(areas: T[], summaryRows: AreaCardSummaryRow[] | null | undefined): T[] {
  if (!summaryRows?.length) {
    return areas;
  }

  const byAreaId = new Map<
    number,
    { crags: AreaCragSummary[]; topos: AreaTopoSummary[] }
  >();

  for (const row of summaryRows) {
    const crags = (Array.isArray(row.crags) ? row.crags : [])
      .filter(isAreaCragSummary)
      .sort(
        (a, b) =>
          (b.ascents_count ?? 0) - (a.ascents_count ?? 0) ||
          a.name.localeCompare(b.name),
      );

    const cragRankBySlug = new Map<string, number>(
      crags.map((crag, index) => [crag.slug, index]),
    );

    const topos = (Array.isArray(row.topos) ? row.topos : [])
      .filter(isAreaTopoSummary)
      .sort((a, b) => {
        const rankA =
          cragRankBySlug.get(a.crag_slug) ?? Number.MAX_SAFE_INTEGER;
        const rankB =
          cragRankBySlug.get(b.crag_slug) ?? Number.MAX_SAFE_INTEGER;
        return rankA - rankB || a.name.localeCompare(b.name);
      });

    byAreaId.set(row.area_id, { crags, topos });
  }

  return areas.map((area) => {
    const summary = byAreaId.get(area.id);
    return {
      ...area,
      crags: summary?.crags ?? area.crags ?? [],
      topos: summary?.topos ?? area.topos ?? [],
    };
  });
}
