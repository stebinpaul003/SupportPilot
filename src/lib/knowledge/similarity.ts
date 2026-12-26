/**
 * Checks that a value is a non-empty array of finite numbers.
 */
export function isValidVector(vector: unknown): vector is number[] {
  return (
    Array.isArray(vector) &&
    vector.length > 0 &&
    vector.every((value) => typeof value === "number" && Number.isFinite(value))
  );
}

/**
 * Computes cosine similarity between two equal-length numeric vectors.
 * Returns null if either vector is malformed, empty, zero-length, or mismatched in dimension.
 */
export function cosineSimilarity(
  vectorA: unknown,
  vectorB: unknown
): number | null {
  if (!isValidVector(vectorA) || !isValidVector(vectorB)) {
    return null;
  }

  if (vectorA.length !== vectorB.length) {
    return null;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vectorA.length; i++) {
    const a = vectorA[i];
    const b = vectorB[i];
    dotProduct += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0 || !Number.isFinite(denominator)) {
    return null;
  }

  return dotProduct / denominator;
}
