"use client";

import Link from "next/link";
import { useState } from "react";

type Props = {
  owner: string;
  repo: string;
  sha: string;
  calls: number;
  fellBack: boolean;
  onOpenNexus: () => void;
  onMakeVideo: () => void;
};

function IconButton({
  label,
  onClick,
  children,
  className = "",
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-accent sm:h-9 sm:w-9 ${className}`}
    >
      {children}
    </button>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <path d="M6.6 9.4 9.4 6.6" />
      <path d="M7.2 4.8 8.6 3.4a2.6 2.6 0 0 1 3.7 3.7l-1.4 1.4" />
      <path d="M8.8 11.2 7.4 12.6a2.6 2.6 0 0 1-3.7-3.7l1.4-1.4" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <rect x="1.8" y="4.2" width="8.2" height="7.6" rx="1.6" />
      <path d="m10 7.2 4.2-2.2v6l-4.2-2.2" />
    </svg>
  );
}

function CubeIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <path d="M8 1.8 14 5v6L8 14.2 2 11V5l6-3.2" />
      <path d="M2 5l6 3.2L14 5M8 8.2v6" />
    </svg>
  );
}

export function TopBar({ owner, repo, sha, calls, fellBack, onOpenNexus, onMakeVideo }: Props) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 sm:gap-3 sm:px-4">
      <Link href="/" className="shrink-0 font-display text-base font-semibold text-text hover:text-accent">
        RepoTour
      </Link>
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="truncate font-mono text-sm text-text" title={`${owner}/${repo}`}>
          {owner}/{repo}
        </span>
        <span className="hidden shrink-0 font-mono text-xs text-tertiary sm:inline">{sha.slice(0, 7)}</span>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        <button
          type="button"
          aria-label={fellBack ? "Calls" : "Nexus"}
          title={fellBack ? "Calls of this run" : "Nexus run"}
          onClick={onOpenNexus}
          className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:text-text sm:h-9 sm:min-w-0"
        >
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success" />
          <span aria-hidden className="text-xs">
            {fellBack ? "Calls" : "Nexus"}
          </span>
          <span aria-hidden className="hidden font-mono text-xs tabular-nums text-tertiary sm:inline">
            · {calls}
          </span>
        </button>

        <IconButton label="Copy link" onClick={copyLink}>
          {copied ? <span aria-hidden className="font-mono text-xs text-success">✓</span> : <CopyIcon />}
        </IconButton>

        <Link
          href={`/simple/${owner}/${repo}`}
          aria-label="Open the virtual repo"
          title="Open the virtual repo"
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted ring-1 ring-inset ring-border hover:bg-raised hover:text-text sm:h-9"
        >
          <CubeIcon />
          <span aria-hidden className="hidden sm:inline">
            Virtual repo
          </span>
        </Link>

        <button
          type="button"
          aria-label="Make video"
          title="Make video"
          onClick={onMakeVideo}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-accent ring-1 ring-inset ring-accent/50 hover:bg-accent/10 sm:h-9"
        >
          <VideoIcon />
          <span aria-hidden className="hidden sm:inline">
            Make video
          </span>
        </button>
      </div>
    </header>
  );
}
