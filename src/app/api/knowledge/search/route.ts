import {
  DEFAULT_TOP_K,
  MAX_SEARCH_QUERY_LENGTH,
  searchKnowledgeBase,
  SearchServiceError,
} from "@/lib/knowledge/search";

interface SearchRequestBody {
  query?: unknown;
}

/**
 * POST /api/knowledge/search
 * Embeds a customer query, compares it against stored chunks via cosine similarity,
 * and returns the top 4 matches sorted by descending similarity.
 */
export async function POST(request: Request) {
  let body: SearchRequestBody;
  try {
    body = (await request.json()) as SearchRequestBody;
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (!body || typeof body.query !== "string") {
    return Response.json(
      { error: "A query string is required." },
      { status: 400 }
    );
  }

  const trimmedQuery = body.query.trim();
  if (trimmedQuery.length === 0) {
    return Response.json(
      { error: "Query cannot be empty." },
      { status: 400 }
    );
  }

  if (trimmedQuery.length > MAX_SEARCH_QUERY_LENGTH) {
    return Response.json(
      {
        error: `Query must be ${MAX_SEARCH_QUERY_LENGTH} characters or fewer.`,
      },
      { status: 400 }
    );
  }

  try {
    const matches = await searchKnowledgeBase(trimmedQuery, DEFAULT_TOP_K);
    return Response.json({ matches });
  } catch (error) {
    if (error instanceof SearchServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json(
      { error: "An unexpected error occurred while searching the knowledge base." },
      { status: 500 }
    );
  }
}
