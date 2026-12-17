"use client";

import { useEffect, useMemo, useRef } from "react";
import type { StationView } from "./data";
import { layoutWorld } from "./layout";
import { createWorld, type LiveWorld } from "./world3d";
import type { LayerKind, Tick } from "./types";

type Props = {
  chain: LayerKind[];
  ticks: Tick[];
  index: number;
  frac: number;
  stations: Record<string, StationView>;
  selected: string | null;
  onPick: (id: string) => void;
};

export const kindOfStation = (id: string) => (id.startsWith("layer-") ? id.split("-")[2]! : id);

const ORIGIN_DOT: Record<StationView["origin"], string> = {
  repo: "bg-accent",
  package: "bg-model-2",
  app: "bg-warning",
  client: "bg-muted",
};

export function WorldCanvas({ chain, ticks, index, frac, stations, selected, onPick }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<LiveWorld | null>(null);
  const labelRefs = useRef(new Map<string, HTMLButtonElement>());
  const poseRef = useRef({ ticks, index, frac });
  poseRef.current = { ticks, index, frac };
  const chainKey = chain.join(",");
  const ids = useMemo(() => layoutWorld(chain).map((p) => p.id), [chain]);

  const draw = () => {
    const world = worldRef.current;
    if (!world) return;
    world.render(poseRef.current);
    for (const label of world.labels()) {
      const el = labelRefs.current.get(label.id);
      if (!el) continue;
      el.style.transform = `translate(${label.x}px, ${label.y}px) translate(-50%, ${label.side === "above" ? "-100%" : "0"})`;
      el.style.visibility = label.visible ? "visible" : "hidden";
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const info = Object.fromEntries(Object.values(stations).map((s) => [s.id, { kind: s.kind, origin: s.origin }]));
    const world = createWorld(canvas, chain, info, kindOfStation);
    worldRef.current = world;
    const observer = new ResizeObserver(() => {
      world.resize(box.clientWidth, box.clientHeight);
      draw();
    });
    observer.observe(box);
    world.resize(box.clientWidth, box.clientHeight);
    draw();
    return () => {
      observer.disconnect();
      world.dispose();
      worldRef.current = null;
    };
    // The world is rebuilt only when the middleware list changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainKey]);

  useEffect(draw, [ticks, index, frac]);

  const current = ticks[index]?.at;
  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden rounded-xl">
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="3D view of the request travelling through Express" role="img" />
      {ids.map((id) => {
        const station = stations[kindOfStation(id)];
        if (!station) return null;
        const isNow = id === current;
        const isPicked = id === selected;
        return (
          <button
            key={id}
            type="button"
            ref={(el) => {
              if (el) labelRefs.current.set(id, el);
              else labelRefs.current.delete(id);
            }}
            onClick={() => onPick(id)}
            data-station={id}
            className={`absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 font-mono text-xs shadow-[0_4px_12px_rgba(0,0,0,0.25)] ${
              isNow ? "bg-bg text-accent ring-1 ring-accent" : isPicked ? "bg-bg text-text ring-1 ring-overlay-border" : "bg-bg/85 text-muted hover:text-text"
            }`}
            style={{ visibility: "hidden" }}
          >
            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${ORIGIN_DOT[station.origin]}`} />
            {station.label}
          </button>
        );
      })}
    </div>
  );
}
