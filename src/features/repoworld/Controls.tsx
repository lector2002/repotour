"use client";

import { PRESETS } from "./express";
import type { PresetId, Tick } from "./types";

export const SPEEDS = [0.5, 1, 2, 4] as const;

type Props = {
  ticks: Tick[];
  index: number;
  playing: boolean;
  speed: number;
  onPlay: () => void;
  onStep: () => void;
  onBack: () => void;
  onReset: () => void;
  onJump: (index: number) => void;
  onSpeed: (speed: number) => void;
};

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d={d} />
    </svg>
  );
}

function Button({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-text hover:bg-raised hover:text-accent disabled:cursor-not-allowed disabled:opacity-35 lg:h-10 lg:w-10"
    >
      {children}
    </button>
  );
}

const PHASE_TICK: Record<Tick["phase"], string> = {
  request: "bg-muted",
  error: "bg-error",
  response: "bg-success",
  done: "bg-success",
};

export function Controls({ ticks, index, playing, speed, onPlay, onStep, onBack, onReset, onJump, onSpeed }: Props) {
  const lastIndex = ticks.length - 1;
  return (
    <div className="flex flex-wrap items-center gap-2 px-2 py-2 sm:flex-nowrap sm:gap-3 sm:px-3">
      <div className="flex items-center gap-0.5">
        <Button label="Reset" onClick={onReset} disabled={index === 0 && !playing}>
          <Glyph d="M4 10a6 6 0 1 0 1.8-4.3M4 3.5v3h3" />
        </Button>
        <Button label="Back one step" onClick={onBack} disabled={index === 0}>
          <Glyph d="m12 4-6 6 6 6" />
        </Button>
        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          title={playing ? "Pause" : "Play"}
          onClick={onPlay}
          className="mx-1 flex h-11 w-11 items-center justify-center rounded-full bg-accent text-bg hover:bg-accent-glow"
        >
          {playing ? (
            <span aria-hidden className="flex gap-1">
              <span className="block h-4 w-1 rounded-sm bg-bg" />
              <span className="block h-4 w-1 rounded-sm bg-bg" />
            </span>
          ) : (
            <span aria-hidden className="ml-0.5 block h-0 w-0 border-y-[7px] border-l-[11px] border-y-transparent border-l-bg" />
          )}
        </button>
        <Button label="Step forward" onClick={onStep} disabled={index >= lastIndex}>
          <Glyph d="m8 4 6 6-6 6" />
        </Button>
      </div>

      <div className="order-last flex h-11 min-w-0 basis-full items-center gap-[2px] sm:order-none sm:basis-auto sm:flex-1" role="group" aria-label="Steps of this request">
        {ticks.map((tick, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Go to step ${i + 1}`}
            aria-current={i === index ? "step" : undefined}
            onClick={() => onJump(i)}
            className="group flex h-11 min-w-0 flex-1 items-center"
          >
            <span className={`block h-1.5 w-full rounded-sm ${i <= index ? PHASE_TICK[tick.phase] : "bg-border"} ${i === index ? "h-3" : ""} group-hover:opacity-80`} />
          </button>
        ))}
      </div>

      <span className="font-mono text-xs text-tertiary tabular-nums">
        {String(index + 1).padStart(2, "0")} / {String(ticks.length).padStart(2, "0")}
      </span>

      <div className="flex items-center rounded-lg bg-raised p-0.5" role="group" aria-label="Speed">
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={speed === value}
            onClick={() => onSpeed(value)}
            className={`h-9 rounded-md px-2 font-mono text-xs ${speed === value ? "bg-bg text-accent" : "text-muted hover:text-text"}`}
          >
            {value}x
          </button>
        ))}
      </div>
    </div>
  );
}

export function PresetPicker({ value, onChange, only }: { value: PresetId; onChange: (id: PresetId) => void; only?: PresetId[] }) {
  const list = only ? PRESETS.filter((p) => only.includes(p.id)) : PRESETS;
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Request to send">
      {list.map((preset) => (
        <button
          key={preset.id}
          type="button"
          role="radio"
          aria-checked={value === preset.id}
          title={preset.blurb}
          onClick={() => onChange(preset.id)}
          className={`h-11 shrink-0 rounded-lg px-3 text-sm sm:h-9 ${
            value === preset.id ? "bg-accent text-bg" : "bg-surface text-muted shadow-[inset_0_0_0_1px_var(--color-border)] hover:text-text"
          }`}
        >
          {preset.label}
        </button>
      ))}
    </div>
  );
}
