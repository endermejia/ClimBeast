/**
 * Claves de localStorage/sessionStorage de la aplicación.
 *
 * Todas las claves de persistencia viven aquí: ningún componente o servicio
 * debe declarar claves hardcodeadas. `CACHE_KEYS` (cache-keys.ts) cubre las
 * claves de la capa de caché; `STORAGE_KEYS`, el resto de preferencias y
 * estado persistido.
 */
export const STORAGE_KEYS = {
  // App
  cookieConsent: 'lw_cookie_consent_v1',
  /** @deprecated Clave heredada sin granularidad AEPD; se limpia al guardar `cookieConsent`. */
  gdprAccepted: 'lw_gdpr_accepted',
  updateApplied: 'lw_update_applied',
  chunkReloadTs: 'lw_chunk_reload_ts',
  unrecoverableReloadTs: 'lw_unrecoverable_reload_ts',
  userLocation: 'lw_user_location',
  exploreLastTab: 'lw_explore_last_tab',
  installPromptDismissed: 'lw_install_prompt_dismissed',

  // Preferencias de UI
  theme: 'app_theme',
  homeFeedFilter: 'home_feed_filter',

  // Notificaciones push
  pushPromptAsked: 'lw_push_prompt_asked',

  // Carrito / tienda
  cart: 'climbeast_cart',
  checkoutShippingInfo: 'checkout_shipping_info',

  // Indoor
  showLegacyTopos: 'show_legacy_topos',
  showLegacyRoutes: 'show_legacy_routes',

  // Mapa
  mapBounds: 'map_bounds_v1',

  // Zonas visitadas
  visitedAreas: 'visited_areas',
  visitedCrags: 'visited_crags',
  visitedIndoorCenters: 'visited_indoor_centers',

  // Errores
  errorLogs: 'app_error_logs_v3',

  // Filtros (FilterStateService)
  areaListGradeRange: 'area_list_grade_range_v1',
  areaListCategories: 'area_list_categories_v1',
  areaListShade: 'area_list_shade_v1',
  areaListShowIndoor: 'area_list_show_indoor_v1',
  areaListShowOutdoor: 'area_list_show_outdoor_v1',
  areaListToposOnly: 'area_list_topos_only_v1',
  areaListShowClimbed: 'area_list_show_climbed_v1',
  feedGradeRange: 'feed_grade_range_v1',
  feedCategories: 'feed_categories_v1',
  feedAscentTypes: 'feed_ascent_types_v1',
  feedShowIndoor: 'feed_show_indoor_v1',
  feedShowIndoorLegacy: 'feed_show_indoor_ascents_v1',
  feedShowOutdoor: 'feed_show_outdoor_v1',
  feedShowIndoorAscents: 'feed_show_indoor_ascents_v2',
  followNewsGuest: 'guest_follow_news_v1',
  profileAscentsGradeRange: 'profile_ascents_grade_range_v1',
  profileAscentsCategories: 'profile_ascents_categories_v1',
  profileAscentsTypes: 'profile_ascents_types_v1',
  profileAscentsShowIndoor: 'profile_ascents_show_indoor_v1',
  profileAscentsShowOutdoor: 'profile_ascents_show_outdoor_v1',
  projectsClimbingKind: 'projects_climbing_kind_v1',
  indoorListGradeRange: 'indoor_list_grade_range_v1',
  indoorListToposOnly: 'indoor_list_topos_only_v1',
  indoorRoutesGradeRange: 'indoor_routes_grade_range_v1',
  indoorRoutesCategories: 'indoor_routes_categories_v1',
  indoorRoutesToposOnly: 'indoor_routes_topos_only_v1',
  indoorRoutesShowClimbed: 'indoor_routes_show_climbed_v1',
  indoorTopoGradeRange: 'indoor_topo_grade_range_v1',
  indoorTopoMovesRange: 'indoor_topo_moves_range_v1',
  indoorTopoShowClimbed: 'indoor_topo_show_climbed_v1',
  outdoorTopoGradeRange: 'outdoor_topo_grade_range_v1',
  outdoorTopoHeightRange: 'outdoor_topo_height_range_v1',
  outdoorTopoShowClimbed: 'outdoor_topo_show_climbed_v1',
} as const;
