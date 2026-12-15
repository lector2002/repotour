import type { Metadata } from "next";
import Link from "next/link";
import { StatusScreen } from "@/features/status/StatusScreen";

export const metadata: Metadata = { title: "Page not found · RepoTour" };

export default function NotFound() {
  return (
    <StatusScreen
      numeral="404"
      title="This page does not exist"
      sentence="Paste a repo to start a tour, or open a ready-made one."
    >
      <Link href="/" className="text-sm font-medium text-accent hover:text-accent-glow">
        Back to RepoTour
      </Link>
    </StatusScreen>
  );
}
