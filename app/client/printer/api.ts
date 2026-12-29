/** What app/cad/src/printer.rs sends and takes. */
import { invoke } from "@tauri-apps/api/core";

export type State = "ready" | "heating" | "printing" | "paused" | "finished" | "attention";
export type Status = {
  state: State;
  message: string;
  nozzle: [number, number];
  bed: [number, number];
  file: string;
  progress: number;
  printed: number;
  left: number | null;
  position: [number, number, number];
  filePosition: number;
  speed: number;
  flow: number;
};
export type Control = "pause" | "resume" | "cancel" | "clear";
export type Toolpath = { moves: number[]; at: number[]; layers: number[] };

export const printerApi = {
  status: (address: string) => invoke<Status>("printer_status", { address }),
  control: (address: string, control: Control) => invoke<null>("printer_control", { address, control }),
  toolpath: (address: string, file: string) => invoke<Toolpath>("printer_toolpath", { address, file }),
  camera: (address: string) => invoke<string | null>("printer_camera", { address }),
};
