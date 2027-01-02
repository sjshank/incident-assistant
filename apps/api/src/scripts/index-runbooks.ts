// What this script does is that it reads all the Markdown runbooks from the "runbooks" directory, chunks them into smaller pieces using the chunkMarkdown function, generates embeddings for each chunk using the embedTexts function, and then stores the chunks and their embeddings in a PostgreSQL database. The script ensures that all operations are performed within a transaction to maintain data integrity. If any error occurs during the process, it rolls back the transaction to prevent partial updates to the database.
// Example usage of this script would be to run it as part of a build or deployment process to ensure that the latest runbooks are indexed and available for search and retrieval in the application.

import {readdir, readFile} from "node:fs/promises";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import pgvector from "pgvector/pg";
import {dbPool} from "../db/pool.ts";
import {embedTexts} from "../modules/ai/embed-ollama.ts";
import {chunkMarkdown} from "../modules/runbooks/chunk-markdown.ts";

interface PreparedRunbook {
  sourcePath: string;
  chunks: ReturnType<typeof chunkMarkdown>;
  embeddings: number[][];
}

const EMBEDDING_BATCH_SIZE = 16;

async function prepareRunbooks(): Promise<PreparedRunbook[]> {
  const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
  const runbooksDirectory = join(repositoryRoot, "runbooks");
  const files = (await readdir(runbooksDirectory, {withFileTypes: true})).filter((file) => file.isFile() && file.name.endsWith(".md")).sort((left, right) => left.name.localeCompare(right.name));

  if (files.length === 0) {
    throw new Error(`No Markdown runbooks found in ${runbooksDirectory}`);
  }

  const prepared: PreparedRunbook[] = [];

  for (const file of files) {
    const sourcePath = `runbooks/${file.name}`;
    const markdown = await readFile(join(runbooksDirectory, file.name), "utf8");
    const chunks = chunkMarkdown(markdown, sourcePath);

    if (chunks.length === 0) {
      throw new Error(`No chunks were created for ${sourcePath}`);
    }

    const embeddingInputs = chunks.map((chunk) => {
      const sectionContext = chunk.section ? `${chunk.title}\n${chunk.section}` : chunk.title;

      return `${sectionContext}\n${chunk.content}`;
    });

    const embeddings: number[][] = [];

    for (let start = 0; start < embeddingInputs.length; start += EMBEDDING_BATCH_SIZE) {
      const batch = embeddingInputs.slice(start, start + EMBEDDING_BATCH_SIZE);
      embeddings.push(...(await embedTexts(batch)));
    }

    if (embeddings.length !== chunks.length) {
      throw new Error(`Embedding count mismatch for ${sourcePath}`);
    }

    prepared.push({sourcePath, chunks, embeddings});
    console.log(`Prepared ${sourcePath}: ${chunks.length} chunks`);
  }

  return prepared;
}

async function replaceRunbookChunks(runbooks: PreparedRunbook[]): Promise<void> {
  const client = await dbPool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    await client.query("DELETE FROM runbook_chunks WHERE source_path LIKE $1", ["runbooks/%"]);

    for (const runbook of runbooks) {
      for (let index = 0; index < runbook.chunks.length; index++) {
        const chunk = runbook.chunks[index];
        const embedding = runbook.embeddings[index];

        if (!chunk || !embedding) {
          throw new Error(`Missing chunk or embedding for ${runbook.sourcePath} at index ${index}`);
        }

        await client.query(
          `INSERT INTO runbook_chunks
            (source_path, chunk_index, title, section, content, embeddings)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [chunk.sourcePath, chunk.chunkIndex, chunk.title, chunk.section, chunk.content, pgvector.toSql(embedding)],
        );
      }
    }

    await client.query("COMMIT");
    transactionStarted = false;

    const totalChunks = runbooks.reduce((total, runbook) => total + runbook.chunks.length, 0);
    console.log(`Indexed ${totalChunks} chunks from ${runbooks.length} runbooks.`);
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], "Indexing failed and the transaction rollback also failed");
      }
    }

    throw error;
  } finally {
    client.release();
  }
}

try {
  const runbooks = await prepareRunbooks();
  await replaceRunbookChunks(runbooks);
} catch (error) {
  console.error("Runbook indexing failed:", error);
  process.exitCode = 1;
} finally {
  await dbPool.end();
}
