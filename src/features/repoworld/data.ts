import type { Flow, SourceFile, TourSpec } from "@/contracts";
import { CODE, FIXED, LAYERS, SYMBOLS } from "./express";
import type { CodeFind, Origin, StationKind } from "./types";

export type Snippet = { file: string; line: number; start: number; lines: string[] };

export type StationView = {
  id: string;
  label: string;
  origin: Origin;
  kind: StationKind;
  blurb: string;
  // The analysis' own sentence about this place (null when the analysis does not name it).
  note: string | null;
  module: string | null;
  code: string | null;
};

export type FlowView = { title: string; steps: { file: string; module: string | null; note: string }[] };

export type WorldData = {
  owner: string;
  repo: string;
  sha: string;
  fileCount: number;
  stations: Record<string, StationView>;
  snippets: Record<string, Snippet>;
  flows: FlowView[];
  // The analysis flow whose file order the repo stations follow (null: none does).
  orderFlow: string | null;
};

export const findKey = (find: CodeFind) => `${find.file}#${find.find}`;

const CONTEXT = 4;

export function resolveFind(files: Map<string, string>, find: CodeFind): Snippet | null {
  const content = files.get(find.file);
  if (content === undefined) return null;
  const lines = content.split("\n");
  const index = lines.findIndex((line) => line.includes(find.find));
  if (index < 0) return null;
  const start = Math.max(0, index - CONTEXT);
  return { file: find.file, line: index + 1, start: start + 1, lines: lines.slice(start, index + CONTEXT + 1) };
}

function moduleOf(spec: TourSpec, file: string): string | null {
  return spec.modules.find((module) => module.files.includes(file))?.name ?? null;
}

// The analysis' sentence for a function: a flow step in the same file whose note names it.
export function noteFor(spec: TourSpec, file: string, symbol: string | undefined): string | null {
  if (!symbol) return null;
  for (const flow of spec.flows) {
    for (const step of flow.steps) {
      if (step.file === file && step.note.includes(symbol)) return step.note;
    }
  }
  return null;
}

// True when the files appear in the flow in this order (other steps may sit between them).
export function followsFlow(files: string[], flow: Flow): boolean {
  let at = 0;
  for (const step of flow.steps) if (step.file === files[at]) at += 1;
  return at === files.length;
}

export const REPO_PATH = ["handle", "send", "etag", "fresh"];

export function buildWorldData(spec: TourSpec, sources: SourceFile[]): WorldData {
  const files = new Map(sources.map((file) => [file.path, file.content]));
  const snippets: Record<string, Snippet> = {};
  const add = (find: CodeFind | null): string | null => {
    if (!find) return null;
    const snippet = resolveFind(files, find);
    if (!snippet) return null;
    const key = findKey(find);
    snippets[key] = snippet;
    return key;
  };
  for (const find of Object.values(CODE)) add(find);

  const stations: Record<string, StationView> = {};
  for (const spec0 of [...Object.values(FIXED), ...Object.values(LAYERS)]) {
    const file = spec0.code?.file;
    stations[spec0.id] = {
      id: spec0.id,
      label: spec0.label,
      origin: spec0.origin,
      kind: spec0.kind,
      blurb: spec0.blurb,
      note: file && spec0.origin === "repo" ? noteFor(spec, file, SYMBOLS[spec0.id]) : null,
      module: file ? moduleOf(spec, file) : null,
      code: add(spec0.code),
    };
  }

  const flows = spec.flows
    .filter((flow) => flow.id === "request-dispatch" || flow.id === "conditional-get")
    .map((flow) => ({ title: flow.title, steps: flow.steps.map((step) => ({ file: step.file, module: moduleOf(spec, step.file), note: step.note })) }));

  const pathFiles = REPO_PATH.map((id) => FIXED[id]!.code!.file);
  const orderFlow = spec.flows.find((flow) => followsFlow(pathFiles, flow))?.title ?? null;

  return { owner: spec.meta.owner, repo: spec.meta.repo, sha: spec.meta.sha, fileCount: spec.meta.fileCount, stations, snippets, flows, orderFlow };
}
