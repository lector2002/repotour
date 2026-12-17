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
  package: { kind: "package", word: "Package", color: "#d4a373", figure: "package" },
  answer: { kind: "answer", word: "Answer", color: "#c5d86d", figure: "answer" },
};

const FALLBACK: KindLook = { kind: "part", word: "Part", color: FALLBACK_COLOR, figure: "part" };

export function kindLook(kind: string): KindLook {
  return KINDS[kind] ?? FALLBACK;
}

export function kindIconPath(figure: KindFigure): string[] {
  switch (figure) {
    case "person":
      return ["M8 3a1.8 1.8 0 1 0 0 3.6A1.8 1.8 0 0 0 8 3", "M4.2 14c.5-3 1.9-4.6 3.8-4.6s3.3 1.6 3.8 4.6"];
    case "entry":
      return ["M4 14V2.8h8V14", "M8 8.4h.01"];
    case "router":
      return ["M8 2v12", "M8 5.6h4.6v1.4l2 1.8-2 1.8V9.2H8", "M8 10.8H3.4v1.4l-2 1.8 2 1.8v-1.4H8"];
    case "checker":
      return ["M8 1.8 13.4 4v4.2c0 3-2.3 5-5.4 6-3.1-1-5.4-3-5.4-6V4L8 1.8", "M5.8 8.2l1.6 1.6 3-3.2"];
    case "worker":
      return [
        "M6.3 2.2h3.4v1.6h-3.4zM10.9 3.1l1.7 1.7-1.1 1.1-1.7-1.7zM12.2 6.3h1.6v3.4h-1.6zM11.5 10.1l1.1 1.1-1.7 1.7-1.1-1.1zM6.3 12.2h3.4v1.6H6.3zM3.4 11.2l1.7-1.7 1.1 1.1-1.7 1.7zM2.2 6.3h1.6v3.4H2.2zM3.4 3.4l1.7 1.7 1.1-1.1-1.7-1.7z",
        "M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6",
        "M8 7.3a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4",
      ];
    case "helper":
      return ["M10.2 2.2a3.4 3.4 0 0 0-4.6 4.2L2.2 9.8a1.5 1.5 0 0 0 2.1 2.1l3.4-3.4a3.4 3.4 0 0 0 4.2-4.6l-2 2-1.8-1.8 2-1.9z"];
    case "storage":
      return ["M3 4h10v2.6H3V4", "M3 7.4h10V10H3V7.4", "M3 10.8h10v2.6H3v-2.6"];
    case "package":
      return ["M5.6 2.4h4.8v1.8a1 1 0 0 1-1 1h-1.2a1 1 0 0 0-2 0H5.6v1.4H2.6v6.8h10.8V6.6H11V4.8h-1a1 1 0 0 0-2 0H6.8V3.6a1.2 1.2 0 0 1 1.2-1.2"];
    case "answer":
      return ["M2.6 4.4h10.8v7.2H2.6V4.4", "M2.6 4.6 8 9l5.4-4.4"];
    default:
      return ["M3.4 3.4h9.2v9.2H3.4V3.4"];
  }
}
