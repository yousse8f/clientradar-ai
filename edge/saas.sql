BEGIN;
SET LOCAL lock_timeout='3s';
CREATE SCHEMA IF NOT EXISTS workspace;
CREATE TABLE IF NOT EXISTS radar_accounts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject text UNIQUE NOT NULL,
 email text UNIQUE NOT NULL, google text UNIQUE, role text NOT NULL DEFAULT 'user' CHECK(role IN ('user','support','platform','super')),
 disabled boolean NOT NULL DEFAULT false, legacy boolean NOT NULL DEFAULT false, overrides jsonb NOT NULL DEFAULT '{}',
 created timestamptz DEFAULT now(), invalid_before timestamptz DEFAULT '-infinity');
CREATE UNIQUE INDEX IF NOT EXISTS only_legacy ON radar_accounts(legacy) WHERE legacy;
CREATE TABLE IF NOT EXISTS radar_settings(key text PRIMARY KEY,value jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS radar_events(id serial PRIMARY KEY, actor uuid, action text NOT NULL,target text,kind text DEFAULT 'audit',created timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS radar_kind ON radar_events(kind,id desc);
CREATE TABLE IF NOT EXISTS radar_flows(hash text PRIMARY KEY, purpose text, nonce text, verifier text, account uuid REFERENCES radar_accounts, expires timestamptz);
CREATE TABLE IF NOT EXISTS radar_sessions(hash text PRIMARY KEY,account uuid REFERENCES radar_accounts, created timestamptz DEFAULT now(),expires timestamptz);
GRANT SELECT, INSERT, UPDATE ON radar_accounts,radar_settings TO radar_v3;
GRANT SELECT, INSERT ON radar_events TO radar_v3;
GRANT USAGE ON SEQUENCE radar_events_id_seq TO radar_v3;
GRANT SELECT,INSERT,DELETE ON radar_flows,radar_sessions TO radar_v3;
CREATE OR REPLACE FUNCTION workspace.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('radar.uid',true),'')::uuid $$;
SET LOCAL search_path=workspace,public;
CREATE TABLE IF NOT EXISTS workspace.profiles(tenant uuid PRIMARY KEY DEFAULT uid() REFERENCES radar_accounts,owner int DEFAULT 1,details json DEFAULT '{}');
CREATE TABLE IF NOT EXISTS workspace.radar_control(tenant uuid PRIMARY KEY DEFAULT uid() REFERENCES radar_accounts,enabled boolean DEFAULT false,ai boolean DEFAULT false,heartbeat timestamptz,revision int DEFAULT 1);
CREATE TABLE IF NOT EXISTS workspace.radar_fit(tenant uuid DEFAULT uid() REFERENCES radar_accounts,opportunity int,revision int,fit jsonb,analysis jsonb,checked timestamptz DEFAULT now(),PRIMARY KEY(tenant,opportunity));
CREATE TABLE IF NOT EXISTS workspace.activities(tenant uuid DEFAULT uid() NOT NULL REFERENCES radar_accounts,id serial PRIMARY KEY,created timestamptz,opportunity int,status text,note text);
CREATE INDEX IF NOT EXISTS tenant_activity ON workspace.activities(tenant,opportunity,id DESC);
CREATE TABLE IF NOT EXISTS workspace.followups(tenant uuid DEFAULT uid() NOT NULL REFERENCES radar_accounts,id serial PRIMARY KEY,created timestamptz,opportunity int,due date,closed int);
CREATE TABLE IF NOT EXISTS workspace.reports(tenant uuid DEFAULT uid() NOT NULL REFERENCES radar_accounts,id serial PRIMARY KEY,created timestamptz,period text,data json);
CREATE TABLE IF NOT EXISTS workspace.radar_queue(tenant uuid DEFAULT uid() NOT NULL REFERENCES radar_accounts,id serial PRIMARY KEY,source int,slot timestamptz DEFAULT now(),state text DEFAULT 'queued',attempt int DEFAULT 0,lease timestamptz,result jsonb);
CREATE UNIQUE INDEX IF NOT EXISTS single_run ON workspace.radar_queue(tenant) WHERE state in ('queued','running','paused');
CREATE TABLE IF NOT EXISTS workspace.radar_usage(tenant uuid DEFAULT uid() NOT NULL REFERENCES radar_accounts,id serial PRIMARY KEY,provider text,started timestamptz DEFAULT now(),opportunity int,notice text,tokens int,status text DEFAULT 'reserved',remaining text,failure text);
CREATE UNIQUE INDEX IF NOT EXISTS ai_minute ON workspace.radar_usage(date_trunc('minute',started at time zone 'UTC'));
CREATE TABLE IF NOT EXISTS workspace.annotations(tenant uuid DEFAULT uid() REFERENCES radar_accounts,notice text,note text,due date,PRIMARY KEY(tenant,notice));
CREATE TABLE IF NOT EXISTS workspace.mailboxes(tenant uuid DEFAULT uid() REFERENCES radar_accounts,provider text,cipher text NOT NULL,PRIMARY KEY(tenant,provider));
CREATE TABLE IF NOT EXISTS workspace.items(tenant uuid DEFAULT uid() NOT NULL REFERENCES radar_accounts,id serial PRIMARY KEY,kind text NOT NULL,body text NOT NULL,created timestamptz DEFAULT now());
DO $$ DECLARE rel text;
BEGIN
FOREACH rel IN ARRAY ARRAY['profiles','radar_control','radar_fit','activities','followups','reports','radar_queue','radar_usage','annotations','mailboxes','items'] LOOP
 EXECUTE format('ALTER TABLE workspace.%I ENABLE ROW LEVEL SECURITY',rel);
 IF NOT EXISTS(SELECT FROM pg_policies WHERE schemaname='workspace' AND tablename=rel AND policyname='private') THEN
 EXECUTE format('CREATE POLICY private ON workspace.%I TO radar_v3 USING(tenant=workspace.uid()) WITH CHECK(tenant=workspace.uid())',rel);
 END IF;
END LOOP;
END $$;
-- Explicit projection. Never inherit legacy CRM, direct contacts or analysis.
CREATE OR REPLACE VIEW workspace.opportunities WITH(security_invoker=true) AS
 SELECT o.id,o.title,o.company,o.url,o.location,o.seen,o.listed,o.category,
 coalesce((select status from workspace.activities where opportunity=o.id order by id desc limit 1),'New') status
 FROM public.opportunities o WHERE o.category='job' AND EXISTS(SELECT FROM public.sources s WHERE s.company=o.company AND s.enabled=1 AND s.kind='greenhouse');
CREATE OR REPLACE VIEW workspace.radar_tenders WITH(security_invoker=true) AS
 SELECT t.notice,t.buyer,t.country,t.title,t.deadline,t.published,t.site,t.excerpt,t.checked,null::jsonb analysis,a.note,a.due FROM public.radar_tenders t LEFT JOIN workspace.annotations a USING(notice);
CREATE OR REPLACE VIEW workspace.contacts AS SELECT company,channel,url,status,checked,id FROM public.contacts WHERE false;
GRANT USAGE ON SCHEMA workspace TO radar_v3;
GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA workspace TO radar_v3;
GRANT DELETE ON workspace.mailboxes,workspace.items TO radar_v3;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA workspace TO radar_v3;
-- Operational projections intentionally bypass tenant filtering. Never include content.
CREATE OR REPLACE VIEW public.radar_ops AS
 SELECT a.id,a.legacy,a.disabled,c.enabled,c.ai,c.heartbeat,
 case when a.legacy then (select count(*)::int from public.radar_usage where started>now()-interval '24 hours') else
 (select count(*)::int from workspace.radar_usage u where u.tenant=a.id and started>now()-interval '24 hours') end calls, case when a.legacy then (select count(*)::int from public.radar_queue where slot>now()-interval '24 hours') else
 (select count(*)::int from workspace.radar_queue q where q.tenant=a.id and slot>now()-interval '24 hours') end jobs
 FROM public.radar_accounts a LEFT JOIN workspace.radar_control c ON c.tenant=a.id;
CREATE OR REPLACE VIEW public.radar_jobs AS SELECT tenant,id,state,slot,attempt FROM workspace.radar_queue;
GRANT SELECT ON public.radar_ops,public.radar_jobs TO radar_v3;
COMMIT;