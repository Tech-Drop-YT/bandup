import { HttpError, requireEnv } from "./http.ts";

/**
 * Gemini REST client. Set GEMINI_API_KEY (required) and optionally:
 *  - GEMINI_MODEL: the first model to try (default gemini-flash-latest).
 *  - GEMINI_FALLBACK_MODELS: comma-separated models to switch to when the first one is
 *    rate-limited, overloaded, slow or missing (default below). Each model has its own
 *    quota, so a 429 on one usually doesn't mean a 429 on the next.
 *
 * Why this file looks the way it does (Dec 14 fixes):
 *  - gemini-flash-latest now points at a Gemini 3 Flash model that "thinks" at a high
 *    level by default, which made scoring take 30-90 s and time out in the app. Every
 *    call now asks for low thinking (thinkingLevel on Gemini 3, thinkingBudget 0 on 2.5).
 *  - One busy model used to fail the whole request with ai_busy (HTTP 503). Calls now
 *    move down the fallback list instead, inside one overall time budget.
 */
const DEFAULT_MODEL = "gemini-flash-latest";
const DEFAULT_FALLBACKS = ["gemini-flash-lite-latest", "gemini-2.5-flash"];
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

export type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

export type GeminiJsonRequest = {
  system: string;
  parts: GeminiPart[];
  temperature?: number;
  /** Longest a single model call may take (default 45 s). */
  timeoutMs?: number;
  /** Total time for every attempt and fallback together (default 75 s). */
  deadlineMs?: number;
  maxOutputTokens?: number;
  /** "minimal" for transcription and short items, "low" (default) for marking. */
  thinking?: "minimal" | "low";
};

function stripFences(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}

function modelChain(): string[] {
  const primary = (Deno.env.get("GEMINI_MODEL") || DEFAULT_MODEL).trim();
  const envFallbacks = Deno.env.get("GEMINI_FALLBACK_MODELS");
  const fallbacks = envFallbacks != null ? envFallbacks.split(",").map((m) => m.trim()).filter(Boolean) : DEFAULT_FALLBACKS;
  return [...new Set([primary, ...fallbacks])];
}

/** Thinking settings per model family: Gemini 2.x takes a token budget, Gemini 3+ and the -latest aliases a level. */
function thinkingConfig(model: string, level: "minimal" | "low"): Record<string, unknown> | null {
  if (/gemini-2\.0/.test(model)) return null; // no thinking at all
  if (/gemini-2\.5/.test(model)) return { thinkingBudget: /pro/.test(model) ? 128 : 0 };
  if (/pro/.test(model) && level === "minimal") return { thinkingLevel: "low" }; // Pro has no "minimal"
  return { thinkingLevel: level };
}

/** Models that rejected our thinking settings: later calls in this instance skip them. */
const noThinking = new Set<string>();

type Attempt = { model: string; timeoutMs: number };

async function callOnce(req: GeminiJsonRequest, { model, timeoutMs }: Attempt): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const thinking = noThinking.has(model) ? null : thinkingConfig(model, req.thinking ?? "low");
  const started = Date.now();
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
          ...(thinking ? { thinkingConfig: thinking } : {}),
        },
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.warn(`[gemini] ${model} HTTP ${res.status} after ${Date.now() - started} ms: ${body.slice(0, 400)}`);
      if (res.status === 400 && thinking && /thinking/i.test(body)) {
        noThinking.add(model);
        throw new HttpError(502, "ai_retry_plain", "Retrying without thinking settings.");
      }
      if (res.status === 404) throw new HttpError(502, "ai_model_missing", `Model ${model} is not available.`);
      if (res.status === 429 || res.status >= 500) throw new HttpError(503, "ai_busy", "The AI examiner is busy right now. Please try again in a minute.");
      throw new HttpError(502, "ai_error", "The AI examiner couldn't read this request. Please try again.");
    }
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.filter((p: { thought?: boolean }) => !p.thought)
      ?.map((p: { text?: string }) => p.text ?? "")
      .join("");
    if (!text) {
      console.warn(`[gemini] ${model} empty response`, JSON.stringify(data).slice(0, 400));
      throw new HttpError(502, "ai_empty", "The AI examiner returned no result. Please try again.");
    }
    try {
      const parsed = JSON.parse(stripFences(text));
      console.log(`[gemini] ${model} ok in ${Date.now() - started} ms`);
      return parsed;
    } catch {
      console.warn(`[gemini] ${model} bad JSON`, text.slice(0, 400));
      throw new HttpError(502, "ai_bad_json", "The AI examiner returned an unreadable result. Please try again.");
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      console.warn(`[gemini] ${model} timed out after ${timeoutMs} ms`);
      throw new HttpError(504, "ai_timeout", "The AI examiner took too long. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const RETRYABLE = new Set(["ai_busy", "ai_timeout", "ai_empty", "ai_bad_json", "ai_model_missing", "ai_retry_plain"]);

/**
 * Calls Gemini for a JSON answer. Tries the primary model, then each fallback, within
 * one overall deadline. A bad-JSON or empty answer gets one more go on the same model;
 * busy, slow or missing models move straight on to the next one.
 */
export async function geminiJson<T>(req: GeminiJsonRequest): Promise<T> {
  const deadline = Date.now() + (req.deadlineMs ?? 75_000);
  const perCall = req.timeoutMs ?? 45_000;
  const queue = modelChain();
  let lastError: unknown = new HttpError(503, "ai_busy", "The AI examiner is busy right now. Please try again in a minute.");
  const sameModelRetries = new Map<string, number>();

  while (queue.length > 0) {
    const remaining = deadline - Date.now();
    if (remaining < 3000) break;
    const model = queue[0];
    try {
      return (await callOnce(req, { model, timeoutMs: Math.min(perCall, remaining) })) as T;
    } catch (err) {
      lastError = err;
      const code = err instanceof HttpError ? err.code : "";
      if (!RETRYABLE.has(code)) throw err;
      const retries = sameModelRetries.get(model) ?? 0;
      const retrySame = code === "ai_retry_plain" || ((code === "ai_bad_json" || code === "ai_empty") && retries < 1);
      if (retrySame) {
        sameModelRetries.set(model, retries + 1);
        continue;
      }
      queue.shift();
      if (code === "ai_busy" && queue.length > 0) await new Promise((r) => setTimeout(r, 400));
    }
  }
  if (lastError instanceof HttpError && lastError.code === "ai_retry_plain") {
    throw new HttpError(503, "ai_busy", "The AI examiner is busy right now. Please try again in a minute.");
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
