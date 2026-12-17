export type KindFigure = "person" | "entry" | "router" | "checker" | "worker" | "helper" | "storage" | "package" | "answer" | "part";

export type KindLook = {
  kind: string;
  word: string;
  color: string;
  figure: KindFigure;
};

export const FALLBACK_COLOR = "#b8c0cc";

const KINDS: Record<string, KindLook> = {
  person: { kind: "person", word: "You", color: "#8fb8de", figure: "person" },
  entry: { kind: "entry", word: "Entrance", color: "#9fcca0", figure: "entry" },
  router: { kind: "router", word: "Signpost", color: "#e8c88f", figure: "router" },
  checker: { kind: "checker", word: "Checkpoint", color: "#e3a9a2", figure: "checker" },
  worker: { kind: "worker", word: "Worker", color: "#8fcfc4", figure: "worker" },
  helper: { kind: "helper", word: "Toolbox", color: "#b9add9", figure: "helper" },
  storage: { kind: "storage", word: "Storage", color: "#9db4c8", figure: "storage" },
  package: { kind: "package", word: "Library", color: "#d4a373", figure: "package" },
  answer: { kind: "answer", word: "Answer", color: "#c5d86d", figure: "answer" },
};

const FALLBACK: KindLook = { kind: "part", word: "Part", color: FALLBACK_COLOR, figure: "part" };

export function kindLook(kind: string): KindLook {
  return KINDS[kind] ?? FALLBACK;
}

export function kindIconPath(figure: KindFigure): string[] {
  switch (figure) {
    case "person":
      return ["M8 1.9a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4", "M2 14c.6-3.6 2.7-5.2 6-5.2s5 1.6 5.6 5.2"];
    case "entry":
      return ["M2 14V2h12v12", "M10.4 8h.01"];
    case "router":
      return ["M8 1V15", "M8 2.4h4.6L15 4.7 12.6 7H8z", "M8 8.6H3.4L1 10.9l2.4 2.3H8z"];
    case "checker":
      return ["M8 1.8 14 4v4.2c0 3-2.6 5-6 6-3.4-1-6-3-6-6V4L8 1.8", "M5.8 8.2l1.6 1.6 3-3.2"];
    case "worker":
      return [
        "M14.8 9.2L12.4 9.2L12.4 6.8L14.8 6.8Z M10.4 14.4L9.2 12.4L11.2 11.3L12.4 13.3Z M3.6 13.3L4.8 11.3L6.8 12.4L5.6 14.4Z M1.3 6.8L3.6 6.8L3.6 9.2L1.3 9.2Z M5.6 1.6L6.8 3.6L4.8 4.7L3.6 2.7Z M12.4 2.7L11.2 4.7L9.2 3.6L10.4 1.6Z",
        "M8 3.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2",
        "M8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6",
      ];
    case "helper":
      return ["M14 2a2.8 2.8 0 0 0-3.6 3.8L2 12.4l1.6 1.6 7.6-7.6a2.8 2.8 0 0 0 3.8-3.6l-2 2-1.6-1.6 2-2z"];
    case "storage":
      return ["M2 2H14V5H2z", "M2 6.5H14V9.5H2z", "M2 11H14V14H2z"];
    case "package":
      return ["M2 5h3.2a2.2 2.2 0 1 1 4.4 0H12v3a2 2 0 1 1 0 4V14H2z"];
    case "answer":
      return ["M2 14V2h12v12z", "M2 2.2 8 8.6l6-6.4"];
    default:
      return ["M1 1h14v14H1z"];
  }
}
