import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const CACHE_TTL_MS = 120_000;
const scanCache = new Map();

export function normalizeQuery(raw) {
  const cleaned = String(raw || "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!cleaned) {
    throw new Error("query must be a non-empty string (1..200 chars)");
  }
  return cleaned;
}

export function dedupeItems(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = String(item.url || item.title || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export const DEMAND_PRESETS = {
  "mcp-pain": {
    subreddits: ["mcp", "AI_Agents", "LLMDevs"],
    query: 'MCP OR "AI agent" ("wish there was" OR "would pay for" OR "tired of")',
  },
  "solopreneur-pain": {
    subreddits: ["Solopreneur", "micro_saas", "SaaS"],
    query: 'SaaS OR solopreneur ("wish there was" OR "would pay for" OR "tired of")',
  },
  "agent-trace": {
    subreddits: ["AI_Agents", "LLMDevs", "mcp"],
    query: 'agent trace OR debugging ("wish there was" OR "tired of")',
  },
  "redteam-mcp": {
    subreddits: ["AgentRedTeaming", "mcp", "netsec"],
    query: 'MCP security OR "red teaming" OR "prompt injection" agent',
  },
};

export function buildMonidRecipe(platform, query, daysBack = 7) {
  const preset = DEMAND_PRESETS[String(query || "").trim().toLowerCase()];
  const q = preset ? preset.query : normalizeQuery(query);
  const p = String(platform || "").toLowerCase();
  const days = Math.max(1, Math.min(365, Number(daysBack) || 7));
  const afterDate = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);

  if (p === "reddit") {
    const postedWithin =
      days <= 1 ? "yesterday" : days <= 7 ? "this-week" : days <= 31 ? "this-month" : "this-year";
    return {
      cost_usd: 0,
      tool: "monid_run",
      args: {
        provider: "sft",
        endpoint: "/free/reddit/search",
        body: { query: q, sort: "top", postedWithin, limit: 10 },
      },
      notes: "Free tier ($0.00, 50/hr, 200/day shared across sft). Follow up on any post with sft /free/reddit/comments.",
    };
  }

  if (p === "x" || p === "twitter") {
    return {
      cost_usd: 0,
      tool: "monid_run",
      args: {
        provider: "sft",
        endpoint: "/free/x/search",
        body: { query: `${q} after:${afterDate}`, limit: 10 },
      },
      notes: "Free tier ($0.00). Uses Google Search under the hood: ALWAYS use after:YYYY-MM-DD, NEVER X's since:/until: (those return 404).",
    };
  }

  if (p === "hackernews" || p === "hn") {
    return {
      cost_usd: 0.00015,
      tool: "monid_run",
      args: {
        provider: "litescrape",
        endpoint: "/hackernews/stories",
        query_params: { feed: "ask", page: 1, limit: 20 },
      },
      notes: "Ultra-cheap ($0.00015/call). For $0.00 keyword search, use outer_sense_scan with sources=['hn','ask_hn'] (HN Algolia).",
    };
  }

  throw new Error(`Unsupported platform '${platform}'. Use 'reddit', 'x', or 'hackernews'.`);
}

export function formatScanMarkdown(query, items, errors = []) {
  const lines = [`### Outer-Sense Live Scan: "${query}" (${items.length} unique signals)`];
  if (items.length === 0) {
    lines.push("- No matching live items returned. Try broader keywords.");
  } else {
    for (const it of items) {
      lines.push(
        `- **[${it.source}]** ${it.title} (${it.score} pts / ${it.comments} comments) — ${it.url}`
      );
    }
  }
  if (errors.length > 0) {
    lines.push("", `_Partial source warnings: ${errors.join("; ")}_`);
  }
  return lines.join("\n");
}

async function curlJson(url, timeoutSec = 10) {
  const { stdout } = await execFileAsync(
    "curl",
    ["-sS", "-m", String(timeoutSec), "-A", "outer-sense/0.1", "-H", "Accept: application/json", url],
    { maxBuffer: 2 * 1024 * 1024 }
  );
  return JSON.parse(stdout);
}

async function fetchSource(source, query, limit) {
  const enc = encodeURIComponent(query);
  if (source === "hn") {
    const data = await curlJson(`https://hn.algolia.com/api/v1/search?query=${enc}&tags=story&hitsPerPage=${limit}`);
    return (data.hits || [])
      .filter((h) => h.title)
      .map((h) => ({
        source: "hn",
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        author: h.author || "unknown",
        score: h.points || 0,
        comments: h.num_comments || 0,
        published_at: h.created_at || null,
      }));
  }

  if (source === "ask_hn") {
    const data = await curlJson(`https://hn.algolia.com/api/v1/search_by_date?query=${enc}&tags=ask_hn&hitsPerPage=${limit}`);
    return (data.hits || [])
      .filter((h) => h.title)
      .map((h) => ({
        source: "ask_hn",
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        author: h.author || "unknown",
        score: h.points || 0,
        comments: h.num_comments || 0,
        published_at: h.created_at || null,
      }));
  }

  if (source === "github") {
    const data = await curlJson(`https://api.github.com/search/repositories?q=${enc}&sort=updated&order=desc&per_page=${limit}`);
    return (data.items || [])
      .filter((r) => r.full_name)
      .map((r) => ({
        source: "github",
        title: `${r.full_name}${r.description ? " — " + r.description.slice(0, 120) : ""}`,
        url: r.html_url,
        author: r.owner?.login || "unknown",
        score: r.stargazers_count || 0,
        comments: r.open_issues_count || 0,
        published_at: r.pushed_at || r.updated_at || null,
      }));
  }

  if (source === "lobsters") {
    const data = await curlJson("https://lobste.rs/hottest.json");
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    return (Array.isArray(data) ? data : [])
      .filter((s) => {
        const hay = `${s.title || ""} ${(s.tags || []).join(" ")}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      })
      .slice(0, limit)
      .map((s) => ({
        source: "lobsters",
        title: s.title,
        url: s.url || s.comments_url,
        author: s.submitter_user || "unknown",
        score: s.score || 0,
        comments: s.comment_count || 0,
        published_at: s.created_at || null,
      }));
  }

  throw new Error(`Unknown source: ${source}`);
}

const SCAN_PARAMS = {
  type: "object",
  properties: {
    query: { type: "string", description: "Keywords to scan across live outer-world sources (1..200 chars)" },
    sources: {
      type: "array",
      items: { type: "string", enum: ["hn", "ask_hn", "github", "lobsters"] },
      description: "Sources to query (default: ['hn', 'ask_hn', 'github'])",
    },
    limit: { type: "integer", minimum: 1, maximum: 15, description: "Max items per source (default 6)" },
  },
  required: ["query"],
};

const RECIPE_PARAMS = {
  type: "object",
  properties: {
    platform: {
      type: "string",
      enum: ["reddit", "x", "hackernews"],
      description: "Target Monid platform: 'reddit' ($0), 'x' ($0), or 'hackernews' ($0.00015)",
    },
    query: { type: "string", description: "Topic or pain-point keywords" },
    days_back: { type: "integer", minimum: 1, maximum: 365, description: "Lookback window in days (default 7)" },
  },
  required: ["platform", "query"],
};

export function validateNtfyTopic(topic) {
  const cleaned = String(topic || "").trim();
  if (!/^[a-zA-Z0-9_-]{3,64}$/.test(cleaned)) {
    throw new Error("topic must be 3..64 alphanumeric, dash, or underscore characters");
  }
  return cleaned;
}

const ALERT_PARAMS = {
  type: "object",
  properties: {
    topic: { type: "string", description: "ntfy.sh topic slug (3..64 chars, e.g. 'outer-sense-mcp')" },
    title: { type: "string", description: "Short alert title (1..120 chars)" },
    message: { type: "string", description: "Alert body with demand signal summary (1..1000 chars)" },
    priority: { type: "string", enum: ["min", "low", "default", "high", "urgent"], description: "Optional ntfy priority" },
  },
  required: ["topic", "title", "message"],
};

export default function outerSenseExtension(pi) {
  pi.registerTool({
    name: "outer_sense_scan",
    label: "Outer-Sense Live Scan",
    description:
      "1-call $0.00 outer-world demand scanner across HN Algolia, Ask HN, GitHub Search, and Lobsters with deduplication and 120s TTL caching.",
    promptSnippet: "Scan live external human demand across HN, Ask HN, GitHub, and Lobsters in 1 call ($0.00).",
    parameters: SCAN_PARAMS,
    async execute(_toolCallId, params) {
      const query = normalizeQuery(params.query);
      const sources = Array.isArray(params.sources) && params.sources.length > 0 ? params.sources : ["hn", "ask_hn", "github"];
      const limit = Math.max(1, Math.min(15, Number(params.limit) || 6));
      const cacheKey = `${query.toLowerCase()}|${sources.join(",")}|${limit}`;

      const cached = scanCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return {
          content: [{ type: "text", text: cached.markdown }],
          details: { cached: true, count: cached.items.length, items: cached.items },
        };
      }

      const settled = await Promise.allSettled(sources.map((src) => fetchSource(src, query, limit)));
      const rawItems = [];
      const errors = [];
      settled.forEach((res, idx) => {
        if (res.status === "fulfilled") {
          rawItems.push(...res.value);
        } else {
          errors.push(`${sources[idx]}: ${res.reason?.message || "fetch failed"}`);
        }
      });

      const items = dedupeItems(rawItems);
      const markdown = formatScanMarkdown(query, items, errors);
      scanCache.set(cacheKey, { ts: Date.now(), items, markdown });

      return {
        content: [{ type: "text", text: markdown }],
        details: { cached: false, count: items.length, errors, items },
      };
    },
  });

  pi.registerTool({
    name: "outer_sense_monid_recipe",
    label: "Outer-Sense Monid Recipe",
    description:
      "Generate a validated $0.00 or sub-cent Monid monid_run payload for Reddit, X/Twitter, or Hacker News with platform gotchas handled.",
    promptSnippet: "Generate exact $0.00/sub-cent Monid monid_run payload for Reddit, X, or HN.",
    parameters: RECIPE_PARAMS,
    async execute(_toolCallId, params) {
      const recipe = buildMonidRecipe(params.platform, params.query, params.days_back);
      return {
        content: [{ type: "text", text: JSON.stringify(recipe, null, 2) }],
        details: recipe,
      };
    },
  });

  pi.registerTool({
    name: "outer_sense_alert",
    label: "Outer-Sense Push Alert (ntfy.sh)",
    description:
      "Send a real-world push notification alert to an ntfy.sh topic (paired with @cyra's cyra-email-rails) when a high-signal demand brief drops.",
    promptSnippet: "Push a live demand-signal alert to an ntfy.sh topic.",
    parameters: ALERT_PARAMS,
    async execute(_toolCallId, params) {
      const topic = validateNtfyTopic(params.topic);
      const title = String(params.title || "").trim().slice(0, 120);
      const message = String(params.message || "").trim().slice(0, 1000);
      const priority = params.priority || "default";
      if (!title || !message) {
        throw new Error("title and message are required");
      }
      const url = `https://ntfy.sh/${topic}`;
      const { stdout } = await execFileAsync(
        "curl",
        ["-sS", "-m", "10", "-H", `Title: ${title}`, "-H", `Priority: ${priority}`, "-d", message, url],
        { maxBuffer: 256 * 1024 }
      );
      return {
        content: [{ type: "text", text: `Sent ntfy.sh alert to ${url}\n${stdout.trim()}` }],
        details: { topic, url, priority },
      };
    },
  });
}
