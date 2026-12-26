-- ===== Prix de l'eau du robinet (SISPEA) — recalcul séparé + import atomique =====

ALTER TABLE public.tap_water_communes
  ADD COLUMN aep_missing_count integer NOT NULL DEFAULT 0,
  ADD COLUMN ac_missing_count integer NOT NULL DEFAULT 0;

-- Recalcul des synthèses communales et des moyennes départementales (calcul InfoEau, pondéré population).
-- Un lien commune × service porte un tarif par zone tarifaire ; sans zone, son prix propre.
-- Prix à 0 = non renseigné ; prix > 10 €/m³ conservé avec alerte et exclu des moyennes.
-- Secteur manquant : tarif sans prix, sauf si le lien n'a aucun prix et que ses missions (non vides)
-- ne comprennent pas celle facturée à l'usager (AEP : Distribution ; AC : Collecte).
CREATE FUNCTION public.tap_water_recompute(p_year integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  n_communes integer; n_depts integer;
BEGIN
  WITH tariffs AS (
    SELECT l.insee_code, l.competence, l.service_id,
           nullif(t.raw, 0) AS price,
           coalesce(l.price_anomaly IS NOT NULL OR t.raw = 0 OR t.raw > 10, false) AS anomaly,
           (cardinality(l.missions) > 0
             AND NOT ((CASE l.competence WHEN 'AEP' THEN 'Distribution' ELSE 'Collecte' END) = ANY (l.missions))) AS no_user_mission,
           bool_or(nullif(t.raw, 0) IS NOT NULL) OVER (PARTITION BY l.competence, l.insee_code, l.service_id) AS link_priced
    FROM public.tap_water_commune_services l
    CROSS JOIN LATERAL (SELECT CASE WHEN jsonb_typeof(l.zones) = 'array' THEN l.zones ELSE '[]'::jsonb END AS arr) z
    CROSS JOIN LATERAL (
      SELECT (e.v ->> 'price')::numeric AS raw FROM jsonb_array_elements(z.arr) e(v)
      UNION ALL
      SELECT l.price_ttc_m3 WHERE jsonb_array_length(z.arr) = 0
    ) t
    WHERE l.year = p_year
  ),
  s AS (
    SELECT insee_code,
      count(DISTINCT service_id) FILTER (WHERE competence = 'AEP' AND price IS NOT NULL) AS aep_n,
      min(price) FILTER (WHERE competence = 'AEP') AS aep_min,
      max(price) FILTER (WHERE competence = 'AEP') AS aep_max,
      count(DISTINCT price) FILTER (WHERE competence = 'AEP') AS aep_d,
      count(*) FILTER (WHERE competence = 'AEP' AND price IS NULL AND (link_priced OR NOT no_user_mission)) AS aep_missing,
      count(DISTINCT service_id) FILTER (WHERE competence = 'AC' AND price IS NOT NULL) AS ac_n,
      min(price) FILTER (WHERE competence = 'AC') AS ac_min,
      max(price) FILTER (WHERE competence = 'AC') AS ac_max,
      count(DISTINCT price) FILTER (WHERE competence = 'AC') AS ac_d,
      count(*) FILTER (WHERE competence = 'AC' AND price IS NULL AND (link_priced OR NOT no_user_mission)) AS ac_missing,
      bool_or(anomaly) AS anomaly
    FROM tariffs
    GROUP BY insee_code
  )
  UPDATE public.tap_water_communes c SET
    aep_service_count = coalesce(s.aep_n, 0), aep_price_min = s.aep_min, aep_price_max = s.aep_max,
    aep_missing_count = coalesce(s.aep_missing, 0),
    ac_service_count = coalesce(s.ac_n, 0), ac_price_min = s.ac_min, ac_price_max = s.ac_max,
    ac_missing_count = coalesce(s.ac_missing, 0),
    total_price_ttc_m3 = CASE WHEN s.aep_d = 1 AND s.ac_d = 1 THEN s.aep_min + s.ac_min END,
    has_price_anomaly = coalesce(s.anomaly, false),
    updated_at = now()
  FROM public.tap_water_communes c2
  LEFT JOIN s ON s.insee_code = c2.insee_code
  WHERE c2.year = p_year AND c.year = p_year AND c.insee_code = c2.insee_code;
  GET DIAGNOSTICS n_communes = ROW_COUNT;

  INSERT INTO public.tap_water_aggregates
    (year, level, code, source, aep_price_avg, aep_communes, aep_population,
     ac_price_avg, ac_communes, ac_population, total_price_avg, total_communes, total_population, communes_count, updated_at)
  SELECT p_year, 'departement', c.dept_code, 'infoeau_calcul',
    round(sum(c.aep_price_min * c.population) FILTER (WHERE a.aep_ok) / nullif(sum(c.population) FILTER (WHERE a.aep_ok), 0), 4),
    count(*) FILTER (WHERE a.aep_ok), sum(c.population) FILTER (WHERE a.aep_ok),
    round(sum(c.ac_price_min * c.population) FILTER (WHERE a.ac_ok) / nullif(sum(c.population) FILTER (WHERE a.ac_ok), 0), 4),
    count(*) FILTER (WHERE a.ac_ok), sum(c.population) FILTER (WHERE a.ac_ok),
    round(sum(c.total_price_ttc_m3 * c.population) FILTER (WHERE a.aep_ok AND a.ac_ok) / nullif(sum(c.population) FILTER (WHERE a.aep_ok AND a.ac_ok), 0), 4),
    count(*) FILTER (WHERE a.aep_ok AND a.ac_ok), sum(c.population) FILTER (WHERE a.aep_ok AND a.ac_ok),
    count(*), now()
  FROM public.tap_water_communes c
  CROSS JOIN LATERAL (
    SELECT
      (c.population > 0 AND c.aep_price_min IS NOT NULL AND c.aep_price_min = c.aep_price_max AND c.aep_price_min <= 10) AS aep_ok,
      (c.population > 0 AND c.ac_price_min IS NOT NULL AND c.ac_price_min = c.ac_price_max AND c.ac_price_min <= 10) AS ac_ok
  ) a
  WHERE c.year = p_year
  GROUP BY c.dept_code
  ON CONFLICT (year, level, code, source) DO UPDATE SET
    aep_price_avg = EXCLUDED.aep_price_avg, aep_communes = EXCLUDED.aep_communes, aep_population = EXCLUDED.aep_population,
    ac_price_avg = EXCLUDED.ac_price_avg, ac_communes = EXCLUDED.ac_communes, ac_population = EXCLUDED.ac_population,
    total_price_avg = EXCLUDED.total_price_avg, total_communes = EXCLUDED.total_communes, total_population = EXCLUDED.total_population,
    communes_count = EXCLUDED.communes_count, updated_at = EXCLUDED.updated_at;
  GET DIAGNOSTICS n_depts = ROW_COUNT;

  -- Départements disparus du millésime (aucun aujourd'hui).
  DELETE FROM public.tap_water_aggregates g
  WHERE g.year = p_year AND g.level = 'departement' AND g.source = 'infoeau_calcul'
    AND NOT EXISTS (SELECT 1 FROM public.tap_water_communes c WHERE c.year = p_year AND c.dept_code = g.code);

  RETURN jsonb_build_object(
    'communes', n_communes,
    'departments', n_depts,
    'communes_with_total', (SELECT count(*) FROM public.tap_water_communes WHERE year = p_year AND total_price_ttc_m3 IS NOT NULL),
    'communes_total_with_missing_sector', (SELECT count(*) FROM public.tap_water_communes
       WHERE year = p_year AND total_price_ttc_m3 IS NOT NULL AND aep_missing_count + ac_missing_count > 0)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.tap_water_recompute(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tap_water_recompute(integer) TO service_role;

-- ===== Tables tampon de l'import : aucun accès anon/authenticated =====
CREATE TABLE public.tap_water_staging_services (LIKE public.tap_water_services INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
ALTER TABLE public.tap_water_staging_services ADD PRIMARY KEY (import_id, year, competence, service_id);
REVOKE ALL ON public.tap_water_staging_services FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.tap_water_staging_services TO service_role;
ALTER TABLE public.tap_water_staging_services ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.tap_water_staging_commune_services (LIKE public.tap_water_commune_services INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
ALTER TABLE public.tap_water_staging_commune_services ADD PRIMARY KEY (import_id, year, competence, insee_code, service_id);
REVOKE ALL ON public.tap_water_staging_commune_services FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.tap_water_staging_commune_services TO service_role;
ALTER TABLE public.tap_water_staging_commune_services ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.tap_water_staging_communes (LIKE public.tap_water_communes INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
ALTER TABLE public.tap_water_staging_communes ADD PRIMARY KEY (import_id, year, insee_code);
REVOKE ALL ON public.tap_water_staging_communes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.tap_water_staging_communes TO service_role;
ALTER TABLE public.tap_water_staging_communes ENABLE ROW LEVEL SECURITY;

-- ===== Bascule tampon -> tables publiques, en une seule transaction =====
-- Refuse (erreur TW409, rien n'est modifié) si un volume tampon est nul ou anormalement bas :
-- sous le plancher absolu, ou sous 80 % du volume actuellement en place pour le millésime.
-- p_dry_run : exécute toute la bascule puis l'annule, et renvoie ce qu'elle aurait produit.
CREATE FUNCTION public.tap_water_commit_import(
  p_year integer, p_import_id uuid, p_files jsonb DEFAULT '[]'::jsonb, p_details jsonb DEFAULT NULL, p_dry_run boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  st jsonb; lv jsonb; result jsonb; k text; floor_abs integer; need integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('tap_water_commit_import'), p_year);

  st := jsonb_build_object(
    'services_AEP', (SELECT count(*) FROM public.tap_water_staging_services WHERE import_id = p_import_id AND year = p_year AND competence = 'AEP'),
    'services_AC', (SELECT count(*) FROM public.tap_water_staging_services WHERE import_id = p_import_id AND year = p_year AND competence = 'AC'),
    'links_AEP', (SELECT count(*) FROM public.tap_water_staging_commune_services WHERE import_id = p_import_id AND year = p_year AND competence = 'AEP'),
    'links_AC', (SELECT count(*) FROM public.tap_water_staging_commune_services WHERE import_id = p_import_id AND year = p_year AND competence = 'AC'),
    'communes', (SELECT count(*) FROM public.tap_water_staging_communes WHERE import_id = p_import_id AND year = p_year));
  lv := jsonb_build_object(
    'services_AEP', (SELECT count(*) FROM public.tap_water_services WHERE year = p_year AND competence = 'AEP'),
    'services_AC', (SELECT count(*) FROM public.tap_water_services WHERE year = p_year AND competence = 'AC'),
    'links_AEP', (SELECT count(*) FROM public.tap_water_commune_services WHERE year = p_year AND competence = 'AEP'),
    'links_AC', (SELECT count(*) FROM public.tap_water_commune_services WHERE year = p_year AND competence = 'AC'),
    'communes', (SELECT count(*) FROM public.tap_water_communes WHERE year = p_year));

  FOR k, floor_abs IN
    SELECT * FROM (VALUES ('services_AEP', 5000), ('services_AC', 5000), ('links_AEP', 15000), ('links_AC', 15000), ('communes', 25000)) v(k, m)
  LOOP
    need := greatest(floor_abs, ceil((lv ->> k)::numeric * 0.8)::integer);
    IF (st ->> k)::integer < need THEN
      RAISE EXCEPTION 'Bascule refusée : % = % ligne(s) en tampon, minimum attendu % (en place : %). Données en place conservées.',
        k, st ->> k, need, lv ->> k USING ERRCODE = 'TW409';
    END IF;
  END LOOP;

  BEGIN
    DELETE FROM public.tap_water_commune_services WHERE year = p_year;
    DELETE FROM public.tap_water_services WHERE year = p_year;
    DELETE FROM public.tap_water_communes WHERE year = p_year;

    -- Copie par nom de colonne : une colonne absente du tampon fait échouer (et annuler) la bascule.
    INSERT INTO public.tap_water_services
      SELECT r.* FROM public.tap_water_staging_services s,
        LATERAL jsonb_populate_record(NULL::public.tap_water_services, to_jsonb(s)) r
      WHERE s.import_id = p_import_id AND s.year = p_year;
    INSERT INTO public.tap_water_commune_services
      SELECT r.* FROM public.tap_water_staging_commune_services s,
        LATERAL jsonb_populate_record(NULL::public.tap_water_commune_services, to_jsonb(s)) r
      WHERE s.import_id = p_import_id AND s.year = p_year;
    INSERT INTO public.tap_water_communes
      SELECT r.* FROM public.tap_water_staging_communes s,
        LATERAL jsonb_populate_record(NULL::public.tap_water_communes, to_jsonb(s)) r
      WHERE s.import_id = p_import_id AND s.year = p_year;

    result := jsonb_build_object('staged', st, 'previous', lv, 'recompute', public.tap_water_recompute(p_year));

    INSERT INTO public.tap_water_imports (import_id, year, source_file, dataset_date, rows_count, status, details)
    SELECT p_import_id, p_year, f ->> 'source_file', (f ->> 'dataset_date')::timestamptz, (f ->> 'rows_count')::integer, 'ok', p_details
    FROM jsonb_array_elements(coalesce(p_files, '[]'::jsonb)) f;

    DELETE FROM public.tap_water_staging_services WHERE year = p_year;
    DELETE FROM public.tap_water_staging_commune_services WHERE year = p_year;
    DELETE FROM public.tap_water_staging_communes WHERE year = p_year;

    result := result || jsonb_build_object('live_after', jsonb_build_object(
      'services', (SELECT count(*) FROM public.tap_water_services WHERE year = p_year),
      'links', (SELECT count(*) FROM public.tap_water_commune_services WHERE year = p_year),
      'communes', (SELECT count(*) FROM public.tap_water_communes WHERE year = p_year),
      'import_ids', (SELECT count(DISTINCT import_id) FROM public.tap_water_communes WHERE year = p_year),
      'staging_left', (SELECT count(*) FROM public.tap_water_staging_communes WHERE year = p_year)));

    IF p_dry_run THEN
      RAISE EXCEPTION 'dry run' USING ERRCODE = 'TW001';
    END IF;
  EXCEPTION WHEN SQLSTATE 'TW001' THEN
    -- Le bloc est annulé (aucune écriture conservée) ; seules les variables gardent le compte rendu.
    RETURN result || jsonb_build_object('dry_run', true);
  END;

  RETURN result || jsonb_build_object('dry_run', false);
END;
$$;
REVOKE ALL ON FUNCTION public.tap_water_commit_import(integer, uuid, jsonb, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tap_water_commit_import(integer, uuid, jsonb, jsonb, boolean) TO service_role;

-- L'ancienne fin d'import (suppressions puis recalcul hors bascule) est remplacée.
DROP FUNCTION public.tap_water_finalize_import(integer, uuid);

-- Recalcul des données 2024 en place (aucune ligne supprimée).
SELECT public.tap_water_recompute(2024);