"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { TourStep } from "@/contracts";
import { CodePanel } from "./CodePanel";
import { NexusDrawer } from "./NexusDrawer";
import { StepCard } from "./StepCard";
import { TopBar } from "./TopBar";
import { TourMap } from "./TourMap";
import { Transport } from "./Transport";
import type { Depth, TourPayload } from "./types";
import { buildSearch, clampStep, type PlayerUrlState } from "./urlState";
import { useNarration } from "./useNarration";

function narrationFor(step: TourStep, depth: Depth): string {
  const direct = step.narration[depth];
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
  const { spec, code, events } = payload;
  const total = spec.steps.length;

  const [stepIndex, setStepIndex] = useState(() => clampStep(initial.step, total));
  const [depth, setDepth] = useState<Depth>(initial.depth);
  const [voice, setVoice] = useState(initial.voice);
  const [playing, setPlaying] = useState(initial.autoplay);
  const [pinned, setPinned] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);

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
  const openFile = useCallback((path: string) => setPinned(path), []);

  useNarration({ text: narration, stepIndex, depth, playing, voice, isLast, onAdvance: next, onFinish: finish });

  useEffect(() => {
    setPinned(null);
  }, [stepIndex]);

  useEffect(() => {
    const query = buildSearch({ step: stepIndex + 1, depth, voice, autoplay: initial.autoplay });
    window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
  }, [stepIndex, depth, voice, initial.autoplay]);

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
  const codeLines = pinned ? null : step.lines;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <TopBar owner={owner} repo={repo} sha={spec.meta.sha} onOpenNexus={() => setDrawer(true)} />

      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-40 pt-3 lg:grid lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-4 lg:overflow-hidden lg:px-4 lg:pb-4 lg:pt-4">
        <div
          data-tour-map
          className="h-[38vh] min-h-[220px] shrink-0 overflow-hidden rounded-2xl border border-border bg-surface lg:h-full lg:min-h-0"
        >
          <TourMap spec={spec} stepIndex={stepIndex} onOpenFile={openFile} />
        </div>

        <div className="flex min-w-0 shrink-0 flex-col gap-3 lg:min-h-0">
          <StepCard
            moduleName={moduleName}
            title={step.title}
            narration={narration}
            depth={depth}
            stepIndex={stepIndex}
          />
          <div
            data-tour-code
            className="flex h-[46vh] max-h-[50vh] min-h-0 min-w-0 lg:h-auto lg:max-h-none lg:flex-1"
          >
            <CodePanel path={codePath} code={code[codePath]} lines={codeLines} />
          </div>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-bg via-bg to-transparent px-3 pb-3 pt-2 lg:static lg:z-auto lg:bg-none lg:px-4 lg:pb-4 lg:pt-0">
        <Transport
          stepIndex={stepIndex}
          total={total}
          playing={playing}
          voice={voice}
          depth={depth}
          onBack={back}
          onNext={next}
          onTogglePlay={() => setPlaying((value) => !value)}
          onToggleVoice={() => setVoice((value) => !value)}
          onJump={(index) => setStepIndex(index)}
          onDepth={setDepth}
        />
      </div>

      <NexusDrawer open={drawer} events={events} onClose={() => setDrawer(false)} />
    </div>
  );
}
