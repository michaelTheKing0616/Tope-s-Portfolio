# Independent Wikipedia golden expected files

The files `squad.expected.json` beside each committed `page.html` are **not** generated from
`packages/pipeline` parsers. They are produced by:

```bash
node tests/fixtures/wikipedia/scripts/build-independent-golden.mjs
```

That script uses **Cheerio only** with explicit table rules documented in its header:

- Club seasons: squad sections (headings matching “squad”), skip transfer/loan/staff tables, read player links and stat cells with the same `43(7)` / `43+7` appearance rules as a human would.
- Tournaments: nation `h2`/`h3` sections with international squad tables (player, pos, caps).

After intentional parser changes, update expectations by re-running the script and reviewing the diff.
Human reviewers should treat mismatches between parser tests and this script as parser bugs unless the HTML extraction rules were wrong.