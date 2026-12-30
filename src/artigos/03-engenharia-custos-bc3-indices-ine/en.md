The same shortcut happens in almost every estimating team when an older project comes back for a quick refresh: take a bill of quantities from 2022 or 2023, multiply the bottom line by a single headline inflation factor, and send out the bid.

On real jobsites, that shortcut hides an expensive structural mistake. Look at the official **New Housing Construction Cost Index (ICCHN)** published by Portugal's National Statistics Institute (INE) over the past **322 months (January 2000 to October 2026)**, and it becomes obvious that materials and labor neither move at the same pace nor peak in the same years.

To solve that workflow cleanly without relying on fragile spreadsheets or losing supplier quote history, I built the deterministic engine behind [AEC Cost Engine](https://tiagojoaor.github.io/aec-cost-engine/).

:::callout Note on public official data vs. BYOD edition
The internal engine handles more than 10,600 composite items and 66,000 breakdown lines. To respect third-party intellectual property and supplier confidentiality, this article and the public release (`aec-cost-engine`) include zero proprietary price books or real vendor quotes: they rely exclusively on the **official public INE series (`varcd=0011748`)**, aggregate structural metrics, and generic parametric profiles for live simulation.
:::

## 1. Two separate shocks: why a single inflation factor distorts bids

Between January 2000 and October 2026 (Base `2021 = 100`), the headline ICCHN index rose from `65.28` to `136.16` (**+108.6%**). Yet that blended average hides a wide divergence between the two main cost drivers of any construction project:

- **Materials:** `73.89` → `127.66` (**+72.8%** over 26 years).
- **Labor:** `52.96` → `147.06` (**+177.7%** over 26 years).

The split becomes even sharper when you divide the post-pandemic years into two distinct phases:

1. **First shock (Jan 2021 to Jun 2022):** supply-chain and energy bottlenecks drove materials up **+23.8%**, while labor moved only **+10.8%** (headline `+18.1%`).
2. **Second shock (Jun 2022 to Oct 2026):** materials cooled to **+8.0%** over more than four years, while severe site labor shortages pushed labor up **+38.0%** (headline `+20.4%`).

In practice, updating a bid by the headline index only lands accurately by coincidence on a project matching the exact national mix. On a **labor-heavy interior refurbishment** (e.g., `62%` labor and `24%` materials), using a single headline multiplier systematically underprices execution cost between 2022 and 2026.

Explore the full **322-month official INE series** below and pick any base and target month to inspect the real gap between Materials, Labor, and Total.

[[WIDGET:fig1]]

## 2. Real bid impact: split recalculation by resource breakdown

For open-book cost control or rapid bid refreshes, a budget cannot be a flat list of lump-sum prices. Each composite item should preserve its explicit breakdown:

- **Materials (`mt*`)** indexed by the ICCHN materials factor (or overridden with a local supplier quote).
- **Labor (`mo*`)** indexed by the ICCHN labor factor (or overridden with your crew or subcontractor hourly rate).
- **Equipment and other (`mq*`)** indexed by the headline factor.
- **Indirect/percentage site charges (`%`)** always recalculated last against the **updated direct subtotal**, exactly as implemented in the engine's `recalcular_artigo` function.

In the interactive simulator below, pick a generic construction profile (or edit the material, labor, and equipment shares directly), choose any two months between `2000-01` and `2026-10`, and optionally test a local supplier quote override. Watch the gap between a **single headline multiplier** and a **split breakdown update**.

[[WIDGET:table1]]

:::callout-red Practical site lesson
Between June 2022 and October 2026, updating a labor-intensive refurbishment job using the headline index instead of a split resource breakdown creates a negative estimating gap that eats straight into margin before mobilization even begins.
:::

## 3. Why the data layer runs on SQLite WAL, FTS5, and triggers

Anyone applying AI and automation to civil engineering learns one rule early: **an LLM should never do cost arithmetic or invent unit prices**. Deterministic work (quantities, yields, taxes, supplier quotes, and official indices) belongs in a fast, auditable relational database.

Inside `AEC Cost Engine`, everything runs locally in pure Python and SQLite (`PRAGMA user_version = 3`) with zero heavy dependencies and no external database server:

- **Multi-area isolation (`uid = area:codigo`):** stores *New Build*, *Refurbishment*, *Urban Spaces*, and external `.BC3` catalogs inside one file with zero code collisions.
- **WAL mode + `ManagedConnection`:** enables `PRAGMA journal_mode = WAL`, `foreign_keys = ON`, and `busy_timeout = 5000` so connections close reliably and reads stay responsive during imports.
- **Instant FTS5 search with BM25 ranking:** a virtual table kept synchronized by **3 triggers** (`artigos_ai`, `artigos_ad`, `artigos_au`) across area, code, title, description, and chapter hierarchy.
- **Immutable override audit log (`precos_locais_audit`):** every time a local supplier rate is inserted, updated, or deleted, **3 SQLite triggers** log the action (`INSERT`, `UPDATE`, `DELETE`), previous value, new value, supplier name, and UTC timestamp. No margin adjustment vanishes without a trail.

## 4. The leverage effect of a normalized resource catalog (`v_unitarios`)

The biggest operational gap between an Excel estimate and a relational engine shows up the moment a new labor rate or ready-mix quote arrives. Instead of hunting through dozens of worksheets, the SQL view `v_unitarios` consolidates every unique simple resource and links it to all composite items referencing it.

Aggregate metrics from our internal database show that leverage clearly:

[[WIDGET:fig2]]

The sharpest multiplier sits in labor: just **125 simple labor resources** power **19,204 breakdown lines**. Updating a single hourly labor rate immediately cascades through an average of **153.6 composite items** in a consistent, audited step. Materials (`6,437` unique items) average `4.7` items per resource, making selective vendor overrides (`precos_locais`) essential without disturbing the rest of the catalog.

## 5. Real interoperability: parsing FIEBDC-3 (`.BC3`) without proprietary software

Across Portugal and Spain, much of the estimating ecosystem still exchanges price books and bills of quantities in **FIEBDC-3 (`.BC3`)**. Even though it is plain text, real-world files carry classic traps that break naive scripts: legacy DOS (`CP850` / `CP437`) or Windows ANSI (`CP1252`) encodings, multi-scope prices separated by backslashes (`\`), and continuous breakdown triplets.

The `importar_bc3.py` module parses the format natively using Python's standard library:

1. **Automatic charset detection:** tries `UTF-8` (with or without BOM), inspects the `~V` header on decode failure to catch `CP850`/`CP437`, and falls back safely to `CP1252`.
2. **Structured parsing of `~V`, `~C`, `~T`, and `~D` records:** extracts version metadata, concepts/units/prices, long technical specifications, and `child\factor\yield` decomposition triplets.
3. **Automatic chapter hierarchy:** walks root (`##`) and chapter (`#`) nodes to map chapter, subchapter, and sub-subchapter before writing into an isolated `bc3_<source>` namespace.
4. **Native FIEBDC-3 classification:** maps `1` to `mao_de_obra` (labor), `2` to `maquinaria` (equipment), `3` to `material`, `4`/`5` to `residuos` (waste), and `%` to indirect percentage charges.

On top of this layer, the local web server (`ThreadingHTTPServer` bound to `127.0.0.1`) enforces defensive hardening against XSS, CSRF, `Host` spoofing, CSP issues, and oversized payloads, backed by an automated test suite (`tests/`) covering migrations, recalculation, `.BC3` parsing, CSV sanitization, and HTTP security.

## Takeaways from this architecture

Before attaching AI agents to construction estimating or cost control, make sure the deterministic foundation is solid: an official index series synced by API (INE ICCHN), normalized relational breakdowns, immutable quote overrides, and open interoperability (`.BC3`).

Once that layer is reliable, AI stops guessing numbers and focuses on where it actually adds value: searching, summarizing context, flagging anomalies, and explaining variances on top of math that always reconciles.

You can test the live `.BC3` parser and inspect the official ICCHN series inside the sanitized [AEC Cost Engine](https://tiagojoaor.github.io/aec-cost-engine/) lab.
