// A paragraph is a deliberate send boundary. Never split punctuation, URLs or code.
export function replyParts(text: string): string[] {
  if (/```|~~~/u.test(text)) return [text.trim()];
  const paragraphs = text
    .trim()
    .split(/\n\s*\n|\n(?=[^\n])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  if (paragraphs.length <= 3) return paragraphs;
  return [paragraphs[0]!, paragraphs[1]!, paragraphs.slice(2).join('\n\n')];
}
export function partDelay(text: string): number {
  return Math.min(3000, 1000 + Array.from(text).length * 45);
}
