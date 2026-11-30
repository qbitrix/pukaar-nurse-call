-- DEMO-ONLY: Pukaar prototype has no login, so anonymous users may insert/select/update/delete.
-- Replace with nurse roles + per-bed signed tokens before any real deployment.
CREATE TABLE public.requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bed_id text NOT NULL,
  ward text NOT NULL DEFAULT 'W3',
  original_text text NOT NULL,
  detected_language text,
  english_translation text,
  category text NOT NULL DEFAULT 'Other' CHECK (category IN ('Emergency','Pain','Breathing','Medication-IV','Toilet-Mobility','Food-Water','Other')),
  urgency text NOT NULL DEFAULT 'AMBER' CHECK (urgency IN ('RED','AMBER','GREEN')),
  short_summary text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','on_the_way','resolved')),
  claimed_by text,
  nurse_reply_text text,
  nurse_reply_translated text,
  created_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  resolved_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.requests TO anon, authenticated;
GRANT ALL ON public.requests TO service_role;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "demo anon select" ON public.requests FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "demo anon insert" ON public.requests FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "demo anon update" ON public.requests FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "demo anon delete" ON public.requests FOR DELETE TO anon, authenticated USING (true);
CREATE INDEX requests_bed_created_idx ON public.requests (bed_id, created_at DESC);
ALTER PUBLICATION supabase_realtime ADD TABLE public.requests;
ALTER TABLE public.requests REPLICA IDENTITY FULL;