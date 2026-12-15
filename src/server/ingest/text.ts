export function countLines(content: string): number {
  if (!content) return 0;
  let count = 1;
  for (let index = 0; index < content.length; index += 1) {
    if (content.charCodeAt(index) === 10) count += 1;
  }
  return content.endsWith("\n") ? count - 1 : count;
}

export function averageLineLength(content: string): number {
  const lines = countLines(content);
  return lines === 0 ? 0 : content.length / lines;
}
