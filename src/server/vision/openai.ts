import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { PromptPackage } from "@/lib/types";
import { mimeOf, AnalysisSchema, SYSTEM_PROMPT, buildUserText, toPackage, type VisionInput } from "./shared";

export const OPENAI_MODEL = process.env.OPENAI_VISION_MODEL || "gpt-6.2-sol";

const img = (b: Buffer) => ({ type: "input_image" as const, detail: "high" as const, image_url: `data:${mimeOf(b)};base64,${b.toString("base64")}` });

export async function analyzeWithOpenAI(i: VisionInput): Promise<PromptPackage> {
  const client = new OpenAI();
  const content = [
    ...i.contextFrames.flatMap((f) => [{ type: "input_text" as const, text: `CONTEXT frame, ${Math.abs(f.offsetSec)} s before the decision:` }, img(f.png)]),
    { type: "input_text" as const, text: "CLEAN frame (FastPAN2 first frame):" },
    img(i.cleanFramePng),
    { type: "input_text" as const, text: "ANNOTATED frame (coach instructions, never rendered):" },
    img(i.annotatedFramePng),
    { type: "input_text" as const, text: buildUserText(i) },
  ];
  const response = await client.responses.parse({
    model: OPENAI_MODEL,
    instructions: SYSTEM_PROMPT,
    input: [{ role: "user", content }],
    text: { format: zodTextFormat(AnalysisSchema, "afterplay_analysis") },
  });
  const parsed = response.output_parsed;
  if (!parsed) throw new Error("The OpenAI model returned no parseable analysis.");
  return toPackage(parsed, i.durationSec, OPENAI_MODEL);
}
