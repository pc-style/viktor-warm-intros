// Stands in for the model API so a run is free, offline and the same every time.
// POST /v1/messages follows Anthropic's Messages API. POST /v1/chat/completions is the
// local-model format that INTRO_MODEL_URL expects.
import { createServer } from "node:http";

export const apiKey = "e2e-not-a-real-key";
// Must pass reviewIntro in convex/voice.ts for Maya, or the app falls back to its template.
// Everyone else gets the template, because this is about her.
export const intro =
  "nine slides, down to one page. i bet our Fridays at Brightside couldn’t. how’d you pick what stayed?";

// The schema in the request says which answer the caller will accept.
function answer(schema) {
  const wants = schema?.properties ?? {};
  if (wants.drafts)
    return { drafts: wants.drafts.items.enum ? [1, 0, 2] : [intro] };
  // The prospect writes back.
  if (wants.move)
    return {
      move: "meet",
      text: "ha, it took a few goes. can we set up a call?",
    };
  // Viktor suggests replies.
  if (wants.asksAboutBonus)
    return {
      asksAboutBonus: false,
      unknown: "",
      direct: "sounds good, your Friday report is a good place to start.",
      curious: "happy to. which part takes you longest?",
      brief: "let’s do it.",
    };
  // Viktor briefs Sam before the call.
  if (wants.opener)
    return {
      who: "Maya runs a paid media agency.",
      connection: "She and Nina worked together at Brightside.",
      cares: "Getting the Friday report out sooner.",
      opener:
        "Hi Maya, Nina mentioned your Friday report. Which part is slowest?",
    };
  throw Error("No canned answer for this request. Add one to e2e/model.mjs.");
}

function anthropic(body, headers) {
  if (headers["x-api-key"] !== apiKey) throw Error("Expected the fake e2e key");
  for (const [name, value] of Object.entries({
    "anthropic-version": headers["anthropic-version"],
    model: body.model,
    max_tokens: body.max_tokens,
  }))
    if (!value) throw Error(`${name}: field required`);
  const result = answer(body.output_config?.format?.schema);
  return {
    id: "msg_e2e",
    type: "message",
    role: "assistant",
    model: body.model,
    content: [{ type: "text", text: JSON.stringify(result) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 20 },
  };
}

function chatCompletion(body) {
  const { schema } = body.response_format.json_schema;
  const content = JSON.stringify(answer(schema));
  return { choices: [{ message: { role: "assistant", content } }] };
}

const routes = {
  "/v1/messages": anthropic,
  "/v1/chat/completions": chatCompletion,
};

export const server = createServer(async (req, res) => {
  const reply = (status, data) =>
    res
      .writeHead(status, { "content-type": "application/json" })
      .end(JSON.stringify(data));
  try {
    const route = routes[req.url];
    if (!route) throw Error(`Unknown path ${req.url}`);
    const chunks = await Array.fromAsync(req);
    reply(
      200,
      route(JSON.parse(Buffer.concat(chunks).toString()), req.headers),
    );
  } catch (e) {
    // The app hides this behind its template fallback, so say it where the run is watched.
    console.error(`Mock model rejected ${req.url}: ${e.message}`);
    reply(400, {
      type: "error",
      error: { type: "invalid_request_error", message: e.message },
    });
  }
});
