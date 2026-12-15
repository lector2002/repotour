"use client";

import { useEffect, useRef, useState } from "react";
import { stripInline } from "@/lib/inlineMarkdown";
import {
  ADVANCE_GAP_MS,
  beatMs,
  estimateNarrationMs,
  fallbackNarrationMs,
  pickEnglishVoice,
} from "./narration";

type Args = {
  text: string;
  stepIndex: number;
  depth: string;
  playing: boolean;
  voice: boolean;
  isLast: boolean;
  onAdvance: () => void;
  onFinish: () => void;
};

export type NarrationTiming = { beatMs: number | null; startedAt: number | null };

const IDLE: NarrationTiming = { beatMs: null, startedAt: null };

export function useNarration({
  text,
  stepIndex,
  depth,
  playing,
  voice,
  isLast,
  onAdvance,
  onFinish,
}: Args): NarrationTiming {
  const advanceRef = useRef(onAdvance);
  const finishRef = useRef(onFinish);
  advanceRef.current = onAdvance;
  finishRef.current = onFinish;
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const [timing, setTiming] = useState<NarrationTiming>(IDLE);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const load = () => {
      voicesRef.current = synth.getVoices();
    };
    load();
    synth.addEventListener("voiceschanged", load);
    return () => synth.removeEventListener("voiceschanged", load);
  }, []);

  useEffect(() => {
    const spoken = stripInline(text);
    if (!playing || !spoken.trim()) {
      setTiming(IDLE);
      return;
    }
    const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    const chosen = pickEnglishVoice(voicesRef.current);
    const canSpeak = Boolean(voice && synth && voicesRef.current.length > 0);
    const duration = canSpeak ? estimateNarrationMs(spoken) : beatMs(spoken);
    setTiming({ beatMs: duration, startedAt: Date.now() });
    const timers: number[] = [];
    let advanced = false;
    let cancelled = false;

    const later = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(fn, ms));
    };
    const finish = () => {
      if (advanced || cancelled) return;
      advanced = true;
      if (isLast) finishRef.current();
      else advanceRef.current();
    };

    later(finish, fallbackNarrationMs(spoken));

    if (canSpeak && synth) {
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.rate = 1.02;
      if (chosen) {
        utterance.voice = chosen;
        utterance.lang = chosen.lang;
      }
      utterance.onend = () => later(finish, ADVANCE_GAP_MS);
      utterance.onerror = () => later(finish, ADVANCE_GAP_MS);
      try {
        synth.cancel();
        synth.speak(utterance);
      } catch {
        later(finish, estimateNarrationMs(spoken));
      }
    } else {
      later(finish, duration);
    }

    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
      synth?.cancel();
    };
  }, [text, stepIndex, depth, playing, voice, isLast]);

  return timing;
}
