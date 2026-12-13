import type { ProviderId } from "@/lib/types";
import { demoProvider } from "./demo";
import { fastvideoProvider } from "./fastvideo";
import { reactorProvider } from "./reactor";
import type { VideoProvider } from "./types";

const REGISTRY: Record<ProviderId, VideoProvider> = {
  fastvideo: fastvideoProvider,
  reactor: reactorProvider,
  demo: demoProvider,
};

/** VIDEO_PROVIDER picks the backend. Defaults to demo so the app runs with no keys. */
export function getProvider(): VideoProvider {
  const id = (process.env.VIDEO_PROVIDER || "demo") as ProviderId;
  return REGISTRY[id] ?? demoProvider;
}
