import { guardrails, unsafe } from "./guard.ts";

type RequestBody = {
  messages: { role: string; content: string }[];
  temperature: number;
  max_tokens: number;
  response_format: {
    type: "json_schema";
    json_schema: { name: string; strict: true; schema: object };
  };
};

// Only the fixed OpenAI endpoint ever receives the project credential.
export async function generateJSON(
  localURL: string | undefined,
  body: RequestBody,
  signal?: AbortSignal,
) {
  const key = process.env.INTRO_OPENAI_KEY;
  const model = process.env.INTRO_OPENAI_MODEL ?? "gpt-6.2-sol";
  if (key && !["gpt-6.3-astra", "gpt-6.2-sol"].includes(model))
    throw Error("Unsupported intro model");
  if (!key && !localURL) throw Error("No model configured");
  const [{ role, content }, ...visitor] = body.messages;
  const system = content + guardrails;
  body = { ...body, messages: [{ role, content: system }, ...visitor] };
  const parse = (text: string) => {
    const output = JSON.parse(text);
    if (unsafe(system, output)) throw Error("Unsafe model output");
    return output;
  };
  const response = await fetch(
    key ? "https://api.openai.com/v1/responses" : localURL!,
    {
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify(
        key
          ? {
              model,
              store: false,
              reasoning: { effort: "low" },
              max_output_tokens: 1200,
              input: body.messages,
              text: {
                format: {
                  type: "json_schema",
                  ...body.response_format.json_schema,
                },
              },
            }
          : body,
      ),
    },
  );
  if (!response.ok) throw Error(`Model HTTP ${response.status}`);
  const data = await response.json();
  if (!key) return parse(data.choices[0].message.content);
  if (data.status !== "completed") throw Error("Incomplete model response");
  const message = data.output.find(
    (item: { type: string }) => item.type === "message",
  );
  const part = message?.content.find(
    (item: { type: string }) => item.type === "output_text",
  );
  if (!part) throw Error("No structured response");
  return parse(part.text);
}
