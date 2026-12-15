"use client";

import { useReducedMotion } from "./useReducedMotion";

function Bar({ className = "" }: { className?: string }) {
  return <div className={`rounded-lg bg-border/70 ${className}`} />;
}

function Line({ className = "" }: { className?: string }) {
  return <div className={`h-3 rounded bg-border/70 ${className}`} />;
}

export function TourSkeleton({ owner, repo }: { owner: string; repo: string }) {
  const reduced = useReducedMotion();
  const shimmer = reduced ? "" : "animate-pulse";

  return (
    <div data-tour-skeleton className={`flex h-dvh flex-col overflow-hidden bg-bg ${shimmer}`}>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-3 sm:px-4">
        <Bar className="h-4 w-20" />
        <Bar className="h-3 w-28" />
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 px-3 pt-3 lg:grid lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-4 lg:overflow-hidden lg:px-4 lg:pb-4 lg:pt-4">
        <Bar className="h-[30svh] min-h-[190px] shrink-0 lg:h-full lg:min-h-0" />

        <div className="flex min-w-0 shrink-0 flex-col gap-3 lg:h-full lg:min-h-0 lg:overflow-hidden">
          <div className="panel flex flex-col gap-3 rounded-xl p-4 sm:p-5">
            <Bar className="h-3.5 w-24" />
            <Bar className="h-5 w-2/3" />
            <Line className="w-full" />
            <Line className="w-11/12" />
            <Line className="w-3/4" />
          </div>
          <div className="panel flex min-h-[220px] flex-1 flex-col gap-3 overflow-hidden rounded-xl p-4">
            <Bar className="h-3.5 w-36" />
            <Line className="w-5/6" />
            <Line className="w-2/3" />
            <Line className="w-3/4" />
            <Line className="w-1/2" />
            <Line className="w-2/3" />
            <Line className="w-3/5" />
          </div>
        </div>
      </main>

      <div className="border-t border-border bg-bg px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+12px)] lg:static lg:border-t-0 lg:bg-transparent lg:px-4 lg:pb-4">
        <div className="panel flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 sm:px-4">
          <Bar className="h-8 w-8 rounded-full" />
          <div className="flex h-1.5 min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
            {Array.from({ length: 10 }).map((_, index) => (
              <Bar key={index} className="h-1.5 min-w-1 flex-1" />
            ))}
          </div>
          <Bar className="h-3.5 w-16" />
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        Loading the tour of {owner}/{repo}.
      </p>
    </div>
  );
}
