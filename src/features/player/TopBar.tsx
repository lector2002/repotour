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
        <button
          type="button"
          onClick={onOpenNexus}
          className="rounded-full border border-border bg-raised px-3 py-1.5 text-xs text-muted hover:border-accent/40 hover:text-accent"
        >
          Nexus
        </button>
        <button
          type="button"
          onClick={copyLink}
          className="rounded-full border border-border bg-raised px-3 py-1.5 text-xs text-muted hover:border-accent/40 hover:text-accent"
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={onMakeVideo}
          className="hidden rounded-full border border-border bg-raised px-3 py-1.5 text-xs text-muted hover:border-accent/40 hover:text-accent sm:block"
        >
          Make video
        </button>
      </div>
    </header>
  );
}
