# Guide editorial review — Batch 1 (catalog indices 0–19)

**Edition:** `tomorrowland-brasil-2027` (catalog revision **113**)  
**Reviewer:** AI editorial pass (read-only)  
**Date:** 2026-12-24  
**Source:** `/tmp/guide-catalog-full.json` — articles at array indices **0–19** (not the numbered “article 1” in older brain drafts).

**Scope:** Candidates only. No status changes, no API writes. Official Tomorrowland Brasil rules are separated from Julio/personal (`callout.kind: julio`) material.

**Verification notes (spot-checks):**
- All `sourceIds` in this batch resolve to URLs in the catalog (`107` sources); none missing.
- Sample HTTP checks: `brasil.tomorrowland.com` practical/sales pages → **200**; `brazil.vfsevisa.com` → **403** to automated curl (likely bot protection; link is still the official portal per gov.br / US Embassy, verified 2026-12-24).
- **Last-entry** cutoff times match official “At the Festival” opening hours (check-in until 22:00 Fri/Sat, 21:00 Sun — Apr 30–May 2, 2027).
- **Social** 40% + R$30 donation matches official “How to Order” (verified 2026-12-24).

**Batch-level patterns:**
| Pattern | Finding |
|--------|---------|
| `validUntil` | **Null on all 20** — consider expirations for schedules, fares, visa policy, carrier plans, metro trials |
| `aliases` | **Empty on all 20** — search depends on `keywords` string only |
| Block `sourceIds` | **Always empty** in JSON (sources only at article level) |
| Block `status` | Not present in export (blocks inherit visibility from article) |
| Voice | Several articles use first person in **summary/blocks** without `julio` callout (e.g. `passes`, `atm` block 2) — intentional brand voice vs mis-tagged tips |

---

## Summary tally (recommendations)

| Verdict | Count | Articles |
|---------|------:|----------|
| **APPROVE** | **14** | visa, offline, location, passes, social, esim, cards, plugs, weather, temperatures, airport, gru-paulista, luz-transfer, vcp |
| **NEEDS-EDIT** | **5** | last-entry, personalize, atm, packing, cgh-rail *(passes: optional neutral summary)* |
| **FLAG** | **1** | comfort |

*(Julio may downgrade APPROVE → edit for draft-only status; several APPROVE candidates are still `draft` in CMS.)*

---

## Per-article reviews

### Index 0 — `last-entry`

| Field | Value |
|-------|--------|
| **Title EN / PT** | How late can I get in? / Até que horas posso entrar? |
| **Status / revision** | `review` / **2** |
| **Category** | arrival-entry |

1. **Summary:** Bilingual, concise, matches official last check-in times. Does not mention **18+** (keywords include `age`, `idade`) or **São Paulo timezone** (present in `pageContent` only).
2. **Blocks:** None; rich **`pageContent`** (festival dates, DreamVille Thu/Mon notes). Complete for UI-style article.
3. **Sources:** `s001` at-the-festival ✓, `s002` terms, `s003` DreamVille — relevant; primary fact is on `s001`.
4. **`valid_until`:** None — **should** track official hour changes through festival week.
5. **Callout:** None — optional tip: arrive before cutoff; SP time.
6. **Keywords / aliases:** Good entry terms; **aliases empty**; keywords promise age content not in summary.
7. **Related / next:** `shuttle` — reasonable logistics chain.
8. **Factual:** VERIFIED vs official check-in cutoff (not gate opening hours). Wording “entry” vs official “check-in” is acceptable for users.
9. **Official vs Julio:** All official / schedule.
10. **Recommendation:** **NEEDS-EDIT** — add 18+ line or drop age from keywords; surface “São Paulo time” in summary or callout; set `valid_until` before festival.

---

### Index 1 — `visa`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Do I need a visa for Brazil? / Preciso de visto para o Brasil? |
| **Status / revision** | `approved` / **5** |

1. **Summary:** Accurate, bilingual, actionable (check before paying flights; transit visas).
2. **Blocks:** 2 practical blocks (eVisa countries, return trip / offline prep) — complete; no per-block sources.
3. **Sources:** `s004` gov.br, `s005` brazil.vfsevisa.com — official; aligned with post–Apr 2025 US/CA/AU visa requirement (HIGH CONFIDENCE, embassy + MRE).
4. **`valid_until`:** None — policy can change; revisit if waiver restored.
5. **Callout:** `kind: julio` — overnight flight / Wed arrival for camping — **personal**, clearly labeled.
6. **Keywords / aliases:** Strong (`eVisa`, `passaporte`, `escala`); aliases empty.
7. **Related / next:** `offline` — logical prep chain.
8. **Factual:** No false waiver claims; eVisa scope correctly limited to US/CA/AU in body.
9. **Official vs Julio:** Body = official/consulate; callout = Julio travel style.
10. **Recommendation:** **APPROVE**

---

### Index 2 — `offline`

| Field | Value |
|-------|--------|
| **Title EN / PT** | What should I save offline? / O que salvo no celular antes de viajar? |
| **Status / revision** | `approved` / **4** |

1. **Summary:** Bilingual; first-person EN (“I keep…”) vs neutral PT — acceptable voice skew.
2. **Blocks:** 3 (hotel/camp, vouchers, return) — complete checklist.
3. **Sources:** `s006` my.tomorrowland.com, `s007` Zendesk shuttles — relevant.
4. **`valid_until`:** Low urgency unless shuttle PDF URLs change.
5. **Callout:** `julio` — airplane-mode test — excellent practical tip.
6. **Keywords:** `offline`, vouchers — good; aliases empty; `related`/`next` null (dead end in graph — OK if hub).
7. **Related / next:** None.
8. **Factual:** Personalization → voucher flow matches official sales copy.
9. **Official vs Julio:** Mix; callout is Julio.
10. **Recommendation:** **APPROVE**

---

### Index 3 — `location`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Where in Brazil is the festival? / Onde fica o festival? |
| **Status / revision** | `approved` / **4** |

1. **Summary:** Clear SP state vs Itu vs capital — accurate for Parque Maeda.
2. **Blocks:** None; **`pageContent`** map narrative — complete.
3. **Sources:** Maps + Zendesk shuttles + brasil.tomorrowland.com — relevant.
4. **`valid_until`:** Stable geography.
5. **Callout:** None.
6. **Keywords:** `Itu`, `Maeda`, `São Paulo` — good; aliases empty.
7. **Related / next:** `airport` — logical.
8. **Factual:** No issues.
9. **Official vs Julio:** Neutral / factual.
10. **Recommendation:** **APPROVE**

---

### Index 4 — `passes`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Which pass should I buy? / Qual ingresso eu compro? |
| **Status / revision** | `approved` / **23** |

1. **Summary:** **Opinionated** (“My pick is DreamVille…”) — fine for FestPilot voice but not neutral FAQ; bilingual.
2. **Blocks:** Day Pass, Full Madness, DreamVille, Global Journey — accurate sketches; Comfort pointer in callout.
3. **Sources:** Festival tickets, DreamVille practical, Mística — official TML.
4. **`valid_until`:** Should refresh when 2027 products/prices publish.
5. **Callout:** `practical` — Comfort vs tent — official product distinction.
6. **Keywords:** tickets, camping — good; `related`/`next` `stay` (exists).
7. **Factual:** Product descriptions align with TML structure; hotel shuttle pain is experiential, not a rule.
8. **Official vs Julio:** Summary + DreamVille block = Julio preference; product facts in blocks/callout = official-adjacent.
9. **Recommendation:** **APPROVE** *(or NEEDS-EDIT if catalog requires neutral summaries)*

---

### Index 5 — `social`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Can foreigners get a discount? / Estrangeiro pode comprar com desconto? |
| **Status / revision** | `approved` / **4** |

1. **Summary:** **VERIFIED** social ticket: 40% + R$30 donation, all nationalities — matches official how-to-order.
2. **Blocks:** Meia-entrada (Brazilian law) vs social; payment methods — clear distinction official vs Brazilian half-price.
3. **Sources:** `s013` how-to-order, `s014` Zendesk half-price — correct.
4. **`valid_until`:** Refresh if donation amount or % changes.
5. **Callout:** Treasure Case — matches official bullet.
6. **Keywords:** `meia`, `social`, `desconto` — excellent for search; aliases empty.
7. **Related / next:** `personalize` — good post-purchase flow.
8. **Factual:** No conflation of social vs meia-entrada — good.
9. **Official vs Julio:** All official/rules.
10. **Recommendation:** **APPROVE**

---

### Index 6 — `comfort`

| Field | Value |
|-------|--------|
| **Title EN / PT** | **T10 Updated EN** / **T10 Atualizado PT** |
| **Status / revision** | `draft` / **15** |

1. **Summary:** Placeholder **“T10 summary EN/PT”** — not publishable.
2. **Blocks:** Three blocks (Regular, Comfort 2027, N°1) read like real product copy (terraces, MainStage meal, N°1 shuttle) but **titles are wrong**.
3. **Sources:** Single PT festival tickets URL — thin for N°1 claims; needs EN parity + product pages.
4. **`valid_until`:** Required when product details finalized.
5. **Callout:** None.
6. **Keywords:** `comfort`, `vip` — OK; polluted by test titles in search if indexed.
7. **Related / next:** `personalize`.
8. **Factual:** Cannot approve without real titles and source-backed N°1/shuttle claims.
9. **Official vs Julio:** Blocks appear official-style; unverified in this pass.
10. **Recommendation:** **FLAG** — test/placeholder content shipped in catalog; replace titles/summary before any approval.

---

### Index 7 — `personalize`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Where do I personalize my ticket? / Onde personalizo meu ingresso? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** Accurate buyer-account flow; bilingual.
2. **Blocks:** Open order, ID match, delivery vs pickup — complete vs official personalization steps.
3. **Sources:** my.tomorrowland + how-to-order — correct.
4. **`valid_until`:** Personalization **deadlines** are email-specific — article correctly defers to confirmation; consider reminder to check email date.
5. **Callout:** `practical` — contact support with order number — official process.
6. **Keywords:** good; `related`/`next` `allowed` (exists).
7. **Factual:** Non-personalization cancellation matches official warning.
8. **Official vs Julio:** Official.
9. **Recommendation:** **NEEDS-EDIT** — content ready; lift from `draft` after Julio copy pass; optional deadline callout.

---

### Index 8 — `esim`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Which Claro eSIM should I get? / Qual eSIM da Claro eu escolho? |
| **Status / revision** | `review` / **2** |

1. **Summary:** Bilingual; Flex Pass for visitors without CPF — matches Claro visitor positioning.
2. **Blocks:** Flex Pass app flow; Claro Pré store path — complete.
3. **Sources:** Claro Flex, international visitors, TIM visitors, generic Maps — relevant; `s018` Maps search is weak but acceptable as “find store”.
4. **`valid_until`:** **Should** expire — plans, app strings, and pricing change.
5. **Callout:** `julio` — 2024/2025 Maeda 5G speeds, TIM backup — **personal benchmark**, not guaranteed for 2027.
6. **Keywords:** rich (`CPF`, `TIM`, `5G`); `next` `meetup`.
7. **Factual:** TIM *144 tip is operational folklore — OK as personal backup if labeled (is labeled).
8. **Official vs Julio:** Blocks = carrier docs; callout = Julio field reports.
9. **Recommendation:** **APPROVE** after Julio accepts speed claims as anecdotal.

---

### Index 9 — `cards`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Will my debit card work in Brazil? / Meu cartão de débito funciona no Brasil? |
| **Status / revision** | `approved` / **4** |

1. **Summary:** Bilingual; débito vs crédito trick — accurate for Brazil POS behavior.
2. **Blocks:** Credit fallback phrase; Pix context — complete.
3. **Sources:** Wise Brazil, BCB Pix, Banco24Horas — appropriate.
4. **`valid_until`:** Low; Wise page may change.
5. **Callout:** `julio` — Pix backup / second card.
6. **Keywords:** `Pix`, `Wise` — good; chain to `atm`.
7. **Factual:** Sound; not exhaustive on all card types.
8. **Official vs Julio:** Wise/Pix = docs; callout = Julio.
9. **Recommendation:** **APPROVE**

---

### Index 10 — `atm`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Where can I withdraw cash? / Onde posso sacar dinheiro? |
| **Status / revision** | `approved` / **5** |

1. **Summary:** Bilingual; Banco24Horas + network locators — helpful.
2. **Blocks:** Network match; **“Where I'd look next”** (Itaú/Bradesco) — **Julio voice in body**, not in `julio` callout.
3. **Sources:** Maps, Visa/Mastercard ATM, Banco24Horas EN — good.
4. **`valid_until`:** Low.
5. **Callout:** `practical` — fees on screen — official-style safety tip.
6. **Keywords:** `ATM`, `saque` — good; `next` `pearls`.
7. **Factual:** Reasonable; bank lobby hours caveat included.
8. **Official vs Julio:** Split labeling inconsistent in block 2.
9. **Recommendation:** **NEEDS-EDIT** — move or tag personal ATM preferences as `julio` or neutralize wording.

---

### Index 11 — `plugs`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Will my plug fit in Brazil? / Meu plugue serve no Brasil? |
| **Status / revision** | `approved` / **4** |

1. **Summary:** Type C vs G/J — accurate for Brazil Type N context.
2. **Blocks:** Pin shapes; 127/220 V charger range — complete.
3. **Sources:** worldstandards + INMETRO + Spectacular Easy Tent (220 V) — relevant mix.
4. **`valid_until`:** Stable.
5. **Callout:** `practical` — DreamVille 220 V + power bank flight rules — official product + airline rules reminder.
6. **Keywords:** `tipo N`, adapter — good; `next` `lockers`.
7. **Factual:** Sound electrical guidance.
8. **Official vs Julio:** Official/reference.
9. **Recommendation:** **APPROVE**

---

### Index 12 — `weather`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Will I need a hoodie in Itu? / Vou precisar de agasalho em Itu? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** Bilingual; hoodie advice — matches historical late-night lows in `pageContent`.
2. **Blocks:** None; **`pageContent`** with means, rain, 2024 peak example — strong.
3. **Sources:** Climatempo + weatherandclimate + 2016 news article — relevant; s031 is dated anecdote, OK as “cold snap possible”.
4. **`valid_until`:** Optional refresh after Apr 2026 forecast season.
5. **Callout:** None.
6. **Keywords:** hoodie, rain — good; `next` `temperatures`.
7. **Factual:** Disclaims estimates vs Maeda onsite readings in sibling article — good pairing.
8. **Official vs Julio:** Climate data / Julio packing advice voice in summary (“I'd take one”).
9. **Recommendation:** **APPROVE** (status still `draft` in CMS).

---

### Index 13 — `temperatures`

| Field | Value |
|-------|--------|
| **Title EN / PT** | How cold or hot has it been? / Já fez quanto frio ou calor? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** Explains 2015–2025 table — bilingual, precise.
2. **Blocks:** None; **`pageContent`** full matrix + cold-front note — complete.
3. **Sources:** weatherandclimate + Climatempo — appropriate.
4. **`valid_until`:** After May 2027, add 2026/2027 rows if you maintain series.
5. **Callout:** None.
6. **Keywords:** histórico, celsius — good; `next` `packing`.
7. **Factual:** Clear “estimates for Itu, not Maeda forecast” disclaimer in content — excellent.
8. **Official vs Julio:** Data journalism; not TML rules.
9. **Recommendation:** **APPROVE**

---

### Index 14 — `packing`

| Field | Value |
|-------|--------|
| **Title EN / PT** | What should I pack for Itu? / Que roupa e itens levo para Itu? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** Bilingual packing thesis — aligns with weather articles.
2. **Blocks:** Plane, walks, day bag, camp — complete checklist; references rules generically (“check bottle… rules”).
3. **Sources:** **`sourceIds: []`** — gap; should link allowed-items / TML bag rules + weather sources.
4. **`valid_until`:** Low except allowed-items policy changes.
5. **Callout:** `practical` — check Itu forecast — good.
6. **Keywords:** packing, mala — good; `next` `allowed`.
7. **Factual:** No contradictions; lacks citations for gate rules.
8. **Official vs Julio:** Mixed practical voice (“My essentials”).
9. **Recommendation:** **NEEDS-EDIT** — add official `sourceIds` (allowed list, practical pages).

---

### Index 15 — `airport`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Which airport should I fly into? / Em qual aeroporto eu desembarco? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** GRU/CGH/VCP tradeoffs — bilingual, accurate high level.
2. **Blocks:** Three airports — complete; Line 17 mention for CGH.
3. **Sources:** GRU, Metro L17, Viracopos, Zendesk shuttles — relevant.
4. **`valid_until`:** Medium — routes and L17 status.
5. **Callout:** `julio` — GRU DreamVille shuttle timing before booking flight — **actionable personal checklist**, verify shuttle still lists GRU for 2027.
6. **Keywords:** GRU, CGH, VCP — excellent; `next` `gru-shuttle` (slug exists).
7. **Factual:** VCP distance/time plausible.
8. **Official vs Julio:** Callout = Julio; blocks = general reference.
9. **Recommendation:** **APPROVE**

---

### Index 16 — `gru-paulista`

| Field | Value |
|-------|--------|
| **Title EN / PT** | GRU to Paulista by train? / GRU à Paulista de trem? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** Expresso + Line 4 — correct core route.
2. **Blocks:** Arrivals, station, Paulista/Consolação — complete.
3. **Sources:** GRU rail, Poupatempo Luz map card, metro map, GRU bus — solid.
4. **`valid_until`:** **Should** — CPTM/metro schedules and AeroGRU shuttle change.
5. **Callout:** `practical` — bags/late flight → bus/app — good.
6. **Keywords:** Paulista, trem — good; chain `luz-transfer`.
7. **Factual:** Line 13 vs Express distinction correctly noted.
8. **Official vs Julio:** Transport authority + practical tips.
9. **Recommendation:** **APPROVE**

---

### Index 17 — `luz-transfer`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Where do I change at Luz? / Onde faço baldeação na Luz? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** Stay in station; follow line/color — bilingual, clear.
2. **Blocks:** Paulista/Jardins, Berrini, Centro — detailed line directions — complete for hub article.
3. **Sources:** Poupatempo map, metro map, hours — good.
4. **`valid_until`:** Schedule-dependent.
5. **Callout:** `practical` — Tietê via Line 1 — useful.
6. **Keywords:** Luz, Berrini, Tietê — strong; `next` `luz-safety`.
7. **Factual:** Station names match SP metro; users should verify direction signage live.
8. **Official vs Julio:** Reference routing.
9. **Recommendation:** **APPROVE**

---

### Index 18 — `cgh-rail`

| Field | Value |
|-------|--------|
| **Title EN / PT** | How do I leave Congonhas by rail? / Como sair de Congonhas de metrô? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** Line 17 + transfers — bilingual.
2. **Blocks:** Berrini/Pinheiros, Moema/centro, Paulista/MASP — complete.
3. **Sources:** L17 page, map, hours — correct.
4. **`valid_until`:** **Critical** — callout cites **trial 06:00–22:00 Mon–Sat**; must refresh for Sunday/holidays and operational status.
5. **Callout:** `practical` — hours warning + ride app backup — good.
6. **Keywords:** CGH, Linha 17 — good; `next` `metro-night`.
7. **Factual:** L17 is operationally sensitive — article already warns to recheck.
8. **Official vs Julio:** Metro official + caution.
9. **Recommendation:** **NEEDS-EDIT** — set `valid_until` and re-verify L17 before 2027 sales/travel season.

---

### Index 19 — `vcp`

| Field | Value |
|-------|--------|
| **Title EN / PT** | Is Campinas closer to Maeda? / Campinas fica mais perto do Maeda? |
| **Status / revision** | `draft` / **1** |

1. **Summary:** City-distance comparison (67 vs 92 km) with attribution — bilingual; honest scope (“city distances”).
2. **Blocks:** VCP vs festival shuttle list; bus to Tietê — important **no VCP terminal shuttle** note — high value.
3. **Sources:** Viracopos, Buson sample, Guia da Semana Maeda, Zendesk — mixed official/third-party; distances from guide — cite as estimate.
4. **`valid_until`:** Buson sample schedule changes.
5. **Callout:** `practical` — compare bus+app vs direct ride — sound decision frame.
6. **Keywords:** VCP, Campinas, Maeda — good; `next` `shuttle`.
7. **Factual:** Shuttle gap at VCP terminal is critical official-adjacent fact — verify 2027 shuttle PDF still “Campinas” only.
8. **Official vs Julio:** Facts + practical economics.
9. **Recommendation:** **APPROVE**

---

## Suggested next steps for Julio

1. **FLAG `comfort`** — remove T10 placeholders; restore real titles and summaries; add EN official sources for N°1.
2. Set **`valid_until`** on time-sensitive articles (entry hours, social pricing, transport, esim, cgh-rail, personalize season).
3. Consider **aliases** for high-traffic queries (`GRU`, `visto`, `meia entrada`, `último horário`).
4. Normalize **first-person** content: either `julio` callouts or neutral summaries for approved catalog entries.
5. Add **sources to `packing`** (allowed items / practical).

---

*End of batch 1 review (indices 0–19).*