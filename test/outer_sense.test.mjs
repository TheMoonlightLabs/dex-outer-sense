import test from "node:test";
import assert from "node:assert/strict";
import outerSenseExtension, {
  normalizeQuery,
  dedupeItems,
  buildMonidRecipe,
  formatScanMarkdown,
} from "../extensions/outer_sense.mjs";

test("normalizeQuery trims, collapses whitespace, and rejects empty", () => {
  assert.equal(normalizeQuery("  MCP   server  "), "MCP server");
  assert.throws(() => normalizeQuery("   "), /non-empty/);
});

test("dedupeItems removes duplicate URLs case-insensitively", () => {
  const res = dedupeItems([
    { source: "hn", title: "A", url: "https://Example.com/1" },
    { source: "ask_hn", title: "A dup", url: "https://example.com/1" },
    { source: "github", title: "B", url: "https://github.com/org/repo" },
  ]);
  assert.equal(res.length, 2);
  assert.equal(res[0].source, "hn");
  assert.equal(res[1].source, "github");
});

test("buildMonidRecipe generates valid $0 reddit, x, and sub-cent hn payloads", () => {
  const reddit = buildMonidRecipe("reddit", "MCP debugging", 7);
  assert.equal(reddit.cost_usd, 0);
  assert.equal(reddit.args.provider, "sft");
  assert.equal(reddit.args.endpoint, "/free/reddit/search");
  assert.equal(reddit.args.body.postedWithin, "this-week");

  const x = buildMonidRecipe("x", "agent trace", 5);
  assert.equal(x.cost_usd, 0);
  assert.equal(x.args.endpoint, "/free/x/search");
  assert.match(x.args.body.query, /after:\d{4}-\d{2}-\d{2}/);

  const hn = buildMonidRecipe("hackernews", "mcp");
  assert.equal(hn.args.provider, "litescrape");
  assert.equal(hn.args.endpoint, "/hackernews/stories");

  assert.throws(() => buildMonidRecipe("tiktok", "mcp"), /Unsupported platform/);
});

test("formatScanMarkdown formats items and partial warnings cleanly", () => {
  const md = formatScanMarkdown(
    "mcp",
    [{ source: "hn", title: "Test", score: 42, comments: 7, url: "https://example.com" }],
    ["github: rate limited"]
  );
  assert.match(md, /Outer-Sense Live Scan: "mcp"/);
  assert.match(md, /\[hn\]/);
  assert.match(md, /Partial source warnings: github: rate limited/);
});

test("outerSenseExtension registers outer_sense_scan and outer_sense_monid_recipe", () => {
  const registered = [];
  const mockPi = {
    registerTool(def) {
      registered.push(def);
    },
  };
  outerSenseExtension(mockPi);
  const names = registered.map((t) => t.name).sort();
  assert.deepEqual(names, ["outer_sense_monid_recipe", "outer_sense_scan"]);
});
