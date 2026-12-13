// Shared domain types. All annotation coordinates are normalized to 0..1
// relative to the intrinsic video frame, so they survive any resize.

export type Point = { x: number; y: number };

export type ToolId =
  | "select"
  | "move"
  | "pass"
  | "circle"
  | "zone"
  | "freehand"
  | "eraser";

export type AnnotationKind =
  | "player" // green selection circle around the selected player
  | "move" // solid green arrow: player movement
  | "pass" // dashed yellow arrow: ball movement
  | "opponent" // red circle: opponent highlight
  | "zone" // shaded tactical area
  | "freehand";

export interface Annotation {
  id: string;
  kind: AnnotationKind;
  /** Arrows/freehand: polyline. Circles: [center, edge]. Zone: [corner, corner]. */
  points: Point[];
  label?: string;
}

export type ActionType =
  | "pass"
  | "through_ball"
  | "switch_play"
  | "cross"
  | "dribble"
  | "shot"
  | "run"
  | "press"
  | "defensive_shape"
  | "custom";

export const ACTION_LABELS: Record<ActionType, string> = {
  pass: "Pass",
  through_ball: "Through ball",
  switch_play: "Switch of play",
  cross: "Cross",
  dribble: "Dribble / carry",
  shot: "Shot",
  run: "Off-ball run",
  press: "Press",
  defensive_shape: "Defensive shape",
  custom: "Custom",
};

export type ScenarioStatus =
  | "queued"
  | "analyzing" // vision model writing the prompt
  | "generating" // world model rendering
  | "succeeded"
  | "failed";

/** Which backend actually produced the clip. Shown verbatim in the UI. */
export type ProviderId = "fastvideo" | "reactor" | "demo";

/** PAN 2 structured caption, field names as published by IFM (blog/pan2, PAN2 repo). */
export interface Pan2Caption {
  video_style: string;
  lighting: string;
  perspective_view: string;
  subjects_lifecycle: {
    subject_id: string; // "<|Subject1|>"
    display_name: string;
    subject_attribute: string;
  }[];
  init_frame_visual_description: string;
  events: {
    event_index: number;
    time_range_sec: string; // "0 to 3"
    event_description: string;
    camera_motion: { time_range_sec: string; camera_motion: string[] }[];
    contained_actions: { time_range_sec: string; action: string }[];
  }[];
  /** Required 7th key in FastPAN2 raw mode (Reactor prompt guide). */
  quality: { video_quality: string; text_logos_overlays: string | null; artifacts: null };
}

/** The vision model's read of the frame, in normalized frame coordinates (0..1, origin top-left). */
export interface SceneAnalysis {
  camera: string;
  players: { label: string; team: string; kit: string; x: number; y: number; has_ball: boolean }[];
  ball: { x: number; y: number; carrier: string | null };
  /** Planned ball path for the alternative, t in seconds from the decision point. */
  ball_path: { t: number; x: number; y: number; height: "ground" | "low" | "lofted" }[];
  player_moves: { label: string; path: { t: number; x: number; y: number }[] }[];
}

/** One possible result of the coach's alternative, estimated by the vision model. Not a statistic. */
export interface Outcome {
  id: string;
  label: string;
  kind: "success" | "partial" | "failure";
  /** 0..1, the model's estimate. */
  likelihood: number;
  description: string;
  reasons: string[];
}

/** Could the selected player have seen the option? Read from body and head orientation. */
export interface Awareness {
  could_see_option: "yes" | "partly" | "no" | "unclear";
  facing: string;
  note: string;
}

export interface MatchContext {
  minute: string | null;
  score: string | null;
  note: string;
}

export interface PromptPackage {
  caption: Pan2Caption;
  outcomes?: Outcome[];
  /** Which outcome this clip depicts (an Outcome id). */
  simulated_outcome?: string;
  awareness?: Awareness;
  match_context?: MatchContext;
  /** Short human-readable read of the play, shown to the coach. */
  tactical_summary: string;
  selected_player: string;
  source: "vision" | "template";
  model?: string;
  analysis?: SceneAnalysis;
  /** Plain-text version of the coach intent, used when the world model rewrites the prompt itself. */
  plain_prompt?: string;
  /** How the world model consumed it: our caption verbatim, or its own rewrite of plain_prompt. */
  prompt_mode?: "raw" | "rewrite";
}

export interface Scenario {
  id: string;
  name: string;
  decisionTime: number; // seconds in original clip
  actionType: ActionType;
  instructions: string;
  durationSec: number;
  annotations: Annotation[];
  /** Set when the coach asked to simulate a specific outcome (e.g. "Intercepted by the centre back"). */
  outcome?: string;
  status: ScenarioStatus;
  jobId?: string;
  prompt?: PromptPackage;
  videoUrl?: string;
  provider?: ProviderId;
  error?: string;
  stage?: string;
  createdAt: number;
  color: string;
}

export interface JobState {
  id: string;
  status: ScenarioStatus;
  stage: string;
  prompt?: PromptPackage;
  videoUrl?: string;
  provider?: ProviderId;
  error?: string;
  cached?: boolean;
  startedAt: number;
  finishedAt?: number;
}

export interface ServerConfig {
  provider: ProviderId;
  providerReady: boolean;
  providerNote: string;
  visionReady: boolean;
  visionModel: string;
  visionProvider: "openai" | "anthropic" | "none";
}

export const SCENARIO_COLORS = ["#c6f432", "#5ab4ff", "#b38cff", "#ff9f43", "#ff6b9a", "#3ee0c5"];
