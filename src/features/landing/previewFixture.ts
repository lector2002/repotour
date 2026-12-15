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

export const MAP_WIDTH = 260;
export const MAP_HEIGHT = 200;
export const NODE_WIDTH = 124;
export const NODE_HEIGHT = 34;

export const PREVIEW_MODULES: PreviewModule[] = [
  { id: "app-routes", name: "App Routes", x: 62, y: 30 },
  { id: "ingest", name: "Repo Ingestion", x: 62, y: 100 },
  { id: "analysis-engine", name: "Analysis Engine", x: 62, y: 170 },
  { id: "contracts", name: "Shared Contracts", x: 198, y: 30 },
  { id: "tour-player", name: "Tour Player", x: 198, y: 100 },
  { id: "video-export", name: "Video Export", x: 198, y: 170 },
];

export const PREVIEW_EDGES: PreviewEdge[] = [
  { id: "app-ingest", path: "M62,47 L62,83" },
  { id: "ingest-analysis", path: "M62,117 L62,153" },
  { id: "analysis-player", path: "M124,170 C162,170 198,142 198,117" },
  { id: "player-video", path: "M198,117 L198,153" },
  { id: "app-contracts", path: "M124,30 L136,30" },
  { id: "contracts-player", path: "M198,47 L198,83" },
];

export const PREVIEW_STEPS: PreviewStep[] = [
  {
    id: "repo-form",
    title: "Start at the repo form",
    moduleId: "app-routes",
    file: "src/features/landing/RepoForm.tsx",
    startLine: 38,
    lines: [
      "          GitHub repository",
      "        </label>",
      "        <input",
      '          id="repo-input"',
      "          value={value}",
      "          onChange={(event) => {",
      "            setValue(event.target.value);",
      "            if (error) setError(null);",
      "          }}",
    ],
    highlight: [43, 46],
    caption: "Typing a repo reference clears the last error before the parser runs.",
    edgeId: "app-ingest",
  },
  {
    id: "tarball",
    title: "Unpack the tarball",
    moduleId: "ingest",
    file: "src/server/ingest/tarball.ts",
    startLine: 20,
    lines: [
      "  return entry.bytes();",
      "}",
      "",
      "export async function downloadTarball(",
      "  owner: string,",
      "  repo: string,",
      "  sha: string,",
      "  onProgress?: ProgressFn,",
      "): Promise<SourceCandidate[]> {",
    ],
    highlight: [23, 28],
    caption: "Ingestion downloads the tarball for a commit, then strips its top folder.",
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
      "    onEvent: input.onEvent,",
    ],
    highlight: [138, 143],
    caption: "The model writes each step against a strict schema, so weak replies are rejected.",
    edgeId: "analysis-player",
  },
  {
    id: "player",
    title: "Step through the tour",
    moduleId: "tour-player",
    file: "src/features/player/Player.tsx",
    startLine: 174,
    lines: [
      "            <StepCard",
      "              moduleName={moduleName}",
      "              title={step.title}",
      "              narration={narration}",
      "              depth={depth}",
      "              stepIndex={stepIndex}",
      "              playing={playing}",
      "              beatMs={beatMs}",
      "              startedAt={startedAt}",
      "            />",
    ],
    highlight: [175, 182],
    caption: "The player feeds each step to the step card, then video export replays it.",
    edgeId: "player-video",
  },
];
