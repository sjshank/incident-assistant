# Incident Assistant

A local, AI-assisted incident analysis tool. Paste an error or log excerpt and watch a summary, possible causes and suggested checks stream in. You can stop generation at any time.

The model runs on your machine through [Ollama](https://ollama.com), so no cloud AI provider or API key is needed.

> AI output is a set of hypotheses, not a confirmed diagnosis. Verify it before acting.

## Architecture

```text
React (Vite) ──/api proxy──▶ Express ──/api/chat──▶ Ollama (llama3.2)
             ◀──SSE events──         ◀──NDJSON────
      └──────────── shared Zod contracts ────────────┘
```

Pressing Stop closes the request, and Express then cancels the Ollama request.

## Tech stack

| Area       | Tools                                             |
| ---------- | ------------------------------------------------- |
| Frontend   | React, TypeScript, Vite, Mantine, React Hook Form |
| Backend    | Node.js, Express                                  |
| Contracts  | Zod                                               |
| AI runtime | Ollama                                            |
| Repository | pnpm workspaces                                   |

## Prerequisites

- Node.js 26 (tested with 26.15.1; the API runs TypeScript directly)
- pnpm 12
- Ollama

## Getting started

```bash
ollama pull llama3.2
pnpm install
pnpm dev
```

Ollama must be running: open the Ollama app, or run `ollama serve` in a separate terminal.

Then open http://localhost:5173. The API listens on http://localhost:3001.

## Scripts

Run these from the repository root.

| Command                   | Purpose                      |
| ------------------------- | ---------------------------- |
| `pnpm dev`                | Start the API and web app    |
| `pnpm dev-api`            | Start only the API           |
| `pnpm dev-web`            | Start only the web app       |
| `pnpm typecheck`          | Type-check all packages      |
| `pnpm lint`               | Lint the web app             |
| `pnpm test`               | Run all tests once           |
| `pnpm test:watch`         | Re-run tests as files change |
| `pnpm --filter web build` | Build the web app            |

## Testing

Tests use Vitest and don't need Ollama, because model and network calls are mocked.

| Area                | What is covered                                                 |
| ------------------- | --------------------------------------------------------------- |
| Ollama client       | Split chunks and stream failures                                |
| API route           | Validation, stream events and cancellation                      |
| React stream parser | Split events and error responses                                |
| Incident form       | Validation, streaming, Stop and cleanup (React Testing Library) |

## Configuration

The API reads these environment variables. All are optional.

| Variable       | Default                  |
| -------------- | ------------------------ |
| `PORT`         | `3001`                   |
| `OLLAMA_URL`   | `http://localhost:11434` |
| `OLLAMA_MODEL` | `llama3.2`               |

If you change `PORT`, also update the proxy target in `apps/web/vite.config.ts`.

## API

### `GET /api/health`

Returns `{"status":"ok"}`. It does not check whether Ollama is available.

### `POST /api/incidents/stream-analyze`

```bash
curl -N http://localhost:3001/api/incidents/stream-analyze \
  -H 'Content-Type: application/json' \
  -d '{"serviceName":"payment-api","environment":"local","description":"connect ECONNREFUSED 127.0.0.1:5432"}'
```

| Field         | Rules                                             |
| ------------- | ------------------------------------------------- |
| `serviceName` | 3–100 characters                                  |
| `environment` | `local`, `development`, `staging` or `production` |
| `description` | 10–2000 characters                                |

Errors found before streaming starts are returned as JSON:

| Status | Body                                                |
| ------ | --------------------------------------------------- |
| `400`  | `{"error":"..."}` for invalid input                 |
| `413`  | `{"error":"Invalid request"}` for a body over 16 KB |

Otherwise the response is `200` with `Content-Type: text/event-stream`. Each message is a `data: <json>` line followed by a blank line:

```text
data: {"type":"status","message":"Starting analysis..."}

data: {"type":"delta","text":"**Summary**"}

data: {"type":"done"}
```

| `type`   | Field     | Meaning                                   |
| -------- | --------- | ----------------------------------------- |
| `status` | `message` | Analysis has started                      |
| `delta`  | `text`    | Next piece of the answer                  |
| `done`   | none      | Generation completed                      |
| `error`  | `error`   | Generation failed after streaming started |

Closing the connection cancels the model request. A model request times out after 120 seconds.

## Project structure

```text
apps/
  api/src/
    app.ts                        Express app and error handling
    server.ts                     Starts the server
    modules/ai/ollama.ts          Ollama client and system prompt
    modules/incidents/router.ts   Validation and responses
  web/src/
    App.tsx
    theme.ts                      Design tokens
    features/incidents/           Form and API client
packages/
  contracts/src/                  Zod schemas and types shared by both apps
```

## Current limitations

This is a learning project for local use.

- Model output is shown as plain text, so Markdown symbols are visible.
- There is no authentication, rate limiting or concurrency control.
- There are no end-to-end tests or CI pipeline.

Do not submit passwords, tokens or customer data, and do not expose the app to the internet.

## Roadmap

- [x] Incident form connected to a local model
- [x] Token streaming and a Stop button
- [x] Unit and component tests
- [x] Follow-up questions, export and feedback
- [ ] Runbook search with citations
- [ ] Authentication, history, limits and observability

<video controls src="Screen Recording 2027-01-02 at 12.54.49 PM.mov" title="Title"></video>
