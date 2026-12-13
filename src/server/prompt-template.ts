import type { Annotation, PromptPackage } from "@/lib/types";
import { regionOf } from "@/lib/annotation-text";

/**
 * Deterministic PAN 2 caption used when no vision model key is configured.
 * It cannot see the frame, so it describes the scene generically and relies
 * on the image conditioning to carry appearance. Labeled source: "template".
 */
export function buildTemplatePrompt(args: {
  annotations: Annotation[];
  instructions: string;
  actionType: string;
  durationSec: number;
}): PromptPackage {
  const d = args.durationSec;
  const player = args.annotations.find((a) => a.kind === "player");
  const move = args.annotations.find((a) => a.kind === "move");
  const pass = args.annotations.find((a) => a.kind === "pass");
  const where = player ? `in the ${regionOf(player.points[0])} of the frame` : "with the ball";

  const actions: { time_range_sec: string; action: string }[] = [];
  const t1 = Math.max(1, Math.round(d * 0.3));
  const t2 = Math.max(t1 + 1, Math.round(d * 0.7));
  if (move) {
    actions.push({
      time_range_sec: `0 to ${t1}`,
      action: `<|Subject1|> moves toward the ${regionOf(move.points[move.points.length - 1])} of the frame at a realistic game speed.`,
    });
  }
  if (pass) {
    actions.push({
      time_range_sec: `${move ? t1 : 0} to ${t2}`,
      action: `<|Subject1|> passes the ball toward the ${regionOf(pass.points[pass.points.length - 1])} of the frame; <|Subject2|> receives it.`,
    });
  }
  if (args.instructions) {
    actions.push({ time_range_sec: `0 to ${d}`, action: args.instructions });
  }
  actions.push({
    time_range_sec: `${t2} to ${d}`,
    action: "Defenders react and rotate realistically; the play continues without a forced outcome.",
  });

  const plain = [
    args.instructions || `The selected player makes a ${args.actionType.replace("_", " ")}.`,
    move ? `The selected player runs towards the ${regionOf(move.points[move.points.length - 1])} of the frame.` : "",
    pass ? `The ball is played towards the ${regionOf(pass.points[pass.points.length - 1])} of the frame and a teammate there receives it.` : "",
    "Same camera, same players and kits, realistic match speed, defenders react naturally, one continuous shot with no cuts. Outcome not forced.",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    source: "template",
    prompt_mode: "rewrite",
    plain_prompt: plain,
    selected_player: player ? `Player ${where}` : "Ball handler",
    tactical_summary: `No vision model configured: FastPAN2 rewrites this plain-text instruction using the frame. ${args.instructions || `Action: ${args.actionType}.`}`,
    caption: {
      video_style: "Realistic recorded sports match footage, same camera and look as the first frame.",
      lighting: "Unchanged from the first frame.",
      perspective_view: "Same fixed camera position, framing and lens as the first frame.",
      subjects_lifecycle: [
        { subject_id: "<|Subject1|>", display_name: "selected player", subject_attribute: `the player ${where}, same uniform and appearance` },
        { subject_id: "<|Subject2|>", display_name: "teammate", subject_attribute: "the teammate the play is directed to, same uniform" },
      ],
      init_frame_visual_description:
        "A paused moment from a recorded match. All players, uniforms, court or pitch markings and the crowd stay exactly as in the first frame.",
      events: [
        {
          event_index: 0,
          time_range_sec: `0 to ${d}`,
          event_description: `The play continues from the first frame: ${args.instructions || args.actionType}.`,
          camera_motion: [{ time_range_sec: `0 to ${d}`, camera_motion: ["static"] }],
          contained_actions: actions,
        },
      ],
      quality: { video_quality: "Same quality as the source footage.", text_logos_overlays: null, artifacts: null },
    },
  };
}
