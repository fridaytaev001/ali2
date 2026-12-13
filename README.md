# Afterplay

**Show them what could have happened.**

A coach pauses match footage at the moment a player made the wrong call, circles the player, draws the pass they should have made, and Afterplay renders that alternative as moving footage with IFM's PAN 2 world model (FastPAN2). Original and alternative play side by side, synced to the decision point, so the athlete sees the exact frame where reality and the better option split.

![Compare view](docs/screens/05-compare-diverged.jpg)

| Draw the decision | Simulating | Branches |
|---|---|---|
| ![](docs/screens/02-annotated.jpg) | ![](docs/screens/03-generating.jpg) | ![](docs/screens/07-branches.jpg) |

## Run it

```bash
npm install
cp .env.example .env.local      # leave as-is for demo mode
npm run dev                     # http://localhost:3000
```

The app opens straight into the workspace with a sample clip. With no keys it runs in **demo mode**: the sample clip and three prerecorded placeholder alternatives. Every placeholder has "DEMO PLACEHOLDER: not AI output" burned into the frames and a yellow DEMO badge in the UI. Nothing in demo mode is presented as AI output.

## How it works

```
Coach pauses ─ draws (normalized 0..1 coords) ─ instructions
        │
        ▼  browser canvas
 clean frame (native)      annotated frame         clean frame cropped to 1248x704
        │                        │                          │
        └──── vision model ──────┘                          │
          (claude-opus-5-5, structured output)              │
          → PAN 2 caption JSON                              │
                    │                                       │
                    └────────── world model provider ◄──────┘
                         fastvideo │ reactor │ demo
                                   ▼
                        MP4 → cache → compare view
```

- **The world model only ever sees the clean frame.** The annotated copy goes to the vision model, never to FastPAN2, so arrows can't leak into the footage (`src/lib/frame.ts`).
- **PAN 2 caption format.** The vision model writes PAN 2's structured caption with the field names IFM publishes: `video_style`, `lighting`, `perspective_view`, `subjects_lifecycle` (`<|SubjectN|>` tags), `init_frame_visual_description`, `events[]` with `time_range_sec`, `camera_motion`, `contained_actions` (`src/server/vision.ts`). The system prompt says to keep the camera, uniforms and lighting, write events in order, describe the intended action, and not force a successful outcome unless the coach asks for one. Without an Anthropic key, a deterministic template writes the caption instead, and the UI says so.
- **Frame count** uses the FastPAN2 model card rule `4 * ceil(s * 24 / 4) + 1` (5 s = 121 frames) at 704x1248.
- **Jobs** run asynchronously on the server and the client polls them. Prompts and videos are cached by content hash, so switching scenarios or retrying never regenerates. If generation fails, the annotations stay where they were and the coach can retry. The coach can also edit the caption JSON and rerun it from the prompt panel.

## World model providers

Pick one with `VIDEO_PROVIDER`. Each is a single file in `src/server/providers/` implementing `VideoProvider`. To add a hackathon-supplied endpoint, write one more file and register it in `index.ts`.

| Provider | What it calls | Status |
|---|---|---|
| `fastvideo` | `server/fastpan2_server.py`: a FastAPI wrapper around the documented FastVideo call `VideoGenerator.from_pretrained("IFM/FastPAN2").generate_video(prompt, image_path=..., height=704, width=1248, num_frames=...)`. Set `FASTPAN2_URL`. | Wiring tested against a contract stub (`npm run mock:fastpan2`). **Not yet run against real FastPAN2.** That needs a Blackwell GPU. |
| `reactor` | Reactor Clip Generation HTTP API: `POST /files` → presigned PUT → `POST /generations` → poll `GET /generations/{id}` → `output.mp4`. | Implemented from docs.reactor.inc. **Reactor's public model list does not include FastPAN2.** Set `REACTOR_MODEL` and `REACTOR_IMAGE_FIELD` from the model page if the event provides one. Not run. |
| `demo` | Prerecorded placeholders in `public/demo/`. | Default. Labeled everywhere. |

### What the research found (Dec 2026)

- FastPAN2 (IFM, Apache-2.0) is an 8-step distilled PAN 2 for image-to-video and text-to-video, 5 to 20 s at 704x1248, 24 fps. IFM reports about 9 s to render a 5 s clip on one B300. IFM offers **no hosted API**, and the HF card says no inference provider serves it. It runs in FastVideo on B200/GB200/B300, or with `vllm serve IFM/FastPAN2 --omni` (vLLM-Omni), whose HTTP route isn't documented yet.
- Per the model card, FastPAN2 takes no negative prompt, guidance scale or step count.
- Reactor is a real-time world model platform. It offers WebRTC sessions and an async clip HTTP API. FastPAN2 isn't in its model list.

## Running real FastPAN2

On a Blackwell GPU box:

```bash
pip install -r server/requirements.txt   # plus FastVideo per its README
cd server && uvicorn fastpan2_server:app --host 0.0.0.0 --port 8000
```

Then in `.env.local`: `VIDEO_PROVIDER=fastvideo`, `FASTPAN2_URL=http://<host>:8000`, and `ANTHROPIC_API_KEY=...` for vision-written captions. The status pill in the top bar shows which provider and vision model are live.

TBD: confirm how FastVideo treats `output_path` (a file or a directory) on first real run. The server checks for the file and returns a 500 with a clear message if it's missing.

## Workspace

- **Tools** (left): select player `V`, movement arrow `M` (solid green), passing arrow `P` (dashed yellow), opponent circle `C` (red), tactical zone `Z`, freehand `F`, eraser `E`, undo/redo `⌘Z`/`⇧⌘Z`, clear.
- **Transport**: play/pause `Space`, frame step `←`/`→` (`Shift` jumps 10 frames), speed 0.25x to 1.5x, fullscreen. Frame rate is estimated from the video.
- **Timeline**: thumbnails, draggable playhead, a marker for each scenario's decision point, the simulation start, and a branch lane per alternative.
- **Compare**: synced players with an optional 2 s or 4 s lead-in. The right pane shows the shared history until the **Reality diverges** marker, then the simulation. The coach's drawing flashes on the original at the split. Also: frame stepping, slow motion, replay `R`, scenario tabs, fullscreen, the PAN 2 prompt panel, and "New branch from" to go back to the same frame and draw another option.
- **Projects** autosave to IndexedDB, uploaded video included. **Export**: scenarios + prompts JSON, or the active clip.

## Honesty rules built in

- Generated clips are labeled "Hypothetical AI simulation". Demo clips are labeled "Demo placeholder · not AI output", in the UI and in the pixels.
- The prompt panel says the output is an illustration, not a prediction.
- API keys stay server-side (`/api/*` route handlers). `.env.example` lists every variable.

## Checks

```bash
npm run typecheck && npm run lint && npm run build
npm run dev & npm run e2e        # drives the full demo flow in Chromium, screenshots to .data/screens
```

## What we did not build, and why

- **Automatic player tracking.** Manual click-select is reliable on stage. Tracking is Priority 3.
- **Exporting a side-by-side video.** Export covers JSON and the raw clip for now.
- **Auth, accounts, database.** Out of scope for the demo. Everything is local.

## Repo map

```
src/app/api/            generate · jobs/[id] · media/[id] (range streaming) · config
src/server/             jobs.ts (pipeline + cache) · vision.ts · prompt-template.ts · providers/
src/lib/                store · frame capture · annotation drawing · projects (IndexedDB)
src/components/         workspace/ (stage, Konva overlay, toolbar, timeline, inspector) · compare/
server/                 fastpan2_server.py (GPU sidecar)
scripts/                make_demo_assets.py · mock_fastpan2.py · e2e-demo.mjs
docs/                   EVENT, DEMO, screens
```
