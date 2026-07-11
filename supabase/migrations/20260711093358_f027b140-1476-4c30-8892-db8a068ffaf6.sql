
CREATE OR REPLACE FUNCTION public.admin_list_all_users(lim int DEFAULT 200)
RETURNS TABLE(id uuid, email text, full_name text, is_admin boolean, created_at timestamptz)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  RETURN QUERY
  SELECT u.id,
         u.email::text,
         p.full_name,
         EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'admin') AS is_admin,
         u.created_at
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  ORDER BY u.created_at DESC
  LIMIT GREATEST(1, LEAST(lim, 500));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_all_users(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_all_users(int) TO authenticated;
