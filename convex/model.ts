// Claude Haiku 5.5 through the Anthropic Messages API. Call it only from Convex
// actions: they alone can fetch, and only Convex holds the API key.
//
//   const { data, usage, error } = await generateJSON({
//     system,    // trusted instructions
//     input,     // text blocks of one user turn; untrusted text goes here only
//     schema,    // z.object() without transforms; the reply is checked against it
//     maxTokens, // hard cap on billed output tokens
//   });
//
// Provider failures never throw. When data is null, use the template text. error is
// a fixed code that is safe to log: it never holds the key or a provider response.
// usage counts the tokens Anthropic reported, including replies that failed the
// schema. After a timeout it is zero, although Anthropic may still bill the call.
// One call takes at most 20 seconds, including one retry on 429 or 5xx.
//
// Convex env: ANTHROPIC_API_KEY turns generation on. MODEL_ENABLED is the kill
// switch: any value other than "true" turns generation off. Check modelEnabled()
// before scheduling work that only makes sense with a model. ANTHROPIC_BASE_URL
// points tests at a mock server; anything but http://127.0.0.1 or http://localhost
// is ignored, so the key can only leave this machine for Anthropic.
import { z } from "zod";
import { guardrails, unsafe } from "./guard.ts";

export type Usage = { inputTokens: number; outputTokens: number };
export type ModelError =
  | "disabled"
  | "timeout"
  | "network"
  | `http_${number}`
  | "refusal"
  | "max_tokens"
  | "invalid_output"
  | "unsafe_output";
export type ModelResult<T> =
  | { data: T; usage: Usage; error: null }
  | { data: null; usage: Usage; error: ModelError };

export const modelEnabled = () =>
  !!process.env.ANTHROPIC_API_KEY &&
  (process.env.MODEL_ENABLED ?? "true") === "true";

function endpoint() {
  const base = process.env.ANTHROPIC_BASE_URL ?? "";
  const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base);
  return `${local ? base : "https://api.anthropic.com"}/v1/messages`;
}

const message = z.object({
  stop_reason: z.string(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }),
});

// Anthropic rejects or ignores these keywords. Claude reads them in the
// description instead, and zod enforces them on the reply.
const limits = [
  "minLength",
  "maxLength",
  "pattern",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minItems",
  "maxItems",
] as const;
function outputSchema(schema: z.ZodType) {
  const { $schema, ...json } = z.toJSONSchema(schema, {
    override: ({ jsonSchema }) => {
      const rules = limits.filter((key) => key in jsonSchema);
      if (!rules.length) return;
      jsonSchema.description = [
        jsonSchema.description,
        `{${rules.map((key) => `${key}: ${jsonSchema[key]}`).join(", ")}}`,
      ]
        .filter(Boolean)
        .join(" ");
      for (const key of rules) delete jsonSchema[key];
    },
  });
  return json;
}

export async function generateJSON<T>({
  system,
  input,
  schema,
  maxTokens,
}: {
  system: string;
  input: string[];
  schema: z.ZodType<T>;
  maxTokens: number;
}): Promise<ModelResult<T>> {
  let usage: Usage = { inputTokens: 0, outputTokens: 0 };
  const fail = (error: ModelError) => ({ data: null, usage, error });
  if (!modelEnabled()) return fail("disabled");
  system += guardrails;
  const deadline = Date.now() + 20000;
  const signal = AbortSignal.timeout(20000);
  const send = () =>
    fetch(endpoint(), {
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
        "x-api-key": process.env.ANTHROPIC_API_KEY!,
      },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: maxTokens,
        // Thinking counts toward max_tokens and could use it up before any text.
        thinking: { type: "disabled" },
        output_config: {
          effort: "low",
          format: { type: "json_schema", schema: outputSchema(schema) },
        },
        system,
        messages: [
          {
            role: "user",
            content: input.map((text) => ({ type: "text", text })),
          },
        ],
      }),
    });
  let body: unknown;
  try {
    let response = await send();
    const wait = Number(response.headers.get("retry-after") ?? 1);
    if (
      (response.status === 429 || response.status >= 500) &&
      response.headers.get("x-should-retry") !== "false" &&
      wait <= 5 &&
      Date.now() + wait * 1000 < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      response = await send();
    }
    if (!response.ok) return fail(`http_${response.status}`);
    body = await response.json();
  } catch (cause) {
    // Return only a code: a fetch error can quote the key header or the body.
    if (signal.aborted) return fail("timeout");
    return fail(cause instanceof SyntaxError ? "invalid_output" : "network");
  }
  const reply = message.safeParse(body).data;
  if (!reply) return fail("invalid_output");
  usage = {
    inputTokens: reply.usage.input_tokens,
    outputTokens: reply.usage.output_tokens,
  };
  if (reply.stop_reason === "refusal" || reply.stop_reason === "max_tokens")
    return fail(reply.stop_reason);
  const text = reply.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  try {
    // Tolerate a code fence or a sentence around the object.
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    const data = schema.parse(JSON.parse(json));
    if (unsafe(system, data)) return fail("unsafe_output");
    return { data, usage, error: null };
  } catch {
    return fail("invalid_output");
  }
}
