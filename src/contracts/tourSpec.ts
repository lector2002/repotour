import { z } from "zod";
import { fileSummarySchema } from "./fileSummary";
import { flowSchema } from "./flow";
import { moduleEdgeSchema, moduleSchema } from "./graph";
import { repoMetaSchema } from "./repo";
import { tourStepSchema } from "./tourStep";

export const tourSpecSchema = z.object({
  version: z.literal(1),
  meta: repoMetaSchema,
  overview: z.string(),
  modules: z.array(moduleSchema),
  moduleEdges: z.array(moduleEdgeSchema),
  flows: z.array(flowSchema),
  steps: z.array(tourStepSchema),
  files: z.array(fileSummarySchema),
});

export type TourSpec = z.infer<typeof tourSpecSchema>;
