/** Tierra's stand-in: scripts have no package registries for the completion dialog to search. */
export const REGISTRIES: { id: string; heading: string; rank: number }[] = [];
export const STATUS_EVENT = "brisa:registry-status";
export type Status = { query: string; progress: Record<string, { state: string; count: number; error?: string }> };
