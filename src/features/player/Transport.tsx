"use client";

import { useBeatProgress } from "./useBeatProgress";

type Props = {
  stepIndex: number;
  total: number;
  playing: boolean;
  voice: boolean;
  beatMs: number | null;
  startedAt: number | null;
  onBack: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onToggleVoice: () => void;
  onJump: (index: number) => void;
};

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d={direction === "left" ? "m12 4-6 6 6 6" : "m8 4 6 6-6 6"} />
    </svg>
  );
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M2.5 6.2h2.2L7.8 3.4v9.2L4.7 9.8H2.5z" />
      {on ? <path d="M10.2 5.6a3.4 3.4 0 0 1 0 4.8M12.2 3.9a6 6 0 0 1 0 8.2" /> : <path d="m10.4 6.2 3.2 3.6M13.6 6.2l-3.2 3.6" />}
    </svg>
  );
}

function PlayGlyph({ playing }: { playing: boolean }) {
  if (playing) {
    return (
      <span aria-hidden className="flex gap-1">
        <span className="block h-4 w-1 rounded-sm bg-bg" />
        <span className="block h-4 w-1 rounded-sm bg-bg" />
      </span>
    );
  }
  return <span aria-hidden className="ml-0.5 block h-0 w-0 border-y-[7px] border-l-[11px] border-y-transparent border-l-bg" />;
}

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
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text hover:bg-raised hover:text-accent disabled:cursor-not-allowed disabled:opacity-35"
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
  onBack,
  onNext,
  onTogglePlay,
  onToggleVoice,
  onJump,
}: Props) {
  const progress = useBeatProgress(beatMs, startedAt, playing);

  return (
    <div className="panel flex h-16 items-center gap-2 rounded-xl px-2 sm:gap-3 sm:px-3">
      <div className="flex h-16 items-center gap-1.5 sm:gap-2">
        <ControlButton label="Back" onClick={onBack} disabled={stepIndex === 0}>
          <Chevron direction="left" />
        </ControlButton>

        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          onClick={onTogglePlay}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-bg hover:bg-accent-glow"
        >
          <PlayGlyph playing={playing} />
        </button>

        <ControlButton label="Next" onClick={onNext} disabled={stepIndex >= total - 1}>
          <Chevron direction="right" />
        </ControlButton>
      </div>

      <div data-tour-dots className="flex h-6 min-w-0 flex-1 items-center gap-0.5 overflow-hidden sm:gap-1.5">
        {Array.from({ length: total }).map((_, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Go to step ${index + 1}`}
            aria-current={index === stepIndex}
            onClick={() => onJump(index)}
            className="relative flex h-6 min-w-0 flex-1 items-center"
          >
            <span
              aria-hidden
              className={`relative h-1 w-full overflow-hidden rounded-lg ${
                index === stepIndex ? "bg-accent/25" : index < stepIndex ? "bg-accent/40" : "bg-border"
              }`}
            >
              {index === stepIndex ? (
                <span
                  className="absolute inset-y-0 left-0 rounded-lg bg-accent"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              ) : null}
            </span>
          </button>
        ))}
      </div>

      <span data-tour-step-count className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted">
        <span className="sm:hidden">
          {stepIndex + 1}/{total}
        </span>
        <span className="hidden sm:inline">
          Step {stepIndex + 1} / {total}
        </span>
      </span>

      <button
        type="button"
        aria-pressed={voice}
        onClick={onToggleVoice}
        className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-1.5 text-xs text-muted hover:bg-raised hover:text-text"
      >
        <SpeakerIcon on={voice} />
        <span className="whitespace-nowrap text-xs">
          Voice {voice ? "on" : "off"}
        </span>
      </button>
    </div>
  );
}
