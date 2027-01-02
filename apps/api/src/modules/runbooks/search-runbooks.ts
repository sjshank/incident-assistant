import {dbPool} from "../../db/pool.ts";
import {embedTexts} from "../ai/embed-ollama.ts";
import pgvector from "pgvector/pg";

interface SearchRow {
  source_path: string;
  title: string;
  section: string | null;
  content: string;
  distance: number;
}

export interface RunbookMatch {
  sourcePath: string;
  title: string;
  section: string | null;
  content: string;
  distance: number;
}

// what is happening here is that we are defining a function called searchRunbooks that takes a query string and an optional limit as input and returns a Promise that resolves to an array of RunbookMatch objects. The function first normalizes the query string by trimming whitespace and converting it to lowercase. It then checks if the query is empty or if the limit is invalid, throwing an error in those cases. Next, it generates an embedding for the query using the embedTexts function. If the embedding generation fails, it throws an error. Finally, it queries the database for runbook chunks that are most similar to the query embedding, ordering them by distance and limiting the results to the specified limit. The function returns an array of RunbookMatch objects containing the source path, title, section, content, and distance for each matching runbook chunk.
export async function searchRunbooks(query: string, limit: number = 5): Promise<RunbookMatch[]> {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    throw new Error("Runbook search query must not be empty");
  }
  if (!Number.isInteger(limit) || limit <= 0 || limit > 10) {
    throw new Error("Runbook search limit must be a positive integer between 1 and 10");
  }

  const [queryEmbedding] = await embedTexts([normalizedQuery]);
  if (!queryEmbedding) {
    throw new Error("Failed to generate embedding for runbook search query");
  }

  const result = await dbPool.query(
    `SELECT source_path, title, section, content,
            embeddings <=> $1::vector AS distance
     FROM runbook_chunks
     ORDER BY embeddings <=> $1::vector
     LIMIT $2`,
    [pgvector.toSql(queryEmbedding), limit],
  );

  return result.rows.map((row: SearchRow) => ({
    sourcePath: row.source_path,
    title: row.title,
    section: row.section,
    content: row.content,
    distance: row.distance,
  }));
}
