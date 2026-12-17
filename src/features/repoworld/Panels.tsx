"use client";

import type { Snippet, StationView } from "./data";
import type { Tick } from "./types";

function statusTone(code: number | null): string {
  if (code === null) return "text-tertiary";
  if (code < 300) return "text-success";
  if (code < 400) return "text-accent";
  if (code < 500) return "text-warning";
  return "text-error";
}

function Row({ name, value, changed }: { name: string; value: string; changed: boolean }) {
  return (
    <div className={`grid grid-cols-[minmax(7.5rem,auto)_1fr] gap-3 rounded-md px-2 py-1 ${changed ? "bg-accent/12" : ""}`}>
      <dt className="font-mono text-xs leading-5 text-tertiary">{name}</dt>
      <dd className={`min-w-0 break-words font-mono text-xs leading-5 ${changed ? "text-accent" : "text-text"}`}>{value}</dd>
    </div>
  );
}

const show = (value: unknown) => (value === null || value === undefined ? "undefined" : typeof value === "string" ? `'${value}'` : JSON.stringify(value).replace(/"/g, "'"));

export function StatePanel({ tick }: { tick: Tick }) {
  const { req, res, changed } = tick;
  const has = (key: string) => changed.includes(key);
  const reqRows: [string, string, boolean][] = [
    ["req.method", req.method, false],
    ["req.url", req.url, false],
    ...Object.entries(req.headers).map(([k, v]): [string, string, boolean] => [`req.headers['${k.toLowerCase()}']`, v, false]),
    ["req.params", req.params ? show(req.params) : "{}", has("req.params")],
    ["req.authenticatedUser", req.authenticatedUser ? `{ name: '${req.authenticatedUser}' }` : "undefined", has("req.authenticatedUser")],
    ["req.user", req.user ? `{ name: '${req.user}' }` : "undefined", has("req.user")],
    ["req.fresh", req.fresh === null ? "not asked yet" : String(req.fresh), has("req.fresh")],
  ];
  const resRows: [string, string, boolean][] = [
    ["res.statusCode", res.statusCode === null ? "not set" : String(res.statusCode), has("res.statusCode")],
    ...Object.entries(res.headers).map(([k, v]): [string, string, boolean] => [k, v, has("res.headers")]),
    ["body", res.body === null ? "none" : show(res.body), has("res.body")],
    ["finished", res.finished ? "yes" : "no", false],
  ];
  return (
    <section className="panel rounded-xl p-4" aria-labelledby="state-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="state-title" className="font-display text-base text-text">req and res, right now</h2>
        <span className={`font-mono text-sm ${statusTone(res.statusCode)}`}>{res.statusCode ?? "…"}</span>
      </div>
      <h3 className="mt-3 text-xs text-muted">The request object</h3>
      <dl className="mt-1">{reqRows.map(([n, v, c]) => <Row key={n} name={n} value={v} changed={c} />)}</dl>
      <h3 className="mt-3 text-xs text-muted">The response object</h3>
      <dl className="mt-1">{resRows.map(([n, v, c]) => <Row key={n} name={n} value={v} changed={c} />)}</dl>
    </section>
  );
}

export function EventLog({ ticks, index, onJump }: { ticks: Tick[]; index: number; onJump: (i: number) => void }) {
  const seen = ticks.slice(0, index + 1).map((tick, i) => ({ tick, i })).reverse();
  return (
    <section className="panel flex min-h-0 flex-col rounded-xl p-4" aria-labelledby="log-title">
      <h2 id="log-title" className="font-display text-base text-text">What happened</h2>
      <ol className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1" aria-live="polite">
        {seen.map(({ tick, i }) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => onJump(i)}
              className={`grid w-full grid-cols-[1.75rem_1fr] gap-2 rounded-md px-2 py-1.5 text-left text-sm leading-snug ${
                i === index ? "bg-raised text-text" : "text-muted hover:text-text"
              }`}
            >
              <span className={`font-mono text-xs leading-5 ${tick.phase === "error" ? "text-error" : i === index ? "text-accent" : "text-tertiary"}`}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{tick.say}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

const ORIGIN_TEXT: Record<StationView["origin"], string> = {
  repo: "Express itself",
  package: "A package Express uses",
  app: "Your app's code",
  client: "Outside the server",
};

const ORIGIN_TONE: Record<StationView["origin"], string> = {
  repo: "text-accent",
  package: "text-model-2",
  app: "text-warning",
  client: "text-muted",
};

export function CodeCard({ station, snippet }: { station: StationView; snippet: Snippet | null }) {
  return (
    <section className="panel rounded-xl p-4" aria-labelledby="code-title">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="code-title" className="font-mono text-base text-text">{station.label}</h2>
        <span className={`text-xs ${ORIGIN_TONE[station.origin]}`}>{ORIGIN_TEXT[station.origin]}</span>
        {station.module ? <span className="text-xs text-tertiary">in the part “{station.module}”</span> : null}
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">{station.blurb}</p>
      {station.note ? (
        <p className="mt-2 border-l-2 border-accent pl-3 text-sm leading-relaxed text-text">
          <span className="text-tertiary">The analysis says: </span>
          {station.note}
        </p>
      ) : null}
      {snippet ? (
        <figure className="mt-3 overflow-hidden rounded-lg bg-bg">
          <figcaption className="flex justify-between border-b border-border px-3 py-1.5 font-mono text-xs">
            <span className="text-text">{snippet.file}</span>
            <span className="text-accent">line {snippet.line}</span>
          </figcaption>
          <pre className="overflow-x-auto py-2 font-mono text-xs leading-5">
            {snippet.lines.map((line, i) => {
              const number = snippet.start + i;
              const focus = number === snippet.line;
              return (
                <div key={number} className={`flex ${focus ? "bg-accent/12" : ""}`}>
                  <span className={`w-10 shrink-0 select-none pr-3 text-right ${focus ? "text-accent" : "text-tertiary"}`}>{number}</span>
                  <code className={focus ? "text-text" : "text-muted"}>{line || " "}</code>
                </div>
              );
            })}
          </pre>
        </figure>
      ) : null}
    </section>
  );
}
