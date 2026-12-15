import type { ImportEdge, Module } from "@/contracts";
import { basename, dirname } from "@/server/ingest/paths";
import { isSupportFile, isTestLike } from "./supportFiles";

const MIN_SPLIT_FILES = 150;
const SPLIT_SHARE = 0.15;
const MAX_NAME_LENGTH = 32;

type Group = { label: string; files: string[] };
type Bin = { groups: Group[]; files: Set<string>; size: number };

function kebab(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "module";
}

function uniqueId(base: string, used: Set<string>): string {
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

function commonDir(files: string[]): string {
  let prefix = dirname(files[0] ?? "");
  for (const filePath of files) {
    while (prefix && !filePath.startsWith(`${prefix}/`)) prefix = dirname(prefix);
    if (!prefix) break;
  }
  return prefix;
}

function firstToken(filePath: string): string {
  const name = basename(filePath);
  return name.split(/[._-]/)[0] || name;
}

function flatGroups(files: string[], cap: number): Group[] {
  const byToken = new Map<string, string[]>();
  for (const filePath of files) {
    const token = firstToken(filePath);
    const bucket = byToken.get(token) ?? [];
    bucket.push(filePath);
    byToken.set(token, bucket);
  }
  const groups: Group[] = [];
  for (const token of [...byToken.keys()].sort()) {
    const tokenFiles = byToken.get(token) ?? [];
    for (let index = 0; index < tokenFiles.length; index += cap) {
      groups.push({ label: token, files: tokenFiles.slice(index, index + cap) });
    }
  }
  return groups;
}

function groupFiles(files: string[], cap: number): Group[] {
  const sorted = [...files].sort();
  const prefix = commonDir(sorted);
  const byChild = new Map<string, string[]>();
  for (const filePath of sorted) {
    const rel = prefix ? filePath.slice(prefix.length + 1) : filePath;
    const slash = rel.indexOf("/");
    const child = slash === -1 ? "" : rel.slice(0, slash);
    const bucket = byChild.get(child) ?? [];
    bucket.push(filePath);
    byChild.set(child, bucket);
  }
  if (byChild.size === 1 && byChild.has("")) return flatGroups(sorted, cap);

  const groups: Group[] = [];
  for (const child of [...byChild.keys()].sort()) {
    const childFiles = byChild.get(child) ?? [];
    if (childFiles.length <= cap) {
      groups.push({ label: child === "" ? (prefix.split("/").pop() || "root") : child, files: childFiles });
    } else {
      groups.push(...groupFiles(childFiles, cap));
    }
  }
  return groups;
}

function adjacency(edges: ImportEdge[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const link = (from: string, to: string) => {
    const set = map.get(from) ?? new Set<string>();
    set.add(to);
    map.set(from, set);
  };
  for (const edge of edges) {
    link(edge.from, edge.to);
    link(edge.to, edge.from);
  }
  return map;
}

function sharedEdges(files: string[], bin: Set<string>, adj: Map<string, Set<string>>): number {
  let count = 0;
  for (const filePath of files) {
    for (const neighbor of adj.get(filePath) ?? []) {
      if (bin.has(neighbor)) count += 1;
    }
  }
  return count;
}

function packGroups(groups: Group[], cap: number, adj: Map<string, Set<string>>): Bin[] {
  const bins: Bin[] = [];
  for (const group of groups) {
    let target = -1;
    let bestShared = 0;
    for (let index = 0; index < bins.length; index += 1) {
      const bin = bins[index];
      if (bin === undefined || bin.size + group.files.length > cap) continue;
      const shared = sharedEdges(group.files, bin.files, adj);
      if (shared > bestShared) {
        bestShared = shared;
        target = index;
      }
    }
    if (target === -1) {
      target = bins.findIndex((bin) => bin.size + group.files.length <= cap);
      if (target === -1) {
        bins.push({ groups: [], files: new Set(), size: 0 });
        target = bins.length - 1;
      }
    }
    const bin = bins[target];
    if (!bin) continue;
    bin.groups.push(group);
    bin.size += group.files.length;
    for (const filePath of group.files) bin.files.add(filePath);
  }
  return bins;
}

function binDescription(groups: Group[]): string {
  const folders = [...new Set(groups.flatMap((group) => group.files.map(dirname)).filter(Boolean))].sort();
  const shown = folders.slice(0, 3);
  return shown.length > 0 ? `Files under ${shown.join(", ")}.` : "Files at the repo root.";
}

function humanizeLabel(label: string): string {
  return label.replace(/[_-]+/g, " ").trim();
}

function normalizedLabel(label: string): string {
  return humanizeLabel(label).toLowerCase().replace(/s$/, "");
}

function labelCandidates(base: string, groups: Group[]): string[] {
  const ordered = [...groups].sort((a, b) => b.files.length - a.files.length);
  const labels = ordered.map((group) => humanizeLabel(group.label)).filter(Boolean);
  const baseKey = normalizedLabel(base);
  const eligible = ordered
    .filter((group) => !isHiddenGroup(group))
    .map((group) => humanizeLabel(group.label))
    .filter((label) => Boolean(label) && normalizedLabel(label) !== baseKey);
  return eligible.length > 0 ? eligible : labels;
}

function isHiddenGroup(group: Group): boolean {
  if (group.label.startsWith(".")) return true;
  return group.files.every((filePath) =>
    filePath.split("/").slice(0, -1).some((segment) => segment.startsWith(".")),
  );
}

function composeName(base: string, label: string, groups: Group[]): string {
  const extra = groups.length > 1 ? ` +${groups.length - 1}` : "";
  return `${base}: ${label}${extra}`;
}

function truncateName(name: string, limit = MAX_NAME_LENGTH): string {
  if (name.length <= limit) return name;
  const cut = name.slice(0, Math.max(1, limit - 1));
  const separator = name.indexOf(": ");
  const space = cut.lastIndexOf(" ");
  const head = space > separator + 1 ? cut.slice(0, space) : cut;
  return `${head.trimEnd()}…`;
}

function withSuffix(name: string, suffix: string): string {
  return `${truncateName(name, MAX_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
}

export function assignNames(base: string, bins: { groups: Group[] }[], taken: Iterable<string> = []): string[] {
  const used = new Set(taken);
  const names: string[] = [];
  for (const bin of bins) {
    const candidates = labelCandidates(base, bin.groups);
    let name = "";
    for (const label of candidates) {
      const candidate = truncateName(composeName(base, label, bin.groups));
      if (!used.has(candidate)) {
        name = candidate;
        break;
      }
    }
    if (!name) {
      const label = candidates[0] ?? "files";
      const raw = composeName(base, label, bin.groups);
      let index = 2;
      let candidate = withSuffix(raw, ` ${index}`);
      while (used.has(candidate)) {
        index += 1;
        candidate = withSuffix(raw, ` ${index}`);
      }
      name = candidate;
    }
    used.add(name);
    names.push(name);
  }
  return names;
}

function buildOwner(modules: Module[]): Map<string, string> {
  const owner = new Map<string, string>();
  for (const module of modules) {
    for (const filePath of module.files) owner.set(filePath, module.id);
  }
  return owner;
}

function baseFor(module: Module): string {
  const files = module.files;
  const support = files.filter((filePath) => isSupportFile(filePath));
  if (support.length * 2 > files.length) {
    const tests = support.filter((filePath) => isTestLike(filePath)).length;
    return tests * 2 > support.length ? "Tests" : "Examples & docs";
  }
  return module.name === "Other" ? "Code" : module.name;
}

export function splitModules(modules: Module[], edges: ImportEdge[]): { modules: Module[]; owner: Map<string, string> } {
  const total = modules.reduce((sum, module) => sum + module.files.length, 0);
  if (total < MIN_SPLIT_FILES) return { modules, owner: buildOwner(modules) };

  const cap = Math.ceil(SPLIT_SHARE * total);
  const adj = adjacency(edges);
  const out: Module[] = [];
  const usedIds = new Set(modules.map((module) => module.id));
  const usedNames = new Set(modules.map((module) => module.name));

  for (const module of modules) {
    if (module.files.length <= cap) {
      out.push(module);
      continue;
    }
    const base = baseFor(module);
    const bins = packGroups(groupFiles(module.files, cap), cap, adj);
    const names = assignNames(base, bins, usedNames);
    bins.forEach((bin, index) => {
      const name = names[index] ?? base;
      usedNames.add(name);
      const id = uniqueId(kebab(name), usedIds);
      usedIds.add(id);
      out.push({ id, name, description: binDescription(bin.groups), files: bin.groups.flatMap((group) => group.files) });
    });
  }

  return { modules: out, owner: buildOwner(out) };
}
