import type { PromptPackage } from "@/lib/types";
import { analyzeWithAnthropic, ANTHROPIC_MODEL } from "./anthropic";
import { analyzeWithOpenAI, OPENAI_MODEL } from "./openai";
import type { VisionInput } from "./shared";

export type { VisionInput } from "./shared";

/** VISION_PROVIDER=openai | anthropic | none. Defaults to whichever key is present, OpenAI first. */
export function visionProvider(): "openai" | "anthropic" | "none" {
  const v = process.env.VISION_PROVIDER;
  if (v === "openai" || v === "anthropic" || v === "none") return v;
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return "anthropic";
  return "none";
}

export const visionReady = () => visionProvider() !== "none";
export const visionModel = () => (visionProvider() === "openai" ? OPENAI_MODEL : visionProvider() === "anthropic" ? ANTHROPIC_MODEL : "template");

export function analyze(i: VisionInput): Promise<PromptPackage> {
  return visionProvider() === "openai" ? analyzeWithOpenAI(i) : analyzeWithAnthropic(i);
}
