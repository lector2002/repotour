import type { VideoIcon } from "@/contracts";
import { COLORS, fillRoundRect, strokeRoundRect, truncateToWidth } from "@/features/video/canvasDraw";
import { drawIcon } from "@/features/video/icons";
import type { LoadedFonts } from "@/features/video/fonts";
import { FRAME_WIDTH } from "@/features/video/layout";
import type { PreparedTour } from "./prepare";
import { easeOut } from "./camera";
import type { Rect } from "./labels";

export const BAND_TOP = 900;
const PANEL_LEFT = Math.round(FRAME_WIDTH * 0.44);
const PANEL_RIGHT = FRAME_WIDTH - 48;
const PANEL_WIDTH = PANEL_RIGHT - PANEL_LEFT;
const CODE_FONT_MAX = 56;
const CODE_FONT_MIN = 40;
const MAX_CODE_LINES = 3;
const PAD = 32;
const GUTTER = 88;
const SWEEP_MS = 800;
const APPEAR_MS = 600;
const ZOOM_MS = 600;
const PANEL_DELAY_MS = 600;
const CALLOUT_HEIGHT = 72;
const CALLOUT_PAD_X = 30;
const HEADER_H = 48;
const CHIP_H = 56;
const CHIP_GAP = 16;
const TITLE_H = 64;
const GAP_TITLE_CODE = 24;
const GAP_CODE_CALLOUT = 20;
const TITLE_FONT = 54;
const HEADER_FONT = 40;
const CHIP_FONT = 32;

type CodeLineShape = { tokens: { content: string }[]; number: number; focus: boolean };

function lineText(line: CodeLineShape): string {
  return line.tokens.map((token) => token.content).join("");
}

export function dedentLines<T extends CodeLineShape>(lines: T[]): T[] {
  const indents = lines
    .map(lineText)
    .filter((text) => text.trim().length > 0)
    .map((text) => text.length - text.trimStart().length);
  const remove = indents.length > 0 ? Math.min(...indents) : 0;
  if (remove === 0) return lines;
  return lines.map((line) => {
    let left = remove;
    const tokens = line.tokens
      .map((token) => {
        if (left <= 0) return token;
        const lead = token.content.length - token.content.trimStart().length;
        const cut = Math.min(lead, left);
        left -= cut;
        return { ...token, content: token.content.slice(cut) };
      })
      .filter((token) => token.content.length > 0);
    return { ...line, tokens };
  });
}

export function cutTokens<T extends { content: string }>(
  tokens: T[],
  measure: (text: string) => number,
  maxWidth: number,
): T[] {
  const out: T[] = [];
  let text = "";
  for (const token of tokens) {
    let content = token.content;
    while (content.length > 0 && measure(`${text}${content}…`) > maxWidth) content = content.slice(0, -1);
    if (content.length < token.content.length) {
      out.push({ ...token, content: `${content}…` });
      return out;
    }
    out.push(token);
    text += content;
  }
  return out;
}

export function selectFocusLines(
  lines: CodeLineShape[],
  measure: (text: string, size: number) => number,
  maxWidth: number,
): { lines: CodeLineShape[]; fontSize: number } {
  const dedented = dedentLines(lines);
  const focus = dedented.find((line) => line.focus) ?? dedented[0];
  if (!focus) return { lines: [], fontSize: CODE_FONT_MAX };
  const focusText = focus.tokens.map((token) => token.content).join("");
  let size = CODE_FONT_MAX;
  while (size > CODE_FONT_MIN && measure(focusText, size) > maxWidth) size -= 2;
  const fit = (line: CodeLineShape): CodeLineShape =>
    measure(lineText(line), size) <= maxWidth
      ? line
      : { ...line, tokens: cutTokens(line.tokens, (text) => measure(text, size), maxWidth) };
  const focusIndex = dedented.indexOf(focus);
  const candidates = [focus];
  for (const offset of [-1, 1, -2, 2]) {
    if (candidates.length >= MAX_CODE_LINES) break;
    const neighbour = dedented[focusIndex + offset];
    if (neighbour) candidates.push(neighbour);
  }
  candidates.sort((a, b) => dedented.indexOf(a) - dedented.indexOf(b));
  return { lines: candidates.map(fit), fontSize: size };
}

export function drawConnector(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  alpha: number,
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = COLORS.accent;
  ctx.fillStyle = COLORS.accent;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  const midX = fromX - 70;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(midX, fromY);
  ctx.lineTo(midX, toY);
  ctx.lineTo(toX, toY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(toX, toY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawStepCodePanel(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  stepIndex: number,
  localMs: number,
  durationMs: number,
  objectPoint: { x: number; y: number },
): Rect | null {
  const step = prepared.steps[stepIndex];
  if (!step) return null;
  const part = prepared.parts.find((entry) => entry.moduleId === step.moduleId);
  const zoomT = Math.min(Math.max((localMs - PANEL_DELAY_MS) / ZOOM_MS, 0), 1);
  const eased = easeOut(zoomT);
  const pullT = Math.min(Math.max((localMs - (durationMs - 700)) / 700, 0), 1);
  const alpha = eased * (1 - easeOut(pullT));
  if (alpha <= 0) return null;

  const allLines = step.code?.lines ?? [];
  const selected = selectFocusLines(
    allLines as unknown as CodeLineShape[],
    (text, size) => {
      ctx.font = `400 ${size}px ${fonts.mono}`;
      return ctx.measureText(text).width;
    },
    PANEL_WIDTH - GUTTER - 52,
  );
  const lines = selected.lines as typeof allLines;
  const fontSize = selected.fontSize;

  const rowHeight = Math.round(fontSize * 1.15);
  const codeHeight = lines.length * rowHeight;
  const calloutHeight = step.callout ? CALLOUT_HEIGHT : 0;
  const contentHeight =
    PAD +
    HEADER_H +
    CHIP_GAP +
    CHIP_H +
    CHIP_GAP +
    TITLE_H +
    (codeHeight > 0 ? GAP_TITLE_CODE + codeHeight : 0) +
    (calloutHeight > 0 ? GAP_CODE_CALLOUT + calloutHeight : 0) +
    PAD;
  const panelY = Math.max(Math.round((BAND_TOP - contentHeight) / 2), 24);
  const panelRect: Rect = { x: PANEL_LEFT, y: panelY, width: PANEL_WIDTH, height: contentHeight };

  ctx.save();
  ctx.globalAlpha = alpha;
  fillRoundRect(ctx, PANEL_LEFT, panelY, PANEL_WIDTH, contentHeight, 16, "#0f151d");
  strokeRoundRect(ctx, PANEL_LEFT, panelY, PANEL_WIDTH, contentHeight, 16, "#2e3744");
  ctx.restore();

  const headerY = panelY + PAD + HEADER_H / 2;
  const chipY = panelY + PAD + HEADER_H + CHIP_GAP;
  const titleY = chipY + CHIP_H + CHIP_GAP + TITLE_H / 2;
  const codeTop = chipY + CHIP_H + CHIP_GAP + TITLE_H + GAP_TITLE_CODE;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textBaseline = "middle";
  if (part) {
    drawIcon(ctx, part.icon as VideoIcon, PANEL_LEFT + PAD + 24, headerY, 1, COLORS.accent, 48, 5);
    ctx.font = `600 ${HEADER_FONT}px ${fonts.sans}`;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "left";
    ctx.fillText(truncateToWidth(ctx, part.label, 430), PANEL_LEFT + PAD + 72, headerY + 2);
  }
  ctx.font = `400 26px ${fonts.mono}`;
  ctx.fillStyle = COLORS.secondary;
  ctx.textAlign = "right";
  ctx.fillText(truncateToWidth(ctx, step.file, 420), PANEL_RIGHT - PAD, headerY + 2);

  ctx.font = `600 ${CHIP_FONT}px ${fonts.sans}`;
  const chipText = "Inside the code";
  const chipWidth = ctx.measureText(chipText).width + 40;
  fillRoundRect(ctx, PANEL_LEFT + PAD, chipY, chipWidth, CHIP_H, 28, "rgba(94, 234, 212, 0.16)");
  strokeRoundRect(ctx, PANEL_LEFT + PAD, chipY, chipWidth, CHIP_H, 28, COLORS.accent, 2);
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = "left";
  ctx.fillText(chipText, PANEL_LEFT + PAD + 20, chipY + CHIP_H / 2 + 2);

  ctx.font = `600 ${TITLE_FONT}px ${fonts.sans}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(truncateToWidth(ctx, step.title, PANEL_WIDTH - PAD * 2), PANEL_LEFT + PAD, titleY + 2);
  ctx.restore();

  const panelT = Math.min(Math.max((localMs - PANEL_DELAY_MS - ZOOM_MS) / APPEAR_MS, 0), 1) * alpha;
  if (panelT > 0) {
    drawConnector(ctx, PANEL_LEFT, titleY, objectPoint.x, objectPoint.y, panelT);
  }

  let focusEndX = PANEL_LEFT + PANEL_WIDTH - PAD;
  let focusRowY = codeTop;
  let focusRowHeight = rowHeight;

  if (lines.length > 0) {
    ctx.save();
    ctx.globalAlpha = panelT;
    const sweepT = Math.min(Math.max((localMs - PANEL_DELAY_MS - ZOOM_MS - APPEAR_MS) / SWEEP_MS, 0), 1);
    const textLeft = PANEL_LEFT + GUTTER + 12;
    const limit = PANEL_LEFT + PANEL_WIDTH - PAD;

    lines.forEach((line, index) => {
      const rowY = codeTop + index * rowHeight;
      const dim = line.focus ? 1 : 0.45;
      if (line.focus) {
        focusRowY = rowY;
        focusEndX = limit;
      }
      if (line.focus && sweepT > 0) {
        ctx.save();
        ctx.globalAlpha = panelT * 0.14;
        ctx.fillStyle = COLORS.accent;
        ctx.fillRect(PANEL_LEFT + 1, rowY, (PANEL_WIDTH - 2) * sweepT, rowHeight - 2);
        ctx.restore();
      }

      ctx.font = `400 ${Math.round(fontSize * 0.75)}px ${fonts.mono}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = line.focus && sweepT >= 1 ? COLORS.accent : COLORS.tertiary;
      ctx.globalAlpha = panelT * dim;
      ctx.fillText(String(line.number), PANEL_LEFT + GUTTER - 18, rowY + rowHeight / 2);

      if (line.focus && sweepT >= 1) {
        ctx.globalAlpha = panelT;
        ctx.fillStyle = COLORS.accent;
        ctx.fillRect(PANEL_LEFT + 4, rowY, 6, rowHeight - 2);
      }

      ctx.globalAlpha = panelT * dim;
      ctx.textAlign = "left";
      let cursor = textLeft;
      for (const token of line.tokens) {
        if (cursor >= limit) break;
        const style = token.fontStyle ?? 0;
        const italic = style & 1 ? "italic " : "";
        const bold = style & 2 ? "600 " : "";
        ctx.font = `${italic}${bold}${fontSize}px ${fonts.mono}`;
        ctx.fillStyle = token.color ?? COLORS.text;
        const piece = cursor + ctx.measureText(token.content).width > limit
          ? truncateToWidth(ctx, token.content, limit - cursor)
          : token.content;
        ctx.fillText(piece, cursor, rowY + rowHeight / 2);
        cursor += ctx.measureText(piece).width;
      }
      if (line.focus) {
        focusEndX = Math.min(Math.max(cursor, textLeft + 24), limit);
      }
    });
    ctx.restore();
  }

  if (step.callout) {
    const calloutT = Math.min(Math.max((localMs - PANEL_DELAY_MS - ZOOM_MS - APPEAR_MS - SWEEP_MS) / 500, 0), 1) * alpha;
    if (calloutT > 0) {
      const pillY = panelY + contentHeight - PAD - CALLOUT_HEIGHT;
      ctx.save();
      ctx.font = `600 40px ${fonts.sans}`;
      const text = truncateToWidth(ctx, step.callout, PANEL_WIDTH - PAD * 2 - CALLOUT_PAD_X * 2);
      const width = ctx.measureText(text).width + CALLOUT_PAD_X * 2;
      const pillX = PANEL_RIGHT - PAD - width;
      ctx.globalAlpha = Math.min(calloutT * 1.4, 1);
      ctx.strokeStyle = COLORS.accent;
      ctx.fillStyle = COLORS.accent;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      const lineStartY = focusRowY + focusRowHeight;
      const targetX = Math.min(Math.max(focusEndX, pillX), pillX + width);
      const lineT = Math.min(Math.max(calloutT * 1.6, 0), 1);
      const corner = Math.max(pillY - lineStartY, 0);
      const leg = Math.abs(targetX - focusEndX);
      const drawn = lineT * (corner + leg);
      ctx.beginPath();
      ctx.moveTo(focusEndX, lineStartY);
      if (drawn <= corner) {
        ctx.lineTo(focusEndX, lineStartY + drawn);
      } else {
        ctx.lineTo(focusEndX, pillY);
        const stepLen = Math.min(drawn - corner, leg);
        ctx.lineTo(focusEndX + Math.sign(targetX - focusEndX) * stepLen, pillY);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(focusEndX, lineStartY, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = calloutT;
      fillRoundRect(ctx, pillX, pillY, width, CALLOUT_HEIGHT, 36, COLORS.overlay);
      strokeRoundRect(ctx, pillX, pillY, width, CALLOUT_HEIGHT, 36, COLORS.accent, 3);
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, pillX + width / 2, pillY + CALLOUT_HEIGHT / 2 + 2);
      ctx.restore();
    }
  }
  return panelRect;
}
