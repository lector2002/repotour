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

const LINE_HEIGHT = 24;

function tokenStyle(token: ThemedToken): React.CSSProperties {
  const style: React.CSSProperties = {};
  if (token.color) style.color = token.color;
  const weight = token.fontStyle ?? 0;
  if (weight & 2) style.fontWeight = 700;
  if (weight & 1) style.fontStyle = "italic";
  if (weight & 4) style.textDecoration = "underline";
  return style;
}

function splitPath(path: string): { folder: string; file: string } {
  const cut = path.lastIndexOf("/");
  if (cut === -1) return { folder: "", file: path };
  return { folder: `${path.slice(0, cut)}/`, file: path.slice(cut + 1) };
}

function inRange(index: number, lines: LineRange): boolean {
  const lineNo = index + 1;
  return lineNo >= lines[0] && lineNo <= lines[1];
}

function LineRow({ tokens, index, dimmed }: { tokens: ThemedToken[]; index: number; dimmed: boolean }) {
  return (
    <div data-line={index + 1} className={`flex min-w-full w-max ${dimmed ? "opacity-60" : ""}`}>
      <span className="sticky left-0 z-10 w-12 shrink-0 select-none bg-surface px-2 text-right font-mono text-xs leading-6 text-tertiary">
        {index + 1}
      </span>
      <span className="whitespace-pre px-4 font-mono text-[13px] leading-6">
        {tokens.length === 0
          ? " "
          : tokens.map((token, i) => (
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
  const [overflow, setOverflow] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    let active = true;
    setTokens(null);
    if (!code) {
      return () => {
        active = false;
      };
    }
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

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const measure = () => setOverflow(container.scrollWidth > container.clientWidth + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    for (const row of Array.from(container.querySelectorAll<HTMLElement>("[data-line]"))) observer.observe(row);
    return () => observer.disconnect();
  }, [tokens, code, path]);

  const { folder, file } = splitPath(path);
  const band = lines
    ? {
        top: 8 + (lines[0] - 1) * LINE_HEIGHT,
        height: (lines[1] - lines[0] + 1) * LINE_HEIGHT,
      }
    : null;

  return (
    <section data-tour-code-panel className="panel relative flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-xl">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2.5">
        <span className="flex min-w-0 flex-1 items-baseline font-mono text-sm" title={path}>
          <span className="truncate text-muted">{folder}</span>
          <span className="shrink-0 text-text">{file}</span>
        </span>
        {lines ? (
          <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 font-mono text-xs text-accent">
            Lines {lines[0]}–{lines[1]}
          </span>
        ) : null}
      </header>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto bg-surface">
        {!code ? (
          <p className="p-4 text-sm text-muted">No source available for this file.</p>
        ) : (
          <div className="relative py-2">
            {band ? (
              <span
                aria-hidden
                data-code-band
                className="pointer-events-none absolute inset-x-0 border-l-2 border-accent bg-accent/10 motion-reduce:transition-none"
                style={{
                  top: 0,
                  height: band.height,
                  transform: `translateY(${band.top}px)`,
                  transition: reduced ? "none" : "transform var(--duration-panel) var(--ease-calm)",
                }}
              />
            ) : null}
            {tokens
              ? tokens.map((lineTokens, index) => (
                  <LineRow
                    key={index}
                    index={index}
                    tokens={lineTokens}
                    dimmed={lines ? !inRange(index, lines) : false}
                  />
                ))
              : plainLines.map((text, index) => (
                  <LineRow
                    key={index}
                    index={index}
                    tokens={[{ content: text, offset: 0 }]}
                    dimmed={lines ? !inRange(index, lines) : false}
                  />
                ))}
          </div>
        )}
      </div>
      {overflow ? (
        <span
          aria-hidden
          data-code-fade
          className="pointer-events-none absolute bottom-0 right-0 top-[41px] w-6 bg-gradient-to-l from-surface to-transparent"
        />
      ) : null}
    </section>
  );
}
