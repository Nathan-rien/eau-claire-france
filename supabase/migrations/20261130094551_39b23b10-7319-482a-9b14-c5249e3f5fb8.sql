ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'robinet';
ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'point_eau_campingcar';
ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'puits';
ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'fontaine_decorative';
ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'lac';
ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'etang';
ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'reservoir';
ALTER TYPE public.water_point_type ADD VALUE IF NOT EXISTS 'autre_plan_eau';

UPDATE public.water_points
SET source_ref = 'osm:node/' || substr(source_ref, 5)
WHERE source_ref ~ '^osm:[0-9]+$';

CREATE INDEX IF NOT EXISTS water_points_valid_lat_lon_idx
  ON public.water_points (latitude, longitude) WHERE statut_moderation = 'valide';
CREATE INDEX IF NOT EXISTS water_points_valid_type_idx
  ON public.water_points (type) WHERE statut_moderation = 'valide';

CREATE OR REPLACE FUNCTION public.water_points_in_bbox(
  min_lat double precision, min_lon double precision,
  max_lat double precision, max_lon double precision,
  p_types text[], p_limit integer DEFAULT 4000
) RETURNS SETOF public.water_points
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT wp.* FROM public.water_points wp
  WHERE wp.statut_moderation = 'valide'
    AND wp.latitude BETWEEN min_lat AND max_lat
    AND wp.longitude BETWEEN min_lon AND max_lon
    AND wp.type::text = ANY (p_types)
  ORDER BY wp.id
  LIMIT least(greatest(coalesce(p_limit, 4000), 1), 5000);
$$;

CREATE OR REPLACE FUNCTION public.water_points_grid(
  min_lat double precision, min_lon double precision,
  max_lat double precision, max_lon double precision,
  p_types text[], cell double precision
) RETURNS TABLE(cell_lat double precision, cell_lon double precision, type text, n bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT avg(wp.latitude), avg(wp.longitude), wp.type::text, count(*)
  FROM public.water_points wp
  WHERE wp.statut_moderation = 'valide'
    AND wp.latitude BETWEEN min_lat AND max_lat
    AND wp.longitude BETWEEN min_lon AND max_lon
    AND wp.type::text = ANY (p_types)
  GROUP BY floor(wp.latitude / greatest(cell, 0.01)), floor(wp.longitude / greatest(cell, 0.01)), wp.type;
$$;

GRANT EXECUTE ON FUNCTION public.water_points_in_bbox(double precision, double precision, double precision, double precision, text[], integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.water_points_grid(double precision, double precision, double precision, double precision, text[], double precision) TO anon, authenticated, service_role;