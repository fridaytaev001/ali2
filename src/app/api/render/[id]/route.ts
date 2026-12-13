import { getProvider } from "@/server/providers";

/** Step 3: poll a remote render. */
export async function GET(_req: Request, ctx: RouteContext<"/api/render/[id]">) {
  const { id } = await ctx.params;
  const provider = getProvider();
  if (!provider.poll) return Response.json({ error: "This provider has no remote renders" }, { status: 400 });
  try {
    return Response.json(await provider.poll(id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json({ status: "running", warning: err instanceof Error ? err.message : String(err) }, { headers: { "Cache-Control": "no-store" } });
  }
}
