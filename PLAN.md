# Plan

## Win condition
TBD: confirm the prize list. Working assumption: win the main IFM PAN 2 prize at World Model Build Day SF and place in "best use of PAN 2".

**Thesis:** "Same frame, same footage. The coach changes one decision, and the PAN 2 world model renders what that decision would have looked like, side by side with what really happened."

**Demo moment:** the coach drags a dashed yellow arrow from the shooter to the open corner, clicks Generate, and that arrow becomes moving footage of the kick-out. Then the right pane splits off from the original at the "Reality diverges" marker.

## Decisions log
### 2026-12-13 20:31 UTC: research and architecture
- Stack as requested: Next.js 16 App Router, TS, Tailwind 4, shadcn (base-ui), Konva, Lucide. (user)
- FastPAN2 has no hosted API, and Reactor doesn't list it. Built a provider interface with three backends: `fastvideo` (our GPU sidecar around the model card's FastVideo call), `reactor` (documented clip HTTP API, slug from env) and `demo` (labeled placeholders). Flagged, made alone.
- Vision model: `claude-opus-5-5` with structured output writes the PAN 2 caption. A template fallback covers missing keys. Flagged, made alone.
- Demo footage: the repo can't ship real broadcast clips, so the sample is a synthetic top-down render. Placeholder alternatives have their label burned in. Flagged, made alone.
- Open, waiting on the user: (1) hackathon GPU endpoint or credentials. Recommendation: ask organizers for a FastPAN2 URL on a B200/B300 and set `VIDEO_PROVIDER=fastvideo`. (2) An `ANTHROPIC_API_KEY` for vision captions. (3) A real basketball clip you have rights to, ideally a static or broadcast wide angle, 5 to 15 s around one decision.

## Decomposition
### 1. Technically credible
- [x] 1.1 Upload, play, pause, frame step, extract frame
- [x] 1.2 Annotations normalized 0..1; clean / annotated / model frames separated
- [x] 1.3 Vision → PAN 2 caption (field names from IFM's published format)
- [x] 1.4 Provider interface; fastvideo wiring verified against a contract stub (121 frames, 1248x704, PNG, JSON caption)
- [ ] 1.5 TBD: one real FastPAN2 run on sports footage. This is the riskiest assumption: can FastPAN2 follow "pass to the left corner" at all?
- [ ] 1.6 Prompt A/B on the same frame: vision caption vs template caption, 3 seeds each, judged by eye. State n.
### 2. Legible to a non-technical audience
- [x] 2.1 Synced compare with lead-in and a divergence marker
- [x] 2.2 Branch lanes on the timeline; switching scenarios without regenerating
### 3. Uses the sponsor tools for real
- 3.1 PAN 2 / FastPAN2: NON-NEGOTIABLE. Needs the GPU endpoint (see open item 1).
- 3.2 Reactor: implemented to the documented API, but only useful if the event exposes a PAN 2 model there.
### 4. Submitted and demoed on time
- [x] 4.1 Minimum demoable product (demo mode, end to end)
- [ ] 4.2 Real-output demo recorded as the fallback capture
- [ ] 4.3 Rehearsed x2
- [ ] 4.4 Submitted by deadline minus 30 min (TBD: deadline)

## Strategist pass (20:55 UTC)
- **Verdict:** the product shell is demo-ready. The thesis depends entirely on one untested fact: whether FastPAN2 follows a tactical instruction from a sports frame.
- **Highest-leverage change:** get GPU access and run 3 seeds on one real clip before touching any UI. If adherence is weak, shorten clips to 5 s, make the caption name one action, and demo the strongest of the 3 seeds with that stated out loud.
- **Questions judges will ask:** Does the model actually follow the arrow, and how often (n)? Why not just draw it in 2D? (Answer: athletes see real bodies and a real defensive reaction, the thing coaches can't draw.) What does the vision step add over the raw instruction? (Show the A/B.)

## Cut / deferred
- **Player auto-tracking:** CUT for now. Manual select is reliable on stage.
- **Comparison video export:** DEFERRED. Ship JSON and clip export.
- **Accounts/DB:** CUT.
