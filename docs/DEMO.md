# Demo script (2 minutes)

**Say first:** "Coaches spend hours pausing film and drawing arrows. Athletes still have to imagine the better play. Afterplay renders it."

1. **0:00 to 0:15. The bad decision.** Workspace with the clip loaded. Press Space and let it play: #23 forces a contested pull-up while #7 is wide open in the left corner.
2. **0:15 to 0:45. Rewrite it.** Drag the playhead back to 00:04 (the lime SIMULATION START flag appears). Press `V` and click #23. Press `P` and drag a dashed arrow to #7. Press `C` and circle the help defender. Click "Pass to open man".
3. **0:45 to 1:05. Generate.** Click Generate. Point at the overlay: "a vision model reads the play and writes PAN 2's structured caption; the world model gets only the clean frame, so no arrows end up in the footage."
4. **1:05 to 1:35. The wow moment.** Compare opens. Press Space. Both panes share history until **Reality diverges**, then the right pane runs the kick-out. Show 0.25x and frame-step across the split.
5. **1:35 to 1:50. Branches.** Click "New branch from 00:04", then "Drive baseline", then Generate. Switch tabs A/B without regenerating. Open "PAN 2 prompt" to show the caption.
6. **1:50 to 2:00. Close.** "A hypothetical simulation, not a prediction, and that's the point: it lets an athlete see a decision instead of imagining it."

## Before going on stage
- Status pill must read `FastPAN2 | claude-opus-5-5`. If it reads DEMO MODE, say so out loud: those clips are placeholders.
- Pre-generate A and B once so they come from cache. Keep a screen recording of a real run as the fallback.

## Judge Q&A
| Question | Answer |
|---|---|
| Does it follow the arrow? | Show the prompt panel and the clip. Give the hit rate across seeds once it's measured (TBD). |
| Why a world model rather than 2D animation? | Real bodies, real defensive reaction, the same camera. Coaches can already draw arrows. |
| Do arrows leak into the video? | No. The model gets only the clean 1248x704 frame. The annotated frame goes to the vision model alone. |
