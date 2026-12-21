// An offline schema explorer. Only loopback and a random per-run URL can access it.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
const spec = JSON.parse(readFileSync(new URL("openapi.json", import.meta.url)));
const key = "/" + randomUUID();
const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const page =
  "<!doctype html><meta charset=utf-8><title>ClientRadar Admin API</title><style>body{font:16px system-ui;max-width:880px;margin:48px auto;background:#f4f8f8;color:#10383d}summary{padding:16px;background:white;cursor:pointer;border-bottom:1px solid #ccd}pre{overflow:auto;padding:16px}b{float:right;color:#087561}</style><h1>ClientRadar Admin API v1</h1><p>Expand an operation for parameters, schemas and errors. All require a recent administrator session.</p>" +
  Object.entries(spec.paths)
    .flatMap(([path, ops]) =>
      Object.entries(ops).map(
        ([method, op]) =>
          "<details><summary><b>" +
          escape(op["x-permission"]) +
          "</b>" +
          method.toUpperCase() +
          " " +
          escape(path) +
          "</summary><pre>" +
          escape(JSON.stringify(op, null, 2)) +
          "</pre></details>",
      ),
    )
    .join("");
const server = createServer((req, res) => {
  if (
    req.url !== key ||
    req.method !== "GET" ||
    req.headers.host !== "127.0.0.1:" + server.address().port
  ) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, {
    "Content-Type": "text/html;charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  });
  res.end(page);
}).listen(0, "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + server.address().port + key),
);
