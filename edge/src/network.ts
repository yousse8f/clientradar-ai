export async function request(url: string, init: RequestInit, ms = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: "manual",
    });
  } finally {
    clearTimeout(timer);
  }
}

export function reason(error: unknown) {
  if (!(error instanceof Error)) return "unknown";
  const code = String((error as any).code || "");
  if (/^[0-9A-Z]{5}$/.test(code)) return "database-" + code;
  if (/^HTTP [0-9]{3}$/.test(error.message)) return error.message;
  if (error.name === "AiError" || error.name === "InferenceUpstreamError")
    return (
      "inference-" + (error.message.match(/\b[0-9]{3,5}\b/)?.[0] || "error")
    );
  if (error instanceof SyntaxError) return "invalid-response";
  if (error.name === "AbortError") return "timeout";
  if (error instanceof TypeError) return "transport-or-format";
  return "validation";
}

export class SourceError extends Error {
  readonly waitSeconds: number;
  readonly status: number;
  constructor(response: Response) {
    super("HTTP " + response.status);
    this.status = response.status;
    const header = response.headers.get("Retry-After");
    const seconds =
      header && /^\d+$/.test(header)
        ? Number(header)
        : header
          ? Math.ceil((Date.parse(header) - Date.now()) / 1000)
          : 0;
    this.waitSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  }
}

export function retryDelay(
  error: unknown,
  attempt: number,
  random = Math.random,
) {
  const backoff = Math.min(3600, 30 * 2 ** Math.max(0, attempt - 1));
  const provider = error instanceof SourceError ? error.waitSeconds : 0;
  return Math.min(
    2147483000,
    Math.max(provider, backoff) + Math.floor(random() * 30),
  );
}

export async function sourceJson(
  url: string,
  init: RequestInit,
  limit = 2_500_000,
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const response = await fetch(url, {
      ...init,
      redirect: "manual",
      signal: controller.signal,
    });
    if (!response.ok) throw new SourceError(response);
    if (Number(response.headers.get("content-length")) > limit)
      throw Error("source size");
    reader = response.body?.getReader();
    if (!reader) throw Error("source body");
    let size = 0;
    const decoder = new TextDecoder();
    const chunks: string[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw Error("source size");
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return JSON.parse(chunks.join(""));
  } finally {
    if (reader) void reader.cancel().catch(() => {});
    controller.abort();
    clearTimeout(timeout);
  }
}
