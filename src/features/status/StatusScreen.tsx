import Link from "next/link";
import type { ReactNode } from "react";
import { RepoForm } from "@/features/landing/RepoForm";
import { ReadyTours } from "./ReadyTours";

export function ErrorIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      className="inline size-5"
    >
      <circle cx="8" cy="8" r="6.2" />
      <path d="M8 5.2v3.4M8 11v.2" />
    </svg>
  );
}

type Props = {
  numeral?: string;
  icon?: ReactNode;
  title: string;
  sentence: ReactNode;
  children?: ReactNode;
  formValue?: string;
  toursFirst?: boolean;
};

export function StatusScreen({ numeral, icon, title, sentence, children, formValue, toursFirst }: Props) {
  const form = <RepoForm initialValue={formValue} showExamples={false} />;
  return (
    <main className="dot-grid relative flex min-h-dvh flex-col overflow-x-hidden">
      <div className="relative mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center gap-8 px-4 py-16 sm:px-6">
        <Link
          href="/"
          className="w-fit font-display text-base font-semibold tracking-[-0.02em] text-text hover:text-accent"
        >
          RepoTour
        </Link>

        <div className="flex gap-4">
          <span
            aria-hidden
            className={`w-8 shrink-0 pt-1.5 text-right font-mono text-sm ${
              icon ? "border-l-2 border-error pl-2 text-error" : "border-r border-border pr-2 text-tertiary"
            }`}
          >
            {icon ?? numeral}
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-text">
              {title}
            </h1>
            <p className="mt-2 text-base leading-relaxed text-muted">{sentence}</p>
            {children ? <div className="mt-6 flex flex-col items-start gap-4">{children}</div> : null}
          </div>
        </div>

        {toursFirst ? (
          <>
            <ReadyTours />
            {form}
          </>
        ) : (
          <>
            {form}
            <ReadyTours />
          </>
        )}
      </div>
    </main>
  );
}
