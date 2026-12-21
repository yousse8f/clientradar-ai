/** Browser only. Use the same site as the API or a trusted same-origin reverse proxy. */
export type Role = "user" | "support" | "platform" | "super";
type Page<T> = { items: T[]; offset: number; limit: number };
type Switch =
  | "cv"
  | "portfolio"
  | "discovery"
  | "remote"
  | "startup"
  | "freelance"
  | "integrations"
  | "emailGeneration"
  | "sending"
  | "reports"
  | "scheduled"
  | "google";
type Quotas = { aiLimit: number; discoveryLimit: number };
type Entitlements = Partial<Record<Switch, boolean> & Quotas>;
type Settings = Required<Entitlements> & {
  registration: boolean;
  maintenance: boolean;
  announcement: string;
  hours: number[];
  disabledSources: number[];
  plans: (Quotas & { name: string })[];
  provider: "workers-ai" | "groq";
  model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" | "openai/gpt-oss-20b";
};
type Log = Page<{
  id: number;
  actor: string | null;
  target: string | null;
  action: string;
  created: string;
}>;
type Usage = { jobs: number; calls: number };
type Get = {
  overview: Usage & { users: number; disabled: number };
  users: Page<
    Usage & {
      id: string;
      role: Role;
      disabled: boolean;
      overrides: Entitlements & { denied?: string[] };
      created: string;
    }
  >;
  permissions: Record<Role, string[]>;
  health: { database: boolean; heartbeat: string | null };
  settings: Settings;
  sources: Page<{ id: number; board: string; enabled: boolean }>;
  jobs: Page<{
    account: string;
    id: number;
    state: string;
    attempt: number;
    slot: string;
  }>;
  audit: Log;
  security: Log;
  errors: Log;
};
type Patch = {
  permissions: { id: string; denied: string[] };
  users: { id: string; disabled: boolean };
  roles: { id: string; role: Role };
  entitlements: { id: string; overrides: Entitlements };
  settings: { changes: Partial<Settings> };
  jobs: {
    account: string;
    id: number;
    state: "paused" | "cancelled" | "queued";
  };
};
export function administration(base = "/api/v1/admin") {
  async function send<T>(path: string, body?: object): Promise<T> {
    const res = await fetch(base + "/" + path, {
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      method: body ? "PATCH" : "GET",
      headers: {
        "X-Radar": "1",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await res.json();
    if (!res.ok)
      throw Object.assign(new Error(result.error || "service"), {
        status: res.status,
      });
    return result;
  }
  return {
    get<K extends keyof Get>(
      path: K,
      query: { offset?: number; limit?: number; q?: string } = {},
    ) {
      return send<Get[K]>(
        path +
          "?" +
          new URLSearchParams(
            Object.entries(query).map(([k, v]) => [k, String(v)]),
          ),
      );
    },
    patch<K extends keyof Patch>(
      path: K,
      body: Patch[K] & { confirm: "CONFIRM" },
    ) {
      return send<{ ok: true }>(path, body);
    },
  };
}
