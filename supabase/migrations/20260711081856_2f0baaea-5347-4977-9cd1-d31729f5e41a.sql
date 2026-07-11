ALTER TABLE public.product_overrides
  ADD COLUMN IF NOT EXISTS name text,
  ADD COLUMN IF NOT EXISTS tagline text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS benefits text[],
  ADD COLUMN IF NOT EXISTS ingredients text[],
  ADD COLUMN IF NOT EXISTS usage text,
  ADD COLUMN IF NOT EXISTS deleted boolean NOT NULL DEFAULT false;