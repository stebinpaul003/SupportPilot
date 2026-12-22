const OLLAMA_CHAT_URL = "http://127.0.0.1:11434/api/chat";
const OLLAMA_MODEL = "qwen3:1.7b";
const MAX_MESSAGE_LENGTH = 2000;
const REQUEST_TIMEOUT_MS = 90_000;

interface ChatRequestBody {
  message?: unknown;
}

interface OllamaChatResponse {
  message?: {
    content?: unknown;
  };
}

/**
 * POST /api/chat
 * Validates the user's message, forwards it to local Ollama (Qwen3 1.7B),
 * and returns only the model's final text content.
 */
export async function POST(request: Request) {
  // 1. Parse the incoming JSON request body safely
  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  // 2. Validate that `message` is a non-empty string within the 2,000 char limit
  if (!body || typeof body.message !== "string") {
    return Response.json(
      { error: "A message string is required." },
      { status: 400 }
    );
  }

  const trimmedMessage = body.message.trim();
  if (trimmedMessage.length === 0) {
    return Response.json(
      { error: "Message cannot be empty." },
      { status: 400 }
    );
  }

  if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
    return Response.json(
      {
        error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
      },
      { status: 400 }
    );
  }

  // 3. Call local Ollama with a timeout so requests cannot hang forever
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const ollamaResponse = await fetch(OLLAMA_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [{ role: "user", content: trimmedMessage }],
        stream: false,
        think: false,
      }),
      signal: controller.signal,
    });

    if (!ollamaResponse.ok) {
      return Response.json(
        { error: "The AI service could not process your request." },
        { status: 502 }
      );
    }

    const data = (await ollamaResponse.json()) as OllamaChatResponse;
    const content = data?.message?.content;

    if (typeof content !== "string" || content.trim().length === 0) {
      return Response.json(
        { error: "The AI service returned an empty response." },
        { status: 502 }
      );
    }

    // 4. Return only `message.content` (never `thinking` or internal metadata)
    return Response.json({ content: content.trim() });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return Response.json(
        { error: "The AI request timed out. Please try again." },
        { status: 504 }
      );
    }

    // Network/connection errors (for example, Ollama is not running)
    if (error instanceof TypeError) {
      return Response.json(
        { error: "AI service is unavailable. Please ensure Ollama is running." },
        { status: 503 }
      );
    }

    // Generic fallback so internal server details are never exposed
    return Response.json(
      { error: "An unexpected error occurred while generating a reply." },
      { status: 500 }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
