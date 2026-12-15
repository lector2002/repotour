import { RepoForm } from "./RepoForm";

export function Landing() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-16">
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-0" />
      <div className="relative flex w-full max-w-xl flex-col items-center text-center">
        <span className="mb-6 rounded-full border border-border bg-surface px-3 py-1 font-mono text-xs text-muted">
          a guided tour of any repo
        </span>
        <h1 className="text-5xl font-semibold tracking-tight text-text sm:text-6xl">RepoTour</h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
          Paste any GitHub repo. Get a guided, narrated tour of how it works.
        </p>
        <div className="mt-10 flex w-full justify-center">
          <RepoForm />
        </div>
      </div>
    </main>
  );
}
