import { streamResponse } from "@lovable.dev/ai-gateway";

/** Runs a strict-JSON-schema prompt on the Lovable AI Gateway and returns the parsed object. */
export async function runJson<T>(
  instructions: string,
  userText: string,
  name: string,
  schema: Record<string, unknown>,
): Promise<T> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions,
    input: [{ role: "user", content: userText }],
    text: { format: { type: "json_schema", name, schema, strict: true } },
  });
  let out = "";
  for await (const ev of stream) {
    if (ev.type === "response.output_text.delta") out += ev.delta;
  }
  return JSON.parse(out) as T;
}
