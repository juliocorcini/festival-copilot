# Reports Index

| Date | Slug | Summary |
|------|------|---------|
| 2026-07-13 | [app-readiness-audit](2026-07-13-app-readiness-audit.md) | Full app readiness audit: bugs, i18n gaps, UX issues, deferred features, technical debt. 14 screens with hardcoded English, 1 failing test, 120+ untranslated strings. |
| 2026-12-25 | [d1-query-growth-investigation](2026-12-25-d1-query-growth-investigation.md) | D1 read growth 380k→1.38M in 45min. Root cause: 4 client polling hooks (15-30s) + WS refetch fanout. Fix: tab dedup + visibility-aware polling (50-70% reduction). |
