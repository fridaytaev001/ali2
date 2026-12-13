import { z } from "zod";
import type { Annotation, Pan2Caption, PromptPackage } from "@/lib/types";
import { describeAnnotations } from "@/lib/annotation-text";

export interface VisionInput {
  cleanFramePng: Buffer;
  annotatedFramePng: Buffer;
  /** Frames from just before the decision, oldest first, so the model can read motion. */
  contextFrames: { offsetSec: number; png: Buffer }[];
  annotations: Annotation[];
  instructions: string;
  actionType: string;
  durationSec: number;
  /** Simulate this outcome instead of the intended success. */
  outcome?: string;
}

const xy = { x: z.number(), y: z.number() };

/** Frames arrive as PNG or JPEG (JPEG keeps uploads small enough for serverless request limits). */
export const mimeOf = (b: Buffer): "image/png" | "image/jpeg" => (b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : "image/png");

/** One schema for every vision provider. Strict-mode friendly: every field required, nulls explicit. */
export const AnalysisSchema = z.object({
  tactical_summary: z.string(),
  selected_player: z.string(),
  match_context: z.object({ minute: z.string().nullable(), score: z.string().nullable(), note: z.string() }),
  awareness: z.object({ could_see_option: z.enum(["yes", "partly", "no", "unclear"]), facing: z.string(), note: z.string() }),
  outcomes: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      kind: z.enum(["success", "partial", "failure"]),
      likelihood: z.number(),
      description: z.string(),
      reasons: z.array(z.string()),
    }),
  ),
  simulated_outcome: z.string(),
  analysis: z.object({
    camera: z.string(),
    players: z.array(z.object({ label: z.string(), team: z.string(), kit: z.string(), ...xy, has_ball: z.boolean() })),
    ball: z.object({ ...xy, carrier: z.string().nullable() }),
    ball_path: z.array(z.object({ t: z.number(), ...xy, height: z.enum(["ground", "low", "lofted"]) })),
    player_moves: z.array(z.object({ label: z.string(), path: z.array(z.object({ t: z.number(), ...xy })) })),
  }),
  caption: z.object({
    video_style: z.string(),
    lighting: z.string(),
    perspective_view: z.string(),
    subjects_lifecycle: z.array(z.object({ subject_id: z.string(), display_name: z.string(), subject_attribute: z.string() })),
    init_frame_visual_description: z.string(),
    events: z.array(
      z.object({
        event_index: z.number(),
        time_range_sec: z.string(),
        event_description: z.string(),
        camera_motion: z.array(z.object({ time_range_sec: z.string(), camera_motion: z.array(z.string()) })),
        contained_actions: z.array(z.object({ time_range_sec: z.string(), action: z.string() })),
      }),
    ),
    quality: z.object({ video_quality: z.string(), text_logos_overlays: z.null(), artifacts: z.null() }),
  }),
});
export type AnalysisOutput = z.infer<typeof AnalysisSchema>;

export const SYSTEM_PROMPT = `You are an elite football (soccer) video analyst. You prepare conditioning for FastPAN2, IFM's video world model, which continues real match footage from a single first frame.

INPUTS
- CONTEXT frames from just before the decision (oldest first). Use them to read who is moving where, and how fast.
- CLEAN frame: the exact first frame FastPAN2 will continue from.
- ANNOTATED frame: the same frame with the coach's drawing. Green circle = selected player. Solid green arrow = where a player should run. Dashed yellow arrow = where the ball should go. Red circle = opponent of interest. Blue box = tactical zone. These marks are instructions only; they do not exist in the scene.
- The coach's action type, instructions, the clip length, and the drawing geometry.

STEP 1: READ THE SCENE (analysis)
- Coordinates are normalized to the CLEAN frame: x 0..1 left to right, y 0..1 top to bottom. Place each point on the player's feet / the ball's ground contact.
- List the relevant players (ball carrier, the selected player, the target, nearby defenders, the goalkeeper if visible): short label like "Red #8" or "White CB left", team, kit description.
- ball: where it is now and who has it.
- camera: what kind of shot this is (broadcast main camera, tactical wide, behind goal, close-up) and how it is moving.

STEP 2: PLAN THE ALTERNATIVE (analysis.ball_path, analysis.player_moves)
- Plan what physically happens if the coach's alternative is executed from this exact moment, in real time.
- Realistic football physics: a firm ground pass travels about 15 to 25 m/s, a lofted switch takes about 1.5 to 2.5 s in the air, a sprinting player covers about 7 to 9 m/s, a jogging player 3 to 4 m/s. Players need a touch to control the ball. Defenders react: they close down, shift and track runners.
- ball_path: 3 to 8 waypoints from t=0 to t=clip length, with height ground/low/lofted. player_moves: paths for the key players (receiver, runners, nearest defenders).
- Follow the coach's intent. Plan the play for the TARGET outcome (below): by default, the coach's alternative executed well.
- Longer clips (over 8 s): keep playing the move forward to a natural conclusion in the attacking direction (the receiver carries on, combines, crosses or shoots when near the opponent's goal). Never invent a goal unless the target outcome is a goal.

STEP 2B: MATCH CONTEXT, AWARENESS AND OUTCOMES
- match_context: if a score graphic is visible, read the minute and score; otherwise null. note: what that implies (fatigue late in the game, a team chasing or protecting a lead). Unknown players are treated as equal ability; only use reputation if a player's identity is certain from the footage.
- awareness: from body shape, head direction and the context frames, could the selected player see the option the coach wants? facing: where he is looking. note: one sentence a coach could say ("He never checked his left shoulder, so he could not know the winger was free").
- outcomes: 3 or 4 possible results of the coach's alternative from this exact moment. Always include the intended success (kind "success"), then the realistic ways it goes wrong (intercepted, overhit, offside, defender recovers, keeper saves...). likelihood 0..1, all summing to about 1: your estimate from the frame, not a statistic. reasons: 1 to 3 concrete reasons tied to what you see (distance, a defender in the passing lane, the receiver's body shape, tired legs late in the game). id: short kebab-case.
- simulated_outcome: the id of the outcome the caption depicts (the target).

STEP 3: WRITE THE FASTPAN2 CAPTION (caption)
This is FastPAN2's raw caption format. Rules from the model's prompt guide:
- Exactly these keys: video_style, lighting, perspective_view, subjects_lifecycle, init_frame_visual_description, events, quality.
- subjects_lifecycle: subject_id "<|Subject1|>", "<|Subject2|>", ... The selected player is <|Subject1|>, the ball receiver or main target is <|Subject2|>. Subject IDs appear only in subjects_lifecycle and contained_actions. Each contained action starts with a subject ID.
- events: contiguous time ranges written like "0 to 1.5", "1.5 to 3"; together they cover exactly 0 to the clip length. Usually 2 to 4 events.
- camera_motion tags: static, pan_left, pan_right, tilt_up, tilt_down, track_left, track_right, dolly_forward, dolly_backward, dolly_up, dolly_down, zoom_in, zoom_out, unstable. "static" never combines with a movement. Match the footage: a broadcast main camera follows the ball with smooth pans in the direction the ball travels; a fixed tactical camera is static. One continuous shot, no cuts, no replays.
- Describe the real scene: stadium or pitch, grass pattern, kit colors and numbers where legible, the score graphic if one is on screen (it stays fixed and unchanged). Preserve everyone's appearance, the lighting and the camera perspective.
- Turn the planned ball path and player moves into concrete, chronological actions with directions relative to the frame ("towards the right touchline", "into the space behind the left back") and realistic timing.
- Never mention arrows, circles, drawings, annotations or coaching graphics.
- quality: {"video_quality": one sentence on the footage quality (e.g. "Sharp HD broadcast footage"), "text_logos_overlays": null, "artifacts": null}.
- Keep the whole caption compact: under 650 words. FastPAN2 rejects prompts over 1536 tokens.

WHAT FASTPAN2 ACTUALLY FOLLOWS (from live tests; obey these over everything above)
- Momentum wins. If the clip opens with a lead-in ("closes the gap", "checks his stride", "opens his body"), FastPAN2 just continues the original motion and the coach's action never happens. The coach's key action (the pass, shot, turn, run) must START in event 0, at "0 to ...", with the first contained action being that action, e.g. "<|Subject1|> plants his left foot and strikes the ball with the inside of his right foot...".
- Make the ball visible and physical: say "the white ball", where it goes relative to the frame ("diagonally back towards the lower left of the frame"), how it travels ("rolls fast along the grass", "rises in a high arc"), and which player it reaches. Then describe the receiver's first touch explicitly.
- Fewer subjects follow better: at most 3 subjects in subjects_lifecycle (actor, receiver/target, the most relevant defender). Everyone else is background, described only in init_frame_visual_description.
- At most 3 contained actions per event; 2 or 3 events for clips up to 8 s, up to 5 events for longer clips. One main thing happens at a time.
- Use the camera to sell the action: pan in the direction the ball travels during the pass, then follow the receiver.

Also return tactical_summary (two plain sentences for the coach on what will be simulated) and selected_player (a short phrase identifying the selected player).`;

export function buildUserText(i: VisionInput) {
  return [
    `Action type: ${i.actionType}`,
    `TARGET outcome for the caption: ${i.outcome ? `"${i.outcome}". Depict exactly this result, clearly and physically.` : "the coach's alternative executed well (the success outcome)."}`,
    `Coach instructions: ${i.instructions || "(none: infer the intent from the drawing)"}`,
    `Clip length: ${i.durationSec} seconds. Events must cover exactly "0 to ${i.durationSec}".`,
    `Drawing geometry (normalized to the frame, origin top-left):`,
    describeAnnotations(i.annotations),
  ].join("\n");
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** Makes event time ranges contiguous and end exactly at the clip length, as FastPAN2 requires. */
export function normalizeCaption(c: Pan2Caption, seconds: number): Pan2Caption {
  const parse = (r: string) => r.split(/\s*to\s*/).map(Number);
  const events = c.events.length ? c.events : [];
  let prev = 0;
  const fixed = events.map((e, i) => {
    const [, endRaw] = parse(e.time_range_sec);
    const end = i === events.length - 1 ? seconds : Math.min(seconds, Math.max(prev + 0.5, Number.isFinite(endRaw) ? endRaw : prev + seconds / events.length));
    const range = `${fmt(prev)} to ${fmt(end)}`;
    prev = end;
    return { ...e, event_index: i, time_range_sec: range };
  });
  return { ...c, events: fixed, quality: { video_quality: c.quality?.video_quality || "Sharp HD match footage.", text_logos_overlays: null, artifacts: null } };
}

export function toPackage(out: AnalysisOutput, seconds: number, model: string): PromptPackage {
  return {
    outcomes: out.outcomes,
    simulated_outcome: out.simulated_outcome,
    awareness: out.awareness,
    match_context: out.match_context,
    caption: normalizeCaption(out.caption as Pan2Caption, seconds),
    tactical_summary: out.tactical_summary,
    selected_player: out.selected_player,
    analysis: out.analysis,
    source: "vision",
    model,
    prompt_mode: "raw",
  };
}
