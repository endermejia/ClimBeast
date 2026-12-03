import {
  AmountByEveryGrade,
  CragDetail,
  CragWithJoins,
  TopoListItem,
  VERTICAL_LIFE_GRADES,
} from '../models';

export function mapCragToDetail(rawData: CragWithJoins): CragDetail {
  const parkings =
    rawData.crag_parkings?.map((cp) => cp.parking).filter(Boolean) ?? [];

  const rawToposMap = new Map<
    number,
    NonNullable<CragWithJoins['topos']>[number]
  >();
  for (const tc of rawData.topo_crags ?? []) {
    if (tc.topo) {
      rawToposMap.set(tc.topo.id, tc.topo);
    }
  }
  for (const t of rawData.topos ?? []) {
    if (t && !rawToposMap.has(t.id)) {
      rawToposMap.set(t.id, t);
    }
  }
  const rawTopos = Array.from(rawToposMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const topos: TopoListItem[] = rawTopos.map((t) => {
    const grades: AmountByEveryGrade = {};
    t.topo_routes.forEach((tr) => {
      const g = tr.route?.grade;
      if (g !== undefined && g !== null) {
        grades[g as VERTICAL_LIFE_GRADES] =
          (grades[g as VERTICAL_LIFE_GRADES] ?? 0) + 1;
      }
    });

    return {
      id: t.id,
      name: t.name,
      slug: t.slug,
      photo: t.photo,
      grades,
      shade_afternoon: t.shade_afternoon,
      shade_change_hour: t.shade_change_hour,
      shade_morning: t.shade_morning,
      route_ids: Array.from(new Set(t.topo_routes.map((tr) => tr.route_id))),
    };
  });

  const routes_count = new Set(
    rawTopos.flatMap((t) => t.topo_routes.map((tr) => tr.route_id)),
  ).size;
  const topos_count = topos.length;
  const shade_morning = topos.some((t) => t.shade_morning);
  const shade_afternoon = topos.some((t) => t.shade_afternoon);
  const shade_all_day = topos.some((t) => t.shade_morning && t.shade_afternoon);
  const sun_all_day = topos.some((t) => !t.shade_morning && !t.shade_afternoon);

  return {
    routes_count,
    id: rawData.id,
    name: rawData.name,
    slug: rawData.slug,
    area_id: rawData.area_id,
    description_en: rawData.description_en ?? undefined,
    description_es: rawData.description_es ?? undefined,
    warning_en: rawData.warning_en ?? undefined,
    warning_es: rawData.warning_es ?? undefined,
    latitude: rawData.latitude ?? 0,
    longitude: rawData.longitude ?? 0,
    approach: rawData.approach ?? undefined,

    area_name: rawData.area?.name ?? '',
    area_slug: rawData.area?.slug ?? '',
    area_warning_en: rawData.area?.warning_en ?? undefined,
    area_warning_es: rawData.area?.warning_es ?? undefined,
    grades: {},
    liked: (rawData.liked?.length ?? 0) > 0,
    purchased: (rawData.area?.purchased?.length ?? 0) > 0,
    price: rawData.area?.price ?? 0,
    is_public: rawData.area?.is_public ?? true,
    parkings,
    topos,
    eight_anu_crag_slugs: rawData.area?.eight_anu_crag_slugs,
    eight_anu_sector_slugs: rawData.eight_anu_sector_slugs,

    user_creator_id: rawData.user_creator_id ?? '',
    created_at: rawData.created_at,

    climbing_kind: [],
    topos_count,
    shade_morning,
    shade_afternoon,
    shade_all_day,
    sun_all_day,
  };
}
