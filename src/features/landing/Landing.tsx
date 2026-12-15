import { RepoForm } from "./RepoForm";
import { TourPreview } from "./TourPreview";

const RAIL = [
  { numeral: "01", text: "Paste a repo" },
  { numeral: "02", text: "Nexus reads it with open models" },
  { numeral: "03", text: "Take the tour, ask, export a video" },
];

export function Landing() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-x-hidden px-4 py-8 sm:px-6 lg:py-10">
      <div
        aria-hidden
        className="dot-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.6),transparent_75%)]"
      />

      <header className="relative flex items-center">
        <span className="font-display text-base font-semibold text-text">
          RepoTour
        </span>
      </header>

      <div className="relative mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center gap-10 pt-16 pb-10 lg:grid lg:grid-cols-[minmax(0,47fr)_minmax(0,53fr)] lg:items-center lg:gap-12 lg:pt-20 lg:pb-16">
        <div className="flex flex-col">
          <h1
            className="landing-rise max-w-[640px] font-display text-[40px] font-semibold leading-[1.05] tracking-[-0.02em] text-text lg:text-[64px]"
            style={{ animationDelay: "40ms" }}
          >
            Watch any codebase explain itself.
          </h1>
          <p
            className="landing-rise mt-5 max-w-md text-base leading-relaxed text-muted"
            style={{ animationDelay: "110ms" }}
          >
            Paste a GitHub repo. RepoTour maps the architecture, walks the real code step by
            step, and narrates it at your level.
          </p>

          <div className="landing-rise mt-8" style={{ animationDelay: "180ms" }}>
            <RepoForm />
          </div>

          <ol
            className="landing-rise mt-10 max-w-xl"
            style={{ animationDelay: "250ms" }}
            aria-label="How RepoTour works"
          >
            {RAIL.map((entry) => (
              <li key={entry.numeral} className="flex items-center gap-4 py-2">
                <span
                  aria-hidden
                  className="w-8 shrink-0 border-r border-border pr-2 text-right font-mono text-sm text-tertiary"
                >
                  {entry.numeral}
                </span>
                <span className="text-sm text-muted">{entry.text}</span>
              </li>
            ))}
          </ol>
          <p
            className="landing-rise mt-4 max-w-xl text-sm text-muted"
            style={{ animationDelay: "300ms" }}
          >
            Express: 13 steps over 14 modules, 177 Nexus calls on 2 open models, a 90 s video.
          </p>
        </div>

        <div
          className="landing-rise mt-12 w-full lg:mt-0 lg:max-w-[820px] lg:pl-4"
          style={{ animationDelay: "250ms" }}
        >
          <TourPreview />
        </div>
      </div>
    </main>
  );
}
