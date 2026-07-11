-- Lock down SECURITY DEFINER functions: revoke public execute and grant
-- only where actually needed. Trigger functions have no external callers.

-- Trigger functions
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.append_order_status_history() FROM PUBLIC, anon, authenticated;

-- has_role is called from RLS policies as the signed-in user
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

-- Admin RPCs: signed-in users only (internal role check gates real access)
REVOKE ALL ON FUNCTION public.admin_search_users_by_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_users_by_email(text) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_list_admins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_admins() TO authenticated;

REVOKE ALL ON FUNCTION public.admin_list_all_users(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_all_users(integer) TO authenticated;