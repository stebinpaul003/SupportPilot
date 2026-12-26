export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

const DEFAULT_MAX_CHARS = 800;
const DEFAULT_OVERLAP_CHARS = 120;

/**
 * Splits a document's text into overlapping chunks for RAG indexing.
 * Overlap preserves context across chunk boundaries so answers are not cut in half.
 */
export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = Math.min(
    options.overlapChars ?? DEFAULT_OVERLAP_CHARS,
    Math.floor(maxChars / 2)
  );

  // Normalize Windows/Mac line endings and trim outer whitespace
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    return [];
  }

  if (normalized.length <= maxChars) {
    return [normalized];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + maxChars, normalized.length);

    // If not at the end of the text, try to break cleanly at a paragraph, line, or word
    if (end < normalized.length) {
      const minBreakPoint = start + Math.floor(maxChars * 0.5);
      const windowSlice = normalized.slice(start, end);

      const paragraphBreak = windowSlice.lastIndexOf("\n\n");
      const lineBreak = windowSlice.lastIndexOf("\n");
      const sentenceBreak = windowSlice.lastIndexOf(". ");
      const wordBreak = windowSlice.lastIndexOf(" ");

      const bestBreak = [
        paragraphBreak >= 0 ? start + paragraphBreak + 2 : -1,
        lineBreak >= 0 ? start + lineBreak + 1 : -1,
        sentenceBreak >= 0 ? start + sentenceBreak + 2 : -1,
        wordBreak >= 0 ? start + wordBreak + 1 : -1,
      ].find((pos) => pos >= minBreakPoint);

      if (bestBreak !== undefined) {
        end = bestBreak;
      }
    }

    const chunk = normalized.slice(start, end).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    if (end >= normalized.length) {
      break;
    }

    // Move forward, keeping `overlapChars` from the end of the previous chunk
    const nextStart = Math.max(start + 1, end - overlapChars);
    start = nextStart;
  }

  return chunks;
}
