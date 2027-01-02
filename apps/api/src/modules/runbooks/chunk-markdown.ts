export interface RunbookChunk {
  sourcePath: string;
  chunkIndex: number;
  title: string;
  section: string | null;
  content: string;
}

interface Block {
  section: string | null;
  content: string;
}

const MAX_CHARS = 1_600;
const OVERLAP_CHARS = 200;

export function chunkMarkdown(markdown: string, sourcePath: string): RunbookChunk[] {
  const fallbackTitle = sourcePath.split(/[\\/]/).pop()?.replace(/\.md$/i, "") || sourcePath;

  let title = fallbackTitle;
  let headings: Array<{level: number; text: string}> = [];
  let section: string | null = null;
  let fence: {character: string; length: number} | null = null;

  const blocks: Block[] = [];
  let pendingLines: string[] = [];
  let pendingSection: string | null = null;

  function flushBlock() {
    const content = pendingLines.join("\n").trim();

    if (content) {
      blocks.push({section: pendingSection, content});
    }

    pendingLines = [];
    pendingSection = section;
  }

  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const fenceMarker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];

    if (fence) {
      pendingLines.push(line);

      if (fenceMarker && fenceMarker[0] === fence.character && fenceMarker.length >= fence.length) {
        fence = null;
        flushBlock();
      }

      continue;
    }

    if (fenceMarker) {
      flushBlock();
      pendingSection = section;
      pendingLines.push(line);
      fence = {character: fenceMarker[0], length: fenceMarker.length};
      continue;
    }

    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);

    if (heading) {
      flushBlock();

      const level = heading[1].length;
      const text = heading[2].trim();

      if (level === 1) {
        title = text;
        headings = [];
      } else {
        headings = headings.filter((item) => item.level < level);
        headings.push({level, text});
      }

      section = headings.map((item) => item.text).join(" > ") || null;
      pendingSection = section;
      continue;
    }

    if (!line.trim()) {
      flushBlock();
      continue;
    }

    if (pendingLines.length === 0) {
      pendingSection = section;
    }

    pendingLines.push(line);
  }

  flushBlock();

  const chunks: RunbookChunk[] = [];
  let current: Block[] = [];

  function emit(blocksToEmit: Block[]) {
    if (blocksToEmit.length === 0) return;

    chunks.push({
      sourcePath,
      chunkIndex: chunks.length,
      title,
      section: blocksToEmit[0].section,
      content: blocksToEmit.map((block) => block.content).join("\n\n"),
    });
  }

  function contentLength(items: Block[]) {
    return items.map((item) => item.content).join("\n\n").length;
  }

  function overlappingTail(items: Block[]) {
    const tail: Block[] = [];

    for (let i = items.length - 1; i >= 0; i--) {
      const candidate = [items[i], ...tail];

      if (contentLength(candidate) > OVERLAP_CHARS) break;
      tail.unshift(items[i]);
    }

    return tail;
  }

  for (const block of blocks) {
    if (current.length > 0 && current[0].section !== block.section) {
      emit(current);
      current = [];
    }

    const combinedLength = contentLength(current) + (current.length > 0 ? 2 : 0) + block.content.length;

    if (current.length > 0 && combinedLength > MAX_CHARS) {
      const previous = current;
      emit(previous);
      current = overlappingTail(previous);

      while (current.length > 0 && contentLength(current) + 2 + block.content.length > MAX_CHARS) {
        current.shift();
      }
    }

    current.push(block);
  }

  emit(current);
  return chunks;
}
