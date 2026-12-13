import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { PromptPackage } from "@/lib/types";
import { AnalysisSchema, SYSTEM_PROMPT, buildUserText, toPackage, type VisionInput } from "./shared";

export const ANTHROPIC_MODEL = process.env.ANTHROPIC_VISION_MODEL || "claude-opus-5-5";

const img = (png: Buffer) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/png" as const, data: png.toString("base64") } });

export async function analyzeWithAnthropic(i: VisionInput): Promise<PromptPackage> {
  const client = new Anthropic();
  const response = await client.messages.parse({
    model: ANTHROPIC_MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(AnalysisSchema) },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          ...i.contextFrames.flatMap((f) => [{ type: "text" as const, text: `CONTEXT frame, ${Math.abs(f.offsetSec)} s before the decision:` }, img(f.png)]),
          { type: "text", text: "CLEAN frame (FastPAN2 first frame):" },
          img(i.cleanFramePng),
          { type: "text", text: "ANNOTATED frame (coach instructions, never rendered):" },
          img(i.annotatedFramePng),
          { type: "text", text: buildUserText(i) },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new Error("The vision model declined this request.");
  if (!response.parsed_output) throw new Error("Vision model returned no parseable analysis.");
  return toPackage(response.parsed_output, i.durationSec, ANTHROPIC_MODEL);
}
