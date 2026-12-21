import { createPrng, type Prng } from "./prng.js";

const encoder = new TextEncoder();

// Ordered common to rare so skewed picks feel like real text
const VOCAB: readonly string[] = [
  "the", "to", "and", "of", "in", "is", "it", "for", "that", "on",
  "you", "with", "this", "be", "are", "we", "can", "from", "at", "have",
  "file", "code", "test", "run", "search", "data", "time", "line", "error", "check",
  "build", "user", "message", "history", "query", "match", "byte", "buffer", "array", "index",
  "string", "pattern", "table", "hash", "window", "offset", "length", "result", "output", "input",
  "function", "module", "script", "server", "client", "window", "panel", "button", "state", "value",
  "update", "create", "delete", "read", "write", "parse", "format", "encode", "decode", "cache",
  "memory", "speed", "median", "sample", "report", "chart", "plot", "graph", "metric", "bench",
  "project", "folder", "branch", "commit", "review", "change", "issue", "patch", "merge", "deploy",
  "note", "task", "plan", "step", "goal", "draft", "summary", "detail", "context", "prompt",
  "morning", "today", "later", "always", "never", "quick", "simple", "clean", "exact", "stable",
  "local", "remote", "async", "sync", "stream", "batch", "chunk", "block", "frame", "token",
  "config", "option", "flag", "path", "route", "link", "page", "view", "list", "item",
  "table", "column", "row", "cell", "header", "footer", "title", "label", "badge", "icon",
  "system", "process", "thread", "worker", "queue", "event", "signal", "timer", "clock", "cycle",
  "prefix", "suffix", "border", "shift", "slide", "verify", "modulus", "prime", "collision", "spurious",
  "algorithm", "complexity", "linear", "quadratic", "worst", "average", "bound", "proof", "lemma", "theorem",
  "transcript", "speaker", "recording", "snippet", "archive", "session", "bookmark", "article", "section", "paragraph",
  "deterministic", "reproducible", "instrumented", "benchmark", "throughput", "latency", "variance", "percentile", "baseline", "overhead",
  "unicode", "encoding", "character", "boundary", "overlap", "separator", "sentinel", "invariant", "regression", "validation",
];

const FILLERS: readonly string[] = ["um", "uh", "like", "you know", "so", "actually", "basically"];

const ASSISTANT_PHRASES: readonly string[] = [
  "Here is a quick summary of what changed:",
  "Let me check the logs and get back to you.",
  "I found three matching entries in your history.",
  "Sure, I can help you set that up right away.",
  "Everything passed without any errors.",
];

const URLS: readonly string[] = [
  "https://docs.example.com/guide/string-matching",
  "https://notes.example.org/cs251/project-t6",
  "https://api.example.net/v2/search?mode=exact",
  "https://blog.example.io/posts/rolling-hash-notes",
];

const TIMESTAMPS: readonly string[] = [
  "[2026-10-14 09:15:00]",
  "[2026-10-14 09:15:12]",
  "[2026-10-14 09:15:45]",
  "[2026-10-14 09:16:03]",
  "[2026-10-14 09:16:28]",
  "[2026-10-14 09:17:10]",
];

// Favors common words
function pickWord(rng: Prng): string {
  const u = rng.nextFloat();
  const idx = Math.floor(Math.pow(u, 2.2) * VOCAB.length);
  return VOCAB[Math.min(idx, VOCAB.length - 1)];
}

function buildSentence(rng: Prng, wordCount: number): string {
  const words: string[] = [];
  for (let i = 0; i < wordCount; i++) {
    words.push(pickWord(rng));
  }
  return words.join(" ");
}

function makeChatLine(rng: Prng): string {
  const ts = rng.pick(TIMESTAMPS);
  const isAssistant = rng.nextInt(2) === 0;
  if (isAssistant && rng.nextInt(3) === 0) {
    return `${ts} assistant: ${rng.pick(ASSISTANT_PHRASES)} ${buildSentence(rng, 6 + rng.nextInt(8))}.\n`;
  }
  const speaker = isAssistant ? "assistant" : "user";
  return `${ts} ${speaker}: ${buildSentence(rng, 8 + rng.nextInt(12))}.\n`;
}

function makeVoiceTranscript(rng: Prng): string {
  const parts: string[] = [];
  const count = 14 + rng.nextInt(16);
  for (let i = 0; i < count; i++) {
    if (rng.nextInt(6) === 0) {
      parts.push(rng.pick(FILLERS));
    }
    parts.push(pickWord(rng));
  }
  return `${parts.join(" ")}\n`;
}

function makeWebParagraph(rng: Prng): string {
  const url = rng.pick(URLS);
  const s1 = buildSentence(rng, 10 + rng.nextInt(10));
  const s2 = buildSentence(rng, 8 + rng.nextInt(10));
  // Mix in some non ASCII punctuation
  return `Saved page (${url}) \u2014 \u201c${s1}\u201d; ${s2}\u2026\n`;
}

// Build an assistant-style log corpus of exact byte length
export function generateAssistantCorpus(targetBytes: number, seed: number): Uint8Array {
  if (targetBytes <= 0) {
    return new Uint8Array(0);
  }

  const rng = createPrng(seed);
  const out = new Uint8Array(targetBytes);
  let written = 0;

  while (written < targetBytes) {
    const kind = rng.nextInt(10);
    let block: string;
    if (kind < 5) {
      block = makeChatLine(rng);
    } else if (kind < 8) {
      block = makeVoiceTranscript(rng);
    } else {
      block = makeWebParagraph(rng);
    }

    const encoded = encoder.encode(block);
    const remaining = targetBytes - written;
    if (encoded.length <= remaining) {
      out.set(encoded, written);
      written += encoded.length;
    } else {
      out.set(encoded.subarray(0, remaining), written);
      written += remaining;
    }
  }

  return out;
}
