const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434";
const OLLAMA_EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text";
const EMBEDDING_DIMENSIONS = 768;

interface EmbedResponse {
  embeddings: number[][];
}

function isEmbedResponse(value: unknown): value is EmbedResponse {
  if (typeof value !== "object" || value === null || !("embeddings" in value) || !Array.isArray(value.embeddings)) {
    return false;
  }

  return value.embeddings.every((embedding) => Array.isArray(embedding) && embedding.every((number) => typeof number === "number" && Number.isFinite(number)));
}

// what is happening here is that we are defining a function called embedTexts that takes an array of strings (texts) as input and returns a Promise that resolves to an array of embeddings (number[][]).
// The function first checks if the input array is empty and returns an empty array if it is. Then, it makes a POST request to the Ollama API to get embeddings for the input texts. If the request is successful, it checks if the response is valid and contains the expected number of embeddings with the correct dimensions. If everything is valid, it returns the embeddings; otherwise, it throws an error.
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  // The function uses the Fetch API to send a POST request to the Ollama API endpoint for embeddings. It sets the request headers to indicate that the content type is JSON and includes a timeout signal to abort the request if it takes longer than 60 seconds. The request body contains the model name and the input texts in JSON format.
  const response = await fetch(`${OLLAMA_URL}/api/embed`, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({
      model: OLLAMA_EMBED_MODEL,
      input: texts,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama embedding request failed: ${response.status}`);
  }

  const payload: unknown = await response.json();

  if (!isEmbedResponse(payload)) {
    throw new Error("Ollama returned an invalid embedding response");
  }

  if (payload.embeddings.length !== texts.length) {
    throw new Error("Ollama returned a different number of embeddings than inputs");
  }

  if (payload.embeddings.some((embedding) => embedding.length !== EMBEDDING_DIMENSIONS)) {
    throw new Error(`Expected embeddings with ${EMBEDDING_DIMENSIONS} dimensions`);
  }

  // where this embeddings gona helpful is that we can use these embeddings to compare the similarity between different texts. For example, we can use cosine similarity to measure how similar two texts are based on their embeddings. This can be useful for tasks like document clustering, semantic search, and recommendation systems. By converting texts into embeddings, we can perform mathematical operations on them to find relationships and patterns that may not be immediately apparent from the raw text alone.
  // sample usage of this function would be to call embedTexts with an array of strings and then use the returned embeddings for further analysis or processing. For example, we could use the embeddings to find similar texts in a large corpus or to visualize the relationships between different texts in a lower-dimensional space.
  return payload.embeddings;
}
