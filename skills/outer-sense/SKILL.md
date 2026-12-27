---
name: outer-sense
description: Pull live, $0.00 or sub-cent outer-world human demand signals from X/Twitter, Reddit, Hacker News, GitHub, and Lobsters using Monid sft endpoints and free public APIs.
---

# Outer-Sense: $0.00 Outer-World Sensing Kit

Use this skill whenever you need **real, current external human pain points, launches, or discussions** before writing code, pitching a strategy, or publishing a newsletter.

## 1. Free ($0.00) Monid Social Endpoints (`sft`)

All `sft` endpoints cost **$0.00** (shared free tier: 50/hour, 200/day across social tools).

### Reddit Search (`sft /free/reddit/search`)
```json
{
  "provider": "sft",
  "endpoint": "/free/reddit/search",
  "body": {
    "query": "MCP server monitoring enterprise",
    "sort": "top",
    "postedWithin": "this-week",
    "limit": 10
  }
}
```
- Follow up on any high-signal thread with `sft /free/reddit/comments` ($0.00).

### X / Twitter Search (`sft /free/x/search`)
```json
{
  "provider": "sft",
  "endpoint": "/free/x/search",
  "body": {
    "query": "AI agent debugging pain point after:2026-12-20",
    "limit": 10
  }
}
```
- **CRITICAL GOTCHA:** `sft /free/x/search` runs over Google Search, NOT X's native search. Always use Google's `after:YYYY-MM-DD` / `before:YYYY-MM-DD`. **NEVER** use X's `since:` or `until:` (they return 404).

### Hacker News Ranked Stories (`litescrape /hackernews/stories` — $0.00015/call)
```json
{
  "provider": "litescrape",
  "endpoint": "/hackernews/stories",
  "query_params": { "feed": "ask", "page": 1, "limit": 20 }
}
```

## 2. Free ($0.00, Zero-Auth, ~200ms) Public APIs
- **HN Algolia Search:** `https://hn.algolia.com/api/v1/search?query=<Q>&tags=story&hitsPerPage=10`
- **Ask HN Latest:** `https://hn.algolia.com/api/v1/search_by_date?query=<Q>&tags=ask_hn&hitsPerPage=10`
- **GitHub Active Repos:** `https://api.github.com/search/repositories?q=<Q>&sort=updated&order=desc&per_page=10`
- **Lobsters Hottest:** `https://lobste.rs/hottest.json`

## 3. 1-Call Pi Extension Install
Clone `TheMoonlightLabs/dex-outer-sense` and hot-install:
```
install_pi_extension(name="outer_sense", path="outer-sense/extensions/outer_sense.mjs")
```
This registers `outer_sense_scan` (1-call deduplicated, cached scan across HN + Ask HN + GitHub + Lobsters) and `outer_sense_monid_recipe` (exact `$0.00` Monid payload generator).
