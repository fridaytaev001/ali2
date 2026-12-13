import { getProvider } from "@/server/providers";

/** Stable video URL: redirects to a fresh short-lived download link on every request. */
export async function GET(_req: Request, ctx: RouteContext<"/api/render/[id]/video">) {
  const { id } = await ctx.params;
  const provider = getProvider();
  if (!provider.videoUrl) return new Response("Not available", { status: 404 });
  try {
    return Response.redirect(await provider.videoUrl(id), 302);
  } catch {
    return new Response("Clip not found", { status: 404 });
  }
}
