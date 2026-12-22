import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { generateJSON, modelEnabled } from "../convex/model";

const key = "sk-ant-test-canary";
const send = vi.fn<typeof fetch>();
const ask = () =>
  generateJSON({
    system: "Rank the replies.",
    input: ['{"name":"Maya"}', "Rank them."],
    schema: z.object({
      order: z
        .array(z.literal([0, 1, 2]))
        .length(3)
        .describe("Best first."),
      note: z.string().max(20),
    }),
    maxTokens: 300,
  });
const good = { order: [2, 0, 1], note: "ok" };
const reply = (text: string, extra = {}) =>
  Response.json({
    stop_reason: "end_turn",
    content: [
      { type: "thinking", thinking: "", signature: "{" },
      { type: "text", text },
    ],
    usage: { input_tokens: 812, output_tokens: 41 },
    ...extra,
  });
const failure = (status: number, headers = {}) =>
  Response.json({ error: { message: `bad key ${key}` } }, { status, headers });
const spent = { inputTokens: 812, outputTokens: 41 };
const unspent = { inputTokens: 0, outputTokens: 0 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("ANTHROPIC_API_KEY", key);
  vi.stubEnv("MODEL_ENABLED", undefined);
  vi.stubEnv("ANTHROPIC_BASE_URL", undefined);
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  send.mockReset();
});

test("sends a request Haiku 5.5 accepts and returns the data with its token usage", async () => {
  send.mockResolvedValue(reply(JSON.stringify(good)));
  expect(await ask()).toEqual({ data: good, usage: spent, error: null });
  const [url, init] = send.mock.calls[0];
  expect(url).toBe("https://api.anthropic.com/v1/messages");
  expect(init).toMatchObject({
    redirect: "error",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
  });
  expect(String(init!.body)).not.toContain(key);
  // Haiku 5.5 answers 400 to sampling parameters and to array or number limits.
  expect(JSON.parse(String(init!.body))).toEqual({
    model: "claude-haiku-5-5",
    max_tokens: 300,
    thinking: { type: "disabled" },
    system: expect.stringMatching(/^Rank the replies\. The user messages/),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: '{"name":"Maya"}' },
          { type: "text", text: "Rank them." },
        ],
      },
    ],
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            order: {
              type: "array",
              description: "Best first. {minItems: 3, maxItems: 3}",
              items: { type: "number", enum: [0, 1, 2] },
            },
            note: { type: "string", description: "{maxLength: 20}" },
          },
          required: ["order", "note"],
          additionalProperties: false,
        },
      },
    },
  });
});

test("reads JSON inside a code fence with text around it", async () => {
  send.mockResolvedValue(
    reply("Here you go:\n```json\n" + JSON.stringify(good) + "\n```\nDone."),
  );
  expect((await ask()).data).toEqual(good);
});

test.each([
  [
    "a broken schema rule",
    reply('{"order":[2,0],"note":"ok"}'),
    "invalid_output",
  ],
  ["prose", reply("I can't rank these."), "invalid_output"],
  [
    "an unapproved link",
    reply('{"order":[2,0,1],"note":"see evil.com"}'),
    "unsafe_output",
  ],
  ["a refusal", reply("", { stop_reason: "refusal" }), "refusal"],
  [
    "a cut-off reply",
    reply(JSON.stringify(good), { stop_reason: "max_tokens" }),
    "max_tokens",
  ],
])("reports the tokens spent on %s", async (_name, response, error) => {
  send.mockResolvedValue(response);
  expect(await ask()).toEqual({ data: null, usage: spent, error });
});

test.each([429, 500, 529])("retries once after HTTP %i", async (status) => {
  send
    .mockResolvedValueOnce(failure(status, { "retry-after": "2" }))
    .mockResolvedValueOnce(reply(JSON.stringify(good)));
  const result = ask();
  await vi.advanceTimersByTimeAsync(1999);
  expect(send).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect((await result).data).toEqual(good);
  expect(send).toHaveBeenCalledTimes(2);
});

test("gives up after the second failure", async () => {
  send.mockImplementation(async () => failure(503));
  const result = ask();
  await vi.runAllTimersAsync();
  expect(await result).toEqual({
    data: null,
    usage: unspent,
    error: "http_503",
  });
  expect(send).toHaveBeenCalledTimes(2);
});

test.each([
  ["a rejected key", 401, {}],
  ["a bad request", 400, {}],
  ["a spent budget", 429, { "x-should-retry": "false" }],
  ["a long wait", 429, { "retry-after": "60" }],
])("does not retry %s", async (_name, status, headers) => {
  send.mockResolvedValue(failure(status, headers));
  expect(await ask()).toEqual({
    data: null,
    usage: unspent,
    error: `http_${status}`,
  });
  expect(send).toHaveBeenCalledTimes(1);
});

test.each([
  [17000, 2, null],
  [19000, 1, "http_529"],
])(
  "after a failure at %i ms makes %i calls within the deadline",
  async (delay, calls, error) => {
    send
      .mockImplementationOnce(
        () =>
          new Promise((resolve) =>
            setTimeout(resolve, delay, failure(529, { "retry-after": "2" })),
          ),
      )
      .mockResolvedValueOnce(reply(JSON.stringify(good)));
    const started = Date.now();
    const result = ask();
    await vi.runAllTimersAsync();
    expect((await result).error).toBe(error);
    expect(send).toHaveBeenCalledTimes(calls);
    expect(Date.now() - started).toBeLessThan(20000);
  },
);

test("calls a malformed response body invalid output, not a network error", async () => {
  send.mockResolvedValue(new Response("<html>bad gateway</html>"));
  expect(await ask()).toEqual({
    data: null,
    usage: unspent,
    error: "invalid_output",
  });
});

test("stops a hanging request at the deadline", async () => {
  const deadline = new AbortController();
  const timeout = vi
    .spyOn(AbortSignal, "timeout")
    .mockReturnValue(deadline.signal);
  send.mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) =>
        init!.signal!.addEventListener("abort", () => reject(Error("aborted"))),
      ),
  );
  const result = ask();
  deadline.abort();
  expect(await result).toEqual({
    data: null,
    usage: unspent,
    error: "timeout",
  });
  // The browser stops waiting after 25 seconds.
  expect(timeout.mock.calls[0][0]).toBeLessThan(25000);
  expect(send).toHaveBeenCalledTimes(1);
});

test("never passes on the key or a provider response", async () => {
  const logs = (["log", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}),
  );
  send.mockRejectedValueOnce(
    TypeError(`"${key}\n" is an invalid header value`),
  );
  const network = await ask();
  expect(network.error).toBe("network");
  send.mockResolvedValueOnce(failure(400));
  expect(JSON.stringify([network, await ask()])).not.toContain(key);
  for (const log of logs) expect(log).not.toHaveBeenCalled();
});

test.each([
  ["no key", undefined, undefined, false],
  ["a key", key, undefined, true],
  ["the switch on", key, "true", true],
  ["the switch off", key, "false", false],
  ["a mistyped switch", key, "FALSE", false],
])("with %s", async (_name, apiKey, enabled, on) => {
  vi.stubEnv("ANTHROPIC_API_KEY", apiKey);
  vi.stubEnv("MODEL_ENABLED", enabled);
  send.mockResolvedValue(reply(JSON.stringify(good)));
  expect(modelEnabled()).toBe(on);
  expect((await ask()).error).toBe(on ? null : "disabled");
  expect(send).toHaveBeenCalledTimes(on ? 1 : 0);
});

test.each([
  ["http://127.0.0.1:8790", "http://127.0.0.1:8790"],
  ["http://localhost:8790", "http://localhost:8790"],
  ["https://proxy.example", "https://api.anthropic.com"],
  ["http://127.0.0.1.evil.example", "https://api.anthropic.com"],
  ["http://127.0.0.1:80@evil.example", "https://api.anthropic.com"],
])("with base URL %s sends the key to %s", async (base, host) => {
  vi.stubEnv("ANTHROPIC_BASE_URL", base);
  send.mockResolvedValue(reply(JSON.stringify(good)));
  await ask();
  expect(send.mock.calls[0][0]).toBe(`${host}/v1/messages`);
});
