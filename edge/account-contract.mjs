import { z } from "zod";
import { commands } from "./src/account.ts";
import { writeFileSync } from "node:fs";
import SwaggerParser from "@apidevtools/swagger-parser";
const spec = {
  openapi: "3.1.0",
  info: {
    title: "ClientRadar private account API",
    version: "1.0.0",
    description:
      "Personal workspace only. Same-origin browser session. Security operations, export and integration changes require sign-in within 15 minutes. No administrative impersonation.",
  },
  servers: [{ url: "https://clientradar-v3.clientradar-y8f.workers.dev/api" }],
  security: [{ session: [] }],
  components: {
    securitySchemes: {
      session: { type: "apiKey", in: "cookie", name: "__Host-radar" },
    },
  },
  paths: {},
};
const json = (s) => ({ "application/json": { schema: z.toJSONSchema(s) } });
function route(name, summary, output, input) {
  const op = {
    summary,
    responses: {
      200: { description: "Success", content: json(output) },
      default: {
        description:
          "401 session missing or revoked, 403 authorization or recent login, 404 missing, 409 conflict, 413 size, 422 invalid, 429 limit, 503 provider",
        content: json(z.union([z.object({ error: z.string() }), z.null()])),
      },
    },
  };
  if (input) {
    op.parameters = [
      {
        in: "header",
        name: "X-Radar",
        required: true,
        schema: { type: "string", enum: ["1"] },
      },
    ];
    op.requestBody = { required: true, content: json(input) };
  }
  const path = (spec.paths["/" + name] ??= {});
  path[input ? "post" : "get"] = op;
}
const ok = z.literal(true),
  text = z.string(),
  flag = z.boolean(),
  obj = z.looseObject({}),
  array = z.array(obj);
const common = {
  preferences: commands.preferences,
  avatar: text.nullable(),
  requested: text.nullable(),
};
const device = z.object({
  id: z.uuid(),
  label: text,
  seen: text,
  expires: text,
  current_device: flag,
});
const sessions = {
  sessions: z.array(device),
  activity: z.array(z.object({ action: text, created: text })),
};
const review = { summary: text, reviewed: text };
route(
  "account",
  "Private account, device and integration status",
  z.object({
    ...common,
    ...sessions,
    method: z.enum(["email", "google"]),
    github: flag,
    githubReady: flag,
    fresh: flag,
    legacy: flag,
  }),
);
route(
  "account/export",
  "Download private records excluding secrets and credentials",
  z.object({
    ...common,
    ...sessions,
    email: text,
    profile: obj,
    ...Object.fromEntries(
      "items activities reminders notes reports reviews matches usage jobs connections"
        .split(" ")
        .map((k) => [k, array]),
    ),
  }),
);
route(
  "account/reviews",
  "Up to 100 recent project reviews",
  z.array(z.object({ ...review, fingerprint: text })),
);
const actions = {
  preferences: "Merge preferences",
  avatar: "Replace JPEG avatar or remove with null",
  password: "Change password and revoke all sessions",
  "setup-start": "Start verified Google-only password setup",
  "setup-finish": "Verify code and password and keep Google linked",
  "email-start": "Request code at new address",
  "email-finish": "Verify code and recheck provider identity",
  revoke: "Revoke another device or omit id for all others",
  deletion: "Request manual account deletion",
  review: "Analyze one own project with explicit consent and quota",
};
for (const [k, v] of Object.entries(commands))
  route("account/" + k, actions[k], k === "review" ? z.object(review) : ok, v);
for (const k of [
  "github",
  "github-disconnect",
  "gmail",
  "disconnect",
  "link",
  "unlink",
])
  route(
    "auth/" + k,
    k,
    ["github", "gmail", "link"].includes(k) ? z.object({ url: z.url() }) : ok,
    z.strictObject({}),
  );
route(
  "summary",
  "Dashboard and current account preferences",
  z.looseObject({
    ...common,
    personal: obj,
    system: obj,
    metrics: obj,
    features: obj,
    queue: array,
    googleOnly: flag,
    linked: flag,
  }),
);
const profile = z.looseObject({
  fullName: text.optional(),
  title: text.optional(),
  country: text.optional(),
  bio: text.optional(),
  proficiency: text.optional(),
  versions: array.max(8),
  work: z
    .array(
      z.looseObject({
        name: text.min(1),
        thumbnail: text.max(90000).optional(),
        updated: text.optional(),
      }),
    )
    .max(60),
});
route("profile", "Current professional profile", profile.partial());
route(
  "details",
  "Save full profile and schedule rescoring within limits",
  ok,
  profile,
);
await SwaggerParser.validate(spec);
writeFileSync(
  new URL("../docs/account.openapi.json", import.meta.url),
  JSON.stringify(spec, null, 2) + "\n",
);
console.log(Object.keys(spec.paths).length, "personal routes validated");
