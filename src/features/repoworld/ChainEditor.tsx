"use client";

import type { StationView } from "./data";
import { LAYERS, MAX_LAYERS, PALETTE } from "./express";
import type { LayerKind } from "./types";

type Props = {
  chain: LayerKind[];
  stations: Record<string, StationView>;
  canUndo: boolean;
  canRedo: boolean;
  onChange: (chain: LayerKind[]) => void;
  onUndo: () => void;
  onRedo: () => void;
};

const ORIGIN_DOT: Record<StationView["origin"], string> = { repo: "bg-accent", package: "bg-model-2", app: "bg-warning", client: "bg-muted" };

function Small({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md font-mono text-sm text-muted hover:bg-raised hover:text-text disabled:opacity-30 sm:h-8 sm:w-8"
    >
      {children}
    </button>
  );
}

export function ChainEditor({ chain, stations, canUndo, canRedo, onChange, onUndo, onRedo }: Props) {
  const move = (from: number, to: number) => {
    const next = [...chain];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };
  return (
    <section className="panel rounded-xl p-4" aria-labelledby="chain-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="chain-title" className="font-display text-base text-text">Your middleware, top to bottom</h2>
        <div className="flex">
          <button type="button" onClick={onUndo} disabled={!canUndo} className="h-11 rounded-md px-2 text-sm text-muted hover:text-text disabled:opacity-30 sm:h-8">Undo</button>
          <button type="button" onClick={onRedo} disabled={!canRedo} className="h-11 rounded-md px-2 text-sm text-muted hover:text-text disabled:opacity-30 sm:h-8">Redo</button>
        </div>
      </div>
      <ol className="mt-3 space-y-1">
        {chain.map((kind, index) => {
          const station = stations[kind]!;
          return (
            <li key={`${kind}-${index}`} className="flex items-center gap-2 rounded-lg bg-bg py-1 pl-2 pr-1">
              <span className="w-6 font-mono text-xs text-tertiary">{String(index + 1).padStart(2, "0")}</span>
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${ORIGIN_DOT[station.origin]}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-sm text-text">{station.label}</span>
                <span className="block truncate font-mono text-xs text-tertiary">{LAYERS[kind].line}</span>
              </span>
              <Small label={`Move ${station.label} up`} onClick={() => move(index, index - 1)} disabled={index === 0}>↑</Small>
              <Small label={`Move ${station.label} down`} onClick={() => move(index, index + 1)} disabled={index === chain.length - 1}>↓</Small>
              <Small label={`Remove ${station.label}`} onClick={() => onChange(chain.filter((_, i) => i !== index))}>×</Small>
            </li>
          );
        })}
        {chain.length === 0 ? <li className="rounded-lg bg-bg px-3 py-2 text-sm text-tertiary">No middleware. Every request ends at finalhandler.</li> : null}
      </ol>
      <h3 className="mt-4 text-xs text-muted">Add to the bottom</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PALETTE.map((kind) => {
          const station = stations[kind]!;
          return (
            <button
              key={kind}
              type="button"
              disabled={chain.length >= MAX_LAYERS}
              onClick={() => onChange([...chain, kind])}
              title={station.blurb}
              className="flex h-11 items-center gap-1.5 rounded-lg bg-raised px-2.5 font-mono text-xs text-muted hover:text-text disabled:opacity-30 sm:h-8"
            >
              <span aria-hidden className={`h-2 w-2 rounded-full ${ORIGIN_DOT[station.origin]}`} />+ {station.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
