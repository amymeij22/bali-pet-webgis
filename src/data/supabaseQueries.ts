import { supabase } from '@/lib/supabaseClient';

// Types aligned with schema v2
export interface ThermalCategoryRow {
  id: string;
  category_key: string;
  category_name: string;
  created_at?: string;
}

export interface ForecastBatch {
  id: string;
  produced_at: string;
  is_latest: boolean;
  forecast_start: string;
  forecast_end: string;
  updated_at?: string;
  created_at?: string;
}

export interface Village {
  id: string;
  village_name: string;
  kdepum_code: string;
  created_at?: string;
  updated_at?: string;
}

export interface Destination {
  id: string;
  village_id: string;
  destination_name: string;
  image_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  sea_level_height?: number | null;
  created_at?: string;
  updated_at?: string;
}

// Combined interface for villages with their destinations
export interface VillageWithDestinations extends Village {
  regency?: string | null;
  district?: string | null;
  destinations: Destination[];
}

export interface WeatherForecast {
  id: string;
  destination_id: string;
  batch_id: string;
  forecast_time: string;
  temperature: number; // Celsius
  humidity: number; // 0-100
  wind_speed: number; // km/h
  wind_direction: string;
  weather_condition: string;
  visibility: string;
  pet_value: number;
  temperate_thermal_category: string | null; // UUID reference
  sub_tropic_thermal_category: string | null; // UUID reference
  cloud_cover?: number | null;
  tmrt?: number | null;
  vapor_pressure?: number | null;
  wind_speed_1_1m?: number | null;
  created_at?: string;
}

// Get latest batch
export async function getLatestBatch(): Promise<ForecastBatch | null> {
  const { data, error } = await supabase
    .from('forecast_batches')
    .select('id, produced_at, is_latest, forecast_start, forecast_end, updated_at')
    .eq('is_latest', true)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

// Get distinct ordered forecast times for a batch
export async function getForecastTimes(batchId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('weather_forecasts')
    .select('forecast_time')
    .eq('batch_id', batchId)
    .order('forecast_time', { ascending: true });
  if (error) throw error;
  const times = Array.from(new Set((data ?? []).map((d) => d.forecast_time))) as string[];
  return times;
}

// Get villages list (desa/kdepum only)
export async function getVillages(): Promise<Village[]> {
  const { data, error } = await supabase
    .from('villages')
    .select('id, village_name, kdepum_code, created_at, updated_at')
    .order('village_name', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

// Get all destinations
export async function getDestinations(): Promise<Destination[]> {
  const { data, error } = await supabase
    .from('destinations')
    .select('id, village_id, destination_name, created_at, updated_at')
    .order('destination_name', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

// Get villages with their destinations (for map and popup)
export async function getVillagesWithDestinations(): Promise<VillageWithDestinations[]> {
  // NOTE: View `villages_with_destinations` saat ini error 400 di environment user,
  // jadi jangan dipakai dulu agar WebGIS tetap berfungsi.
  const { data, error } = await supabase
    .from('villages')
    .select(
      `
      id,
      village_name,
      kdepum_code,
      created_at,
      updated_at,
      destinations (
        id,
        village_id,
        destination_name,
        latitude,
        longitude,
        sea_level_height,
        created_at,
        updated_at
      )
    `
    )
    .order('village_name', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((v: any) => ({
    id: v.id,
    village_name: v.village_name,
    kdepum_code: v.kdepum_code,
    regency: null,
    district: null,
    destinations: (v.destinations || []).map((d: any) => ({
      id: d.id,
      village_id: d.village_id,
      destination_name: d.destination_name,
      latitude: d.latitude ?? null,
      longitude: d.longitude ?? null,
      sea_level_height: d.sea_level_height ?? null,
      created_at: d.created_at,
      updated_at: d.updated_at,
    })),
  }));
}

// Get all destinations with village info (for sidebar - flat list)
export async function getDestinationsWithVillage(): Promise<
  Array<
    Destination & {
      village_name: string;
      kdepum_code: string;
      district?: string | null;
      regency?: string | null;
    }
  >
> {
  const { data, error } = await supabase
    .from('destinations')
    .select(`
      id,
      village_id,
      destination_name,
      image_url,
      latitude,
      longitude,
      sea_level_height,
      created_at,
      updated_at,
      villages (
        village_name,
        kdepum_code,
        regencies ( name ),
        districts ( name )
      )
    `)
    .order('destination_name', { ascending: true });
  
  if (error) throw error;
  
  // Transform the data
  return (data ?? []).map((d: any) => ({
    id: d.id,
    village_id: d.village_id,
    destination_name: d.destination_name,
    image_url: d.image_url ?? null,
    latitude: d.latitude ?? null,
    longitude: d.longitude ?? null,
    sea_level_height: d.sea_level_height ?? null,
    created_at: d.created_at,
    updated_at: d.updated_at,
    village_name: d.villages?.village_name || '',
    kdepum_code: d.villages?.kdepum_code || '',
    regency: d.villages?.regencies?.name ?? null,
    district: d.villages?.districts?.name ?? null,
  }));
}

// Get all forecasts for a batch once (paginated to prevent silent >1000 row PostgREST truncation)
const FORECAST_SELECT_COLUMNS =
  'id, destination_id, batch_id, forecast_time, temperature, humidity, wind_speed, wind_direction, weather_condition, visibility, pet_value';
const FORECAST_PAGE_SIZE = 1000;

export async function getAllForecastsForBatch(batchId: string): Promise<WeatherForecast[]> {
  const allRows: WeatherForecast[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('weather_forecasts')
      .select(FORECAST_SELECT_COLUMNS)
      .eq('batch_id', batchId)
      .order('forecast_time', { ascending: true })
      .order('destination_id', { ascending: true })
      .range(from, from + FORECAST_PAGE_SIZE - 1);

    if (error) throw error;
    const chunk = (data ?? []) as unknown as WeatherForecast[];
    allRows.push(...chunk);

    if (chunk.length < FORECAST_PAGE_SIZE) {
      break;
    }
    from += FORECAST_PAGE_SIZE;
  }

  return allRows;
}

// Get thermal categories for UI display
export async function getThermalCategories(): Promise<ThermalCategoryRow[]> {
  const { data, error } = await supabase
    .from('thermal_categories')
    .select('id, category_key, category_name')
    .order('category_key', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

// Deprecated: getChoroplethByTime, getPopupDetail
// Instead: Use getAllForecastsForBatch() on app mount, cache by time/village, read from cache

// Push Notification Subscriptions
export interface PushSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  is_active: boolean;
  last_notified_batch_id: string | null;
  last_notified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionResult {
  id: string;
  endpoint: string;
  is_active: boolean;
}

// Save push subscription via SECURITY DEFINER RPC (prevents open SELECT/UPDATE RLS exposure)
export async function savePushSubscription(
  endpoint: string,
  p256dh: string,
  auth: string
): Promise<PushSubscriptionResult | null> {
  const { data, error } = await supabase.rpc('upsert_push_subscription', {
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
    p_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
  });

  if (error) {
    console.error('[Push] Failed to save subscription:', error);
    return null;
  }

  return (data as PushSubscriptionResult) ?? null;
}

// Remove push subscription via SECURITY DEFINER RPC
export async function removePushSubscription(endpoint: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('deactivate_push_subscription', {
    p_endpoint: endpoint,
  });

  if (error) {
    console.error('[Push] Failed to remove subscription:', error);
    return false;
  }

  return data === false ? false : true;
}