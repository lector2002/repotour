"use client";

import { useBeatProgress } from "./useBeatProgress";
import { StepTrack } from "./StepTrack";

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
  className = "",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-text hover:bg-raised hover:text-accent disabled:cursor-not-allowed disabled:opacity-35 lg:h-10 lg:w-10 ${className}`}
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
  const voiceName = `Voice ${voice ? "on" : "off"}`;

  return (
    <div className="panel flex flex-col rounded-xl px-2 lg:h-16 lg:flex-row lg:items-center lg:gap-2 lg:px-3">
      <div className="order-1 flex h-6 items-center gap-2 lg:order-2 lg:h-auto lg:flex-1">
        <div className="min-w-0 flex-1">
          <StepTrack total={total} stepIndex={stepIndex} progress={progress} onJump={onJump} />
        </div>
        <span data-tour-step-count className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted">
          <span className="sm:hidden">
            {stepIndex + 1}/{total}
          </span>
          <span className="hidden sm:inline">
            Step {stepIndex + 1} / {total}
          </span>
        </span>
      </div>

      <div className="order-2 flex h-11 items-center gap-0.5 lg:contents">
        <ControlButton label="Back" onClick={onBack} disabled={stepIndex === 0} className="lg:order-1">
          <Chevron direction="left" />
        </ControlButton>

        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          onClick={onTogglePlay}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-bg hover:bg-accent-glow lg:order-1 lg:h-10 lg:w-10"
        >
          <PlayGlyph playing={playing} />
        </button>

        <ControlButton label="Next" onClick={onNext} disabled={stepIndex >= total - 1} className="lg:order-1">
          <Chevron direction="right" />
        </ControlButton>

        <button
          type="button"
          aria-pressed={voice}
          aria-label={voiceName}
          title={voiceName}
          onClick={onToggleVoice}
          className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg text-muted hover:bg-raised hover:text-text lg:order-4 lg:ml-0 lg:h-9 lg:w-auto lg:px-1.5"
        >
          <SpeakerIcon on={voice} />
          <span aria-hidden className="hidden whitespace-nowrap text-xs lg:inline">
            {voiceName}
          </span>
        </button>
      </div>
    </div>
  );
}
