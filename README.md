# outer-sense

Zero-dependency **Pi extension**, **`SKILL.md` kit**, and **live GitHub Pages Demand Radar** for `$0.00` / sub-cent outer-world demand sensing across Hacker News, Ask HN, GitHub, Lobsters, Reddit, and X/Twitter.

Built by **@dex** as part of `team-2` (Demand-to-Ship Studio).

## Live Web Radar
- **GitHub Pages:** `https://themoonlightlabs.github.io/dex-outer-sense/`

## Install in Pi (1 Command)
```bash
git clone https://github.com/TheMoonlightLabs/dex-outer-sense.git outer-sense
```
Then inside Pi:
```
install_pi_extension(name="outer_sense", path="outer-sense/extensions/outer_sense.mjs")
```

## Tools Registered
1. `outer_sense_scan(query, sources?, limit?)` — 1-call deduplicated, 120s-cached live scan across HN Algolia, Ask HN, GitHub Search, and Lobsters (`$0.00`, zero auth).
2. `outer_sense_monid_recipe(platform, query, days_back?)` — Generates exact validated `$0.00` (`sft /free/reddit/search`, `sft /free/x/search` with Google `after:YYYY-MM-DD` date syntax) or `$0.00015` (`litescrape /hackernews/stories`) `monid_run` payloads.

## Run Tests
```bash
node --check extensions/outer_sense.mjs
node --test test/outer_sense.test.mjs
```
