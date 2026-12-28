// Written by Tierra. Your changes here are lost.
declare module "tierra" {
  /** A number, or a formula such as "rod + 0.2" that the part keeps. */
  export type Size = number | string;
  export type Edges = "vertical" | "top" | "bottom" | "all";
  export type Material = "PLA" | "PETG" | "TPU" | "ABS" | "ASA" | "Aluminum" | "Steel";
  export type Shape =
    | { kind: "rect"; x: Size; y: Size; w: Size; h: Size; r?: Size; inside?: boolean }
    | { kind: "circle"; x: Size; y: Size; d: Size; inside?: boolean };
  type Look = { material?: Material; color?: string; at?: [Size, Size, Size] };
  type Place = { x?: Size; y?: Size; z?: Size };

  export interface Copy {
    readonly id: string;
    /** mm */
    readonly at: Point;
    move(x: Size, y?: Size, z?: Size): Copy;
    remove(): void;
  }

  export interface Part {
    readonly id: string;
    readonly name: string;
    readonly material: Material;
    readonly color: string;
    /** mm */
    readonly size: [number, number, number];
    /** mm³ */
    readonly volume: number;
    /** Where its origin is, in mm. */
    readonly at: Point;
    /** More of this part in the assembly. */
    readonly copies: Copy[];
    copy(x?: Size, y?: Size, z?: Size): Copy;
    /** Where it stands, in mm. */
    readonly box: { min: Point; max: Point; center: Point; top: Point };
    hole(def: { x?: Size; y?: Size; diameter: Size }): Part;
    fillet(def: { edges?: Edges; radius: Size }): Part;
    chamfer(def: { edges?: Edges; size: Size }): Part;
    shell(def: { open?: "top" | "bottom"; thickness: Size }): Part;
    extrude(def: { shapes: Shape[]; from?: Size; depth: Size }): Part;
    cut(def: { shapes: Shape[]; from?: Size; depth: Size }): Part;
    move(x: Size, y?: Size, z?: Size): Part;
    set(def: { name?: string; material?: Material; color?: string }): Part;
    remove(): void;
  }

  export type Point = [number, number, number];

  export interface Studio {
    /** `size` is width (X), depth (Y) and height (Z). x and y are the center, z the bottom. */
    box(name: string, def: Look & Place & { size: [Size, Size, Size]; radius?: Size }): Part;
    cylinder(name: string, def: Look & Place & { diameter: Size; height: Size }): Part;
    extrude(name: string, def: Look & { shapes: Shape[]; from?: Size; depth: Size }): Part;
  }

  export interface Context {
    studio: Studio;
    parts: Part[];
    /** The part that was right-clicked. */
    part?: Part;
    selection: { parts(): Part[] };
    variables: { get(name: string): number; set(name: string, value: Size): void };
    /** The number behind a formula. */
    value(formula: Size): number;
    ui: { message(text: string): void };
  }

  interface Param<T> {
    readonly value?: T;
  }
  export function length(start: Size): Param<string>;
  export function count(start: number): Param<number>;
  export function text(start: string): Param<string>;
  export function choice<const T extends string>(options: readonly T[]): Param<T>;

  type Values<P> = { [K in keyof P]: P[K] extends Param<infer T> ? T : never };
  export interface Action {
    readonly kind: "action";
  }
  export interface Menu {
    readonly kind: "menu";
  }
  export const separator: { readonly kind: "separator" };

  export function action<P extends Record<string, Param<unknown>>>(def: {
    name: string;
    /** Where an action on its own shows: the top bar, or on right-click of a part. */
    where?: "bar" | "part";
    params?: P;
    enabled?: (context: Context) => boolean;
    run(context: Context, params: Values<P>): void;
  }): Action;
  export function menu(def: { name: string; where?: "bar" | "part"; items: (Action | Menu | typeof separator)[] }): Menu;

  export type Tab = "design" | "assembly" | "print";
  export interface Item {
    readonly kind: "panel" | "label" | "dimension" | "pin";
  }
  export interface Control {
    readonly kind: "slider" | "toggle";
  }
  export function view<S extends object>(def: {
    name: string;
    /** Design and Assembly by default. */
    tabs?: Tab[];
    /** Kept while the app is open. Change it in onChange. */
    state?: S;
    show(context: Context & { state: S }): Item[];
  }): { readonly kind: "view" };
  export function panel(def: { title?: string; corner?: "top-left" | "top-right" | "bottom-left" | "bottom-right"; items: (Action | Control | string)[] }): Item;
  export function label(def: { at: Point | Part; text: string }): Item;
  export function dimension(def: { from: Point | Part; to: Point | Part; text?: string }): Item;
  export function pin(def: { at: Point | Part; action: Action }): Item;
  export function slider(def: { label: string; min: number; max: number; value: number; onChange(value: number, project: Context): void }): Control;
  export function toggle(def: { label: string; value: boolean; onChange(on: boolean, project: Context): void }): Control;

  type Sketch = { shapes: Shape[]; from?: Size; depth: Size };
  export interface Steps {
    hole(def: { x?: Size; y?: Size; diameter: Size }): Steps;
    fillet(def: { edges?: Edges; radius: Size }): Steps;
    chamfer(def: { edges?: Edges; size: Size }): Steps;
    shell(def: { open?: "top" | "bottom"; thickness: Size }): Steps;
    extrude(def: Sketch): Steps;
    cut(def: Sketch): Steps;
  }
  /** A step of a part, added from its features. It runs again when the script or a variable changes. */
  export function feature<P extends Record<string, Param<unknown>>>(def: {
    name: string;
    params?: P;
    build(
      context: { part: Steps; value(formula: Size): number; variables: { get(name: string): number } },
      params: { [K in keyof P]: P[K] extends Param<infer T> ? T : never },
    ): void;
  }): { readonly kind: "feature" };

  /** A movement to play in the assembly. Nothing is saved. */
  export function motion(def: {
    name: string;
    /** 2 by default, 30 at most. */
    seconds?: number;
    /** Where things are at second `t`. */
    frame(t: number, context: Context): [Part | Copy, Point | number[]][];
  }): { readonly kind: "motion" };
}
