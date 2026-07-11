
CREATE OR REPLACE FUNCTION public.admin_list_users_paginated(
  _q text DEFAULT NULL,
  _limit int DEFAULT 25,
  _offset int DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  email text,
  full_name text,
  is_admin boolean,
  created_at timestamptz,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _lim int := GREATEST(1, LEAST(COALESCE(_limit, 25), 100));
  _off int := GREATEST(0, COALESCE(_offset, 0));
  _term text := NULLIF(btrim(COALESCE(_q, '')), '');
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  RETURN QUERY
  WITH base AS (
    SELECT u.id, u.email::text AS email, p.full_name, u.created_at
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    WHERE _term IS NULL
       OR u.email ILIKE '%' || _term || '%'
       OR COALESCE(p.full_name, '') ILIKE '%' || _term || '%'
  ),
  counted AS (
    SELECT (SELECT count(*) FROM base) AS total
  )
  SELECT b.id,
         b.email,
         b.full_name,
         EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = b.id AND r.role = 'admin') AS is_admin,
         b.created_at,
         c.total AS total_count
  FROM base b
  CROSS JOIN counted c
  ORDER BY b.created_at DESC
  LIMIT _lim OFFSET _off;
END;
$$;
