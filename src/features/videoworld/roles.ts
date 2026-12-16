import type { VideoIcon } from "@/contracts";

export type Role = "start" | "route" | "read" | "transform" | "store" | "send" | "config" | "test";

export const ROLES: Role[] = ["start", "route", "read", "transform", "store", "send", "config", "test"];

const BY_ICON: Record<VideoIcon, Role> = {
  door: "start",
  terminal: "start",
  gear: "transform",
  route: "route",
  globe: "route",
  eye: "read",
  search: "read",
  inbox: "read",
  wrench: "transform",
  layers: "transform",
  database: "store",
  box: "store",
  outbox: "send",
  plug: "config",
  doc: "config",
  shield: "test",
};

const ROLE_WORDS: Record<Role, string> = {
  start: "Switches on",
  route: "Picks the way",
  read: "Reads it",
  transform: "Changes it",
  store: "Saves it",
  send: "Sends it back",
  config: "Settings",
  test: "Checks it",
};

// A gear is the app starting only when it is the first step; later it is a part doing work.
export function roleFor(icon: VideoIcon, index: number): Role {
  if (icon === "gear" && index === 0) return "start";
  return BY_ICON[icon];
}

export function labelFor(label: string, role: Role): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  return words.length >= 1 && words.length <= 3 ? words.join(" ") : ROLE_WORDS[role];
}
