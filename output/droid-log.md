# Droid on Nexus: build log

Every piece of RepoTour product code was written by Factory Droid running on Fireworks Nexus (`droid exec -m custom:nexus/auto`). Claude Code planned, reviewed, tested and committed.

| Time (UTC+7) | Task | Session id | Result |
|---|---|---|---|
| 2026-12-15 13:10 | Smoke test: reply READY | 32e99fe1-d16a-4914-8f53-2cfb9a3f39a0 | READY in 2.6 s |
| 2026-12-15 13:12 | 01 Scaffold, contracts, design tokens, landing | ea2fa234-ab70-4d06-b258-0608ae24c29f | Done in 5.6 min, 60 turns; typecheck, 12 tests, build pass |
| 2026-12-15 13:18 | 02 Ingest: refs HEAD, tarball, filters, imports, symbols, rank, cache, local source | dedf85c9-10ac-4fa5-b99e-6ae9157b3c21 | Done in 14.3 min, 155 turns; 67 tests; express 177 files 1.2 s, cache hit 21 ms |
| 2026-12-15 13:34 | 02b Ranking fix: ignore test imports, penalize CI/config | dedf85c9 (continued) | Done in 6 min; 76 tests; lib/*.js now top 10 |
