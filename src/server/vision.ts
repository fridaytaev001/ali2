import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Annotation, PromptPackage, Pan2Caption } from "@/lib/types";
import { describeAnnotations } from "@/lib/annotation-text";

export const VISION_MODEL = process.env.VISION_MODEL || "claude-opus-5-5";

export function visionReady() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

const CaptionSchema = z.object({
  tactical_summary: z.string(),
  selected_player: z.string(),
  caption: z.object({
    video_style: z.string(),
    lighting: z.string(),
    perspective_view: z.string(),
    subjects_lifecycle: z.array(
      z.object({
        subject_id: z.string(),
        display_name: z.string(),
        subject_attribute: z.string(),
      }),
    ),
    init_frame_visual_description: z.string(),
    events: z.array(
      z.object({
        event_index: z.number(),
        time_range_sec: z.string(),
        event_description: z.string(),
        camera_motion: z.array(
          z.object({ time_range_sec: z.string(), camera_motion: z.array(z.string()) }),
        ),
        contained_actions: z.array(z.object({ time_range_sec: z.string(), action: z.string() })),
      }),
    ),
  }),
});

const SYSTEM = `You are a tactical video analyst who writes conditioning captions for PAN 2, a video world model from IFM.

PAN 2 continues a video from a first frame, conditioned on a structured JSON caption with these fields:
video_style, lighting, perspective_view, subjects_lifecycle (subject_id like "<|Subject1|>", display_name, subject_attribute), init_frame_visual_description, events (event_index, time_range_sec like "0 to 2", event_description, camera_motion with values such as "static", "pan_left", "pan_right", contained_actions that reference subjects by their <|SubjectN|> tag).

You receive two images of the same paused frame from recorded sports footage:
1. CLEAN frame: this exact image is the first frame the world model will continue from.
2. ANNOTATED frame: the same image with the coach's tactical drawing on top. Green circle = selected player. Solid green arrow = where a player should move. Dashed yellow arrow = pass direction. Red circle = opponent of interest. Shaded box = tactical zone.

Your job: describe the CLEAN frame faithfully and write the events so the clip plays out the coach's alternative decision.

Rules:
- The annotations are instructions, not scene content. Never mention arrows, circles, overlays, drawings or graphics in the caption. The generated video must contain none.
- Describe the real scene: sport, venue, court or pitch markings, crowd, uniform colors and numbers if legible, ball position, every relevant player. Give each relevant player a subject tag; the selected player is <|Subject1|>.
- Keep the camera as it is in the footage. Default camera_motion is "static" unless the frame clearly comes from a panning broadcast camera that would follow the ball.
- Preserve the environment, uniforms, lighting and camera perspective. Nothing appears or disappears without cause.
- Write events in strict chronological order covering the full duration, with realistic human speeds and physically plausible ball flight.
- Follow the coach's intended action. Do not force a successful outcome (made shot, goal) unless the coach explicitly asks for a successful example; otherwise end the clip with the outcome left open or naturally uncertain, and defenders reacting realistically.
- tactical_summary: two short sentences for the coach on what will be simulated, in plain language.
- selected_player: one short phrase identifying the selected player (e.g. "White #23, ball handler at the right wing").`;

export async function buildPromptWithVision(args: {
  cleanFramePng: Buffer;
  annotatedFramePng: Buffer;
  annotations: Annotation[];
  instructions: string;
  actionType: string;
  durationSec: number;
}): Promise<PromptPackage> {
  const client = new Anthropic();
  const userText = [
    `Coach's action type: ${args.actionType}`,
    `Coach's instructions: ${args.instructions || "(none: infer the intent from the drawing)"}`,
    `Clip duration to describe: ${args.durationSec} seconds (time_range_sec must span 0 to ${args.durationSec}).`,
    `Annotation geometry (normalized 0..1, origin top-left):`,
    describeAnnotations(args.annotations),
  ].join("\n");

  const response = await client.messages.parse({
    model: VISION_MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(CaptionSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Image 1: CLEAN frame (world-model first frame)." },
          {
            type: "image",
            source: { type: "base64", media_type: "image/png", data: args.cleanFramePng.toString("base64") },
          },
          { type: "text", text: "Image 2: ANNOTATED frame (coach's instructions, never to be rendered)." },
          {
            type: "image",
            source: { type: "base64", media_type: "image/png", data: args.annotatedFramePng.toString("base64") },
          },
          { type: "text", text: userText },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("The vision model declined this request.");
  }
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("Vision model returned no parseable caption.");
  return {
    caption: parsed.caption as Pan2Caption,
    tactical_summary: parsed.tactical_summary,
    selected_player: parsed.selected_player,
    source: "vision",
    model: VISION_MODEL,
  };
}
