export type UserRole = 'ngo' | 'village_rep' | 'government';

export type ShipmentStatus = 'reserved' | 'dispatched' | 'verified' | 'cancelled';

export type TransferStatus = 'proposed' | 'approved' | 'confirmed' | 'cancelled';

export type PriorityBand = 'critical' | 'high' | 'moderate' | 'incoming' | 'sufficient';

export type ResourceId = 'food' | 'water' | 'medical' | 'shelter';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  ngo_id: string | null;
  village_id: string | null;
  verified: boolean;
}

export interface Ngo {
  id: string;
  name: string;
  contact: string | null;
  latitude: number;
  longitude: number;
  created_at?: string;
}

export interface Village {
  id: string;
  name: string;
  population: number;
  affected_population: number;
  severity: number;
  vulnerability: number;
  accessible: boolean;
  latitude: number;
  longitude: number;
  last_delivery_at: string | null;
  updated_at: string;
}

export interface Resource {
  id: ResourceId | string;
  name: string;
  unit: string;
}

export interface InventoryRow {
  id: number;
  ngo_id: string;
  resource_id: string;
  available_qty: number;
  updated_at: string;
}

export interface Shipment {
  id: number;
  ngo_id: string;
  village_id: string;
  resource_id: string;
  quantity: number;
  status: ShipmentStatus;
  eta: string | null;
  created_by: string | null;
  created_at: string;
  dispatched_at: string | null;
  verified_at: string | null;
  verified_by: string | null;
  cancelled_at: string | null;
}

export interface Transfer {
  id: number;
  source_village_id: string;
  destination_village_id: string;
  resource_id: string;
  quantity: number;
  status: TransferStatus;
  reason: string | null;
  created_by: string | null;
  approved_by: string | null;
  confirmed_by: string | null;
  created_at: string;
  approved_at: string | null;
  confirmed_at: string | null;
}

export interface AuditLog {
  id: number;
  user_id: string | null;
  action: string;
  reference_type: string | null;
  reference_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface VillageResourceStatus {
  village_id: string;
  village_name: string;
  resource_id: string;
  unit: string;
  required_qty: number;
  available_qty: number;
  incoming_qty: number;
  shortage_qty: number;
  surplus_qty: number;
  uncommitted_qty: number;
  fulfilled_qty: number;
  updated_at: string;
}

export interface VillagePriority {
  village_id: string;
  village_name: string;
  resource_id: string;
  shortage_qty: number;
  uncommitted_qty: number;
  score: number;
  band: PriorityBand;
}

export interface AlternativeVillage {
  village_id: string;
  village_name: string;
  uncommitted_qty: number;
  score: number;
  band: PriorityBand;
}

export interface AllocationRecommendation {
  ngo_id: string;
  ngo_name: string;
  village_id: string;
  village_name: string;
  resource_id: string;
  qty: number;
  before_coverage_pct: number;
  after_coverage_pct: number;
  distance_km: number;
  priority_score: number;
  band: PriorityBand;
  reason: string;
}

export interface RedistributionRecommendation {
  source_village_id: string;
  source_village_name: string;
  destination_village_id: string;
  destination_village_name: string;
  resource_id: string;
  qty: number;
  before_coverage_pct: number;
  after_coverage_pct: number;
  distance_km: number;
  priority_score: number;
  band: PriorityBand;
  reason: string;
}

export interface ApiErrorDetail {
  reason?: string;
  uncommitted?: number;
  available?: number;
  surplus?: number;
  population?: number;
  status?: string;
  alternatives?: AlternativeVillage[];
}

export interface RequirementUpdatePayload {
  resource_id: string;
  required_qty: number;
  available_qty: number;
  affected_population?: number;
  severity?: number;
  vulnerability?: number;
  accessible?: boolean;
}

export interface ShipmentCreatePayload {
  village_id: string;
  resource_id: string;
  quantity: number;
  eta?: string | null;
  ngo_id?: string;
}

export interface TransferCreatePayload {
  source_village_id: string;
  destination_village_id: string;
  resource_id: string;
  quantity: number;
  reason?: string;
}

export interface OptimizeMetadata {
  min_coverage_pct: number;
  solver_status?: string;
  unmet_demand?: number;
  distance_source?: 'openrouteservice' | 'haversine_straight_line' | string;
  route_safety_notice?: string;
}

export interface WeatherReport {
  available: boolean;
  source: string;
  latitude: number;
  longitude: number;
  fetched_at: string;
  event_time: string | null;
  freshness_seconds: number | null;
  stale: boolean;
  cached: boolean;
  temperature_c?: number | null;
  humidity_pct?: number | null;
  precipitation_mm?: number | null;
  rain_mm?: number | null;
  wind_speed_kmh?: number | null;
  weather_code?: number | null;
  next_6h_precip_probability_pct?: number | null;
  flood_risk_advisory: string;
  error: string | null;
}

export interface DisasterEvent {
  id: string;
  source: string;
  category: string;
  title: string;
  magnitude: number | null;
  latitude: number;
  longitude: number;
  distance_km: number;
  event_time: string | null;
  url: string | null;
}

export interface DisastersFeed {
  available: boolean;
  sources: string[];
  fetched_at: string;
  freshness_seconds: number | null;
  stale: boolean;
  cached: boolean;
  radius_km: number;
  count: number;
  events: DisasterEvent[];
  disclaimer: string;
  error: string | null;
}

export interface RouteResult {
  source: 'openrouteservice' | 'haversine_straight_line' | string;
  is_verified_road_route: boolean;
  profile: string;
  distance_km: number;
  duration_minutes: number | null;
  geometry: [number, number][];
  fetched_at: string;
  freshness_seconds: number;
  cached: boolean;
  safety_warning: string;
}

export interface MlModelInfo {
  model_loaded: boolean;
  model_version?: string;
  trained_at?: string;
  training_rows?: number;
  districts_count?: number;
  cv_strategy?: string;
  metrics?: {
    affected_ratio_log_mae?: number;
    affected_ratio_log_r2?: number;
    food_demand_log_mae?: number;
    road_cutoff_roc_auc?: number;
  };
  datasets?: { name: string; url: string; license: string }[];
  limitations?: string;
}

export interface VillageMlPrediction {
  village_id: string;
  village_name: string;
  population: number;
  vulnerability: number;
  predicted_affected_population: number;
  predicted_severity: number;
  road_cutoff_probability: number;
  predicted_accessible: boolean;
  predicted_demand: {
    food: number;
    water: number;
    shelter: number;
    medical: number;
    [key: string]: number;
  };
  rain_1d_mm: number;
  rain_3d_mm: number;
  rain_7d_mm: number;
  weather_source: string;
  label: string;
  generated_at: string;
}

export interface MlPredictResponse {
  ok: boolean;
  model_info: MlModelInfo;
  predictions: VillageMlPrediction[];
}
