import type { DB, Env } from "./index.ts";
import { preferencesFor } from "./account.ts";
import { settings, scoped, policy, type Actor } from "./platform.ts";
import { enqueue, discover, rescore, qualify } from "./jobs.ts";
export async function queue(db: DB, rules: any) {
  if (!rules.remote || !rules.discovery) return false;
  return (
    (
      await db`insert into radar_queue(slot) select now() where (select count(*) from radar_queue where slot>now()-interval '24 hours')<${rules.discoveryLimit} on conflict do nothing returning id`
    ).length > 0
  );
}
export async function work(db: DB) {
  const [job] =
    await db`update radar_queue set state='running',attempt=attempt+1,lease=now()+interval '5 minutes' where state='queued' or state='running' and lease<now() returning id,attempt`;
  if (!job) return 0;
  try {
    const n = await rescore(db, 6, true);
    await db`update radar_queue set state='complete',result=jsonb_build_object('received',${n}::int,'added',${n}::int,'duplicates',0) where id=${job.id} and attempt=${job.attempt} and state='running'`;
    return n;
  } catch (e) {
    await db`update radar_queue set state=case when attempt>=3 then 'failed' else 'queued' end where id=${job.id} and attempt=${job.attempt} and state='running'`;
    throw e;
  }
}
export async function schedule(db: DB, env: Env, cron: string) {
  const global = await settings(db);
  if (global.maintenance) return;
  const [owner] = await db`select * from radar_accounts where legacy`;
  const rules = owner
    ? policy(global, owner as Actor)
    : { ...global, aiLimit: 12, discoveryLimit: 24 };
  const [safe] =
    await db`update radar_control set heartbeat=now() where (select count(*) from users)=1 and exists(select from profiles where owner=1) returning singleton`;
  if (!safe) return;
  const intake = cron.startsWith("0 "),
    score = cron.startsWith("1 ");
  if (intake)
    await db`with expired as(delete from radar_sessions where expires<now()) delete from radar_flows where expires<now()`;
  const provider = {
    ...env,
    GROQ_KEY: global.provider === "groq" ? env.GROQ_KEY : undefined,
  };
  const [budget] =
    await db`select coalesce(sum(calls),0)::int used from radar_ops`;
  const live = !owner?.disabled && rules.discovery && rules.scheduled;
  if (live && intake && owner) {
    const prefs = await preferencesFor(scoped(db, owner.id, true));
    if (prefs.preferences.frequency === "daily")
      rules.hours = rules.hours.slice(0, 1);
  }
  if (live && intake) {
    await enqueue(db, false, rules);
    await discover(db, rules);
  }
  if (live && score && rules.remote) await rescore(db);
  const [next] =
    await db`select a.*,o.enabled,o.ai from radar_accounts a join radar_ops o using(id) where not a.disabled and not a.legacy and (o.enabled or o.ai or exists(select from radar_jobs where tenant=a.id and state in ('queued','running'))) order by o.heartbeat nulls first,a.id limit 1`;
  if (
    !intake &&
    !score &&
    budget.used < 12 &&
    live &&
    (!next?.ai || new Date().getUTCHours() % 2 === 0)
  ) {
    await qualify(db, { ...provider, AI_LIMIT: rules.aiLimit }, false, rules);
    return;
  }
  if (!next || intake) return;
  const local = scoped(db, next.id),
    r = policy(global, next as Actor);
  if (score) {
    const prefs = await preferencesFor(local);
    if (prefs.preferences.frequency === "daily") r.hours = r.hours.slice(0, 1);
    await local`update radar_control set heartbeat=now()`;
    if (r.discovery && r.remote && r.scheduled) {
      if (next.enabled && r.hours.includes(new Date().getUTCHours()))
        await queue(local, r);
      await work(local);
    }
  } else if (next.ai && r.discovery && r.scheduled && budget.used < 12)
    await qualify(local, { ...provider, AI_LIMIT: r.aiLimit }, true, r);
}
