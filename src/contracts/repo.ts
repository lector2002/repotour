import { z } from "zod";

export const repoMetaSchema = z.object({
  source: z.enum(["github", "local"]),
  owner: z.string(),
  repo: z.string(),
  sha: z.string(),
  branch: z.string(),
  fileCount: z.number().int().nonnegative(),
  totalFiles: z.number().int().nonnegative(),
  fetchedAt: z.number(),
});

export type RepoMeta = z.infer<typeof repoMetaSchema>;
