import { startJob } from "@/server/jobs";
import type { Annotation, PromptPackage } from "@/lib/types";

const buf = async (f: FormDataEntryValue | null) =>
  f && typeof f !== "string" ? Buffer.from(await f.arrayBuffer()) : null;

export async function POST(req: Request) {
  const form = await req.formData();
  const cleanFrame = await buf(form.get("cleanFrame"));
  const modelFrame = await buf(form.get("modelFrame"));
  const annotatedFrame = await buf(form.get("annotatedFrame"));
  if (!cleanFrame || !modelFrame || !annotatedFrame) {
    return Response.json({ error: "cleanFrame, modelFrame and annotatedFrame are required" }, { status: 400 });
  }
  const contextFrames: { offsetSec: number; png: Buffer }[] = [];
  for (const [k, v] of form.entries()) {
    const m = /^context_(-?[\d.]+)$/.exec(k);
    const png = await buf(v);
    if (m && png) contextFrames.push({ offsetSec: Number(m[1]), png });
  }
  contextFrames.sort((a, b) => a.offsetSec - b.offsetSec);
  const durationSec = Math.min(20, Math.max(5, Math.round(Number(form.get("durationSec")) || 5)));
  const override = form.get("promptOverride");
  const job = startJob({
    cleanFrame,
    modelFrame,
    annotatedFrame,
    contextFrames: contextFrames.slice(0, 4),
    annotations: JSON.parse(String(form.get("annotations") || "[]")) as Annotation[],
    instructions: String(form.get("instructions") || "").slice(0, 2000),
    actionType: String(form.get("actionType") || "pass"),
    durationSec,
    seed: Number(form.get("seed")) || 1234,
    outcome: form.get("outcome") ? String(form.get("outcome")).slice(0, 300) : undefined,
    promptOverride: override ? (JSON.parse(String(override)) as PromptPackage) : undefined,
  });
  return Response.json({ jobId: job.id });
}
