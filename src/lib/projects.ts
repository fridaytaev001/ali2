"use client";

import type { Scenario } from "./types";

/** Local project persistence in IndexedDB. Uploaded video blobs are stored alongside metadata. */
export interface SavedProject {
  id: string;
  name: string;
  videoName: string;
  isDemo: boolean;
  demoUrl?: string;
  videoBlob?: Blob;
  scenarios: Scenario[];
  updatedAt: number;
}

const DB = "afterplay";
const STORE = "projects";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

export const saveProject = (p: SavedProject) => tx("readwrite", (s) => s.put(p));
export const deleteProject = (id: string) => tx("readwrite", (s) => s.delete(id));
export const getProject = (id: string) => tx<SavedProject | undefined>("readonly", (s) => s.get(id));
export async function listProjects(): Promise<SavedProject[]> {
  const all = await tx<SavedProject[]>("readonly", (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
