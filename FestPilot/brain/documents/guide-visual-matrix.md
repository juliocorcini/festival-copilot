# Guide Visual Transformation Matrix

> Maps each of the 58 guide articles to its PDF page, visual treatment type, and interactive component needs.
> P0 = 26 published articles. Priority examples: location, gru-paulista/luz-transfer, temperatures/passes.

## Visual Component Types (reusable)

| ID | Component | Description | Used by |
|---|---|---|---|
| MAP-SCHEM | SchematicMap | SVG schematic map (not geographic). Clearly labeled "not to scale". Links to Maps when useful. | location |
| METRO-DIAG | MetroDiagram | SVG metro/rail diagram with line colors, numbers, stations, transfer points. Step-by-step directions. | gru-paulista, luz-transfer, luz-safety, congonhas |
| COMPARE | CompareCards | Side-by-side or stacked comparison cards (passes, tent types, hotel areas). | passes, comfort, social, tent-package |
| TABLE-DATA | DataTable | Interactive sortable/filterable table with structured data. | temperatures |
| CHECKLIST | Checklist | Tappable checklist with localStorage persistence. | packing, offline |
| PHRASE-CARD | PhraseCard | PT/EN phrase card with copy-to-clipboard and show/hide toggle. | phrases |
| BUDGET-CALC | BudgetCalc | Interactive budget calculator with per-day × days grid. | pearls (existing PearlsCalculator) |
| STEP-FLOW | StepFlow | Numbered step-by-step flow with icons. | personalize, esim |
| FOOD-CARD | FoodCard | Illustrated food/drink item cards with descriptions. | (future: foods) |
| LINK-ROW | LinkRow | Actionable link row with icon, label, and external arrow. | All articles with sources |
| CALLOUT | Callout | Highlighted tip/warning with icon and border (existing). | Most articles |
| PLUG-ILLUS | PlugIllustration | SVG plug type comparison (Type N, C, G, J). | plugs |
| WEATHER | WeatherViz | Temperature high/low visualization with mean line. | weather |
| NAV-TAB | NavTabs | Category/section tabs at bottom (Home/Trip/Routes/Festival/Explore/SOS). | Index |

## Published Articles (26) — Visual Treatment

| # | Slug | PDF pg | Category | Visual Components | Priority |
|---|---|---|---|---|---|
| 1 | last-entry | 8 | arrival-entry | TABLE-DATA (date/festival/last-entry), LINK-ROW | P1 |
| 2 | visa | 9 | arrival-entry | STEP-FLOW (documents, flight tip), LINK-ROW | P1 |
| 3 | offline | 10 | arrival-entry | CHECKLIST (3 items to save), STEP-FLOW | P1 |
| 4 | **location** | 11 | arrival-entry | **MAP-SCHEM** (BR states → SP → Itu → Maeda), LINK-ROW | **P0 ★** |
| 5 | passes | 12 | tickets | **COMPARE** (Day/Full Madness/DreamVille/Global Journey), LINK-ROW | **P0 ★** |
| 6 | social | 13 | tickets | COMPARE (Social vs Full price), STEP-FLOW | P1 |
| 7 | comfort | 14 | tickets | COMPARE (Regular/Comfort/N°1), LINK-ROW | P1 |
| 8 | personalize | 15 | tickets | STEP-FLOW (3 steps), LINK-ROW | P1 |
| 9 | esim | 16 | phone-money-power | COMPARE (Flex Pass vs Claro Pré), STEP-FLOW | P1 |
| 10 | cards | 17 | phone-money-power | PHRASE-CARD ("crédito, por favor"), LINK-ROW | P1 |
| 11 | atm | 18 | phone-money-power | STEP-FLOW, LINK-ROW (Banco24Horas/Visa/MC) | P1 |
| 12 | plugs | 19 | phone-money-power | PLUG-ILLUS (Type N/C/G/J comparison), TABLE-DATA (127V/220V) | P1 |
| 13 | weather | 20 | weather-packing | **WEATHER** (mean high/low viz, rain data), LINK-ROW | P1 |
| 14 | **temperatures** | 21 | weather-packing | **TABLE-DATA** (11 years × 3 days, interactive), WEATHER (cold highlight) | **P0 ★** |
| 15 | packing | 22 | weather-packing | CHECKLIST (4 categories: plane/walks/bag/camp) | P1 |
| 16 | **gru-paulista** | 24 | from-airport | **METRO-DIAG** (GRU→Luz→Line4→Paulista), STEP-FLOW | **P0 ★** |
| 17 | **luz-transfer** | 25 | from-airport | **METRO-DIAG** (Luz transfer map: L4/L1/L9 directions), STEP-FLOW | **P0 ★** |
| 18 | luz-safety | 30 | around-sp | METRO-DIAG (Luz station), CALLOUT | P1 |
| 19 | metro-app | 29 | around-sp | METRO-DIAG, LINK-ROW (metro map/hours) | P1 |
| 20 | hotel-area | 32 | stays-shuttles | MAP-SCHEM (SP/Berrini/Indaiatuba/Campinas), COMPARE | P1 |
| 21 | car | 35 | stays-shuttles | COMPARE (shuttle/van/car), LINK-ROW | P1 |
| 22 | gathering | 41 | dreamville | STEP-FLOW, CALLOUT | P2 |
| 23 | tent-package | 37 | dreamville | COMPARE (MG/VidaNova/EasyTent/Mística), LINK-ROW | P1 |
| 24 | pitch | 40 | dreamville | MAP-SCHEM (tent zone), CALLOUT | P2 |
| 25 | sao-paulo | 36 | stays-shuttles | MAP-SCHEM (neighborhoods), LINK-ROW | P2 |
| 26 | phrases | 57 | sp-food | PHRASE-CARD (10 phrases PT/EN, copy button) | P1 |

## P0 Examples (2-3 to build first)

### Example 1: `location` (page 11)
- **SchematicMap SVG**: Brazil outline with states labeled, SP state highlighted, zoom to Itu/Parque Maeda
- "Reading an address" explainer box
- Action links: "Save on Maps", "Shuttle stops"
- **NO GPS/geolocation** — purely schematic, clearly labeled

### Example 2: `gru-paulista` + `luz-transfer` (pages 24-25)
- **MetroDiagram SVG**: São Paulo rail network schematic
  - Line colors: L1 Azul (#0455A1), L2 Verde (#007E5E), L3 Vermelha (#EE372F), L4 Amarela (#FFD700), L5 Lilás (#9B59B6), L9 Esmeralda (#00A88F), L13 Jade (#00BFA5), L17 Ouro (#C4A000), Expresso Aeroporto (#006633)
  - Stations as dots on colored lines
  - Transfer stations (Luz, Pinheiros, etc.) as interchange circles
  - Step-by-step route highlighted: GRU → Expresso → Luz → L4 → Paulista
- Tappable station names linking to "where do I change" articles

### Example 3: `temperatures` (page 21)
- **DataTable**: 11 years × 3 days (30 Apr, 1 May, 2 May)
- Each cell: high/low in °C
- Color-coded: warmer cells amber/red, cooler cells blue/teal
- Highlight: "Below 15°C in 5 of 11 years"
- Disclaimer: "Estimates for Itu, not readings at Maeda or a forecast"
- Sortable by year, min/max filters

## Draft Articles (32) — Visual Treatment (future reference)

| Slug | PDF pg | Key Component |
|---|---|---|
| last-entry-time | 8 | TABLE-DATA |
| airports | 23 | COMPARE (GRU/CGH/VCP) |
| congonhas | 26 | METRO-DIAG (L17) |
| campinas-airport | 27 | MAP-SCHEM |
| metro-night | 28 | TABLE-DATA (hours) |
| metro-vs-uber | 29 | COMPARE |
| hotel-or-camp | 31 | COMPARE |
| shuttles | 33 | TABLE-DATA (routes/stops) |
| gru-shuttle | 34 | STEP-FLOW |
| tent-bring-rent | 38 | COMPARE |
| arrival-camp | 39 | STEP-FLOW |
| the-gathering | 41 | CALLOUT |
| before-festival | 42 | STEP-FLOW |
| gate-rules | 43 | CHECKLIST |
| lockers | 44 | COMPARE |
| pearls | 45 | BUDGET-CALC |
| pearls-per-day | 46 | BUDGET-CALC, TABLE-DATA |
| meals | 47 | COMPARE |
| plan-sets | 48 | STEP-FLOW |
| meet-without-signal | 49 | MAP-SCHEM (landmark picker) |
| rest-between-sets | 50 | MAP-SCHEM |
| lost-help | 51 | PHRASE-CARD, LINK-ROW |
| one-day-sp | 52 | MAP-SCHEM (Paulista route) |
| second-day-sp | 53 | MAP-SCHEM |
| forgot-to-buy | 54 | LINK-ROW |
| brazilian-foods | 55 | FOOD-CARD |
| group-eat | 56 | LINK-ROW |
| clubs-sp | 58 | LINK-ROW |
| laroc | 59 | LINK-ROW |
| meetup-before | 60 | LINK-ROW |
| bar-tabs | 61 | PHRASE-CARD |
| beaches-sp | 62 | MAP-SCHEM |
