BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE IF NOT EXISTS public.radar_ai_budget (
 day date PRIMARY KEY,
 reserved integer NOT NULL CHECK(reserved BETWEEN 1 AND 12)
);
GRANT SELECT,INSERT,UPDATE ON public.radar_ai_budget TO radar_v3;
ALTER TABLE public.radar_usage ADD COLUMN IF NOT EXISTS neurons double precision;
ALTER TABLE workspace.radar_usage ADD COLUMN IF NOT EXISTS neurons double precision;
CREATE OR REPLACE VIEW public.radar_ai_meter AS
 SELECT coalesce(sum(neurons),0)::float8 neurons
 FROM (SELECT neurons,started FROM public.radar_usage UNION ALL
       SELECT neurons,started FROM workspace.radar_usage) usage
 WHERE started >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
GRANT SELECT ON public.radar_ai_meter TO radar_v3;
ALTER TABLE workspace.radar_control ADD COLUMN IF NOT EXISTS scored_revision integer;
ALTER TABLE workspace.radar_control ADD COLUMN IF NOT EXISTS scored_catalog integer;
ALTER TABLE workspace.radar_control ADD COLUMN IF NOT EXISTS score_attempt integer NOT NULL DEFAULT 0;
ALTER TABLE workspace.radar_control ADD COLUMN IF NOT EXISTS score_after timestamptz;
ALTER TABLE workspace.radar_control ADD COLUMN IF NOT EXISTS score_lease uuid;
CREATE OR REPLACE FUNCTION workspace.reset_score_lease() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.revision IS DISTINCT FROM OLD.revision THEN
   NEW.score_lease := NULL;
   NEW.score_attempt := 0;
   NEW.score_after := NULL;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS reset_score_lease ON workspace.radar_control;
CREATE TRIGGER reset_score_lease BEFORE UPDATE OF revision ON workspace.radar_control
 FOR EACH ROW EXECUTE FUNCTION workspace.reset_score_lease();
CREATE OR REPLACE VIEW public.radar_score_due AS
 SELECT c.tenant,c.heartbeat,c.score_attempt FROM workspace.radar_control c
 WHERE (c.scored_revision IS DISTINCT FROM c.revision OR
   c.enabled AND c.scored_catalog IS DISTINCT FROM (SELECT coalesce(max(id),0) FROM public.opportunities))
 AND c.score_attempt<3 AND (c.score_after IS NULL OR c.score_after<=now());
GRANT SELECT ON public.radar_score_due TO radar_v3;
CREATE OR REPLACE VIEW public.radar_member_work_due AS
 SELECT DISTINCT tenant FROM workspace.radar_queue
 WHERE state='queued' AND (lease IS NULL OR lease<=now())
    OR state='running' AND lease<=now();
GRANT SELECT ON public.radar_member_work_due TO radar_v3;
CREATE TABLE IF NOT EXISTS workspace.cv_revisions (
 tenant uuid NOT NULL DEFAULT workspace.uid() REFERENCES public.radar_accounts(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 digest bytea NOT NULL,
 filename text NOT NULL,
 document text NOT NULL CHECK(length(document) BETWEEN 1 AND 24000),
 created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,id), UNIQUE(tenant,digest)
);
CREATE TABLE IF NOT EXISTS workspace.cv_claims (
 tenant uuid NOT NULL DEFAULT workspace.uid(),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 revision uuid NOT NULL,
 start_at integer NOT NULL CHECK(start_at>=1),
 span_length integer NOT NULL CHECK(span_length BETWEEN 1 AND 1000),
 kind text NOT NULL CHECK (kind IN ('employment','education','certification','project','skill')),
 confirmed timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,id), UNIQUE(tenant,revision,start_at,span_length,kind),
 FOREIGN KEY(tenant,revision) REFERENCES workspace.cv_revisions(tenant,id)
);
DO $$ DECLARE relation text;
BEGIN
 FOREACH relation IN ARRAY ARRAY['cv_revisions','cv_claims'] LOOP
   EXECUTE format('ALTER TABLE workspace.%I ENABLE ROW LEVEL SECURITY',relation);
   IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='workspace' AND tablename=relation AND policyname='private') THEN
     EXECUTE format('CREATE POLICY private ON workspace.%I TO radar_v3 USING(tenant=workspace.uid()) WITH CHECK(tenant=workspace.uid())',relation);
   END IF;
 END LOOP;
END $$;
GRANT SELECT,INSERT ON workspace.cv_revisions,workspace.cv_claims TO radar_v3;
GRANT DELETE ON workspace.cv_claims TO radar_v3;
CREATE TABLE IF NOT EXISTS workspace.outreach_drafts (
 tenant uuid NOT NULL DEFAULT workspace.uid() REFERENCES public.radar_accounts(id),
 opportunity integer NOT NULL REFERENCES public.opportunities(id),
 subject text NOT NULL CHECK(length(subject)<=300),
 body text NOT NULL CHECK(length(body)<=5000),
 revision integer NOT NULL DEFAULT 1,
 opened timestamptz,
 self_reported_sent timestamptz,
 updated timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,opportunity)
);
ALTER TABLE workspace.outreach_drafts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS private ON workspace.outreach_drafts;
CREATE POLICY private ON workspace.outreach_drafts TO radar_v3 USING(tenant=workspace.uid()) WITH CHECK(tenant=workspace.uid());
GRANT SELECT,INSERT,UPDATE ON workspace.outreach_drafts TO radar_v3;
ALTER TABLE workspace.cv_claims DROP CONSTRAINT IF EXISTS cv_claims_kind_check;
ALTER TABLE workspace.cv_claims ADD CONSTRAINT cv_claims_kind_check CHECK
 (kind IN ('employment','education','certification','project','skill','freelance','responsibility','achievement','language','eligibility','preference'));
CREATE TABLE IF NOT EXISTS public.company_discovery (
 entity text NOT NULL, country text NOT NULL, region text NOT NULL,
 name text NOT NULL, website text NOT NULL, source text NOT NULL,
 founded integer, startup_evidence boolean NOT NULL,
 observed timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(entity,country)
);
CREATE INDEX IF NOT EXISTS company_discovery_region ON public.company_discovery(region,observed DESC);
CREATE TABLE IF NOT EXISTS public.company_discovery_runs (
 slot date PRIMARY KEY, region text NOT NULL, state text NOT NULL,
 lease timestamptz NOT NULL, attempt integer NOT NULL DEFAULT 1,
 count integer, failure text, updated timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.company_discovery, public.company_discovery_runs TO radar_v3;
CREATE TABLE IF NOT EXISTS workspace.resume_versions (
 tenant uuid NOT NULL DEFAULT workspace.uid() REFERENCES public.radar_accounts(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 opportunity int NOT NULL REFERENCES public.opportunities(id),
 title text NOT NULL, facts jsonb NOT NULL, assessment jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), approved timestamptz,
 PRIMARY KEY(tenant,id)
);
ALTER TABLE workspace.resume_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS private ON workspace.resume_versions;
CREATE POLICY private ON workspace.resume_versions TO radar_v3 USING(tenant=workspace.uid()) WITH CHECK(tenant=workspace.uid());
GRANT SELECT,INSERT,UPDATE(approved) ON workspace.resume_versions TO radar_v3;
CREATE TABLE IF NOT EXISTS public.job_channels (
 opportunity int PRIMARY KEY REFERENCES public.opportunities(id),
 address text NOT NULL, role text NOT NULL, source text NOT NULL,
 checked timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.job_channels TO radar_v3;
CREATE TABLE IF NOT EXISTS workspace.support_requests (
 tenant uuid NOT NULL DEFAULT workspace.uid() REFERENCES public.radar_accounts(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('problem','feature')),
 message text NOT NULL CHECK(length(message) BETWEEN 10 AND 2000), created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,id)
);
ALTER TABLE workspace.support_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS private ON workspace.support_requests;
CREATE POLICY private ON workspace.support_requests TO radar_v3 USING(tenant=workspace.uid()) WITH CHECK(tenant=workspace.uid());
GRANT SELECT,INSERT ON workspace.support_requests TO radar_v3;
COMMIT;
