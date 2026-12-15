export type InlineSegment = { kind: "text" | "code" | "strong"; value: string };

function pushSegment(segments: InlineSegment[], kind: InlineSegment["kind"], value: string): void {
  if (value) segments.push({ kind, value });
}

export function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let cursor = 0;
  let plainStart = 0;

  while (cursor < text.length) {
    const char = text.charAt(cursor);
    if (char === "`") {
      const end = text.indexOf("`", cursor + 1);
      if (end > cursor + 1) {
        pushSegment(segments, "text", text.slice(plainStart, cursor));
        pushSegment(segments, "code", text.slice(cursor + 1, end));
        cursor = end + 1;
        plainStart = cursor;
        continue;
      }
    } else if (char === "*" && text.charAt(cursor + 1) === "*") {
      const end = text.indexOf("**", cursor + 2);
      if (end > cursor + 2) {
        pushSegment(segments, "text", text.slice(plainStart, cursor));
        pushSegment(segments, "strong", text.slice(cursor + 2, end));
        cursor = end + 2;
        plainStart = cursor;
        continue;
      }
    }
    cursor += 1;
  }

  pushSegment(segments, "text", text.slice(plainStart));
  return segments;
}

export function stripInline(text: string): string {
  return parseInline(text)
    .map((segment) => segment.value)
    .join("");
}

export function splitInlineSentences(text: string): InlineSegment[][] {
  const sentences: InlineSegment[][] = [];
  let bucket: InlineSegment[] = [];
  const close = () => {
    if (bucket.some((segment) => segment.value.trim())) sentences.push(bucket);
    bucket = [];
  };
  for (const segment of parseInline(text)) {
    if (segment.kind !== "text") {
      bucket.push(segment);
      continue;
    }
    const pieces = segment.value.match(/[^.!?]*[.!?]+(\s+|$)|[^.!?]*\s*$|[^.!?]+/g) ?? [segment.value];
    for (const piece of pieces) {
      if (!piece) continue;
      bucket.push({ kind: "text", value: piece });
      if (/[.!?](\s+|$)/.test(piece) && !/^\s*$/.test(piece)) close();
    }
  }
  close();
  return sentences;
}

export function segmentsText(segments: InlineSegment[]): string {
  return segments.map((segment) => segment.value).join("");
}
