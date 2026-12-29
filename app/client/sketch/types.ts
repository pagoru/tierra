import type { Entity } from "../api";

/** An entity that is not numbered yet. */
export type DistributiveEntity = Entity extends infer E ? (E extends Entity ? Omit<E, "id"> : never) : never;
