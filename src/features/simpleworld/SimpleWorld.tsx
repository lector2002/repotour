"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SimpleSceneRecord } from "@/contracts";
import { useReducedMotion } from "@/features/player/useReducedMotion";
import { ballLabel } from "./layout";
import { kindIconPath, kindLook } from "./kinds";
import { createSimpleWorld, type SimpleWorldHandle } from "./world";

type Snippet = { file: string; start: number; lines: string[] };

type Props = {
  record: SimpleSceneRecord;
  snippets: Record<string, Snippet>;
};

const STEP_MS = 4000;
const TRAVEL_MS = 1200;
const CROWDED_PX = 96;
const EDGE_PX = 4;

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0">
      <path d={d} />
    </svg>
  );
}

function ControlButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-surface px-2 text-sm text-text shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-raised hover:text-accent disabled:cursor-not-allowed disabled:opacity-35 sm:px-4"
    >
      {children}
    </button>
  );
}

function KindIcon({ paths, className }: { paths: string[]; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function SimpleWorld({ record, snippets }: Props) {
  const { scene } = record;
  const steps = scene.steps;
  const lastIndex = steps.length - 1;
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [t, setT] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<SimpleWorldHandle | null>(null);
  const labelRefs = useRef(new Map<string, HTMLSpanElement>());
  const badgeRefs = useRef(new Map<string, HTMLSpanElement>());
  const ballPillRef = useRef<HTMLSpanElement>(null);
  const liveRef = useRef({ index: 0, t: 1, playing: false, elapsed: 0 });
  liveRef.current.index = index;
  liveRef.current.t = t;
  liveRef.current.playing = playing;

  const draw = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    const current = liveRef.current;
    world.show(current.index, current.t);
    const labels = world.labels();
    const xs = labels.map((label) => label.x).sort((a, b) => a - b);
    const crowded = xs.some((x, i) => i > 0 && x - xs[i - 1]! < CROWDED_PX);
    const boxWidth = boxRef.current?.clientWidth ?? 0;
    for (const label of labels) {
      const el = labelRefs.current.get(label.id);
      if (!el) continue;
      const half = el.offsetWidth / 2;
      const x = Math.min(Math.max(label.x, half + EDGE_PX), boxWidth - half - EDGE_PX);
      const offscreen = label.x < 0 || label.x > boxWidth;
      el.style.transform = `translate(${x}px, ${label.y}px) translate(-50%, 0)`;
      el.style.visibility = offscreen || (crowded && el.dataset.active !== "true") ? "hidden" : "visible";
    }
    for (const badge of world.badges()) {
      const el = badgeRefs.current.get(badge.id);
      if (!el) continue;
      el.style.transform = `translate(${badge.x}px, ${badge.y}px) translate(-50%, -50%)${crowded ? " scale(0.75)" : ""}`;
      el.style.visibility = "visible";
    }
    const pill = ballPillRef.current;
    if (pill) {
      const pos = world.ballPos();
      pill.style.transform = `translate(${pos.x}px, ${pos.y}px) translate(-50%, -50%)`;
      pill.style.visibility = "visible";
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const world = createSimpleWorld(canvas, scene);
    worldRef.current = world;
    const observer = new ResizeObserver(() => {
      world.resize(box.clientWidth, box.clientHeight);
      draw();
    });
    observer.observe(box);
    world.resize(box.clientWidth, box.clientHeight);
    draw();
    return () => {
      observer.disconnect();
      world.dispose();
      worldRef.current = null;
    };
  }, [scene, draw]);

  useEffect(draw, [index, t, draw]);

  useEffect(() => {
    if (!playing && t >= 1) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      const s = liveRef.current;
      if (s.playing) {
        s.elapsed += dt;
        if (s.elapsed >= STEP_MS) {
          s.elapsed = 0;
          if (s.index >= lastIndex) {
            s.playing = false;
            s.t = 1;
            setPlaying(false);
            setT(1);
            return;
          }
          s.index += 1;
          s.t = reduced ? 1 : 0;
          setIndex(s.index);
          setT(s.t);
        }
      }
      if (s.t < 1) {
        const nextT = reduced ? 1 : Math.min(1, s.t + dt / TRAVEL_MS);
        s.t = nextT;
        setT(nextT);
      }
      if (!s.playing && s.t >= 1) return;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, reduced, lastIndex, t]);

  const next = useCallback(() => {
    const s = liveRef.current;
    if (s.index >= lastIndex) return;
    s.playing = false;
    s.elapsed = 0;
    s.index += 1;
    s.t = reduced ? 1 : 0;
    setPlaying(false);
    setIndex(s.index);
    setT(s.t);
  }, [lastIndex, reduced]);

  const back = useCallback(() => {
    const s = liveRef.current;
    if (s.index <= 0) return;
    s.playing = false;
    s.elapsed = 0;
    s.index -= 1;
    s.t = 1;
    setPlaying(false);
    setIndex(s.index);
    setT(1);
  }, []);

  const restart = useCallback(() => {
    const s = liveRef.current;
    s.playing = false;
    s.elapsed = 0;
    s.index = 0;
    s.t = 1;
    setPlaying(false);
    setIndex(0);
    setT(1);
  }, []);

  const togglePlay = useCallback(() => {
    const s = liveRef.current;
    if (s.playing) {
      s.playing = false;
      setPlaying(false);
      return;
    }
    if (s.index >= lastIndex && s.t >= 1) {
      s.index = 0;
      s.t = 1;
      s.elapsed = 0;
      setIndex(0);
      setT(1);
    }
    s.playing = true;
    setPlaying(true);
  }, [lastIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (event.key === " " || event.code === "Space") && target.closest("button, a, input, textarea, select")) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        back();
      } else if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, togglePlay]);

  const step = steps[index]!;
  const station = scene.stations.find((entry) => entry.id === step.station);
  const snippet = snippets[String(index)];
  const seconds = (record.ms / 1000).toFixed(1);
  const pillText = ballLabel(scene, index);
  const legendKinds: string[] = [];
  for (const entry of scene.stations) {
    if (!legendKinds.includes(entry.kind)) legendKinds.push(entry.kind);
  }

  return (
    <main className="mx-auto w-full max-w-[960px] px-4 py-6 sm:px-6">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-display text-[24px] leading-tight text-text">{scene.title}</h1>
        <Link href={`/tour/${record.owner}/${record.repo}`} className="shrink-0 text-sm text-muted hover:text-text">
          Back to the tour
        </Link>
      </div>

      <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {legendKinds.map((kind) => {
          const look = kindLook(kind);
          return (
            <li key={kind} className="flex items-center gap-1.5">
              <KindIcon paths={kindIconPath(look.figure)} className="h-[18px] w-[18px]" />
              {look.word}
            </li>
          );
        })}
      </ul>

      <div ref={boxRef} className="relative mt-4 aspect-square w-full overflow-hidden rounded-xl bg-[#f3efe7] sm:aspect-auto sm:h-[min(480px,calc(100svh-320px))] sm:min-h-[300px]">
        <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label={`${scene.title}: ${scene.ball} moves between ${scene.stations.length} parts`} />
        {scene.stations.map((entry) => {
          const look = kindLook(entry.kind);
          const active = entry.id === step.station;
          return (
            <span
              key={`${entry.id}-badge`}
              ref={(el) => {
                if (el) badgeRefs.current.set(entry.id, el);
                else badgeRefs.current.delete(entry.id);
              }}
              className="pointer-events-none absolute left-0 top-0 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.15)] sm:h-11 sm:w-11"
              style={{ visibility: "hidden", color: active ? look.color : "#8b8578" }}
            >
              <KindIcon paths={kindIconPath(look.figure)} className="h-6 w-6 sm:h-7 sm:w-7" />
            </span>
          );
        })}
        {scene.stations.map((entry) => {
          const active = entry.id === step.station;
          const look = kindLook(entry.kind);
          const sublabel = entry.kind === "person" && entry.name === "You" ? null : look.word;
          return (
            <span
              key={entry.id}
              data-active={active}
              ref={(el) => {
                if (el) labelRefs.current.set(entry.id, el);
                else labelRefs.current.delete(entry.id);
              }}
              className={`pointer-events-none absolute left-0 top-0 whitespace-nowrap text-center text-sm ${
                active ? "rounded-xl bg-white px-3 py-1 font-semibold text-[#1f2937] shadow-[0_2px_8px_rgba(0,0,0,0.12)]" : "px-1 py-1 text-[#8b8578]"
              }`}
              style={{ visibility: "hidden" }}
            >
              <span className={`block leading-tight ${active ? "" : "mx-auto max-w-[5.5rem] whitespace-normal sm:max-w-none sm:whitespace-nowrap"}`}>{entry.name}</span>
              {sublabel ? (
                <span className="block text-xs font-normal leading-tight" style={{ color: active ? look.color : undefined }}>
                  {sublabel}
                </span>
              ) : null}
            </span>
          );
        })}
        <span
          ref={ballPillRef}
          className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-xs text-[#c05a28] shadow-[0_2px_6px_rgba(0,0,0,0.15)]"
          style={{ visibility: "hidden" }}
        >
          {pillText}
        </span>
      </div>

      <div className="mt-5 text-center">
        <p className="font-mono text-xs text-muted">
          Step {index + 1} of {steps.length}
        </p>
        <p className="mt-1 min-h-[5.25rem] text-[22px] leading-snug text-text sm:min-h-[5rem] sm:text-[32px]">{step.say}</p>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:justify-center sm:gap-2">
        <ControlButton onClick={restart} disabled={index === 0 && !playing}>
          <Icon d="M4 10a6 6 0 1 0 1.8-4.3M4 3.5v3h3" />
          Restart
        </ControlButton>
        <ControlButton onClick={back} disabled={index === 0}>
          <Icon d="m12 4-6 6 6 6" />
          Back
        </ControlButton>
        <button
          type="button"
          onClick={togglePlay}
          className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-accent px-2 text-sm sm:px-4 font-medium text-bg hover:bg-accent-glow"
        >
          {playing ? <Icon d="M6 4v12M14 4v12" /> : <Icon d="m6 4 9 6-9 6z" />}
          {playing ? "Pause" : "Play"}
        </button>
        <ControlButton onClick={next} disabled={index >= lastIndex}>
          <Icon d="m8 4 6 6-6 6" />
          Next
        </ControlButton>
      </div>

      <div className="mt-4 flex justify-center">
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((open) => !open)}
          className="flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm text-muted hover:text-text"
        >
          <Icon d={detailsOpen ? "m5 12 5-5 5 5" : "m5 8 5 5 5-5"} />
          Show details
        </button>
      </div>

      {detailsOpen ? (
        <section className="mt-2 space-y-4 rounded-xl bg-surface p-5 shadow-[inset_0_0_0_1px_var(--color-border)]">
          <div>
            <h2 className="font-display text-lg text-text">What the request holds now</h2>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {step.state.map((pair) => (
                <div key={`${pair.name}-${pair.value}`} className="contents">
                  <dt className="text-muted">{pair.name}</dt>
                  <dd className="font-mono text-text">{pair.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {station ? (
            <div>
              <h2 className="font-display text-lg text-text">{station.name}</h2>
              {kindLook(station.kind).word !== station.name ? <p className="text-xs text-muted">{kindLook(station.kind).word}</p> : null}
              <p className="mt-1 text-sm text-muted">{station.sentence}</p>
            </div>
          ) : null}
          <div>
            <p className="font-mono text-xs text-muted">
              {snippet ? `${snippet.file}, lines ${snippet.start} to ${snippet.start + snippet.lines.length - 1}` : step.file}
            </p>
            {snippet && snippet.lines.length > 0 ? (
              <pre className="mt-2 overflow-x-auto rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-text">
                <code>{snippet.lines.join("\n")}</code>
              </pre>
            ) : null}
          </div>
          <p className="text-sm text-muted">
            Made by {record.model} in {seconds} s
          </p>
        </section>
      ) : null}
    </main>
  );
}
