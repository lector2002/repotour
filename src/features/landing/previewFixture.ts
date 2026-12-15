export type PreviewModule = {
  id: string;
  name: string;
  x: number;
  y: number;
};

export type PreviewEdge = {
  id: string;
  path: string;
};

export type PreviewStep = {
  id: string;
  title: string;
  moduleId: string;
  file: string;
  startLine: number;
  lines: string[];
  highlight: [number, number];
  caption: string;
  edgeId: string;
};

export const NODE_WIDTH = 84;
export const NODE_HEIGHT = 22;

export const PREVIEW_MODULES: PreviewModule[] = [
  { id: "app-routes", name: "App Routes", x: 46, y: 26 },
  { id: "contracts", name: "Shared Contracts", x: 184, y: 26 },
  { id: "ingest", name: "Repo Ingestion", x: 184, y: 92 },
  { id: "analysis-engine", name: "Analysis Engine", x: 106, y: 150 },
  { id: "tour-player", name: "Tour Player", x: 46, y: 208 },
  { id: "video-export", name: "Video Export", x: 184, y: 208 },
];

export const PREVIEW_EDGES: PreviewEdge[] = [
  { id: "app-ingest", path: "M88,36 C130,48 168,60 184,81" },
  { id: "contracts-ingest", path: "M184,37 L184,81" },
  { id: "ingest-analysis", path: "M184,103 C184,126 170,134 148,146" },
  { id: "analysis-player", path: "M74,161 C70,175 64,184 60,197" },
  { id: "analysis-video", path: "M140,161 C150,176 156,184 160,197" },
  { id: "player-video", path: "M88,208 L142,208" },
  { id: "player-app", path: "M4,197 C0,150 0,70 4,37" },
];

export const PREVIEW_STEPS: PreviewStep[] = [
  {
    id: "repo-form",
    title: "Start at the repo form",
    moduleId: "app-routes",
    file: "src/features/landing/RepoForm.tsx",
    startLine: 14,
    lines: [
      "export function RepoForm() {",
      "  const router = useRouter();",
      '  const [value, setValue] = useState("");',
      "  const [error, setError] = useState<string | null>(null);",
      "",
      "  function go(raw: string) {",
      "    const parsed = parseRepoInput(raw);",
      "    if (!parsed) {",
      '      setError("Use owner/repo or a github.com URL.");',
      "      return;",
    ],
    highlight: [19, 23],
    caption: "The form cleans your repo reference and opens that repo's tour.",
    edgeId: "app-ingest",
  },
  {
    id: "tarball",
    title: "Unpack the tarball",
    moduleId: "ingest",
    file: "src/server/ingest/tarball.ts",
    startLine: 8,
    lines: [
      "export const TARBALL_TIMEOUT_MS = 90_000;",
      "",
      'const decoder = new TextDecoder("utf-8", { fatal: false });',
      "",
      "function stripTopFolder(filePath: string): string {",
      "  const normalized = normalizePath(filePath);",
      '  const slash = normalized.indexOf("/");',
      '  return slash === -1 ? "" : normalized.slice(slash + 1);',
      "}",
      "",
    ],
    highlight: [12, 16],
    caption: "GitHub wraps every file in one folder; ingestion strips it before reading.",
    edgeId: "ingest-analysis",
  },
  {
    id: "tour-script",
    title: "Write the tour script",
    moduleId: "analysis-engine",
    file: "src/server/analyze/tourScript.ts",
    startLine: 135,
    lines: [
      "  const reply = await callJson({",
      '    stage: "tour",',
      '    label: "tour",',
      "    system: SYSTEM,",
      "    user: buildTourPrompt(input),",
      "    schema: tourScriptReplySchema,",
      '    schemaName: "tour_script",',
      '    reasoningEffort: "high",',
      "    maxTokens: 24000,",
      "  });",
    ],
    highlight: [138, 141],
    caption: "The model writes each step against a strict schema, so weak replies are rejected.",
    edgeId: "analysis-player",
  },
  {
    id: "player",
    title: "Step through the tour",
    moduleId: "tour-player",
    file: "src/features/player/Player.tsx",
    startLine: 68,
    lines: [
      "  }, []);",
      "  const finish = useCallback(() => setPlaying(false), []);",
      "  const openFile = useCallback((path: string) => {",
      "    setPinned(path);",
      "    setPinnedLines(null);",
      "  }, []);",
      "  const openRef = useCallback(",
      "    (ref: AskRef) => {",
      "      setPinned(ref.file);",
      "      setPinnedLines(ref.lines);",
    ],
    highlight: [69, 73],
    caption: "Finish and open-file callbacks keep the player in step with the viewer.",
    edgeId: "player-app",
  },
];
