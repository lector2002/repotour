import type { PreparedCode, PreparedStep, PreparedTour } from "./prepare";
import {
  COLORS,
  CODE_VIEW,
  FRAME_WIDTH,
  MAP_VIEW,
  MONO,
  SANS,
  borderPoint,
  fillRoundRect,
  roundRectPath,
  strokeRoundRect,
  truncateToWidth,
  wrapText,
  type Camera,
} from "./canvasDraw";

export function drawWordmark(ctx: CanvasRenderingContext2D, repoLabel: string): void {
  ctx.save();
  fillRoundRect(ctx, 40, 34, 9, 9, 2.5, COLORS.accent);
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 15px ${SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("RepoTour", 56, 39);
  ctx.font = `11px ${MONO}`;
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = "right";
  ctx.fillText(repoLabel, FRAME_WIDTH - 40, 39);
  ctx.restore();
}

export function drawMap(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  camera: Camera,
  activeModuleId: string,
  activeEdge: { from: string; to: string } | null,
  timeMs: number,
): void {
  const cx = MAP_VIEW.x + MAP_VIEW.width / 2;
  const cy = MAP_VIEW.y + MAP_VIEW.height / 2;
  ctx.save();
  roundRectPath(ctx, MAP_VIEW.x, MAP_VIEW.y, MAP_VIEW.width, MAP_VIEW.height, 18);
  ctx.fillStyle = COLORS.bg;
  ctx.fill();
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x, -camera.y);

  const byId = new Map(prepared.modules.map((module) => [module.id, module]));
  const lineBetween = (fromId: string, toId: string) => {
    const from = byId.get(fromId);
    const to = byId.get(toId);
    if (!from || !to) return null;
    return {
      start: borderPoint(from.x, from.y, from.width, from.height, to.x + to.width / 2, to.y + to.height / 2),
      end: borderPoint(to.x, to.y, to.width, to.height, from.x + from.width / 2, from.y + from.height / 2),
    };
  };

  for (const edge of prepared.edges) {
    if (edge.kind !== "import") continue;
    const line = lineBetween(edge.from, edge.to);
    if (!line) continue;
    ctx.beginPath();
    ctx.moveTo(line.start.x, line.start.y);
    ctx.lineTo(line.end.x, line.end.y);
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (const edge of prepared.edges) {
    if (edge.kind !== "flow") continue;
    if (activeEdge && edge.from === activeEdge.from && edge.to === activeEdge.to) continue;
    const line = lineBetween(edge.from, edge.to);
    if (!line) continue;
    ctx.beginPath();
    ctx.moveTo(line.start.x, line.start.y);
    ctx.lineTo(line.end.x, line.end.y);
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = COLORS.accent;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  }

  if (activeEdge) {
    const line = lineBetween(activeEdge.from, activeEdge.to);
    if (line) {
      ctx.beginPath();
      ctx.moveTo(line.start.x, line.start.y);
      ctx.lineTo(line.end.x, line.end.y);
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -(timeMs / 34) % 17;
      ctx.strokeStyle = COLORS.accent;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
    }
  }

  for (const module of prepared.modules) {
    const active = module.id === activeModuleId;
    if (active) {
      const midX = module.x + module.width / 2;
      const midY = module.y + module.height / 2;
      const glow = ctx.createRadialGradient(midX, midY, 8, midX, midY, module.width * 0.95);
      glow.addColorStop(0, "rgba(94, 234, 212, 0.28)");
      glow.addColorStop(1, "rgba(94, 234, 212, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(module.x - module.width, module.y - module.height, module.width * 3, module.height * 3);
    }
    fillRoundRect(ctx, module.x, module.y, module.width, module.height, 12, active ? COLORS.raised : COLORS.surface);
    strokeRoundRect(
      ctx,
      module.x,
      module.y,
      module.width,
      module.height,
      12,
      active ? COLORS.accent : COLORS.border,
      active ? 1.5 : 1,
    );
    ctx.globalAlpha = active ? 1 : 0.62;
    ctx.fillStyle = COLORS.text;
    ctx.font = `500 14px ${SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(truncateToWidth(ctx, module.name, module.width - 28), module.x + 14, module.y + 28);
    ctx.fillStyle = COLORS.muted;
    ctx.font = `10px ${MONO}`;
    ctx.fillText(`${module.fileCount} ${module.fileCount === 1 ? "file" : "files"}`, module.x + 14, module.y + 46);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

export function drawCodeCard(ctx: CanvasRenderingContext2D, code: PreparedCode | null): void {
  const { x, y, width, height } = CODE_VIEW;
  fillRoundRect(ctx, x, y, width, height, 18, COLORS.surface);
  strokeRoundRect(ctx, x, y, width, height, 18, COLORS.border);

  if (!code) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = `13px ${SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("No source available for this file.", x + 20, y + height / 2);
    return;
  }

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.text;
  ctx.font = `12px ${MONO}`;
  ctx.fillText(truncateToWidth(ctx, code.path, width - 130), x + 18, y + 28);

  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = "right";
  ctx.fillText(`line ${code.highlight[0]}-${code.highlight[1]}`, x + width - 18, y + 28);

  ctx.strokeStyle = COLORS.border;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(x, y + 48);
  ctx.lineTo(x + width, y + 48);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const rowHeight = 22;
  const top = y + 58;
  const gutter = 40;
  for (let index = 0; index < code.lines.length; index += 1) {
    const line = code.lines[index];
    if (!line) continue;
    const rowY = top + index * rowHeight;
    const highlighted = line.number >= code.highlight[0] && line.number <= code.highlight[1];
    if (highlighted) {
      ctx.fillStyle = "rgba(94, 234, 212, 0.12)";
      ctx.fillRect(x + 1, rowY, width - 2, rowHeight);
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(x + 1, rowY, 3, rowHeight);
    }
    ctx.font = `11px ${MONO}`;
    ctx.textAlign = "right";
    ctx.fillStyle = highlighted ? COLORS.accent : "rgba(162, 173, 186, 0.75)";
    ctx.fillText(String(line.number), x + gutter - 10, rowY + rowHeight / 2);
    ctx.textAlign = "left";
    let cursor = x + gutter + 8;
    for (const token of line.tokens) {
      const style = token.fontStyle ?? 0;
      const italic = style & 1 ? "italic " : "";
      const bold = style & 2 ? "600 " : "";
      ctx.font = `${italic}${bold}11px ${MONO}`;
      ctx.fillStyle = token.color ?? COLORS.text;
      ctx.fillText(token.content, cursor, rowY + rowHeight / 2);
      cursor += ctx.measureText(token.content).width;
      if (cursor > x + width - 8) break;
    }
  }
  ctx.restore();
}

export function drawCaption(ctx: CanvasRenderingContext2D, step: PreparedStep, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 19px ${SANS}`;
  ctx.fillText(truncateToWidth(ctx, step.title, FRAME_WIDTH - 120), 40, 606);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `14px ${SANS}`;
  const lines = wrapText(ctx, step.narration, FRAME_WIDTH - 120, 3);
  lines.forEach((line, index) => ctx.fillText(line, 40, 630 + index * 20));
  ctx.fillStyle = COLORS.accent;
  ctx.font = `10px ${MONO}`;
  ctx.textAlign = "right";
  ctx.fillText(step.moduleName.toUpperCase(), FRAME_WIDTH - 40, 606);
  ctx.restore();
}
