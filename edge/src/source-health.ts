import { reason, SourceError, retryDelay } from "./network.ts";
import type { DB } from "./index.ts";

export function sourceDelay(
  key: string,
  error: unknown,
  attempt: number,
  random = Math.random,
) {
  const base =
    error instanceof SourceError && error.status === 429
      ? key === "ted"
        ? 6 * 3600
        : 1800
      : error instanceof SourceError &&
          [401, 403, 404, 410].includes(error.status)
        ? 86400
        : 1800;
  return Math.max(
    retryDelay(error, attempt, random),
    Math.min(base * 2 ** Math.min(4, attempt - 1), 172800),
  );
}

export async function sourceOutcome(
  db: DB,
  key: string,
  job: { id: number; attempt: number },
  outcome: { ok: true; cursor?: string } | { ok: false; error: unknown },
) {
  if (outcome.ok) {
    await db`insert into public.source_health(key,next_at,successes,last_success,cursor)
      select ${key},now()+make_interval(secs=>${key === "ted" ? 21600 : 14400}),1,now(),${outcome.cursor ?? null}
      where exists(select 1 from radar_queue where id=${job.id} and attempt=${job.attempt} and state='complete')
      on conflict(key) do update set successes=source_health.successes+1,last_success=now(),
      next_at=excluded.next_at,cursor=coalesce(excluded.cursor,source_health.cursor),consecutive_failures=0,last_failure=null,updated=now()`;
    return;
  }
  const category = reason(outcome.error);
  const minimum = sourceDelay(key, outcome.error, job.attempt);
  await db`with failed as (
    update radar_queue set state='failed',lease=null,result=coalesce(result,'{}'::jsonb)||jsonb_build_object('error',${category}::text)
    where id=${job.id} and attempt=${job.attempt} and state='running' returning id)
    insert into public.source_health(key,next_at,consecutive_failures,failures,last_failure)
    select ${key},now()+make_interval(secs=>${minimum}),1,1,${category} from failed
    on conflict(key) do update set
      next_at=greatest(excluded.next_at,now()+make_interval(secs=>least(172800,1800*power(2,least(7,source_health.consecutive_failures)))::int)),
      consecutive_failures=source_health.consecutive_failures+1,failures=source_health.failures+1,
      last_failure=excluded.last_failure,updated=now()`;
}
