import { RepoForm } from "./RepoForm";
import { TourPreview } from "./TourPreview";

export function Landing() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-x-hidden px-6 py-8 sm:px-10 lg:py-10">
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-0" />

      <header className="relative flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-accent" />
        <span className="font-mono text-sm tracking-tight text-text/90">RepoTour</span>
      </header>

      <div className="relative mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center gap-10 py-10 lg:grid lg:grid-cols-[minmax(0,43fr)_minmax(0,57fr)] lg:items-center lg:gap-12 lg:py-0">
        <div className="flex flex-col">
          <h1
            className="landing-rise max-w-[15ch] text-4xl font-semibold leading-[1.02] tracking-[-0.045em] text-text sm:text-5xl lg:text-[3.4rem]"
            style={{ animationDelay: "40ms" }}
          >
            Watch any codebase explain itself.
          </h1>
          <p
            className="landing-rise mt-5 max-w-md text-sm leading-relaxed text-muted sm:text-base"
            style={{ animationDelay: "110ms" }}
          >
            Paste a GitHub repo. RepoTour maps the architecture, walks the real code step by
            step, and narrates it at your level.
          </p>

          <div className="landing-rise mt-8" style={{ animationDelay: "180ms" }}>
            <RepoForm />
          </div>
        </div>

        <div className="landing-rise w-full lg:max-w-[760px] lg:pl-4" style={{ animationDelay: "250ms" }}>
          <TourPreview />
        </div>
      </div>
    </main>
  );
}
