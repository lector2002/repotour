"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { AnalysisView } from "@/features/nexus/AnalysisView";
import { fetchTour } from "./api";
import { Player } from "./Player";
import type { TourPayload } from "./types";
import type { PlayerUrlState } from "./urlState";

type Phase = "loading" | "analysis" | "player" | "error";

async function loadTour(owner: string, repo: string, attempts: number): Promise<TourPayload | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const payload = await fetchTour(owner, repo);
    if (payload) return payload;
    if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 450));
  }
  return null;
}

export function TourView({
  owner,
  repo,
  initial,
  forceAnalysis = false,
}: {
  owner: string;
  repo: string;
  initial: PlayerUrlState;
  forceAnalysis?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>(forceAnalysis ? "analysis" : "loading");
  const [payload, setPayload] = useState<TourPayload | null>(null);

  useEffect(() => {
    if (forceAnalysis) return;
    let active = true;
    fetchTour(owner, repo)
      .then((found) => {
        if (!active) return;
        if (found) {
          setPayload(found);
          setPhase("player");
        } else {
          setPhase("analysis");
        }
      })
      .catch(() => {
        if (active) setPhase("error");
      });
    return () => {
      active = false;
    };
  }, [owner, repo, forceAnalysis]);

  const onAnalysisDone = useCallback(() => {
    loadTour(owner, repo, 4)
      .then((found) => {
        if (found) {
          setPayload(found);
          setPhase("player");
        }
      })
      .catch(() => undefined);
  }, [owner, repo]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {phase === "player" && payload ? (
        <motion.div
          key="player"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="h-dvh"
        >
          <Player payload={payload} owner={owner} repo={repo} initial={initial} />
        </motion.div>
      ) : phase === "analysis" ? (
        <motion.div
          key="analysis"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <AnalysisView owner={owner} repo={repo} onDone={onAnalysisDone} hold={forceAnalysis} />
        </motion.div>
      ) : (
        <motion.div
          key="status"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 py-14 sm:px-6"
        >
          <p className="font-mono text-xs text-muted">{owner}/{repo}</p>
          <p className="text-sm text-text">
            {phase === "error" ? "Could not load this tour. Try again." : "Loading the tour…"}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
