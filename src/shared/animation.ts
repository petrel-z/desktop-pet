import type { PetState } from "./protocol";

export const ATLAS_WIDTH = 1536;
export const ATLAS_HEIGHT = 1872;
export const COLUMNS = 8;
export const ROWS = 9;
export const FRAME_WIDTH = 192;
export const FRAME_HEIGHT = 208;

export type Frame = {
  c: number;
  d: number;
};

type ExplicitStateConfig = {
  row: number;
  frames: Frame[];
  slow?: number;
};

type ShorthandStateConfig = {
  row: number;
  count: number;
  dur: number;
  last?: number;
  slow?: number;
};

export type StateConfig = ExplicitStateConfig | ShorthandStateConfig;

export const STATES: Record<PetState, StateConfig> = {
  idle: {
    row: 0,
    frames: [
      { c: 0, d: 280 },
      { c: 1, d: 110 },
      { c: 2, d: 110 },
      { c: 3, d: 140 },
      { c: 4, d: 140 },
      { c: 5, d: 320 }
    ],
    slow: 6
  },
  "running-right": { row: 1, count: 8, dur: 120, last: 220 },
  "running-left": { row: 2, count: 8, dur: 120, last: 220 },
  waving: { row: 3, count: 4, dur: 140, last: 280 },
  jumping: { row: 4, count: 5, dur: 140, last: 280 },
  failed: { row: 5, count: 8, dur: 140, last: 240 },
  waiting: { row: 6, count: 6, dur: 150, last: 260 },
  running: { row: 7, count: 6, dur: 120, last: 220 },
  review: { row: 8, count: 6, dur: 150, last: 280 }
};

export function expandFrames(config: StateConfig): Frame[] {
  const slow = config.slow ?? 1;
  const frames =
    "frames" in config
      ? config.frames
      : Array.from({ length: config.count }, (_, index) => ({
          c: index,
          d: index === config.count - 1 ? config.last ?? config.dur : config.dur
        }));

  return frames.map((frame) => ({
    c: frame.c,
    d: frame.d * slow
  }));
}
