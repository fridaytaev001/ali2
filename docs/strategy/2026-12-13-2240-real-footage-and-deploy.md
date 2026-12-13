# Strategist run 2: 2026-12-13 22:40 UTC (real clock)

**Verdict:** at risk. The product works end to end on real footage. The risk is now the event itself: deadline, verbatim criteria and submission rules are still unknown, and a live run takes 60 to 120 s on stage.

## Highest-leverage change
Lock the hero run before anything else. Generate the Brazil v Germany 23:50 scenario on the deployed site (success clip plus one failure outcome), keep it in the saved project, and screen-record the whole flow as the offline fallback. It turns a two-minute wait on stage into an instant replay, and it is the demo moment. About 30 minutes.

## Prize map
| Prize | Targeted / abandoned | Reason | Evidence a judge will see |
|---|---|---|---|
| Main / best use of PAN 2 (TBD: confirm) | Targeted | FastPAN2 continues real match footage from the exact paused frame, raw 7-key captions | Side-by-side: real broadcast vs FastPAN2 branch, scoreboard and kits preserved |
| Reactor credits / sponsor (TBD) | Targeted | Every render runs through reactor/fast-pan2 | Status pill "FastPAN2 · Reactor", README section |
| OpenAI usage (if any prize) | Secondary | gpt-6.2-sol reads the frame, plans the ball path, estimates outcomes | Analysis panel: outcomes with likelihoods, vision check |

## Criteria scorecard (verbatim headings)
TBD: criteria not yet pasted into docs/EVENT.md. Scored against the generic four instead.

| Criterion | 1–5 | Gap | Fix | Minutes |
|---|---|---|---|---|
| Technically credible | 4 | Adherence is n=5, not stated anywhere | README "what works, what doesn't" with the n (below) | 15 |
| Legible to non-technical audience | 4 | Wait time during generation | Pre-generated hero run | 30 |
| Uses sponsor tools for real | 5 | None | Name them in the demo's first 15 s | 0 |
| Submitted on time | 2 | Deadline and requirements unknown | Paste the event page | 10 |

## Evidence so far (n stated)
- FastPAN2 follows the key action: 3 of 5 live runs before the prompt fix showed the intended action; after the "action starts at t=0, max 3 subjects" rule, 3 of 3 did (switch pass, Klose through ball, interception outcome). Plain-text rewrite mode: 0 of 1 (ball teleported).
- Likelihoods are the vision model's estimates, not calibrated statistics. Labeled as such in the UI.

## Plan to the next checkpoint
- Now: deploy to Vercel (free Hobby), user adds OPENAI_API_KEY, REACTOR_API_KEY, APP_PASSWORD.
- +30 min: hero run generated on the deployed site, fallback screen recording.
- +60 min: 3-minute script in docs/DEMO.md, rehearsed twice.

## Three questions judges will ask that the build can't answer yet
1. "How often does it actually do what the coach drew?" → say the n out loud (3 of 3 after the prompt fix), show one failure honestly.
2. "Where do the percentages come from?" → GPT's estimate from what's in the frame, shown with reasons; not a trained probability model. Next step would be calibration against event data.
3. "Can you use broadcast footage?" → for a private coaching tool on the club's own footage, yes; the demo uses FIFA's archived World Cup broadcast, not redistributed.
