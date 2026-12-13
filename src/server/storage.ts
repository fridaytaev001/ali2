import path from "node:path";
import fs from "node:fs/promises";

export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.AFTERPLAY_DATA_DIR || path.join(process.cwd(), ".data"));
export const GEN_DIR = path.join(DATA_DIR, "generations");
export const PUBLIC_DIR = path.join(process.cwd(), "public");

export async function ensureDirs() {
  await fs.mkdir(GEN_DIR, { recursive: true });
}

export const genPath = (name: string) => path.join(/*turbopackIgnore: true*/ GEN_DIR, name);

export async function exists(p: string) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
