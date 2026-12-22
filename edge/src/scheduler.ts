import type { DB, Env } from "./index.ts";
import { retryDelay } from "./network.ts";
import { companyIntake } from "./company-discovery.ts";
import { publicHiringIntake } from "./public-hiring.ts";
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
  await db`update radar_queue set state='failed' where state='running' and lease<=now() and attempt>=3`;
  const [job] =
    await db`update radar_queue set state='running',attempt=attempt+1,lease=now()+interval '5 minutes' where id=(select id from radar_queue where attempt<3 and (state='queued' and (lease is null or lease<=now()) or state='running' and lease<now()) order by id for update skip locked limit 1) returning id,attempt`;
  if (!job) return 0;
  try {
    const n = await rescore(db, 32, true);
    await db`update radar_queue set state='complete',result=jsonb_build_object('received',${n}::int,'added',${n}::int,'duplicates',0) where id=${job.id} and attempt=${job.attempt} and state='running'`;
    return n;
  } catch (e) {
    await db`update radar_queue set lease=now()+make_interval(secs=>${retryDelay(e, job.attempt)}),state=case when attempt>=3 then 'failed' else 'queued' end where id=${job.id} and attempt=${job.attempt} and state='running'`;
    throw e;
  }
}

const scoreBatch = 32;

export async function scorePending(db: DB) {
  const lease = crypto.randomUUID();
  const [job] =
    await db`update radar_control set score_lease=${lease},score_attempt=score_attempt+1,
    heartbeat=now(),score_after=now()+interval '5 minutes'
    where score_attempt<3 and (score_after is null or score_after<=now())
    returning revision,(select coalesce(max(id),0) from public.opportunities) catalog,
    (select coalesce(max(id),0) from public.evidence) evidence_version,score_attempt`;
  if (!job) return 0;
  try {
    const processed = await rescore(db, scoreBatch, true, lease);
    const done = processed < scoreBatch;
    await db`update radar_control set
      scored_revision=case when ${done} then ${job.revision} else scored_revision end,
      scored_catalog=case when ${done} then ${job.catalog} else scored_catalog end,
      scored_evidence=case when ${done} then ${job.evidence_version} else scored_evidence end,
      score_lease=null,score_attempt=0,score_after=null
      where score_lease=${lease} and revision=${job.revision}`;
    return processed;
  } catch (error) {
    await db`update radar_control set score_lease=null,
      score_after=now()+make_interval(secs=>${retryDelay(error, job.score_attempt)})
      where score_lease=${lease} and revision=${job.revision}`;
    throw error;
  }
}

export async function schedule(db: DB, env: Env, cron: string) {
  const global = await settings(db);
  if (global.maintenance) return;
  const intake = cron.startsWith("0 ");
  const score = cron.startsWith("1 ");
  await db`update public.radar_control set heartbeat=now()`;
  if (intake) {
    await db`with expired as(delete from radar_sessions where expires<now()) delete from radar_flows where expires<now()`;
    if (global.discovery && global.scheduled) {
      await enqueue(db, false, {...global,discoveryLimit:Math.min(12,global.discoveryLimit*3)});
      await discover(db, global);
      if (global.startup) {
        if(new Date().getUTCHours()%2===0) await publicHiringIntake(db);
        else await companyIntake(db);
      }
    }
    return;
  }
  if (!global.discovery || !global.scheduled) return;
  if (score) {
    if (!global.remote) return;
    const candidates =
      await db`select a.*,w.tenant is not null as manual from radar_accounts a
      left join public.radar_score_due d on d.tenant=a.id
      left join public.radar_member_work_due w on w.tenant=a.id
      where not a.disabled and not a.legacy and coalesce(a.overrides->>'discovery','true')<>'false'
      and coalesce(a.overrides->>'remote','true')<>'false' and coalesce(a.overrides->>'scheduled','true')<>'false'
      and (d.tenant is not null or w.tenant is not null)
      order by d.heartbeat nulls first,a.id limit 4`;
    const results = await Promise.allSettled(
      candidates.map(async (actor) => {
        const local = scoped(db, actor.id);
        if (actor.manual) await work(local);
        await scorePending(local);
      }),
    );
    if (results.some(({ status }) => status === "rejected"))
      console.error("scheduled scoring failed");
    const [owner] =
      await db`select * from radar_accounts where legacy and not disabled`;
    if (owner && policy(global, owner as Actor).remote)
      await rescore(scoped(db,owner.id,true), scoreBatch, false, undefined, true);
    return;
  }
  const [budget] = await db`select coalesce(sum(calls),0)::int+
    (select count(*)::int from public.radar_usage where started>now()-interval '24 hours'
     and not exists(select 1 from radar_accounts where legacy)) used from radar_ops`;
  if (budget.used >= 12) return;
  const provider = {
    ...env,
    GROQ_KEY: global.provider === "groq" ? env.GROQ_KEY : undefined,
  };
  const [next] =
    await db`select a.* from radar_accounts a join radar_ops o using(id)
    where not a.disabled and not a.legacy and o.ai
    and coalesce(a.overrides->>'discovery','true')<>'false'
    and coalesce(a.overrides->>'remote','true')<>'false'
    and coalesce(a.overrides->>'scheduled','true')<>'false'
    and o.calls<coalesce((a.overrides->>'aiLimit')::int,${global.aiLimit})
    order by o.calls,o.heartbeat nulls first,a.id limit 1`;
  const supported =
    next &&
    (await qualify(
      scoped(db, next.id),
      {
        ...provider,
        AI_LIMIT: policy(global, next as Actor).aiLimit,
      },
      true,
      global,
    ));
  if (!supported)
    await qualify(
      db,
      { ...provider, AI_LIMIT: Math.min(global.aiLimit, 12) },
      false,
      global,
    );
}
