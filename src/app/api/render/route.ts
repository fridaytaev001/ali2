import type { PromptPackage } from "@/lib/types";
import { getProvider } from "@/server/providers";

export const maxDuration = 60;

/** Step 2: start the world-model render from the clean frame and the caption. */
export async function POST(req: Request) {
  const provider = getProvider();
  if (!provider.ready()) return Response.json({ error: `Video provider "${provider.id}" is not configured: ${provider.note()}` }, { status: 503 });
  const form = await req.formData();
  const frame = form.get("modelFrame");
  if (!frame || typeof frame === "string") return Response.json({ error: "modelFrame is required" }, { status: 400 });
  try {
    const out = await provider.start({
      firstFramePng: Buffer.from(await frame.arrayBuffer()),
      prompt: JSON.parse(String(form.get("prompt"))) as PromptPackage,
      durationSec: Math.min(20, Math.max(5, Math.round(Number(form.get("durationSec")) || 5))),
      seed: Number(form.get("seed")) || 1234,
      actionType: String(form.get("actionType") || "pass"),
    });
    return Response.json({ ...out, provider: provider.id });
  } catch (err) {
    console.error("[afterplay] render failed", err);
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
