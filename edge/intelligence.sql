BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE IF NOT EXISTS public.source_health (
  key text PRIMARY KEY,
  next_at timestamptz NOT NULL DEFAULT now(),
  consecutive_failures integer NOT NULL DEFAULT 0,
  successes integer NOT NULL DEFAULT 0,
  failures integer NOT NULL DEFAULT 0,
  last_success timestamptz,
  last_failure text,
  cursor text,
  updated timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.source_listings (
  source integer NOT NULL REFERENCES public.sources(id),
  external_id text NOT NULL,
  opportunity integer NOT NULL REFERENCES public.opportunities(id),
  published timestamptz,
  discovered timestamptz NOT NULL DEFAULT now(),
  checked timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(source,external_id)
);
CREATE INDEX IF NOT EXISTS source_listing_opportunity ON public.source_listings(opportunity);
ALTER TABLE public.job_channels ADD COLUMN IF NOT EXISTS contact_name text;
ALTER TABLE public.job_channels ADD COLUMN IF NOT EXISTS evidence text;
ALTER TABLE public.job_channels ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published_domain_match';
GRANT DELETE ON public.job_channels TO radar_v3;
DO $$
BEGIN
 IF to_regclass('public.company_discovery') IS NOT NULL THEN
   ALTER TABLE public.company_discovery ADD COLUMN IF NOT EXISTS first_seen timestamptz;
   UPDATE public.company_discovery SET first_seen=observed WHERE first_seen IS NULL;
   ALTER TABLE public.company_discovery ALTER COLUMN first_seen SET DEFAULT now();
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.verified_employers (
 company integer PRIMARY KEY REFERENCES public.companies(id),
 country text NOT NULL,
 region text NOT NULL,
 careers text NOT NULL,
 evidence text NOT NULL,
 checked timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.company_channels (
 company integer NOT NULL REFERENCES public.companies(id),
 address text NOT NULL,
 contact_name text,
 role text NOT NULL,
 source text NOT NULL,
 evidence text NOT NULL,
 discovered timestamptz NOT NULL DEFAULT now(),
 checked timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL CHECK(status IN ('published','published_domain_match','mailbox_verified')),
 PRIMARY KEY(company,address)
);
GRANT SELECT ON public.verified_employers,public.company_channels TO radar_v3;
CREATE TABLE IF NOT EXISTS public.public_hiring_leads (
  source text PRIMARY KEY,
  domain text NOT NULL,
  website text NOT NULL,
  posted timestamptz NOT NULL,
  observed timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.public_hiring_leads TO radar_v3;
GRANT SELECT,INSERT,UPDATE ON public.source_health,public.source_listings TO radar_v3;
GRANT UPDATE(title,url,location) ON public.opportunities TO radar_v3;
DO $$
BEGIN
  IF to_regclass('workspace.opportunities') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE workspace.radar_control ADD COLUMN IF NOT EXISTS scored_evidence integer';
    EXECUTE 'ALTER TABLE workspace.mailboxes ADD COLUMN IF NOT EXISTS capability text NOT NULL DEFAULT ''metadata''';
    EXECUTE $draft$CREATE TABLE IF NOT EXISTS workspace.gmail_draft_ops (
      tenant uuid NOT NULL DEFAULT workspace.uid() REFERENCES public.radar_accounts(id),
      opportunity int NOT NULL REFERENCES public.opportunities(id), revision int NOT NULL,
      resume uuid NOT NULL, recipient text NOT NULL, provider_id text,
      state text NOT NULL DEFAULT 'reserved', created timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(tenant,opportunity,revision,resume,recipient),
      FOREIGN KEY(tenant,resume) REFERENCES workspace.resume_versions(tenant,id)
    )$draft$;
    EXECUTE 'ALTER TABLE workspace.gmail_draft_ops ENABLE ROW LEVEL SECURITY';
    IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='workspace' AND tablename='gmail_draft_ops' AND policyname='private') THEN
      EXECUTE 'CREATE POLICY private ON workspace.gmail_draft_ops TO radar_v3 USING(tenant=workspace.uid()) WITH CHECK(tenant=workspace.uid())';
    END IF;
    EXECUTE 'GRANT SELECT,INSERT,UPDATE ON workspace.gmail_draft_ops TO radar_v3';
    EXECUTE $view$CREATE OR REPLACE VIEW workspace.opportunities WITH(security_invoker=true) AS
      SELECT o.id,o.title,o.company,o.url,o.location,o.seen,o.listed,o.category,
      coalesce((select status from workspace.activities where opportunity=o.id order by id desc limit 1),'New') status
      FROM public.opportunities o WHERE o.category='job' AND EXISTS(
        SELECT FROM public.sources s WHERE s.company=o.company AND s.enabled=1 AND s.kind IN ('greenhouse','lever','lever-eu','ashby','smartrecruiters','workable')
      )$view$;
    EXECUTE $due$CREATE OR REPLACE VIEW public.radar_score_due AS
      SELECT c.tenant,c.heartbeat,c.score_attempt FROM workspace.radar_control c
      WHERE (c.scored_revision IS DISTINCT FROM c.revision OR c.scored_evidence IS NULL OR c.enabled AND (
        c.scored_catalog IS DISTINCT FROM (SELECT coalesce(max(id),0) FROM public.opportunities)
        OR c.scored_evidence IS DISTINCT FROM (SELECT coalesce(max(id),0) FROM public.evidence)
      )) AND c.score_attempt<3 AND (c.score_after IS NULL OR c.score_after<=now())$due$;
  END IF;
END $$;
COMMIT;
