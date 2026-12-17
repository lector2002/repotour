"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "@/features/player/useReducedMotion";
import { ChainEditor } from "./ChainEditor";
import { Controls, PresetPicker } from "./Controls";
import { findKey, type WorldData } from "./data";
import { DEFAULT_CHAIN } from "./express";
import { CodeCard, EventLog, StatePanel } from "./Panels";
import { simulate, summarize } from "./simulate";
import type { LayerKind, PresetId } from "./types";
import { usePlayback } from "./usePlayback";
import { kindOfStation, WorldCanvas } from "./WorldCanvas";

type Props = { data: WorldData; mode: "world" | "lab" };

function Header({ data, mode }: Props) {
  const base = `/world/${data.owner}/${data.repo}`;
  const tabs = [
    { href: `/tour/${data.owner}/${data.repo}`, label: "Tour", on: false },
    { href: base, label: "Virtual repo", on: mode === "world" },
    { href: `${base}/lab`, label: "Middleware lab", on: mode === "lab" },
  ];
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-3 sm:px-4">
      <Link href="/" className="shrink-0 font-display text-base font-semibold text-text hover:text-accent">RepoTour</Link>
      <span className="hidden truncate font-mono text-sm text-text sm:inline">{data.owner}/{data.repo}</span>
      <span className="hidden font-mono text-xs text-tertiary md:inline">{data.sha.slice(0, 7)}</span>
      <nav className="ml-auto flex min-w-0 gap-1 overflow-x-auto" aria-label="Views">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            aria-current={tab.on ? "page" : undefined}
            className={`flex h-11 shrink-0 items-center rounded-lg px-3 text-sm sm:h-9 ${tab.on ? "bg-raised text-accent" : "text-muted hover:text-text"}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function Legend() {
  const items = [
    ["bg-accent", "Express itself (lib/)"],
    ["bg-model-2", "A package Express uses"],
    ["bg-warning", "Your app's code (from examples/)"],
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(([dot, text]) => (
        <li key={text} className="flex items-center gap-1.5">
          <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />
          {text}
        </li>
      ))}
    </ul>
  );
}

function useHistory(initial: LayerKind[]) {
  const [past, setPast] = useState<LayerKind[][]>([]);
  const [present, setPresent] = useState(initial);
  const [future, setFuture] = useState<LayerKind[][]>([]);
  return {
    chain: present,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    set: (next: LayerKind[]) => {
      setPast([...past, present]);
      setPresent(next);
      setFuture([]);
    },
    undo: () => {
      if (!past.length) return;
      setFuture([present, ...future]);
      setPresent(past.at(-1)!);
      setPast(past.slice(0, -1));
    },
    redo: () => {
      if (!future.length) return;
      setPast([...past, present]);
      setPresent(future[0]!);
      setFuture(future.slice(1));
    },
  };
}

export function RepoWorld({ data, mode }: Props) {
  const history = useHistory(DEFAULT_CHAIN);
  const chain = mode === "lab" ? history.chain : DEFAULT_CHAIN;
  const [preset, setPreset] = useState<PresetId>("normal");
  const [picked, setPicked] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const ticks = useMemo(() => simulate(chain, preset), [chain, preset]);
  const playback = usePlayback(ticks.length, reduced);
  const tick = ticks[Math.min(playback.index, ticks.length - 1)]!;
  const result = useMemo(() => summarize(ticks), [ticks]);
  const baseline = useMemo(() => summarize(simulate(DEFAULT_CHAIN, preset)), [preset]);
  const finished = playback.index === ticks.length - 1 && playback.frac >= 1;

  const { restart } = playback;
  const autoplay = useRef(false);
  useEffect(() => {
    restart(autoplay.current);
    autoplay.current = false;
    setPicked(null);
  }, [ticks, restart]);

  const edit = (apply: () => void) => {
    autoplay.current = true;
    apply();
  };

  const editor =
    mode === "lab" ? (
      <ChainEditor
        chain={history.chain}
        stations={data.stations}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onChange={(next) => edit(() => history.set(next))}
        onUndo={() => edit(history.undo)}
        onRedo={() => edit(history.redo)}
      />
    ) : null;

  const shownId = picked ?? tick.at;
  const station = data.stations[kindOfStation(shownId)] ?? data.stations.house!;
  const codeKey = picked ? station.code : tick.code ? findKey(tick.code) : station.code;
  const snippet = codeKey ? data.snippets[codeKey] ?? null : null;
  const answeredBy = result.answeredBy ? data.stations[kindOfStation(result.answeredBy)]?.label : null;

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <Header data={data} mode={mode} />
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-3xl">
            <h1 className="font-display text-[28px] leading-tight tracking-[-0.02em] text-text">
              {mode === "lab" ? "Middleware lab: change the list, watch the request" : "A request's trip through Express"}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {mode === "lab"
                ? "In Express the order of app.use and app.get decides who answers a request. In this lab the list is yours, and the same request runs again after each change."
                : "A request passes three kinds of code: Express itself, the packages it uses, and the app built on it. Here it travels as a letter through each stop, and the answer comes back as a parcel."}
            </p>
          </div>
          <Legend />
        </div>

        <PresetPicker value={preset} onChange={setPreset} only={mode === "lab" ? undefined : ["normal", "notFound", "error", "repeat", "notYou"]} />

        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="panel flex flex-col rounded-xl">
              <div className="aspect-[1/1] w-full p-1 sm:aspect-[16/8]">
                <WorldCanvas
                  chain={chain}
                  ticks={ticks}
                  index={playback.index}
                  frac={playback.frac}
                  stations={data.stations}
                  selected={picked}
                  onPick={(id) => setPicked(id === picked ? null : id)}
                />
              </div>
              <p className="min-h-[3.5rem] border-t border-border px-4 py-3 text-base leading-snug text-text" aria-live="polite">
                <span className={`mr-2 font-mono text-sm ${tick.phase === "error" ? "text-error" : "text-accent"}`}>{String(playback.index + 1).padStart(2, "0")}</span>
                {tick.say}
              </p>
              <div className="border-t border-border">
                <Controls
                  ticks={ticks}
                  index={playback.index}
                  playing={playback.playing}
                  speed={playback.speed}
                  onPlay={playback.play}
                  onStep={playback.step}
                  onBack={playback.back}
                  onReset={() => playback.restart(false)}
                  onJump={playback.jump}
                  onSpeed={playback.setSpeed}
                />
              </div>
            </div>
            {finished || mode === "lab" ? (
              <p className="panel rounded-xl px-4 py-3 text-sm text-muted" data-testid="result">
                <span className="text-text">Answer: {result.status}</span>
                {answeredBy ? <> from {answeredBy}</> : null}. {result.ran.length} middleware ran, {result.skipped.length} {result.skipped.length === 1 ? "was" : "were"} skipped.
                {mode === "lab" ? (
                  <span className="mt-1 block">
                    With the starting list the answer was {baseline.status}
                    {baseline.status !== result.status ? <span className="text-warning">, so your change made a difference</span> : null}.
                  </span>
                ) : null}
              </p>
            ) : null}
            {/* On a phone the list sits right under the world, so an edit and its effect stay on one screen. */}
            {editor ? <div className="lg:hidden">{editor}</div> : null}
            <CodeCard station={station} snippet={snippet} />
          </div>

          <div className="flex min-h-0 flex-col gap-4">
            {editor ? <div className="hidden lg:block">{editor}</div> : null}
            <StatePanel tick={tick} />
            <div className="max-h-[420px] min-h-[240px] lg:flex-1">
              <EventLog ticks={ticks} index={playback.index} onJump={playback.jump} />
            </div>
          </div>
        </div>

        {mode === "world" ? (
          <section className="panel rounded-xl p-4" aria-labelledby="flow-title">
            <h2 id="flow-title" className="font-display text-base text-text">Checked against the analysis</h2>
            <p className="mt-1 text-sm text-muted">{data.orderFlow ? <>The Express stops (app.handle, res.send, the ETag, req.fresh) follow the file order of the flow “{data.orderFlow}”. Their lines, code and notes are looked up in the analysis.</> : <>No analysis flow matches the order of the Express stops.</>}</p>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {data.flows.map((flow) => (
                <ol key={flow.title} className="space-y-1">
                  <li className="text-sm text-text">{flow.title}</li>
                  {flow.steps.map((step, i) => (
                    <li key={i} className="grid grid-cols-[1.75rem_1fr] gap-2 text-sm leading-snug text-muted">
                      <span className="font-mono text-xs leading-5 text-tertiary">{String(i + 1).padStart(2, "0")}</span>
                      <span><span className="font-mono text-xs text-text">{step.file}</span> {step.note}</span>
                    </li>
                  ))}
                </ol>
              ))}
            </div>
          </section>
        ) : null}
        <p className="pb-2 text-xs text-tertiary">
          Mockup for Express only. Files, line numbers, code, part names and the notes marked “The analysis says” are looked up in RepoTour's analysis of {data.owner}/{data.repo} at {data.sha.slice(0, 7)}, and a test checks the order of the Express stops against its flows. The list of stops, the middleware behaviour, the requests and the sentences are written by hand for this mockup; the ETag value only has the real shape.
        </p>
      </main>
    </div>
  );
}
