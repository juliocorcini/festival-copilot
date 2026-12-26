# P0-01 Last Entry — DB Update Procedure

**Date**: 2026-12-26 | **Status**: Ready for Dave coordination  
**Edition**: `tomorrowland-brasil-2027` | **Slug**: `last-entry`

---

## Overview

The code patch (`EntryTimes.tsx`) is committed in branch `release/e2e-fixes-a-patches`.  
The DB text update must ship together with the code deploy. Dave coordinates the DB update via the admin UI.

---

## Step-by-Step CAS Procedure

### Step 1 — Read current revision

```
GET /admin/guides/tomorrowland-brasil-2027/articles/last-entry
x-admin-token: <token>
```

Note the `revision` field from the response. Example: `revision: 5`

### Step 2 — PUT update with CAS guard

```
PUT /admin/guides/tomorrowland-brasil-2027/articles/last-entry
x-admin-token: <token>
Content-Type: application/json
```

Body:
```json
{
  "expectedRevision": <CURRENT_REVISION>,
  "summaryEn": "Entry times and hours for each festival day. Official sources currently differ on the latest entry — plan to arrive before 9 pm until the organiser clarifies.",
  "summaryPt": "Horários e entrada para cada dia de festival. As informações oficiais divergem sobre a última entrada — planeje chegar antes das 21h até confirmação da organização.",
  "calloutKind": "official",
  "calloutTitleEn": "Entry time discrepancy",
  "calloutTitlePt": "Divergência de horário de entrada",
  "calloutTextEn": "The festival info page states check-in until 22:00 Fri/Sat and 21:00 Sun. However, the 2027 Terms & Conditions (Annex 1.1.2–1.1.3) state entry until 20:59. Plan conservatively: arrive before 21:00 every day.",
  "calloutTextPt": "A página de informações do festival indica check-in até 22h sex/sáb e 21h dom. Porém os Termos e Condições 2027 (Anexo 1.1.2–1.1.3) estabelecem ingresso até 20:59. Planejamento conservador: chegue antes das 21h todos os dias.",
  "pageContentEn": "[\"PARQUE MAEDA — Itu, São Paulo\",\"Festival hours: 13:00–01:00 (Fri/Sat), 13:00–00:00 (Sun)\",\"Last entry: Plan to arrive before 21:00 (sources differ — see callout)\",\"DreamVille checkout: Monday 03 MAY by noon\"]",
  "pageContentPt": "[\"PARQUE MAEDA — Itu, São Paulo\",\"Horário do festival: 13:00–01:00 (sex/sáb), 13:00–00:00 (dom)\",\"Última entrada: Planeje chegar antes das 21h (fontes divergem — veja aviso)\",\"Saída do DreamVille: segunda 03/05 até meio-dia\"]"
}
```

**Expected response**: 200 OK with new revision = `CURRENT_REVISION + 1`

**If 409 Conflict**: Someone edited the article concurrently. Re-do Step 1 to get fresh revision, then retry Step 2.

### Step 3 — Readback verification

```
GET /admin/guides/tomorrowland-brasil-2027/articles/last-entry
```

Verify:
- [ ] `revision` incremented by 1
- [ ] `summaryEn` / `summaryPt` updated with discrepancy wording
- [ ] `calloutKind` = `"official"` 
- [ ] `calloutTitleEn` = `"Entry time discrepancy"`
- [ ] `pageContentEn` / `pageContentPt` updated with conservative 21:00 wording
- [ ] `status` = `"review"` (auto-demoted from approved due to content edit)

### Step 4 — Re-approve

```
POST /admin/guides/tomorrowland-brasil-2027/articles/last-entry/approve
x-admin-token: <token>
Content-Type: application/json

{ "expectedRevision": <NEW_REVISION_FROM_STEP_3> }
```

**Expected**: 200 OK, `status` = `"approved"`

### Step 5 — Final readback

```
GET /admin/guides/tomorrowland-brasil-2027/articles/last-entry
```

Verify:
- [ ] `status` = `"approved"`
- [ ] 52 public articles remain (this was already approved, so count stays 52)
- [ ] All content matches the approved correction

---

## Rollback Procedure (if something goes wrong)

### Option A — Restore previous version
If the article had a previous version saved, PUT the previous content back using the same CAS flow (Steps 1-4).

### Option B — Restore to draft
```
POST /admin/guides/tomorrowland-brasil-2027/articles/last-entry/restore
x-admin-token: <token>
Content-Type: application/json

{ "expectedRevision": <CURRENT_REVISION> }
```

This demotes to `draft` (hides from public) while the content is fixed.

---

## What This Changes (ONLY these fields)

| Field | Before | After |
|-------|--------|-------|
| `summaryEn/Pt` | Generic entry times | Adds discrepancy warning |
| `calloutKind` | (none) | `official` |
| `calloutTitle*` | (none) | "Entry time discrepancy" |
| `calloutText*` | (none) | Detailed explanation with T&C reference |
| `pageContent*` | Lists 22:00 | Lists conservative 21:00 with note |

**NOT changed**: title, slug, category, sources, evidence, validUntil, templateType/Payload.

---

## Coordination Timeline

1. ✅ Code patch committed (`EntryTimes.tsx` — 22:00→21:00 + disclaimer callout)
2. ⬜ Release4 CI final SHA green + Dave QA approval
3. ⬜ Deploy code (Workers + Pages)
4. ⬜ Dave applies DB update via admin UI (Steps 1-5 above)
5. ⬜ Verify public guide shows updated content (both languages)
