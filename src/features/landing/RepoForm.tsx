"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { parseRepoInput } from "@/lib/repoRef";

const EXAMPLES = [
  { label: "expressjs/express", input: "expressjs/express" },
  { label: "pallets/flask", input: "pallets/flask" },
  { label: "psf/requests", input: "psf/requests" },
  { label: "sindresorhus/ky", input: "sindresorhus/ky" },
  { label: "RepoTour itself", input: "local/self" },
];

export function RepoForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function go(raw: string) {
    const parsed = parseRepoInput(raw);
    if (!parsed) {
      setError("Use owner/repo or a github.com URL.");
      return;
    }
    setError(null);
    router.push(`/tour/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    go(value);
  }

  return (
    <div className="w-full max-w-xl">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="repo-input">
          GitHub repository
        </label>
        <input
          id="repo-input"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (error) setError(null);
          }}
          placeholder="https://github.com/owner/repo"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-surface px-4 font-mono text-sm text-text placeholder:text-muted/70 focus:border-accent focus:shadow-glow focus:outline-none"
        />
        <button
          type="submit"
          className="h-12 shrink-0 rounded-xl border border-accent/40 bg-accent px-6 text-sm font-medium text-bg hover:bg-accent-glow focus-visible:outline-none"
        >
          Start tour
        </button>
      </form>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example.label}
            type="button"
            onClick={() => go(example.input)}
            className="rounded-full border border-border bg-raised/60 px-3 py-1.5 font-mono text-xs text-muted hover:border-accent/40 hover:text-accent"
          >
            {example.label}
          </button>
        ))}
      </div>

      <p
        aria-live="polite"
        className={`mt-3 min-h-5 text-center text-xs ${error ? "text-accent" : "text-muted"}`}
      >
        {error ?? "Accepts a URL, github.com/owner/repo, or owner/repo."}
      </p>
    </div>
  );
}
