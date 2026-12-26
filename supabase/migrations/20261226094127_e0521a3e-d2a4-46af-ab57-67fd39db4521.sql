-- ===== Prix de l'eau du robinet (SISPEA) — lot 1 =====

CREATE TABLE public.tap_water_services (
  year integer NOT NULL,
  competence text NOT NULL CHECK (competence IN ('AEP','AC')),
  service_id integer NOT NULL,
  collectivity_id integer,
  collectivity_name text,
  collectivity_type text,
  service_name text,
  dept_code text,
  management_mode text,
  operator_status text,
  operator_name text,
  management_start date,
  management_end date,
  population integer,
  price_raw numeric,
  price_ttc_m3 numeric,
  price_anomaly text CHECK (price_anomaly IN ('zero','above_10')),
  bill_120_operator_ht numeric,
  bill_120_collectivity_ht numeric,
  bill_120_taxes numeric,
  fixed_part_operator_ht numeric,
  fixed_part_collectivity_ht numeric,
  vat_rate numeric,
  data_status text,
  import_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (year, competence, service_id)
);
GRANT SELECT ON public.tap_water_services TO anon, authenticated;
GRANT ALL ON public.tap_water_services TO service_role;
ALTER TABLE public.tap_water_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique des services d'eau" ON public.tap_water_services
  FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX tap_water_services_dept_idx ON public.tap_water_services (year, dept_code);

CREATE TABLE public.tap_water_commune_services (
  year integer NOT NULL,
  competence text NOT NULL CHECK (competence IN ('AEP','AC')),
  insee_code text NOT NULL,
  service_id integer NOT NULL,
  adhesion_type text,
  sector text,
  missions text[] NOT NULL DEFAULT '{}',
  zones jsonb NOT NULL DEFAULT '[]'::jsonb,
  price_raw numeric,
  price_ttc_m3 numeric,
  price_anomaly text CHECK (price_anomaly IN ('zero','above_10')),
  import_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (year, competence, insee_code, service_id)
);
GRANT SELECT ON public.tap_water_commune_services TO anon, authenticated;
GRANT ALL ON public.tap_water_commune_services TO service_role;
ALTER TABLE public.tap_water_commune_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique des liens commune-service" ON public.tap_water_commune_services
  FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX tap_water_commune_services_insee_idx ON public.tap_water_commune_services (year, insee_code);
CREATE INDEX tap_water_commune_services_service_idx ON public.tap_water_commune_services (year, competence, service_id);

CREATE TABLE public.tap_water_communes (
  year integer NOT NULL,
  insee_code text NOT NULL,
  name text NOT NULL,
  name_search text NOT NULL,
  dept_code text NOT NULL,
  region_code text,
  population integer,
  postal_codes text[] NOT NULL DEFAULT '{}',
  latitude double precision,
  longitude double precision,
  geo_matched boolean NOT NULL DEFAULT false,
  aep_service_count integer NOT NULL DEFAULT 0,
  aep_price_min numeric,
  aep_price_max numeric,
  ac_service_count integer NOT NULL DEFAULT 0,
  ac_price_min numeric,
  ac_price_max numeric,
  total_price_ttc_m3 numeric,
  has_price_anomaly boolean NOT NULL DEFAULT false,
  import_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (year, insee_code)
);
GRANT SELECT ON public.tap_water_communes TO anon, authenticated;
GRANT ALL ON public.tap_water_communes TO service_role;
ALTER TABLE public.tap_water_communes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique des communes" ON public.tap_water_communes
  FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX tap_water_communes_name_trgm_idx ON public.tap_water_communes USING gin (name_search gin_trgm_ops);
CREATE INDEX tap_water_communes_postal_idx ON public.tap_water_communes USING gin (postal_codes);
CREATE INDEX tap_water_communes_dept_idx ON public.tap_water_communes (year, dept_code);
CREATE INDEX tap_water_communes_geo_idx ON public.tap_water_communes (year, latitude, longitude);

CREATE TABLE public.tap_water_aggregates (
  year integer NOT NULL,
  level text NOT NULL CHECK (level IN ('france','region','departement','mode_gestion')),
  code text NOT NULL,
  source text NOT NULL CHECK (source IN ('infoeau_calcul','sispea_officiel')),
  label text,
  source_url text,
  aep_price_avg numeric,
  aep_communes integer,
  aep_population bigint,
  ac_price_avg numeric,
  ac_communes integer,
  ac_population bigint,
  total_price_avg numeric,
  total_communes integer,
  total_population bigint,
  communes_count integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (year, level, code, source)
);
GRANT SELECT ON public.tap_water_aggregates TO anon, authenticated;
GRANT ALL ON public.tap_water_aggregates TO service_role;
ALTER TABLE public.tap_water_aggregates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique des agrégats" ON public.tap_water_aggregates
  FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.tap_water_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  import_id uuid NOT NULL,
  year integer NOT NULL,
  source_file text NOT NULL,
  dataset_date timestamptz,
  rows_count integer,
  status text NOT NULL DEFAULT 'ok',
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.tap_water_imports TO anon, authenticated;
GRANT ALL ON public.tap_water_imports TO service_role;
ALTER TABLE public.tap_water_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique du journal d'import" ON public.tap_water_imports
  FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX tap_water_imports_year_idx ON public.tap_water_imports (year, created_at DESC);

-- Recherche d'une commune par nom ou code postal
CREATE OR REPLACE FUNCTION public.tap_water_search_communes(p_query text, p_year integer, p_limit integer DEFAULT 10)
RETURNS SETOF public.tap_water_communes
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  WITH q AS (
    SELECT trim(regexp_replace(lower(translate(coalesce(p_query,''),
      'àâäáãçéèêëíìîïñóòôöõúùûüÿœæÀÂÄÁÃÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜŸ',
      'aaaaaceeeeiiiinooooouuuuyoaAAAAACEEEEIIIINOOOOOUUUUY')), '[^a-z0-9]+', ' ', 'g')) AS s
  )
  SELECT c.*
  FROM public.tap_water_communes c, q
  WHERE c.year = p_year
    AND length(q.s) >= 2
    AND (
      CASE WHEN q.s ~ '^[0-9]{5}$' THEN (c.postal_codes @> ARRAY[q.s] OR c.insee_code = q.s)
           WHEN q.s ~ '^[0-9]{2,4}$' THEN EXISTS (SELECT 1 FROM unnest(c.postal_codes) pc WHERE pc LIKE q.s || '%')
           ELSE c.name_search LIKE '%' || q.s || '%'
      END
    )
  ORDER BY (c.name_search = q.s) DESC, (c.name_search LIKE q.s || '%') DESC, c.population DESC NULLS LAST, c.name
  LIMIT least(greatest(coalesce(p_limit, 10), 1), 50);
$$;
GRANT EXECUTE ON FUNCTION public.tap_water_search_communes(text, integer, integer) TO anon, authenticated, service_role;

-- Communes proches, par distance à vol d'oiseau (km)
CREATE OR REPLACE FUNCTION public.tap_water_nearby_communes(p_insee text, p_year integer, p_limit integer DEFAULT 6)
RETURNS TABLE (insee_code text, name text, dept_code text, population integer, distance_km double precision,
               aep_price_min numeric, aep_price_max numeric, ac_price_min numeric, ac_price_max numeric,
               total_price_ttc_m3 numeric, has_price_anomaly boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  WITH o AS (
    SELECT latitude AS lat, longitude AS lon FROM public.tap_water_communes
    WHERE year = p_year AND insee_code = p_insee AND latitude IS NOT NULL AND longitude IS NOT NULL
  )
  SELECT c.insee_code, c.name, c.dept_code, c.population,
         6371 * 2 * asin(sqrt(power(sin(radians(c.latitude - o.lat) / 2), 2)
           + cos(radians(o.lat)) * cos(radians(c.latitude)) * power(sin(radians(c.longitude - o.lon) / 2), 2))) AS distance_km,
         c.aep_price_min, c.aep_price_max, c.ac_price_min, c.ac_price_max, c.total_price_ttc_m3, c.has_price_anomaly
  FROM public.tap_water_communes c, o
  WHERE c.year = p_year AND c.insee_code <> p_insee
    AND c.latitude BETWEEN o.lat - 0.5 AND o.lat + 0.5
    AND c.longitude BETWEEN o.lon - 0.8 AND o.lon + 0.8
  ORDER BY distance_km
  LIMIT least(greatest(coalesce(p_limit, 6), 1), 20);
$$;
GRANT EXECUTE ON FUNCTION public.tap_water_nearby_communes(text, integer, integer) TO anon, authenticated, service_role;

-- Fin d'import : retire les lignes périmées du millésime, recalcule les synthèses communales
-- et les moyennes départementales (calcul InfoEau, pondéré par la population).
CREATE OR REPLACE FUNCTION public.tap_water_finalize_import(p_year integer, p_import_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  d_services integer; d_links integer; d_communes integer;
BEGIN
  DELETE FROM public.tap_water_services WHERE year = p_year AND import_id <> p_import_id;
  GET DIAGNOSTICS d_services = ROW_COUNT;
  DELETE FROM public.tap_water_commune_services WHERE year = p_year AND import_id <> p_import_id;
  GET DIAGNOSTICS d_links = ROW_COUNT;
  DELETE FROM public.tap_water_communes WHERE year = p_year AND import_id <> p_import_id;
  GET DIAGNOSTICS d_communes = ROW_COUNT;

  UPDATE public.tap_water_communes c SET
    aep_service_count = coalesce(s.aep_n, 0), aep_price_min = s.aep_min, aep_price_max = s.aep_max,
    ac_service_count = coalesce(s.ac_n, 0), ac_price_min = s.ac_min, ac_price_max = s.ac_max,
    total_price_ttc_m3 = CASE WHEN s.aep_d = 1 AND s.ac_d = 1 THEN s.aep_min + s.ac_min END,
    has_price_anomaly = coalesce(s.anomaly, false),
    updated_at = now()
  FROM (
    SELECT c2.insee_code,
      count(*) FILTER (WHERE l.competence = 'AEP' AND l.price_ttc_m3 IS NOT NULL) AS aep_n,
      min(l.price_ttc_m3) FILTER (WHERE l.competence = 'AEP') AS aep_min,
      max(l.price_ttc_m3) FILTER (WHERE l.competence = 'AEP') AS aep_max,
      count(DISTINCT l.price_ttc_m3) FILTER (WHERE l.competence = 'AEP') AS aep_d,
      count(*) FILTER (WHERE l.competence = 'AC' AND l.price_ttc_m3 IS NOT NULL) AS ac_n,
      min(l.price_ttc_m3) FILTER (WHERE l.competence = 'AC') AS ac_min,
      max(l.price_ttc_m3) FILTER (WHERE l.competence = 'AC') AS ac_max,
      count(DISTINCT l.price_ttc_m3) FILTER (WHERE l.competence = 'AC') AS ac_d,
      bool_or(l.price_anomaly IS NOT NULL) AS anomaly
    FROM public.tap_water_communes c2
    LEFT JOIN public.tap_water_commune_services l ON l.year = c2.year AND l.insee_code = c2.insee_code
    WHERE c2.year = p_year
    GROUP BY c2.insee_code
  ) s
  WHERE c.year = p_year AND c.insee_code = s.insee_code;

  DELETE FROM public.tap_water_aggregates WHERE year = p_year AND level = 'departement' AND source = 'infoeau_calcul';
  INSERT INTO public.tap_water_aggregates
    (year, level, code, source, aep_price_avg, aep_communes, aep_population,
     ac_price_avg, ac_communes, ac_population, total_price_avg, total_communes, total_population, communes_count)
  SELECT p_year, 'departement', c.dept_code, 'infoeau_calcul',
    round(sum(c.aep_price_min * c.population) FILTER (WHERE a.aep_ok) / nullif(sum(c.population) FILTER (WHERE a.aep_ok), 0), 4),
    count(*) FILTER (WHERE a.aep_ok), sum(c.population) FILTER (WHERE a.aep_ok),
    round(sum(c.ac_price_min * c.population) FILTER (WHERE a.ac_ok) / nullif(sum(c.population) FILTER (WHERE a.ac_ok), 0), 4),
    count(*) FILTER (WHERE a.ac_ok), sum(c.population) FILTER (WHERE a.ac_ok),
    round(sum(c.total_price_ttc_m3 * c.population) FILTER (WHERE a.aep_ok AND a.ac_ok) / nullif(sum(c.population) FILTER (WHERE a.aep_ok AND a.ac_ok), 0), 4),
    count(*) FILTER (WHERE a.aep_ok AND a.ac_ok), sum(c.population) FILTER (WHERE a.aep_ok AND a.ac_ok),
    count(*)
  FROM public.tap_water_communes c
  CROSS JOIN LATERAL (
    SELECT
      (c.population > 0 AND c.aep_price_min IS NOT NULL AND c.aep_price_min = c.aep_price_max AND c.aep_price_min <= 10) AS aep_ok,
      (c.population > 0 AND c.ac_price_min IS NOT NULL AND c.ac_price_min = c.ac_price_max AND c.ac_price_min <= 10) AS ac_ok
  ) a
  WHERE c.year = p_year
  GROUP BY c.dept_code;

  RETURN jsonb_build_object('stale_services', d_services, 'stale_links', d_links, 'stale_communes', d_communes);
END;
$$;
REVOKE ALL ON FUNCTION public.tap_water_finalize_import(integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tap_water_finalize_import(integer, uuid) TO service_role;