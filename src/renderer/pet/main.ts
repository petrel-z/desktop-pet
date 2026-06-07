import { expandFrames, FRAME_HEIGHT, FRAME_WIDTH, STATES } from "../../shared/animation";
import { PetStateSchema, type PetState } from "../../shared/protocol";

declare global {
  interface Window {
    mypetPet?: {
      onStateChange(callback: (state: string) => void): () => void;
      getAssetPath(): Promise<string>;
    };
  }
}

export function getFrameSourceRect(row: number, column: number) {
  return {
    sx: column * FRAME_WIDTH,
    sy: row * FRAME_HEIGHT,
    sw: FRAME_WIDTH,
    sh: FRAME_HEIGHT
  };
}

type PetWindowStyle = {
  margin?: string;
  overflow?: string;
  background?: string;
  WebkitAppRegion?: string;
};

export function applyPetWindowStyles(rootStyle: PetWindowStyle, bodyStyle: PetWindowStyle): void {
  bodyStyle.margin = "0";
  bodyStyle.overflow = "hidden";
  rootStyle.background = "transparent";
  bodyStyle.background = "transparent";
  bodyStyle.WebkitAppRegion = "drag";
}

class PetAnimator {
  private state: PetState = "idle";
  private frameIndex = 0;
  private timer: number | undefined;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly image: HTMLImageElement
  ) {}

  start(): void {
    this.playState("idle");
  }

  playState(state: PetState): void {
    this.state = state;
    this.frameIndex = 0;
    this.drawAndSchedule();
  }

  private drawAndSchedule(): void {
    if (this.timer !== undefined) {
      window.clearTimeout(this.timer);
    }

    const config = STATES[this.state];
    const frames = expandFrames(config);
    const frame = frames[this.frameIndex] ?? frames[0];
    const ctx = this.canvas.getContext("2d");

    if (!ctx || !frame) {
      return;
    }

    const rect = getFrameSourceRect(config.row, frame.c);
    ctx.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    ctx.drawImage(this.image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);

    this.frameIndex = (this.frameIndex + 1) % frames.length;
    this.timer = window.setTimeout(() => this.drawAndSchedule(), frame.d);
  }
}

async function main(): Promise<void> {
  applyPetWindowStyles(document.documentElement.style, document.body.style);

  const canvas = document.querySelector<HTMLCanvasElement>("#pet");
  if (!canvas) {
    throw new Error("missing pet canvas");
  }

  const image = new Image();
  image.src = window.mypetPet ? await window.mypetPet.getAssetPath() : "/assets/pets/kun/spritesheet.webp";
  await image.decode();

  const animator = new PetAnimator(canvas, image);
  animator.start();

  window.mypetPet?.onStateChange((rawState) => {
    const parsed = PetStateSchema.safeParse(rawState);
    if (parsed.success) {
      animator.playState(parsed.data);
    }
  });
}

if (typeof document !== "undefined") {
  void main();
}
