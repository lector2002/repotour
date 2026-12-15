"use client";

type Props = {
  total: number;
  stepIndex: number;
  progress: number;
  onJump: (index: number) => void;
};

const TICK_COLOR: Record<string, string> = {
  active: "bg-accent",
  visited: "bg-muted",
  future: "bg-tertiary",
};

export function StepTrack({ total, stepIndex, onJump }: Props) {
  return (
    <div data-tour-dots className="flex h-6 w-full min-w-0 items-center">
      {Array.from({ length: total }).map((_, index) => {
        const state = index < stepIndex ? "visited" : index === stepIndex ? "active" : "future";
        return (
          <button
            key={index}
            type="button"
            aria-label={`Go to step ${index + 1}`}
            aria-current={index === stepIndex}
            onClick={() => onJump(index)}
            className="flex h-6 min-w-0 flex-1 items-center justify-center bg-transparent"
          >
            <span
              aria-hidden
              data-step-tick
              data-state={state}
              className={`block h-3 w-0.5 rounded-full ${TICK_COLOR[state]}`}
            />
          </button>
        );
      })}
    </div>
  );
}
