"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { AnalysisView } from "@/features/nexus/AnalysisView";
import { ErrorIcon, StatusScreen } from "@/features/status/StatusScreen";
import { fetchTour } from "./api";
import { Player } from "./Player";
import { TourSkeleton } from "./TourSkeleton";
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

function TryAgain() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="flex h-11 items-center rounded-lg bg-accent px-5 text-base font-medium text-bg hover:bg-accent-glow"
    >
      Try again
    </button>
  );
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
      ) : phase === "loading" ? (
        <motion.div key="loading" className="h-dvh">
          <TourSkeleton owner={owner} repo={repo} />
        </motion.div>
      ) : (
        <motion.div
          key="error"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        >
          <StatusScreen
            icon={<ErrorIcon />}
            title="The tour could not load"
            sentence="The stored tour could not be read. Reload to try again."
          >
            <TryAgain />
          </StatusScreen>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
