import type { NexusEvent } from "@/contracts";

export function dedupeEvents(events: NexusEvent[]): NexusEvent[] {
  const byId = new Map<string, NexusEvent>();
  for (const event of events) byId.set(event.id, event);
  return [...byId.values()];
}
