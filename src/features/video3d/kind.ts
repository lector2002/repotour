import type { VideoIcon } from "@/contracts";

export type PartKind =
  | "entry"
  | "router"
  | "core"
  | "reader"
  | "sender"
  | "view"
  | "util"
  | "data"
  | "cli"
  | "check"
  | "search"
  | "generic";

const KIND_BY_ICON: Record<VideoIcon, PartKind> = {
  door: "entry",
  route: "router",
  gear: "core",
  inbox: "reader",
  outbox: "sender",
  eye: "view",
  wrench: "util",
  database: "data",
  terminal: "cli",
  shield: "check",
  search: "search",
  box: "generic",
  plug: "generic",
  doc: "generic",
  globe: "generic",
  layers: "generic",
};

export function kindForIcon(icon: string): PartKind {
  return KIND_BY_ICON[icon as VideoIcon] ?? "generic";
}
