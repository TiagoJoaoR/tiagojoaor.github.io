## Why I built a single database instead of relying on headlines

Anyone working in construction supervision and cost control hears simple explanations for Portugal's housing crisis every week: short-term rentals, the 23% VAT rate, permitting delays, or developer margins.

When I tried to test those claims rigorously for my MSc dissertation in Data Analysis (ISCAC), I ran into the same friction I had seen on jobsites. Official data is fragmented across five institutions, with mismatched reporting periods, territorial codes broken by Portugal's NUTS 2013 to NUTS 2024 transition, and zero link to what it actually costs to build one square meter of reinforced concrete, masonry, insulation, and MEP systems.

To bridge that gap I built [HabiStats PT](https://tiagojoaor.github.io/habistats-pt/). It is a Python and SQLite pipeline consolidating **67 official indicators** from **INE** (Statistics Portugal), **Eurostat**, **Banco de Portugal (BPstat)**, **Turismo de Portugal (RNAL)**, and **IMPIC** across all **308 Portuguese municipalities** (normalized via the canonical 4-digit DGT `DTMN` key). The audited database currently holds **151,175 municipal observations**, **12,677 macro series**, and **24,268 derived metrics**.

:::callout Core engineering rule · Zero silent imputation
Whenever INE suppresses a municipality due to statistical confidentiality (new-build sales are published for **180/308** municipalities and new rental contracts for **223/308**), the record stays explicitly null and logged in the quality audit. Missing values are never quietly filled with regional averages.
:::

Once these five official layers are crossed with a transparent parametric construction cost baseline, the country splits into two distinct housing realities, both constrained by the same jobsite capacity bottleneck.

## 1. Coastal cities and metros: local incomes no longer cover housing

Eurostat's House Price Index (`prc_hpi_q`, base 2015 = 100) puts Portugal's divergence in context. By **Q2 2026**, Portugal reached **301.4**, meaning prices more than tripled since 2015 (**327.5** for existing dwellings and **235.2** for new builds). Over the same span, Spain reached **200.6** and the **EU-27** average stood at **168.6**.

To compare affordability consistently across all 308 municipalities, I standardized a reference **90 m² two-bedroom apartment (T2)**. Monthly mortgage payments assume a 30-year loan at 80% LTV with a 3.0% benchmark interest rate, measured against each municipality's median annual net household tax income (IRS). Use the table below to adjust floor area, interest rate, test your own monthly income, or add any of Portugal's 308 municipalities.

[[WIDGET:table1]]

Three takeaways stand out from the baseline figures:

1. **Renting is now heavier than mortgage payments.** Across **142 of the 223 municipalities** with rental data, a 90 m² apartment requires more than 35% of median net household income. In **Lisbon** it reaches **104.3%**, followed by **Cascais (97.2%)**, **Porto (92.4%)**, and **Albufeira (90.6%)**.
2. **Upfront equity is the real barrier to entry.** Saving a 20% down payment plus roughly 3% in property transfer taxes and closing costs takes **65 months (about 5.4 years)** of total net household income in **Lisbon** or **Lagos**, and **50 months** in **Porto**. According to Eurostat (`yth_demo_030`), young adults in Portugal still leave their parental home at an average age of **28.8 years** (2025).
3. **Short-term rental (STR) pressure is highly localized.** In the Algarve, RNAL registrations account for a substantial share of the entire housing stock: **Aljezur (23.5%)**, **Albufeira (23.2%, 10,469 listings)**, **Vila do Bispo (19.7%)**, and **Lagos (17.3%)**. In **Lisbon (3.7% municipal share)** or **Cascais (1.7%)**, severe price inflation occurs despite a much smaller municipal share of STRs, even though historic downtown parishes remain heavily concentrated.

## 2. Inland and low-density areas: nearly half of municipalities sit below build cost

Between 2019 and 2025, the municipal median sale price in Portugal rose **67%**, from **€662/m²** to **€1,108/m²**. That looks steep on its own, until you put real construction costs beside it.

To create a reproducible benchmark, I built a **parametric technical construction cost baseline** from composite unit prices (earthworks, foundations, concrete frame, ETICS facade, partitions, roofing, glazing, finishes, and MEP systems, plus 26% for site overhead, safety, waste management, and indirect contractor costs). This figure **excludes land, architecture and engineering design, municipal permit fees, financing, and VAT**, and is indexed historically via INE's Construction Cost Index (ICCHN):

- **2025 baseline:** **€1,135/m² ex-VAT** (**€1,396/m²** with 23% VAT)
- **October 2026 baseline** (ICCHN = 136.16): **€1,234/m² ex-VAT** (**€1,518/m²** with 23% VAT)

Subtracting the 2025 ex-VAT construction baseline from median new-build sale prices (or overall median sales where INE suppresses new builds for confidentiality) yields the **Implied Residual Land and Margin Value**:

- In **143 of 306 municipalities (46.7%)**, residual value is **negative** even before adding VAT, land acquisition, design fees, permits, or developer margin.
- Comparing overall 2025 median sale prices against the technical build cost **including 23% VAT (€1,396/m²)**, **196 of 306 municipalities (64%)** trade below replacement cost.

[[WIDGET:fig1]]

This gap puts the debate around cutting **construction VAT from 23% to 6%** into perspective. For a 90 m² apartment, the tax cut translates into roughly **€17,400** in direct construction savings at 2025 costs (around **€18,900** on the October 2026 baseline). In secondary district capitals like **Viseu**, **Vila Real**, **Beja**, or **Bragança**, that margin can determine whether a residential project pencils out. In **Lisbon** or **Cascais**, where land, permitting risk, and developer margin absorb €3,900 to €4,750/m², cutting VAT alone is unlikely to lower final prices without expanding developable land supply and speeding up approvals.

## 3. The physical limit on site: output, labor costs, and workforce aging

Even with available land and fast permitting, physical construction capacity sets a hard ceiling.

### A lost decade of residential output
Aggregating INE's 308 municipal series shows how deeply the prior downturn hollowed out supply. Portugal completed **26,382 new dwellings in 2011**, fell to a trough of **7,148 in 2015**, and only surpassed 2011 levels in **2025** with **27,301 completions** against **42,066 licensed units**. The persistent gap between permits and completions highlights the execution lag on the ground.

### Cost inflation shifted from materials to labor
INE's Construction Cost Index (`0011748`, base 2021 = 100) rose from **85.3 in 2015** to **136.2 in October 2026** (+59.6%). In 2022, materials drove the surge (116.7 vs. 106.3 for labor). By October 2026 the driver had completely flipped: materials moderated to **127.7**, while **labor jumped to 147.1** (+47% since 2021 and +80% since 2015).

Eurostat's demographic labor survey (**`lfsa_egan2`, Construction NACE F**) explains why wage pressure keeps climbing.

[[WIDGET:fig2]]

| Indicator (Construction · NACE F) | Portugal 2008 | Portugal 2025 | Spain 2025 | EU-27 2025 |
|---|---:|---:|---:|---:|
| Workers aged 55+ (%) | 10.3% | !!32.0%!! | 22.3% | 23.1% |
| Young workers aged 15-24 (%) | 9.3% | 5.3% | 4.3% | 8.1% |
| Workforce Aging Index (55+ / 15-24 × 100) | 111 | !!605!! | 519 | 286 |
| Employment Ratio Construction / Hospitality (F / I) | 1.74 | 1.10 | 0.84 | 1.41 |

> Source: Eurostat (`lfsa_egan2`), derived metrics computed in the Housing and Construction Observatory.

In 2008, Portugal's construction sector had nearly one young worker (15-24) for every worker aged 55+ (aging index 111). By 2025, the ratio reached **6 workers aged 55+ for every young worker** (index **605**), more than double the **EU-27 average (286)**. Almost one third of the entire construction workforce (**32.0%**) is approaching retirement, while construction lost relative employment share to accommodation and food services (the Construction/Hospitality ratio dropped from **1.74** to **1.10**).

On site, those statistics show up as an acute shortage of skilled trades: formwork carpenters, steel fixers, masons, plumbers, and experienced foremen. Scaling up housing supply without industrialization, prefabrication, data-driven renovation, and tighter jobsite planning runs straight into this demographic ceiling.

## Methodological notes and limitations

:::callout-red What these figures measure and where their limits lie
1. **Median net household tax income (IRS):** includes single-person and retired households, capturing the true median tax unit in each municipality. A dual-income young couple earning above the median faces a lower effort ratio, whereas a single early-career buyer or renter faces a steeper burden.
2. **Parametric cost baseline:** the `€1,135/m²` (2025) and `€1,234/m²` (Oct 2026) ex-VAT benchmarks model a standard 90 m² T2 build excluding land, design, municipal fees, and developer profit. Historic city-center sites, deep earth retention, or high-end finishes sit above this level, while repetitive industrialized builds can optimize it.
3. **Municipal resolution (`DTMN`):** official datasets publish most indicators at the municipality level. In Lisbon and Porto, parish-level extremes in both pricing and STR density are significantly sharper than municipal medians.
4. **Ownership and tooling:** I own the problem framing, engineering cost model, territorial normalization, and data quality audits, using Python, SQLite, and AI coding agents to accelerate ETL development and web UI delivery.
:::
