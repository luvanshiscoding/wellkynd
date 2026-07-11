
CREATE OR REPLACE FUNCTION public.decrement_product_stock(_slug text, _qty integer)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.product_overrides
  SET stock = GREATEST(COALESCE(stock, 0) - _qty, 0)
  WHERE slug = _slug AND stock IS NOT NULL;
$$;

GRANT EXECUTE ON FUNCTION public.decrement_product_stock(text, integer) TO service_role;
