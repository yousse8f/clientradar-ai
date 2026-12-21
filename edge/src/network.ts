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
