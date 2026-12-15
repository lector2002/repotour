"use client";

type Props = {
  total: number;
  stepIndex: number;
  progress: number;
  onJump: (index: number) => void;
};

export function StepTrack({ total, stepIndex, progress, onJump }: Props) {
  const overall = Math.min(1, (stepIndex + progress) / Math.max(total, 1));

  return (
    <div data-tour-dots className="relative h-6 w-full min-w-0">
      <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center">
        <span className="relative h-1 w-full overflow-hidden rounded-full bg-border">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(overall * 100)}%` }} />
        </span>
      </div>
      <div className="relative flex h-6 w-full items-center">
        {Array.from({ length: total }).map((_, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Go to step ${index + 1}`}
            aria-current={index === stepIndex}
            onClick={() => onJump(index)}
            className="h-6 min-w-0 flex-1 bg-transparent"
          />
        ))}
      </div>
    </div>
  );
}
