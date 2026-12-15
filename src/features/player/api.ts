import type { TourPayload } from "./types";

export async function fetchTour(owner: string, repo: string): Promise<TourPayload | null> {
  const query = `owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`;
  const response = await fetch(`/api/tour?${query}`, { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load the tour.");
  const data = (await response.json()) as TourPayload;
  if (!data?.spec || !Array.isArray(data.spec.steps) || data.spec.steps.length === 0) {
    throw new Error("The stored tour is empty.");
  }
  return data;
}
