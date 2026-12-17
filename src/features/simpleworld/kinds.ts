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
      return ["M8 3v11", "M3 6.4h5.4l4.6 0", "M8 10.4h5.4"];
    case "checker":
      return ["M8 1.8 13.4 4v4.2c0 3-2.3 5-5.4 6-3.1-1-5.4-3-5.4-6V4L8 1.8", "M5.8 8.2l1.6 1.6 3-3.2"];
    case "worker":
      return ["M8 4.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8", "M8 7.4a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2", "M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.2 1.2M11.6 11.6l1.2 1.2M12.8 3.2l-1.2 1.2M4.4 11.6l-1.2 1.2"];
    case "helper":
      return ["M3 7h10l-.9 7H3.9L3 7", "M5.5 7a2.5 2.5 0 0 1 5 0"];
    case "storage":
      return ["M3 4h10v2.6H3V4", "M3 7.4h10V10H3V7.4", "M3 10.8h10v2.6H3v-2.6"];
    case "package":
      return ["M3 3h10v10H3V3", "M3 8h10", "M8 3v10"];
    case "answer":
      return ["M2.6 4.4h10.8v7.2H2.6V4.4", "M2.6 4.6 8 9l5.4-4.4"];
    default:
      return ["M3.4 3.4h9.2v9.2H3.4V3.4"];
  }
}
