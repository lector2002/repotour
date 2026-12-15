const SEGMENT = /^[A-Za-z0-9._-]+$/;

export function parseRepoInput(input: string): { owner: string; repo: string } | null {
  const cleaned = input.trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
  if (!cleaned) return null;

  let rest = cleaned;
  const scp = /^git@([^:/]+):(.+)$/i.exec(rest);
  const ssh = /^ssh:\/\/git@([^/]+)\/(.+)$/i.exec(rest);
  if (scp) rest = `${scp[1]}/${scp[2]}`;
  else if (ssh) rest = `${ssh[1]}/${ssh[2]}`;

  const withoutProtocol = rest.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  const segments = withoutProtocol.split("/").filter(Boolean);
  const host = segments[0]?.toLowerCase();
  if (!host) return null;

  if (host === "github.com") segments.shift();
  else if (host.includes(".")) return null;

  const [owner, rawRepo] = segments;
  if (!owner || !rawRepo) return null;

  const repo = rawRepo.replace(/\.git$/i, "");
  if (!SEGMENT.test(owner) || !SEGMENT.test(repo)) return null;
  if (owner === "." || owner === ".." || repo === "." || repo === "..") return null;

  return { owner, repo };
}
