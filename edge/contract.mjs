import { z } from "zod";
import { routes, matrix } from "./src/admin.ts";
import { writeFileSync } from "node:fs";
import SwaggerParser from "@apidevtools/swagger-parser";
const base = "https://clientradar-v3.clientradar-y8f.workers.dev/api/v1/admin";
const spec = {
  openapi: "3.1.0",
  info: { title: "ClientRadar Administration", version: "1.0.0" },
  servers: [{ url: base }],
  paths: {},
  components: {
    securitySchemes: {
      session: { type: "apiKey", in: "cookie", name: "__Host-radar" },
    },
  },
  security: [{ session: [] }],
};
const collection = {
  info: {
    name: "ClientRadar Administration v1",
    schema:
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  variable: [
    { key: "base", value: base },
    { key: "account", value: "" },
  ],
  item: [],
};
const examples = {
  users: { id: "{{account}}", disabled: true },
  permissions: { id: "{{account}}", denied: ["logs.read"] },
  roles: { id: "{{account}}", role: "support" },
  entitlements: { id: "{{account}}", overrides: { aiLimit: 2 } },
  jobs: { account: "{{account}}", id: 1, state: "paused" },
  settings: { changes: { announcement: "Maintenance Sunday" } },
};
const content = (s) => {
  const { $schema, ...schema } = z.toJSONSchema(s);
  return { "application/json": { schema } };
};
const error = z.object({ error: z.string() });
for (const [key, { body, response, permission }] of Object.entries(routes)) {
  const [method, path] = key.split(" ");
  const op = {
    operationId: method.toLowerCase() + "_" + path,
    summary: key,
    description: "Requires " + permission + " and login within 15 minutes.",
    "x-permission": permission,
    responses: { 200: { description: "Success", content: content(response) } },
  };
  for (const [code, description] of Object.entries({
    400: "Invalid JSON, headers or query",
    401: "Login required",
    403: "Origin, CSRF, freshness or permission",
    404: "Unknown route or account",
    409: "State changed or protected account",
    422: "Schema or provider validation",
    429: "Rate limited",
    503: "Service unavailable",
  }))
    op.responses[code] = { description, content: content(error) };
  if (body) op.requestBody = { required: true, content: content(body) };
  else if (
    ["users", "jobs", "sources", "audit", "errors", "security"].includes(path)
  )
    op.parameters = ["q", "limit", "offset"].map((name) => ({
      name,
      in: "query",
      schema:
        name === "q"
          ? { type: "string", maxLength: 80 }
          : {
              type: "integer",
              minimum: name === "limit" ? 1 : 0,
              maximum: name === "limit" ? 100 : 100000,
              default: name === "limit" ? 25 : 0,
            },
    }));
  (spec.paths["/" + path] ??= {})[method.toLowerCase()] = op;
  collection.item.push({
    name: key,
    request: {
      method,
      url: "{{base}}/" + path,
      header: [
        { key: "X-Radar", value: "1" },
        { key: "Origin", value: new URL(base).origin },
        { key: "Content-Type", value: "application/json" },
      ],
      ...(body
        ? {
            body: {
              mode: "raw",
              raw: JSON.stringify(
                { ...examples[path], confirm: "REPLACE_BEFORE_SENDING" },
                null,
                2,
              ),
            },
          }
        : {}),
    },
  });
}
const save = (file, data) =>
  writeFileSync(
    new URL("../docs/admin/" + file, import.meta.url),
    JSON.stringify(data, null, 2) + "\n",
  );
save("openapi.json", spec);
save("postman.json", collection);
await SwaggerParser.validate(
  new URL("../docs/admin/openapi.json", import.meta.url).pathname.replace(
    /^\/([a-z]:)/i,
    "$1",
  ),
);
console.log(
  Object.keys(routes).length,
  "admin operations validated",
  Object.keys(matrix),
);
