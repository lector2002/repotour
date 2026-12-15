"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { NexusEvent, TourStep } from "@/contracts";
import { AskBox } from "./AskBox";
import type { AskRef } from "./ask";
import { CodePanel } from "./CodePanel";
import { MapOverlay } from "./MapOverlay";
import { NexusDrawer } from "./NexusDrawer";
import { StepCard } from "./StepCard";
import { TopBar } from "./TopBar";
import { TourMap } from "./TourMap";
import { Transport } from "./Transport";
import { VideoDialog } from "@/features/video/VideoDialog";
import type { Depth, TourPayload } from "./types";
import { buildSearch, clampStep, type PlayerUrlState } from "./urlState";
import { useNarration } from "./useNarration";
import { useReducedMotion } from "./useReducedMotion";

function narrationFor(step: TourStep, depth: Depth): string {
  const direct = step.narration?.[depth];
  if (direct?.trim()) return direct;
  return step.narration.developer || step.narration.beginner || step.narration.expert || "";
}

export function Player({
  payload,
  owner,
  repo,
  initial,
}: {
  payload: TourPayload;
  owner: string;
  repo: string;
  initial: PlayerUrlState;
}) {
  const { spec, code, events: recorded } = payload;
  const total = spec.steps.length;

  const [stepIndex, setStepIndex] = useState(() => clampStep(initial.step, total));
  const [depth, setDepth] = useState<Depth>(initial.depth);
  const [voice, setVoice] = useState(initial.voice);
  const [playing, setPlaying] = useState(initial.autoplay);
  const [pinned, setPinned] = useState<string | null>(null);
  const [pinnedLines, setPinnedLines] = useState<[number, number] | null>(null);
  const [glowModuleId, setGlowModuleId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [video, setVideo] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [events, setEvents] = useState<NexusEvent[]>(recorded);
  const reduced = useReducedMotion();
  const codeRef = useRef<HTMLDivElement>(null);
  const transportRef = useRef<HTMLDivElement>(null);
  const [transportHeight, setTransportHeight] = useState(128);

  const step = spec.steps[Math.min(stepIndex, total - 1)];
  const moduleName = useMemo(() => {
    if (!step) return "";
    return spec.modules.find((entry) => entry.id === step.moduleId)?.name ?? step.moduleId;
  }, [spec.modules, step]);

  const narration = step ? narrationFor(step, depth) : "";
  const isLast = stepIndex >= total - 1;

  const next = useCallback(() => {
    setStepIndex((index) => Math.min(index + 1, total - 1));
  }, [total]);
  const back = useCallback(() => {
    setStepIndex((index) => Math.max(index - 1, 0));
  }, []);
  const finish = useCallback(() => setPlaying(false), []);
  const openFile = useCallback((path: string) => {
    setPinned(path);
    setPinnedLines(null);
  }, []);
  const openRef = useCallback(
    (ref: AskRef) => {
      setPinned(ref.file);
      setPinnedLines(ref.lines);
      const ownerModule = spec.modules.find((entry) => entry.files.includes(ref.file));
      if (ownerModule) setGlowModuleId(ownerModule.id);
      codeRef.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    },
    [reduced, spec.modules],
  );
  const onAskEvent = useCallback((event: NexusEvent) => {
    setEvents((prev) => [event, ...prev]);
  }, []);

  const { beatMs, startedAt } = useNarration({
    text: narration,
    stepIndex,
    depth,
    playing,
    voice,
    isLast,
    onAdvance: next,
    onFinish: finish,
  });

  useEffect(() => {
    setPinned(null);
    setPinnedLines(null);
    setGlowModuleId(null);
  }, [stepIndex]);

  useEffect(() => {
    const query = buildSearch({ step: stepIndex + 1, depth, voice, autoplay: initial.autoplay });
    window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
  }, [stepIndex, depth, voice, initial.autoplay]);

  useEffect(() => {
    const el = transportRef.current;
    if (!el) return;
    const measure = () => setTransportHeight(Math.ceil(el.getBoundingClientRect().height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (event.key === " ") {
        if (target?.tagName === "BUTTON") return;
        event.preventDefault();
        setPlaying((value) => !value);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        back();
      } else if (event.key === "1") {
        setDepth("beginner");
      } else if (event.key === "2") {
        setDepth("developer");
      } else if (event.key === "3") {
        setDepth("expert");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back]);

  if (!step) return null;

  const codePath = pinned ?? step.file;
  const codeLines = pinned ? pinnedLines : step.lines;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <TopBar
        owner={owner}
        repo={repo}
        sha={spec.meta.sha}
        calls={events.length}
        onOpenNexus={() => setDrawer(true)}
        onMakeVideo={() => setVideo(true)}
      />

      <main
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-[var(--tour-pad)] pt-3 lg:grid lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-4 lg:overflow-hidden lg:px-4 lg:pb-4 lg:pt-4"
        style={{ "--tour-pad": `${transportHeight + 16}px` } as React.CSSProperties}
      >
        <div data-tour-map className="relative h-[160px] shrink-0 overflow-hidden rounded-xl bg-surface lg:h-full lg:min-h-0">
          <TourMap
            spec={spec}
            stepIndex={stepIndex}
            glowModuleId={glowModuleId}
            dockInset={transportHeight}
            onOpenFile={openFile}
          />
          <button
            type="button"
            aria-label="Expand map"
            title="Expand map"
            onClick={() => setMapOpen(true)}
            className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg bg-raised/90 text-muted shadow-[inset_0_0_0_1px_var(--color-border)] hover:text-accent lg:hidden"
          >
            <ExpandIcon />
          </button>
        </div>

        <div className="relative flex min-w-0 shrink-0 flex-col gap-3 lg:grid lg:h-full lg:min-h-0 lg:grid-rows-[minmax(0,42%)_auto_minmax(280px,1fr)] lg:gap-3 lg:overflow-hidden">
          <div className="order-1 flex min-w-0 flex-col lg:order-none lg:min-h-0">
            <StepCard
              moduleName={moduleName}
              title={step.title}
              narration={narration}
              depth={depth}
              stepIndex={stepIndex}
              playing={playing}
              beatMs={beatMs}
              startedAt={startedAt}
              onDepth={setDepth}
              className="lg:max-h-full"
            />
          </div>
          <div className="fixed bottom-[var(--tour-pad)] right-3 z-20 flex min-w-0 flex-col lg:static lg:order-none lg:right-auto lg:bottom-auto lg:z-auto lg:w-full">
            <AskBox
              owner={owner}
              repo={repo}
              stepId={step.id}
              stepIndex={stepIndex}
              depth={depth}
              onRef={openRef}
              onEvent={onAskEvent}
            />
          </div>
          <div
            ref={codeRef}
            data-tour-code
            className="order-2 flex h-[52svh] min-h-0 min-w-0 lg:order-none lg:h-auto lg:min-h-[280px]"
          >
            <CodePanel path={codePath} code={code[codePath]} lines={codeLines} />
          </div>
        </div>
      </main>

      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 z-20 h-4 bg-gradient-to-t from-bg to-transparent lg:hidden"
        style={{ bottom: transportHeight }}
      />

      <div
        ref={transportRef}
        className="fixed inset-x-0 bottom-0 z-30 bg-bg px-3 pb-[calc(env(safe-area-inset-bottom)+8px)] lg:static lg:z-auto lg:bg-transparent lg:px-4 lg:pb-4"
      >
        <Transport
          stepIndex={stepIndex}
          total={total}
          playing={playing}
          voice={voice}
          beatMs={beatMs}
          startedAt={startedAt}
          onBack={back}
          onNext={next}
          onTogglePlay={() => setPlaying((value) => !value)}
          onToggleVoice={() => setVoice((value) => !value)}
          onJump={(index) => setStepIndex(index)}
        />
      </div>

      <MapOverlay
        open={mapOpen}
        spec={spec}
        stepIndex={stepIndex}
        glowModuleId={glowModuleId}
        onClose={() => setMapOpen(false)}
        onOpenFile={openFile}
      />

      <NexusDrawer open={drawer} events={events} onClose={() => setDrawer(false)} />

      <VideoDialog
        open={video}
        owner={owner}
        repo={repo}
        spec={spec}
        code={code}
        depth={depth}
        onDepth={setDepth}
        onClose={() => setVideo(false)}
      />
    </div>
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M6 2H2v4M10 2h4v4M6 14H2v-4M10 14h4v-4" />
    </svg>
  );
}
