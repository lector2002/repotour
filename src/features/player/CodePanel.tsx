"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LineRange } from "@/contracts";
import type { ThemedToken } from "shiki/core";
import { highlightFile } from "./highlighter";
import { languageForPath } from "./languages";
import { useReducedMotion } from "./useReducedMotion";

type Props = {
  path: string;
  code: string | undefined;
  lines: LineRange | null;
};

function tokenStyle(token: ThemedToken): React.CSSProperties {
  const style: React.CSSProperties = {};
  if (token.color) style.color = token.color;
  const weight = token.fontStyle ?? 0;
  if (weight & 2) style.fontWeight = 700;
  if (weight & 1) style.fontStyle = "italic";
  if (weight & 4) style.textDecoration = "underline";
  return style;
}

function LineRow({
  tokens,
  index,
  highlighted,
  dimmed,
}: {
  tokens: ThemedToken[];
  index: number;
  highlighted: boolean;
  dimmed: boolean;
}) {
  return (
    <div
      data-line={index + 1}
      className={`flex min-w-full w-max ${highlighted ? "bg-accent/10" : ""} ${dimmed ? "opacity-60" : ""}`}
    >
      <span
        className={`sticky left-0 z-10 w-12 shrink-0 select-none border-r border-border/50 bg-surface px-2 text-right font-mono text-[11px] leading-6 ${
          highlighted ? "text-accent shadow-[inset_2px_0_0_0_var(--color-accent)]" : "text-muted/70"
        }`}
      >
        {index + 1}
      </span>
      <span className="whitespace-pre px-4 font-mono text-[12.5px] leading-6">
        {tokens.length === 0 ? " " : tokens.map((token, i) => (
          <span key={i} style={tokenStyle(token)}>
            {token.content}
          </span>
        ))}
      </span>
    </div>
  );
}

export function CodePanel({ path, code, lines }: Props) {
  const [tokens, setTokens] = useState<ThemedToken[][] | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    let active = true;
    setTokens(null);
    if (!code) return () => {
      active = false;
    };
    const lang = languageForPath(path);
    const key = `${path}:${lang ?? "text"}:${code.length}`;
    highlightFile(key, code, lang)
      .then((result) => {
        if (active) setTokens(result);
      })
      .catch(() => {
        if (active) setTokens(null);
      });
    return () => {
      active = false;
    };
  }, [path, code]);

  const plainLines = useMemo(() => (code ? code.split("\n") : []), [code]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    if (!lines) {
      container.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      return;
    }
    const target = container.querySelector<HTMLElement>(`[data-line="${lines[0]}"]`);
    if (!target) {
      container.scrollTop = 0;
      return;
    }
    const top = target.offsetTop - container.clientHeight / 3;
    container.scrollTo({ top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
  }, [path, lines, tokens, reduced]);

  const chip = lines ? `line ${lines[0]}-${lines[1]}` : null;

  return (
    <section
      data-tour-code-panel
      className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-border/70 px-4 py-2.5">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-text" title={path}>
          {path}
        </span>
        {chip ? (
          <span className="shrink-0 rounded-full border border-accent/40 bg-raised px-2 py-0.5 font-mono text-[10px] text-accent">
            {chip}
          </span>
        ) : null}
      </header>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto bg-surface">
        {!code ? (
          <p className="p-4 text-sm text-muted">No source available for this file.</p>
        ) : tokens ? (
          <div className="py-2">
            {tokens.map((lineTokens, index) => {
              const lineNo = index + 1;
              const inRange = lines ? lineNo >= lines[0] && lineNo <= lines[1] : false;
              return (
                <LineRow
                  key={index}
                  index={index}
                  tokens={lineTokens}
                  highlighted={inRange}
                  dimmed={Boolean(lines) && !inRange}
                />
              );
            })}
          </div>
        ) : (
          <div className="py-2">
            {plainLines.map((text, index) => {
              const lineNo = index + 1;
              const inRange = lines ? lineNo >= lines[0] && lineNo <= lines[1] : false;
              return (
                <LineRow
                  key={index}
                  index={index}
                  tokens={[{ content: text, offset: 0 }]}
                  highlighted={inRange}
                  dimmed={Boolean(lines) && !inRange}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
