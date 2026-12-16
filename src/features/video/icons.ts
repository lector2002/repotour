import { COLORS } from "./canvasDraw";
import type { ActorIcon, VideoIcon } from "@/contracts";

export const ICON_STROKE = 6;
export const ICON_SIZE = 120;

type IconPath = (ctx: CanvasRenderingContext2D) => void;

const ACTOR_ICONS: Record<ActorIcon, IconPath> = {
  person: (ctx) => {
    ctx.moveTo(16, 0);
    ctx.arc(0, -14, 13, 0, Math.PI * 2);
    ctx.moveTo(-24, 30);
    ctx.bezierCurveTo(-24, 8, -13, 2, 0, 2);
    ctx.bezierCurveTo(13, 2, 24, 8, 24, 30);
  },
  phone: (ctx) => {
    ctx.moveTo(-16, -30);
    ctx.lineTo(16, -30);
    ctx.arcTo(18, -30, 18, -28, 4);
    ctx.lineTo(18, 28);
    ctx.arcTo(18, 30, 16, 30, 4);
    ctx.lineTo(-16, 30);
    ctx.arcTo(-18, 30, -18, 28, 4);
    ctx.lineTo(-18, -28);
    ctx.arcTo(-18, -30, -16, -30, 4);
    ctx.moveTo(-4, 22);
    ctx.lineTo(4, 22);
  },
  laptop: (ctx) => {
    ctx.moveTo(-20, -18);
    ctx.lineTo(20, -18);
    ctx.lineTo(20, 12);
    ctx.lineTo(-20, 12);
    ctx.closePath();
    ctx.moveTo(-28, 20);
    ctx.lineTo(28, 20);
    ctx.lineTo(24, 12);
    ctx.moveTo(-24, 12);
    ctx.lineTo(-28, 20);
  },
  terminal: (ctx) => {
    ctx.moveTo(-24, -20);
    ctx.lineTo(24, -20);
    ctx.lineTo(24, 20);
    ctx.lineTo(-24, 20);
    ctx.closePath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-7, 2);
    ctx.lineTo(-14, 8);
    ctx.moveTo(0, 8);
    ctx.lineTo(10, 8);
  },
};

const ICONS: Record<VideoIcon, IconPath> = {
  door: (ctx) => {
    ctx.moveTo(-14, 26);
    ctx.lineTo(-14, -26);
    ctx.arcTo(-14, -26, -2, -26, 12);
    ctx.lineTo(14, -26);
    ctx.moveTo(14, -26);
    ctx.lineTo(14, 26);
    ctx.moveTo(-20, 26);
    ctx.lineTo(20, 26);
    ctx.moveTo(6, 2);
    ctx.arc(6, 2, 2.5, 0, Math.PI * 2);
  },
  gear: (ctx) => {
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2;
      ctx.moveTo(Math.cos(angle) * 18, Math.sin(angle) * 18);
      ctx.lineTo(Math.cos(angle) * 26, Math.sin(angle) * 26);
    }
    ctx.moveTo(16, 0);
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.moveTo(6, 0);
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
  },
  route: (ctx) => {
    ctx.moveTo(-22, -22);
    ctx.lineTo(-22, -8);
    ctx.bezierCurveTo(-22, 8, 22, -8, 22, 8);
    ctx.lineTo(22, 22);
    ctx.moveTo(-27, -22);
    ctx.lineTo(-17, -22);
    ctx.moveTo(17, 22);
    ctx.lineTo(27, 22);
  },
  inbox: (ctx) => {
    ctx.moveTo(-24, -12);
    ctx.lineTo(-24, 22);
    ctx.lineTo(24, 22);
    ctx.lineTo(24, -12);
    ctx.moveTo(24, -12);
    ctx.lineTo(14, -22);
    ctx.lineTo(-14, -22);
    ctx.lineTo(-24, -12);
    ctx.moveTo(-24, 8);
    ctx.lineTo(-8, 8);
    ctx.lineTo(-4, 14);
    ctx.lineTo(4, 14);
    ctx.lineTo(8, 8);
    ctx.lineTo(24, 8);
  },
  outbox: (ctx) => {
    ctx.moveTo(-24, -12);
    ctx.lineTo(-24, 22);
    ctx.lineTo(24, 22);
    ctx.lineTo(24, -12);
    ctx.moveTo(24, -12);
    ctx.lineTo(14, -22);
    ctx.lineTo(-14, -22);
    ctx.lineTo(-24, -12);
    ctx.moveTo(0, 14);
    ctx.lineTo(0, -12);
    ctx.moveTo(-8, -4);
    ctx.lineTo(0, -12);
    ctx.lineTo(8, -4);
  },
  eye: (ctx) => {
    ctx.moveTo(-26, 0);
    ctx.bezierCurveTo(-26, 0, -14, -18, 0, -18);
    ctx.bezierCurveTo(14, -18, 26, 0, 26, 0);
    ctx.bezierCurveTo(26, 0, 14, 18, 0, 18);
    ctx.bezierCurveTo(-14, 18, -26, 0, -26, 0);
    ctx.moveTo(8, 0);
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
  },
  wrench: (ctx) => {
    ctx.moveTo(18, -18);
    ctx.arc(9, -9, 13, Math.PI * 0.75, Math.PI * 1.5);
    ctx.lineTo(-16, 16);
    ctx.arc(-22, 22, 8, -Math.PI * 0.75, -Math.PI * 0.25, true);
    ctx.lineTo(3, 7);
    ctx.lineTo(3, 7);
  },
  box: (ctx) => {
    ctx.moveTo(-24, -12);
    ctx.lineTo(0, -26);
    ctx.lineTo(24, -12);
    ctx.lineTo(24, 14);
    ctx.lineTo(0, 28);
    ctx.lineTo(-24, 14);
    ctx.closePath();
    ctx.moveTo(-24, -12);
    ctx.lineTo(0, 2);
    ctx.lineTo(24, -12);
    ctx.moveTo(0, 2);
    ctx.lineTo(0, 28);
  },
  database: (ctx) => {
    ctx.moveTo(-22, -18);
    ctx.ellipse(0, -18, 22, 9, 0, Math.PI, 0, true);
    ctx.moveTo(22, -18);
    ctx.lineTo(22, 18);
    ctx.moveTo(-22, -18);
    ctx.lineTo(-22, 18);
    ctx.ellipse(0, 18, 22, 9, 0, 0, Math.PI);
    ctx.moveTo(-22, 0);
    ctx.ellipse(0, 0, 22, 9, 0, Math.PI, 0, true);
  },
  shield: (ctx) => {
    ctx.moveTo(0, -26);
    ctx.lineTo(22, -16);
    ctx.lineTo(22, 4);
    ctx.bezierCurveTo(22, 18, 12, 26, 0, 30);
    ctx.bezierCurveTo(-12, 26, -22, 18, -22, 4);
    ctx.lineTo(-22, -16);
    ctx.closePath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-2, 6);
    ctx.lineTo(8, -8);
  },
  terminal: (ctx) => {
    ctx.moveTo(-24, -20);
    ctx.lineTo(24, -20);
    ctx.lineTo(24, 20);
    ctx.lineTo(-24, 20);
    ctx.closePath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-7, 2);
    ctx.lineTo(-14, 8);
    ctx.moveTo(0, 8);
    ctx.lineTo(10, 8);
  },
  search: (ctx) => {
    ctx.moveTo(4, -12);
    ctx.arc(-4, -4, 14, 0, Math.PI * 2);
    ctx.moveTo(6, 6);
    ctx.lineTo(22, 22);
  },
  plug: (ctx) => {
    ctx.moveTo(-12, -30);
    ctx.lineTo(-12, -12);
    ctx.moveTo(12, -30);
    ctx.lineTo(12, -12);
    ctx.moveTo(-22, -12);
    ctx.lineTo(22, -12);
    ctx.lineTo(22, 4);
    ctx.bezierCurveTo(22, 16, 12, 22, 0, 22);
    ctx.bezierCurveTo(-12, 22, -22, 16, -22, 4);
    ctx.lineTo(-22, -12);
    ctx.closePath();
    ctx.moveTo(0, 22);
    ctx.lineTo(0, 32);
  },
  doc: (ctx) => {
    ctx.moveTo(-16, -26);
    ctx.lineTo(8, -26);
    ctx.lineTo(16, -18);
    ctx.lineTo(16, 26);
    ctx.lineTo(-16, 26);
    ctx.closePath();
    ctx.moveTo(8, -26);
    ctx.lineTo(8, -18);
    ctx.lineTo(16, -18);
    ctx.moveTo(-8, -6);
    ctx.lineTo(8, -6);
    ctx.moveTo(-8, 4);
    ctx.lineTo(8, 4);
    ctx.moveTo(-8, 14);
    ctx.lineTo(8, 14);
  },
  globe: (ctx) => {
    ctx.moveTo(26, 0);
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.moveTo(-26, 0);
    ctx.lineTo(26, 0);
    ctx.moveTo(0, -26);
    ctx.bezierCurveTo(14, -14, 14, 14, 0, 26);
    ctx.bezierCurveTo(-14, 14, -14, -14, 0, -26);
  },
  layers: (ctx) => {
    ctx.moveTo(0, -26);
    ctx.lineTo(26, -12);
    ctx.lineTo(0, 2);
    ctx.lineTo(-26, -12);
    ctx.closePath();
    ctx.moveTo(-20, -2);
    ctx.lineTo(-26, 2);
    ctx.lineTo(0, 16);
    ctx.lineTo(26, 2);
    ctx.lineTo(20, -2);
    ctx.moveTo(-20, 10);
    ctx.lineTo(-26, 14);
    ctx.lineTo(0, 28);
    ctx.lineTo(26, 14);
    ctx.lineTo(20, 10);
  },
};

export function drawIcon(
  ctx: CanvasRenderingContext2D,
  icon: VideoIcon,
  x: number,
  y: number,
  alpha: number,
  color: string = COLORS.accent,
  size = ICON_SIZE,
  stroke = ICON_STROKE,
): void {
  ctx.save();
  ctx.globalAlpha = Math.min(Math.max(alpha, 0), 1);
  ctx.translate(x, y);
  ctx.scale(size / 72, size / 72);
  ctx.beginPath();
  ICONS[icon](ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = (stroke * 72) / size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

export function drawActorIcon(
  ctx: CanvasRenderingContext2D,
  icon: ActorIcon,
  x: number,
  y: number,
  alpha: number,
  color = COLORS.accent,
  size = ICON_SIZE,
  stroke = ICON_STROKE,
): void {
  ctx.save();
  ctx.globalAlpha = Math.min(Math.max(alpha, 0), 1);
  ctx.translate(x, y);
  ctx.scale(size / 72, size / 72);
  ctx.beginPath();
  ACTOR_ICONS[icon](ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = (stroke * 72) / size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}
