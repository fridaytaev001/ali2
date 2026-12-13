import { connection } from "next/server";
import { getProvider } from "@/server/providers";
import { visionModel, visionProvider, visionReady } from "@/server/vision";
import type { ServerConfig } from "@/lib/types";

export async function GET() {
  await connection(); // read env at request time, never at build
  const p = getProvider();
  const cfg: ServerConfig = {
    provider: p.id,
    providerReady: p.ready(),
    providerNote: p.note(),
    visionReady: visionReady(),
    visionModel: visionModel(),
    visionProvider: visionProvider(),
  };
  return Response.json(cfg);
}
