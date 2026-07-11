
CREATE OR REPLACE FUNCTION public.admin_search_users_by_email(q text)
RETURNS TABLE(id uuid, email text, full_name text, is_admin boolean)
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
         EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'admin') AS is_admin
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE u.email ILIKE '%' || q || '%'
  ORDER BY u.email
  LIMIT 20;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_admins()
RETURNS TABLE(id uuid, email text, full_name text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, p.full_name
  FROM public.user_roles r
  JOIN auth.users u ON u.id = r.user_id
  LEFT JOIN public.profiles p ON p.id = r.user_id
  WHERE r.role = 'admin'
  ORDER BY u.email;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_search_users_by_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_admins() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_search_users_by_email(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_admins() TO authenticated;
