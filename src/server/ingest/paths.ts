export function normalizePath(input: string): string {
  const parts = input.replace(/\\/g, "/").split("/");
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      out.pop();
      continue;
    }
    out.push(part);
  }
  return out.join("/");
}

export function basename(filePath: string): string {
  const index = filePath.lastIndexOf("/");
  return index === -1 ? filePath : filePath.slice(index + 1);
}

export function dirname(filePath: string): string {
  const index = filePath.lastIndexOf("/");
  return index === -1 ? "" : filePath.slice(0, index);
}

export function extensionOf(filePath: string): string {
  const base = basename(filePath);
  const index = base.lastIndexOf(".");
  return index <= 0 ? "" : base.slice(index + 1).toLowerCase();
}

export function joinPath(...parts: string[]): string {
  return normalizePath(parts.filter(Boolean).join("/"));
}

export function depthOf(filePath: string): number {
  return filePath ? filePath.split("/").length - 1 : 0;
}
