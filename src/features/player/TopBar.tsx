"use client";

import Link from "next/link";
import { useState } from "react";

type Props = {
  owner: string;
  repo: string;
  sha: string;
  onOpenNexus: () => void;
  onMakeVideo: () => void;
};

function Action({
  label,
  text,
  onClick,
  children,
}: {
  label: string;
  text?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-raised text-muted hover:border-accent/40 hover:text-accent sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
    >
      <span aria-hidden className="flex items-center justify-center sm:hidden">
        {children}
      </span>
      <span className="hidden text-xs sm:inline">{text ?? label}</span>
    </button>
  );
}

export function TopBar({ owner, repo, sha, onOpenNexus, onMakeVideo }: Props) {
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
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/70 px-3 backdrop-blur sm:px-4">
      <Link href="/" className="shrink-0 text-sm font-semibold tracking-tight text-text hover:text-accent">
        RepoTour
      </Link>
      <div className="flex min-w-0 items-baseline gap-2 font-mono text-xs">
        <span className="truncate text-text" title={`${owner}/${repo}`}>
          {owner}/{repo}
        </span>
        <span className="shrink-0 text-muted">{sha.slice(0, 7)}</span>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Action label="Nexus" onClick={onOpenNexus}>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            className="h-4 w-4"
          >
            <circle cx="8" cy="8" r="2" />
            <circle cx="3" cy="3.5" r="1.3" />
            <circle cx="13" cy="3.5" r="1.3" />
            <circle cx="3" cy="12.5" r="1.3" />
            <circle cx="13" cy="12.5" r="1.3" />
            <path d="m4 4.4 2.6 2.4M12 4.4 9.4 6.8M4 11.6l2.6-2.4M12 11.6 9.4 9.2" />
          </svg>
        </Action>
        <Action label="Copy link" text={copied ? "Copied" : "Copy link"} onClick={copyLink}>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <path d="M6.6 9.4 9.4 6.6" />
            <path d="M7.2 4.8 8.6 3.4a2.6 2.6 0 0 1 3.7 3.7l-1.4 1.4" />
            <path d="M8.8 11.2 7.4 12.6a2.6 2.6 0 0 1-3.7-3.7l1.4-1.4" />
          </svg>
        </Action>
        <Action label="Make video" onClick={onMakeVideo}>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <rect x="1.8" y="4.2" width="8.2" height="7.6" rx="1.6" />
            <path d="m10 7.2 4.2-2.2v6l-4.2-2.2" />
          </svg>
        </Action>
      </div>
    </header>
  );
}
