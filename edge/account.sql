BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE IF NOT EXISTS workspace.preferences(
 tenant uuid PRIMARY KEY DEFAULT workspace.uid() REFERENCES public.radar_accounts,
 prefs jsonb NOT NULL DEFAULT '{}', avatar text, requested timestamptz, cutoff timestamptz, retained text
);
CREATE TABLE IF NOT EXISTS workspace.devices(
 tenant uuid NOT NULL DEFAULT workspace.uid() REFERENCES public.radar_accounts, id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
 signature text NOT NULL, label text NOT NULL, seen timestamptz DEFAULT now(), expires timestamptz NOT NULL, revoked boolean DEFAULT false,
 UNIQUE(tenant,signature)
);
CREATE TABLE IF NOT EXISTS workspace.project_reviews(
 tenant uuid DEFAULT workspace.uid() REFERENCES public.radar_accounts, fingerprint text, summary text NOT NULL, reviewed timestamptz DEFAULT now(), primary key(tenant,fingerprint)
);
DO $$ DECLARE rel text; BEGIN
 FOREACH rel IN ARRAY ARRAY['preferences','devices','project_reviews'] LOOP
 EXECUTE format('ALTER TABLE workspace.%I ENABLE ROW LEVEL SECURITY',rel);
 IF NOT EXISTS(SELECT FROM pg_policies WHERE schemaname='workspace' AND tablename=rel AND policyname='private') THEN
 EXECUTE format('CREATE POLICY private ON workspace.%I TO radar_v3 USING(tenant=workspace.uid()) WITH CHECK(tenant=workspace.uid())',rel);
 END IF;
 END LOOP;
END $$;
GRANT SELECT,INSERT,UPDATE ON workspace.preferences,workspace.devices,workspace.project_reviews TO radar_v3;
CREATE INDEX IF NOT EXISTS radar_actor_events ON public.radar_events(actor,id desc);
COMMIT;