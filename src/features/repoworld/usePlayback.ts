"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TICK_MS = 1500;

type Mode = "idle" | "play" | "once";

export function usePlayback(count: number, reduced: boolean) {
  const [index, setIndex] = useState(0);
  const [frac, setFrac] = useState(1);
  const [mode, setMode] = useState<Mode>("idle");
  const [speed, setSpeed] = useState(1);
  const state = useRef({ index, frac, mode, speed, count });
  state.current = { index, frac, mode, speed, count };

  useEffect(() => {
    if (mode === "idle") return;
    let last = performance.now();
    let held = 0;
    let raf = 0;
    const loop = (now: number) => {
      const s = state.current;
      const dt = now - last;
      last = now;
      // With reduced motion each step shows at rest at once, then waits its turn.
      held += dt * s.speed;
      const next = reduced ? (held >= TICK_MS ? 1.01 : 1) : s.frac + (dt * s.speed) / TICK_MS;
      if (next > 1 || (!reduced && next >= 1)) {
        if (s.mode === "play" && s.index < s.count - 1) {
          setIndex(s.index + 1);
          setFrac(reduced ? 1 : 0);
          held = 0;
        } else {
          setFrac(1);
          setMode("idle");
          return;
        }
      } else {
        setFrac(next);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode, reduced]);

  const restart = useCallback((autoplay: boolean) => {
    setIndex(0);
    setFrac(autoplay ? 0 : 1);
    setMode(autoplay ? "play" : "idle");
  }, []);

  const play = useCallback(() => {
    const s = state.current;
    if (s.mode === "play") return setMode("idle");
    if (s.index >= s.count - 1 && s.frac >= 1) {
      setIndex(0);
      setFrac(0);
    }
    setMode("play");
  }, []);

  const step = useCallback(() => {
    const s = state.current;
    if (s.index >= s.count - 1) return;
    setIndex(s.index + 1);
    setFrac(0);
    setMode("once");
  }, []);

  const back = useCallback(() => {
    setMode("idle");
    setIndex(Math.max(0, state.current.index - 1));
    setFrac(1);
  }, []);

  const jump = useCallback((to: number) => {
    setMode("idle");
    setIndex(to);
    setFrac(1);
  }, []);

  return { index, frac, playing: mode === "play", speed, setSpeed, restart, play, step, back, jump };
}
