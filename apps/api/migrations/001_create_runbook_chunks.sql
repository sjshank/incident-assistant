
-- what is the purpose of this SQL migration file?The purpose of this SQL migration file is to create a new table called `runbook_chunks` in the database if it does not already exist. This table is designed to store chunks of runbook content, which may include information such as the source path of the runbook, the index of the chunk, the title of the chunk, the section it belongs to, the actual content of the chunk, and a vector representation of the content for embedding purposes. The table also includes a timestamp for when each chunk was created and enforces a unique constraint on the combination of `source_path` and `chunk_index` to ensure that each chunk is uniquely identifiable within its source runbook.
-- VECTOR(768) is used to store the embeddings of the content, which are typically high-dimensional vectors that represent the semantic meaning of the text. This can be useful for tasks such as search, recommendation, or machine learning applications where understanding the content's context is important.
CREATE TABLE IF NOT EXISTS runbook_chunks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_path TEXT NOT NULL,
    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
    title TEXT NOT NULL,
    section TEXT,
    content TEXT NOT NULL,
    embeddings VECTOR(768) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (source_path, chunk_index)
);

-- Create an index on the source_path column to improve query performance when filtering or searching by source_path.
CREATE INDEX IF NOT EXISTS runbook_chunks_source_path_idx ON runbook_chunks (source_path);