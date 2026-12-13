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
  | "drive"
  | "shot"
  | "reposition"
  | "screen"
  | "defensive_rotation"
  | "reset"
  | "custom";

export const ACTION_LABELS: Record<ActionType, string> = {
  pass: "Pass",
  drive: "Drive / carry",
  shot: "Shot",
  reposition: "Off-ball movement",
  screen: "Screen",
  defensive_rotation: "Defensive rotation",
  reset: "Reset the attack",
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
}

export interface PromptPackage {
  caption: Pan2Caption;
  /** Short human-readable read of the play, shown to the coach. */
  tactical_summary: string;
  selected_player: string;
  source: "vision" | "template";
  model?: string;
}

export interface Scenario {
  id: string;
  name: string;
  decisionTime: number; // seconds in original clip
  actionType: ActionType;
  instructions: string;
  durationSec: number;
  annotations: Annotation[];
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
}

export const SCENARIO_COLORS = ["#c6f432", "#5ab4ff", "#b38cff", "#ff9f43", "#ff6b9a", "#3ee0c5"];
