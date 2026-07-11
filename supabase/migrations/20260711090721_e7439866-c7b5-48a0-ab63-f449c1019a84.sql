ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS status_history jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Backfill: seed history with the current status at created_at for rows with no history yet
UPDATE public.orders
SET status_history = jsonb_build_array(jsonb_build_object('status', status, 'at', created_at))
WHERE status_history = '[]'::jsonb OR status_history IS NULL;

CREATE OR REPLACE FUNCTION public.append_order_status_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status_history IS NULL OR NEW.status_history = '[]'::jsonb THEN
      NEW.status_history := jsonb_build_array(
        jsonb_build_object('status', NEW.status, 'at', COALESCE(NEW.created_at, now()))
      );
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_history := COALESCE(OLD.status_history, '[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('status', NEW.status, 'at', now()));
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_status_history ON public.orders;
CREATE TRIGGER trg_orders_status_history
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.append_order_status_history();