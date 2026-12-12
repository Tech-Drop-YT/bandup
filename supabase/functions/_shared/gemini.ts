import { HttpError, requireEnv } from "./http.ts";

/**
 * Gemini REST client. Set GEMINI_API_KEY (required) and optionally GEMINI_MODEL.
 * The default alias always points at Google's current Flash model.
 */
const DEFAULT_MODEL = "gemini-flash-latest";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

export type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

export type GeminiJsonRequest = {
  system: string;
  parts: GeminiPart[];
  temperature?: number;
  /** Abort after this many ms (default 90 s). */
  timeoutMs?: number;
  maxOutputTokens?: number;
};

function stripFences(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}

async function callOnce(req: GeminiJsonRequest): Promise<unknown> {
  const model = Deno.env.get("GEMINI_MODEL") || DEFAULT_MODEL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 90_000);
  try {
    const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": requireEnv("GEMINI_API_KEY") },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: "user", parts: req.parts }],
        generationConfig: {
          temperature: req.temperature ?? 0.2,
          responseMimeType: "application/json",
          maxOutputTokens: req.maxOutputTokens ?? 8192,
        },
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      const retryable = res.status === 429 || res.status >= 500;
      console.error(`[gemini] ${res.status} ${body.slice(0, 500)}`);
      throw new HttpError(retryable ? 503 : 502, retryable ? "ai_busy" : "ai_error", "The AI examiner is busy right now. Please try again in a minute.");
    }
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? "")
      .join("");
    if (!text) {
      console.error("[gemini] empty response", JSON.stringify(data).slice(0, 500));
      throw new HttpError(502, "ai_empty", "The AI examiner returned no result. Please try again.");
    }
    try {
      return JSON.parse(stripFences(text));
    } catch {
      console.error("[gemini] bad JSON", text.slice(0, 500));
      throw new HttpError(502, "ai_bad_json", "The AI examiner returned an unreadable result. Please try again.");
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new HttpError(504, "ai_timeout", "Scoring took too long. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Calls Gemini for a JSON answer, retrying twice on busy/invalid responses. */
export async function geminiJson<T>(req: GeminiJsonRequest): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return (await callOnce(req)) as T;
    } catch (err) {
      lastError = err;
      const retry = err instanceof HttpError && ["ai_busy", "ai_bad_json", "ai_empty"].includes(err.code);
      if (!retry) throw err;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastError;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
