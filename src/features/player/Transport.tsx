"use client";

import type { Depth } from "./types";
import { DepthControl } from "./DepthControl";
import { useBeatProgress } from "./useBeatProgress";

type Props = {
  stepIndex: number;
  total: number;
  playing: boolean;
  voice: boolean;
  beatMs: number | null;
  startedAt: number | null;
  depth: Depth;
  onBack: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onToggleVoice: () => void;
  onJump: (index: number) => void;
  onDepth: (depth: Depth) => void;
};

function ControlButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-9 min-w-9 items-center justify-center rounded-full border border-border bg-raised px-3 text-sm text-text transition-colors hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  );
}

export function Transport({
  stepIndex,
  total,
  playing,
  voice,
  beatMs,
  startedAt,
  depth,
  onBack,
  onNext,
  onTogglePlay,
  onToggleVoice,
  onJump,
  onDepth,
}: Props) {
  const progress = useBeatProgress(beatMs, startedAt, playing);

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface px-3 py-1.5 sm:gap-3 sm:px-4 sm:py-2.5">
      <div className="flex items-center gap-2 sm:gap-3">
        <ControlButton label="Back" onClick={onBack} disabled={stepIndex === 0}>
          <span aria-hidden>←</span>
        </ControlButton>

        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          onClick={onTogglePlay}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/50 bg-accent text-bg shadow-glow hover:bg-accent-glow"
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

        <ControlButton label="Next" onClick={onNext} disabled={stepIndex >= total - 1}>
          <span aria-hidden>→</span>
        </ControlButton>

        <div data-tour-dots className="ml-1 flex min-w-0 flex-1 items-center gap-1 overflow-hidden sm:gap-1.5">
          {Array.from({ length: total }).map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Go to step ${index + 1}`}
              aria-current={index === stepIndex}
              onClick={() => onJump(index)}
              className={`relative h-1.5 min-w-1 flex-1 overflow-hidden rounded-full transition-colors ${
                index === stepIndex
                  ? "bg-accent/25"
                  : index < stepIndex
                    ? "bg-accent/40"
                    : "bg-border hover:bg-muted/60"
              }`}
            >
              {index === stepIndex ? (
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-full bg-accent shadow-glow"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              ) : null}
            </button>
          ))}
        </div>

        <span data-tour-step-count className="shrink-0 whitespace-nowrap font-mono text-xs text-muted">
          <span className="sm:hidden">
            {stepIndex + 1}/{total}
          </span>
          <span className="hidden sm:inline">
            Step {stepIndex + 1} / {total}
          </span>
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <DepthControl depth={depth} onChange={onDepth} />
        <button
          type="button"
          aria-pressed={voice}
          onClick={onToggleVoice}
          className="flex items-center gap-1.5 rounded-full border border-border bg-raised px-3 py-1 text-[11px] text-muted hover:text-text"
        >
          <span aria-hidden>{voice ? "◉" : "○"}</span>
          Voice {voice ? "on" : "off"}
        </button>
      </div>
    </div>
  );
}
