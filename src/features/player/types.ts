import type { NexusEvent, TourSpec } from "@/contracts";

export type TourPayload = {
  spec: TourSpec;
  code: Record<string, string>;
  events: NexusEvent[];
};

export type Depth = "beginner" | "developer" | "expert";

export const DEPTHS: Depth[] = ["beginner", "developer", "expert"];

export const DEPTH_LABEL: Record<Depth, string> = {
  beginner: "Beginner",
  developer: "Developer",
  expert: "Expert",
};
