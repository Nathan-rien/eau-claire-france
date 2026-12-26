/** Lecture seule des données SISPEA (prix de l'eau du robinet). Aucune écriture depuis le navigateur. */
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { TAP_WATER_YEAR, type Competence } from '@/lib/tapWaterPrice';

export type TapWaterCommune = Database['public']['Tables']['tap_water_communes']['Row'];
export type TapWaterLink = Database['public']['Tables']['tap_water_commune_services']['Row'];
export type TapWaterService = Database['public']['Tables']['tap_water_services']['Row'];
export type TapWaterAggregate = Database['public']['Tables']['tap_water_aggregates']['Row'];
export type TapWaterNearby = Database['public']['Functions']['tap_water_nearby_communes']['Returns'][number];

export interface CommuneServiceLine {
  link: TapWaterLink;
  service: TapWaterService | null;
}

const serviceKey = (competence: string, serviceId: number) => `${competence}|${serviceId}`;

export async function searchCommunes(query: string): Promise<TapWaterCommune[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const { data, error } = await supabase.rpc('tap_water_search_communes', { p_query: q, p_year: TAP_WATER_YEAR, p_limit: 8 });
  if (error) throw error;
  return (data ?? []) as TapWaterCommune[];
}

export async function getCommune(insee: string): Promise<TapWaterCommune | null> {
  const { data, error } = await supabase
    .from('tap_water_communes').select('*').eq('year', TAP_WATER_YEAR).eq('insee_code', insee).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getLinks(insees: string[]): Promise<TapWaterLink[]> {
  if (insees.length === 0) return [];
  const { data, error } = await supabase
    .from('tap_water_commune_services').select('*').eq('year', TAP_WATER_YEAR).in('insee_code', insees)
    .order('competence').order('service_id');
  if (error) throw error;
  return data ?? [];
}

export async function getCommuneServices(insee: string): Promise<CommuneServiceLine[]> {
  const links = await getLinks([insee]);
  if (links.length === 0) return [];
  const ids = Array.from(new Set(links.map((l) => l.service_id)));
  const { data, error } = await supabase
    .from('tap_water_services').select('*').eq('year', TAP_WATER_YEAR).in('service_id', ids);
  if (error) throw error;
  const byKey = new Map((data ?? []).map((s) => [serviceKey(s.competence, s.service_id), s]));
  return links.map((link) => ({ link, service: byKey.get(serviceKey(link.competence, link.service_id)) ?? null }));
}

export async function getDepartmentAggregate(deptCode: string): Promise<TapWaterAggregate | null> {
  const { data, error } = await supabase
    .from('tap_water_aggregates').select('*')
    .eq('year', TAP_WATER_YEAR).eq('level', 'departement').eq('code', deptCode).eq('source', 'infoeau_calcul')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getNearbyCommunes(insee: string): Promise<{ communes: TapWaterNearby[]; links: TapWaterLink[] }> {
  const { data, error } = await supabase.rpc('tap_water_nearby_communes', { p_insee: insee, p_year: TAP_WATER_YEAR, p_limit: 6 });
  if (error) throw error;
  const communes = (data ?? []) as TapWaterNearby[];
  const links = await getLinks(communes.map((c) => c.insee_code));
  return { communes, links };
}

/** Date la plus récente des jeux de données importés pour le millésime (null si la source n'en porte pas). */
export async function getDatasetDate(): Promise<string | null> {
  const { data, error } = await supabase
    .from('tap_water_imports').select('dataset_date')
    .eq('year', TAP_WATER_YEAR).not('dataset_date', 'is', null)
    .order('dataset_date', { ascending: false }).limit(1);
  if (error) throw error;
  return data?.[0]?.dataset_date ?? null;
}

export const linksOf = (links: TapWaterLink[], insee: string, competence: Competence) =>
  links.filter((l) => l.insee_code === insee && l.competence === competence);
