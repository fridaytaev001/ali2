import type { Annotation } from "@/lib/types";
import { analyze, visionReady } from "@/server/vision";
import { buildTemplatePrompt } from "@/server/prompt-template";

// The vision model reads up to four images and plans the play: allow it time.
export const maxDuration = 300;

const buf = async (f: FormDataEntryValue | null) => (f && typeof f !== "string" ? Buffer.from(await f.arrayBuffer()) : null);

/** Step 1: read the play and write the FastPAN2 caption. Stateless: returns the prompt package. */
export async function POST(req: Request) {
  const form = await req.formData();
  const annotations = JSON.parse(String(form.get("annotations") || "[]")) as Annotation[];
  const instructions = String(form.get("instructions") || "").slice(0, 2000);
  const actionType = String(form.get("actionType") || "pass");
  const durationSec = Math.min(20, Math.max(5, Math.round(Number(form.get("durationSec")) || 5)));
  const outcome = form.get("outcome") ? String(form.get("outcome")).slice(0, 300) : undefined;
  const template = buildTemplatePrompt({ annotations, instructions, actionType, durationSec });
  if (!visionReady()) return Response.json(template);

  const cleanFrame = await buf(form.get("cleanFrame"));
  const annotatedFrame = await buf(form.get("annotatedFrame"));
  if (!cleanFrame || !annotatedFrame) return Response.json({ error: "cleanFrame and annotatedFrame are required" }, { status: 400 });
  const contextFrames: { offsetSec: number; png: Buffer }[] = [];
  for (const [k, v] of form.entries()) {
    const m = /^context_(-?[\d.]+)$/.exec(k);
    const b = await buf(v);
    if (m && b) contextFrames.push({ offsetSec: Number(m[1]), png: b });
  }
  contextFrames.sort((a, b) => a.offsetSec - b.offsetSec);
  try {
    const prompt = await analyze({ cleanFramePng: cleanFrame, annotatedFramePng: annotatedFrame, contextFrames: contextFrames.slice(0, 4), annotations, instructions, actionType, durationSec, outcome });
    return Response.json({ ...prompt, plain_prompt: template.plain_prompt });
  } catch (err) {
    console.error("[afterplay] analyze failed", err);
    return Response.json({ error: `Analysis failed: ${err instanceof Error ? err.message : String(err)}` }, { status: 502 });
  }
}
