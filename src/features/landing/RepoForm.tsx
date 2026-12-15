"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { parseRepoInput } from "@/lib/repoRef";

const EXAMPLES = [
  { label: "expressjs/express", input: "expressjs/express" },
  { label: "fastapi/fastapi", input: "fastapi/fastapi" },
  { label: "pallets/flask", input: "pallets/flask" },
  { label: "RepoTour itself", input: "local/self" },
];

const HINT = "Accepts a URL, github.com/owner/repo, or owner/repo.";

export function RepoForm({
  initialValue = "",
  showExamples = true,
}: {
  initialValue?: string;
  showExamples?: boolean;
} = {}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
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
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "repo-input-message" : undefined}
          className={`h-14 w-full min-w-0 rounded-xl border bg-surface px-4 font-mono text-base text-text placeholder:text-muted focus:outline-none sm:flex-1 ${
            error ? "border-error" : "border-border focus:border-accent"
          }`}
        />
        <button
          type="submit"
          className="h-14 shrink-0 rounded-xl bg-accent px-6 text-base font-medium text-bg hover:bg-accent-glow focus-visible:outline-none"
        >
          Start tour
        </button>
      </form>

      <p
        id="repo-input-message"
        aria-live="polite"
        className={`mt-3 min-h-5 text-left text-sm ${
          error ? "flex items-center gap-1.5 text-error" : "text-muted"
        }`}
      >
        {error ? (
          <>
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              className="size-4 shrink-0"
            >
              <circle cx="8" cy="8" r="6.2" />
              <path d="M8 5.2v3.4M8 11v.2" />
            </svg>
            {error}
          </>
        ) : (
          HINT
        )}
      </p>

      <div className={`mt-4 flex-wrap items-center justify-start gap-2 ${showExamples ? "flex" : "hidden"}`}>
        {EXAMPLES.map((example) => (
          <button
            key={example.label}
            type="button"
            onClick={() => go(example.input)}
            className="flex min-h-11 items-center rounded-full bg-raised px-4 text-xs text-muted shadow-[inset_0_0_0_1px_var(--color-border)] hover:text-accent sm:min-h-9 sm:px-3"
          >
            {example.label}
          </button>
        ))}
      </div>

      {showExamples ? <p className="mt-2 text-sm text-tertiary">Ready-made tours open instantly.</p> : null}
    </div>
  );
}
