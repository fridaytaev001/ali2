"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FolderOpen, Upload, FileJson, Film, Trash2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { deleteProject, listProjects, type SavedProject } from "@/lib/projects";
import { openDemo, openFile, openSaved } from "@/lib/project-actions";
import { cn } from "@/lib/utils";

export function TopBar() {
  const name = useStore((s) => s.projectName);
  const set = useStore((s) => s.set);
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <header className="flex h-11 shrink-0 items-center gap-3 border-b border-border bg-[var(--panel)] px-3">
      <Logo />
      <div className="h-5 w-px bg-border" />
      <input
        value={name}
        onChange={(e) => set({ projectName: e.target.value })}
        className="h-7 w-[260px] rounded-[3px] border border-transparent bg-transparent px-1.5 text-[13px] font-medium outline-none hover:border-border focus:border-[var(--lime)]/50"
        aria-label="Project name"
      />
      <div className="flex-1" />
      <StatusPill />
      <input
        ref={fileInput}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) openFile(f);
          e.target.value = "";
        }}
      />
      <BarButton onClick={() => fileInput.current?.click()} icon={<Upload className="size-3.5" />}>
        Upload video
      </BarButton>
      <ExportMenu />
      <ProjectsMenu />
    </header>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
        <rect width="20" height="20" rx="3" fill="#c6f432" />
        <path d="M5 14.5 9.2 5.5h1.6L15 14.5" stroke="#0b0c0d" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
        <path d="M7.2 11h3.4l2.6-3" stroke="#0b0c0d" strokeWidth="1.6" fill="none" strokeDasharray="1.8 1.4" />
      </svg>
      <span className="text-[14px] font-semibold tracking-tight">Retro Coach</span>
    </div>
  );
}

function StatusPill() {
  const c = useStore((s) => s.config);
  if (!c) return null;
  const demo = c.provider === "demo";
  return (
    <div
      className={cn(
        "flex h-7 items-center gap-2 rounded-[3px] border px-2 font-mono text-[10.5px]",
        demo ? "border-[var(--pass)]/30 text-[var(--pass)]" : c.providerReady ? "border-border text-muted-foreground" : "border-[var(--opp)]/40 text-[var(--opp)]",
      )}
      title={c.providerNote}
    >
      <span className={cn("size-1.5 rounded-full", demo ? "bg-[var(--pass)]" : c.providerReady ? "bg-[var(--lime)]" : "bg-[var(--opp)]")} />
      {demo ? "DEMO MODE" : c.provider === "fastvideo" ? "FastPAN2 · self-hosted" : "FastPAN2 · Reactor"}
      <span className="text-border">|</span>
      <span className={c.visionReady ? "" : "opacity-60"}>{c.visionReady ? c.visionModel : "no vision key"}</span>
    </div>
  );
}

function BarButton({ onClick, icon, children, active }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cn("flex h-7 items-center gap-1.5 rounded-[3px] px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground", active && "bg-accent text-foreground")}
    >
      {icon}
      {children}
    </button>
  );
}

function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  return { open, setOpen, ref };
}

function Menu({ children }: { children: React.ReactNode }) {
  return <div className="absolute top-full right-0 z-50 mt-1 min-w-[240px] rounded-[4px] border border-border bg-popover p-1 shadow-2xl shadow-black/50">{children}</div>;
}

function MenuItem({ onClick, icon, children, hint, disabled }: { onClick: () => void; icon?: React.ReactNode; children: React.ReactNode; hint?: string; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className="flex w-full items-center gap-2 rounded-[3px] px-2 py-1.5 text-left text-[12px] hover:bg-accent disabled:opacity-40">
      <span className="text-muted-foreground">{icon}</span>
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="font-mono text-[10px] text-muted-foreground">{hint}</span>}
    </button>
  );
}

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}

function ExportMenu() {
  const { open, setOpen, ref } = useMenu();
  const s = useStore();
  const active = s.scenarios.find((x) => x.id === s.activeScenarioId && x.videoUrl);
  const exportJson = () => {
    const data = {
      project: s.projectName,
      video: s.videoName,
      exportedAt: new Date().toISOString(),
      note: "Generated scenarios are hypothetical AI simulations, not predictions.",
      scenarios: s.scenarios.map(({ id, name, decisionTime, actionType, instructions, durationSec, annotations, prompt, provider, status, createdAt }) => ({
        id, name, decisionTime, actionType, instructions, durationSec, annotations, prompt, provider, status, createdAt: new Date(createdAt).toISOString(),
      })),
    };
    download(URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), `${s.projectName || "afterplay"}.json`);
    setOpen(false);
  };
  return (
    <div ref={ref} className="relative">
      <BarButton onClick={() => setOpen(!open)} icon={<Download className="size-3.5" />} active={open}>
        Export <ChevronDown className="size-3" />
      </BarButton>
      {open && (
        <Menu>
          <MenuItem onClick={exportJson} icon={<FileJson className="size-3.5" />} disabled={!s.scenarios.length}>
            Scenarios and prompts (JSON)
          </MenuItem>
          <MenuItem
            onClick={() => {
              if (active?.videoUrl) download(active.videoUrl, `${active.name}.mp4`);
              setOpen(false);
            }}
            icon={<Film className="size-3.5" />}
            disabled={!active}
          >
            {active ? `Clip: ${active.name}` : "Clip (open a scenario first)"}
          </MenuItem>
        </Menu>
      )}
    </div>
  );
}

function ProjectsMenu() {
  const { open, setOpen, ref } = useMenu();
  const [items, setItems] = useState<SavedProject[]>([]);
  const current = useStore((s) => s.projectId);
  useEffect(() => {
    if (open) void listProjects().then(setItems).catch(() => setItems([]));
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <BarButton onClick={() => setOpen(!open)} icon={<FolderOpen className="size-3.5" />} active={open}>
        Projects <ChevronDown className="size-3" />
      </BarButton>
      {open && (
        <Menu>
          <MenuItem
            onClick={() => {
              openDemo();
              setOpen(false);
            }}
            icon={<PlayCircle className="size-3.5" />}
          >
            New from sample clip
          </MenuItem>
          <div className="my-1 h-px bg-border" />
          <div className="px-2 py-1 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Saved on this device</div>
          {items.length === 0 && <div className="px-2 py-1.5 text-[12px] text-muted-foreground">Nothing saved yet</div>}
          {items.map((p) => (
            <div key={p.id} className="group flex items-center">
              <MenuItem
                onClick={() => {
                  void openSaved(p.id).catch((e) => toast.error(String(e)));
                  setOpen(false);
                }}
                hint={`${p.scenarios.length} alt`}
              >
                <span className={cn(p.id === current && "text-[var(--lime)]")}>{p.name}</span>
              </MenuItem>
              <button
                aria-label="Delete project"
                onClick={async () => {
                  await deleteProject(p.id);
                  setItems((xs) => xs.filter((x) => x.id !== p.id));
                }}
                className="mr-1 hidden rounded-[2px] p-1 text-muted-foreground group-hover:block hover:text-[var(--opp)]"
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          ))}
        </Menu>
      )}
    </div>
  );
}
