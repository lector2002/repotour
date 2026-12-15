"use client";

import { useEffect, useRef, useState } from "react";

export function useBeatProgress(beatMs: number | null, startedAt: number | null, playing: boolean): number {
  const [progress, setProgress] = useState(0);
  const elapsedRef = useRef(0);
  const seenRef = useRef<number | null>(null);

  useEffect(() => {
    if (startedAt == null || seenRef.current === startedAt) return;
    seenRef.current = startedAt;
    elapsedRef.current = 0;
    setProgress(0);
  }, [startedAt]);

  useEffect(() => {
    if (!playing || beatMs == null) return;
    const resumeAt = performance.now();
    let frame = 0;

    const tick = () => {
      const elapsed = elapsedRef.current + (performance.now() - resumeAt);
      const next = Math.min(1, elapsed / beatMs);
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      elapsedRef.current += performance.now() - resumeAt;
    };
  }, [playing, beatMs, startedAt]);

  return progress;
}
