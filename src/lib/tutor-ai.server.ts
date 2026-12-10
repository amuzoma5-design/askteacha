// Shared tutor-model configuration. Keep this in a server-only module so API
// keys never enter the browser bundle.

export const LOVABLE_MODELS = ["google/gemini-3.1-flash-lite", "openai/gpt-5-nano"] as const;
export const OPENAI_MODELS = ["gpt-4o-mini", "gpt-4o"] as const;
export const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.6-flash"] as const;
export const AI_TIMEOUT_MS = 30_000;

export interface TutorToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export type TutorToolResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string; status: number };

function parseToolArguments(data: unknown): unknown | null {
  const args = (data as any)?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) return null;
  if (typeof args === "object") return args;
  try {
    return JSON.parse(args);
  } catch {
    return null;
  }
}

/** Calls Gemini, then OpenAI or the Lovable fallback using the selected key. */
export async function callTutorTool(args: {
  system: string;
  user: string;
  tool: TutorToolDefinition;
  logLabel?: string;
}): Promise<TutorToolResult> {
  const geminiKey = process.env["GEMINI_API_KEY"];
  const openaiKey = process.env["OPENAI_API_KEY"];
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const key = geminiKey || openaiKey || lovableKey;
  if (!key) return { ok: false, error: "AI is not configured yet.", status: 500 };

  const endpoint = geminiKey
    ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    : openaiKey
      ? "https://api.openai.com/v1/chat/completions"
      : "https://ai.gateway.lovable.dev/v1/chat/completions";
  const models = geminiKey ? GEMINI_MODELS : openaiKey ? OPENAI_MODELS : LOVABLE_MODELS;
  let lastError = "Could not build your plan right now.";

  for (const model of models) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    try {
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: args.system },
            { role: "user", content: args.user },
          ],
          tools: [args.tool],
          tool_choice: { type: "function", function: { name: args.tool.function.name } },
        }),
      });

      if (!upstream.ok) {
        const text = await upstream.text();
        if (upstream.status === 429)
          return { ok: false, error: "Too many requests. Please wait a moment.", status: 429 };
        if (upstream.status === 402)
          return { ok: false, error: "AI credits exhausted.", status: 402 };
        lastError = `AI request failed (${upstream.status}).`;
        console.error(args.logLabel ?? "tutor AI error", model, upstream.status, text.slice(0, 300));
        continue;
      }

      const parsed = parseToolArguments(await upstream.json());
      if (parsed) return { ok: true, data: parsed };
      lastError = "No structured guidance from AI.";
    } catch (error) {
      lastError =
        error instanceof Error && error.name === "AbortError"
          ? "Request timed out."
          : "Request failed.";
    } finally {
      clearTimeout(timeout);
    }
  }

  return { ok: false, error: lastError, status: 502 };
}
