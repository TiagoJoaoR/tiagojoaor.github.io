(function () {
  const DATA = window.__ARTICLE_DATA__;
  if (!DATA) return;

  // Tuple indices in DATA.muns:
  // 0: dtmn, 1: nome, 2: v25, 3: n25, 4: v24, 5: r24, 6: irs24, 7: alPct, 8: refRes25
  const byCode = Object.create(null);
  const byNameNorm = Object.create(null);
  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  DATA.muns.forEach((m) => {
    byCode[m[0]] = m;
    byNameNorm[norm(m[1])] = m[0];
  });

  const munLabel = (name, lang) => (lang === "en" && name === "Lisboa" ? "Lisbon" : name);

  const fmtInt = (v, lang) => {
    if (v === null || v === undefined || Number.isNaN(v)) return "-";
    const s = Math.round(v).toString();
    const sep = lang === "en" ? "," : ".";
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  };
  const fmtDec = (v, dec, lang) => {
    if (v === null || v === undefined || Number.isNaN(v)) return "-";
    const s = Number(v).toFixed(dec);
    return lang === "en" ? s : s.replace(".", ",");
  };
  const fmtEurM2 = (v, lang, signed = false) => {
    if (v === null || v === undefined || Number.isNaN(v)) return "-";
    const sign = signed ? (v > 0 ? "+" : v < 0 ? "-" : "") : v < 0 ? "-" : "";
    const absStr = fmtInt(Math.abs(v), lang);
    return lang === "en" ? `${sign}€${absStr}/m²` : `${sign}${absStr} €/m²`;
  };
  const fmtEur = (v, lang) => {
    const s = fmtInt(v, lang);
    return lang === "en" ? `€${s}` : `${s} €`;
  };

  function monthlyAnnuity(principal, annualRatePct, years = 30) {
    const r = annualRatePct / 100 / 12;
    const n = years * 12;
    if (r <= 0) return principal / n;
    const f = Math.pow(1 + r, n);
    return (principal * (r * f)) / (f - 1);
  }

  const state = {
    area: 90,
    rate: 3.0,
    incomeMode: "irs",
    customIncome: 2200,
    sortCol: "v25",
    sortDir: -1,
    tableCodes: DATA.anchors.slice(),
    customTableCodes: new Set(),

    costBase: 1135.24,
    vat: 0,
    barCodes: DATA.bar_anchors.slice(),
    customBarCodes: new Set(),
    hoveredBarCode: null,

    showSeries: { pt55: true, eu55: true, es55: false, pt15: true },
    agingHoverIdx: DATA.aging.years.length - 1,

    icchnMode: "index",
    showIcchnTotal: false,
    icchnHoverIdx: DATA.icchn.total.length - 1,
  };

  function ensureDatalist() {
    if (document.getElementById("muns-308-list")) return;
    const dl = document.createElement("datalist");
    dl.id = "muns-308-list";
    DATA.muns
      .slice()
      .sort((a, b) => a[1].localeCompare(b[1], "pt"))
      .forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m[1];
        dl.appendChild(opt);
      });
    document.body.appendChild(dl);
  }

  const I18N = {
    pt: {
      tKicker: "Tabela Interativa · Simulador 308 Municípios",
      tArea: "Área",
      tRate: "Juro (30a · 80% LTV)",
      tInc: "Rendimento",
      tIncIrs: "Mediana IRS",
      tIncCustom: "Personalizado",
      tMonthly: "€/mês líq.",
      tAddPh: "+ Adicionar concelho (308)...",
      tReset: "Repor",
      cols: [
        { k: "nome", l: "Município" },
        { k: "v25", l: "Venda 2025 (€/m²)" },
        { k: "n25", l: "Novo 2025 (€/m²)" },
        { k: "r24", l: "Renda 2024 (€/m²)" },
        { k: "esfC", l: "Esforço Compra" },
        { k: "esfR", l: "Esforço Renda" },
        { k: "ent", l: "Entrada (meses)" },
        { k: "al", l: "Pressão AL" },
      ],
      moShort: "m",
      tNoteIrs: (a, r) =>
        `Fontes: INE (vendas 2024/2025, rendas e IRS líquido 2024, Censos 2021), BPstat e RNAL (2026). Simulação ativa: ${a} m², crédito 30 anos (80% LTV) a ${fmtDec(r, 1, "pt")}%, sobre o par auditado Vendas/IRS 2024. Clique nos cabeçalhos para ordenar.`,
      tNoteCustom: (a, r, inc) =>
        `Simulação personalizada: ${a} m², crédito 30 anos (80% LTV) a ${fmtDec(r, 1, "pt")}%, sobre vendas de 2025 e rendimento líquido de ${fmtEur(inc, "pt")}/mês. Clique nos cabeçalhos para ordenar.`,

      f1Kicker: "Figura 01 · Simulador da Equação de Obra Nova (306 Municípios)",
      f1Title: "Valor Residual Implícito do Solo + Licenças + Margem",
      f1Cost: "Custo técnico s/IVA",
      f1Vat: "IVA construção",
      f1Vat0: "0% (s/IVA)",
      f1Vat6: "6% (Reduzido)",
      f1Vat23: "23% (Normal)",
      f1P25: "Base 2025",
      f1P26: "Out. 2026",
      f1PCpx: "Complexa",
      f1AddPh: "+ Comparar concelho...",
      f1StatEff: "Custo obra efetivo",
      f1StatNeg: "Concelhos c/ valor residual < 0",
      f1StatVatSave: "Poupança IVA 23%→6% (T2 90 m²)",
      f1NegTag: "negativo",
      f1TightTag: "folga curta",
      f1HoverHint: "Passe o rato ou toque numa barra para ver o detalhe de cálculo.",
      f1HoverTpl: (name, sale, eff, res) =>
        `<strong>${name}</strong>: venda de referência ${fmtEurM2(sale, "pt")} − custo obra ${fmtEurM2(eff, "pt")} = <strong>${fmtEurM2(res, "pt", true)}</strong> para solo, projetos, licenças e margem.`,
      f1Cap:
        "Cálculo sobre os 306 municípios com vendas INE 2025 (habitação nova quando disponível, venda total onde omitida por segredo estatístico) menos o custo de obra selecionado acima.",

      f2Kicker: "Figura 02 · Exploração Interativa do Gargalo de Estaleiro",
      f2Title: "Envelhecimento da Mão de Obra (2008-2025) & Inversão do ICCHN (2015-Out. 2026)",
      f2LeftTitle: "Trabalhadores na Construção por Escalão (%)",
      f2RightTitle: "ICCHN INE: Mão de Obra vs. Materiais",
      f2S_pt55: "PT ≥55",
      f2S_eu55: "UE-27 ≥55",
      f2S_es55: "ES ≥55",
      f2S_pt15: "PT 15-24",
      f2ModeIdx: "Índice (2021=100)",
      f2ModePct: "Var. desde 2015 (%)",
      f2ShowTot: "+ Total",
      f2IdxWord: "Índice PT",
      f2Mo: "Mão de Obra",
      f2Mat: "Materiais",
      f2Tot: "Total",
      f2Cap:
        "Mova o cursor ou toque sobre qualquer ano para inspecionar os valores exatos. Fontes: Eurostat lfsa_egan2 (NACE F, 2008-2025) e INE ICCHN 0011748 (médias anuais 2015-2025 e outubro de 2026).",
    },
    en: {
      tKicker: "Interactive Table · 308 Municipalities Simulator",
      tArea: "Floor area",
      tRate: "Rate (30y · 80% LTV)",
      tInc: "Income",
      tIncIrs: "Median IRS",
      tIncCustom: "Custom",
      tMonthly: "€/mo net",
      tAddPh: "+ Add municipality (308)...",
      tReset: "Reset",
      cols: [
        { k: "nome", l: "Municipality" },
        { k: "v25", l: "Sale 2025 (€/m²)" },
        { k: "n25", l: "New 2025 (€/m²)" },
        { k: "r24", l: "Rent 2024 (€/m²)" },
        { k: "esfC", l: "Buy Effort" },
        { k: "esfR", l: "Rent Effort" },
        { k: "ent", l: "Down Pmt (mo)" },
        { k: "al", l: "STR Share" },
      ],
      moShort: "mo",
      tNoteIrs: (a, r) =>
        `Sources: INE (2024/2025 sales, 2024 rents & net IRS income, 2021 Census), BPstat, and RNAL (2026). Active setup: ${a} m², 30-year mortgage (80% LTV) at ${fmtDec(r, 1, "en")}%, paired 2024 sales/IRS baseline. Click column headers to sort.`,
      tNoteCustom: (a, r, inc) =>
        `Custom scenario: ${a} m², 30-year mortgage (80% LTV) at ${fmtDec(r, 1, "en")}%, using 2025 sales and custom net income of ${fmtEur(inc, "en")}/month. Click column headers to sort.`,

      f1Kicker: "Figure 01 · New-Build Economics Simulator (306 Municipalities)",
      f1Title: "Implied Residual Value for Land, Permits & Margin",
      f1Cost: "Build cost ex-VAT",
      f1Vat: "Construction VAT",
      f1Vat0: "0% (ex-VAT)",
      f1Vat6: "6% (Reduced)",
      f1Vat23: "23% (Standard)",
      f1P25: "2025 Base",
      f1P26: "Oct 2026",
      f1PCpx: "Complex",
      f1AddPh: "+ Compare municipality...",
      f1StatEff: "Effective build cost",
      f1StatNeg: "Municipalities w/ residual < 0",
      f1StatVatSave: "VAT 23%→6% savings (90 m² T2)",
      f1NegTag: "negative",
      f1TightTag: "tight margin",
      f1HoverHint: "Hover or tap any bar to inspect the exact calculation.",
      f1HoverTpl: (name, sale, eff, res) =>
        `<strong>${name}</strong>: benchmark sale ${fmtEurM2(sale, "en")} − build cost ${fmtEurM2(eff, "en")} = <strong>${fmtEurM2(res, "en", true)}</strong> left for land, design, permits, and margin.`,
      f1Cap:
        "Computed across all 306 municipalities with INE 2025 sales (new builds where published, total sales where suppressed for confidentiality) minus the active build cost above.",

      f2Kicker: "Figure 02 · Interactive Jobsite Bottleneck Explorer",
      f2Title: "Workforce Aging (2008-2025) & Cost Index Inversion (2015-Oct 2026)",
      f2LeftTitle: "Construction Workers by Age Group (%)",
      f2RightTitle: "INE ICCHN: Labor vs. Materials",
      f2S_pt55: "PT 55+",
      f2S_eu55: "EU-27 55+",
      f2S_es55: "ES 55+",
      f2S_pt15: "PT 15-24",
      f2ModeIdx: "Index (2021=100)",
      f2ModePct: "Change vs 2015 (%)",
      f2ShowTot: "+ Total",
      f2IdxWord: "PT Aging Index",
      f2Mo: "Labor",
      f2Mat: "Materials",
      f2Tot: "Total",
      f2Cap:
        "Hover or tap any year to inspect exact values. Sources: Eurostat lfsa_egan2 (NACE F, 2008-2025) and INE ICCHN 0011748 (annual averages 2015-2025 plus October 2026).",
    },
  };

  // ==================== WIDGET 1: INTERACTIVE TABLE ====================
  function computeRow(m) {
    const saleForCalc = state.incomeMode === "custom" ? (m[2] ?? m[4]) : (m[4] ?? m[2]);
    const monthlyInc =
      state.incomeMode === "custom"
        ? Math.max(100, state.customIncome)
        : m[6]
          ? m[6] / 12
          : null;

    let esfC = null;
    let ent = null;
    if (saleForCalc && monthlyInc) {
      const price = saleForCalc * state.area;
      const pmt = monthlyAnnuity(price * 0.8, state.rate, 30);
      esfC = (pmt / monthlyInc) * 100;
      ent = (price * 0.23) / monthlyInc;
    }
    let esfR = null;
    if (m[5] && monthlyInc) {
      esfR = ((m[5] * state.area) / monthlyInc) * 100;
    }
    return {
      code: m[0],
      nome: m[1],
      v25: m[2],
      n25: m[3],
      r24: m[5],
      esfC,
      esfR,
      ent,
      al: m[7],
      isCustom: state.customTableCodes.has(m[0]),
    };
  }

  function mountTableWidget(host) {
    const lang = host.getAttribute("data-wlang") || "pt";
    const T = I18N[lang];
    host.innerHTML = `
      <div class="ix-panel">
        <div class="ix-head">
          <span class="fig-kicker">${T.tKicker}</span>
          <button type="button" class="ix-reset" data-act="reset-table">${T.tReset}</button>
        </div>
        <div class="ix-controls">
          <label class="ix-ctrl">
            <span>${T.tArea}: <strong data-lbl="area">${state.area} m²</strong></span>
            <input type="range" min="45" max="150" step="5" value="${state.area}" data-bind="area" />
          </label>
          <label class="ix-ctrl">
            <span>${T.tRate}: <strong data-lbl="rate">${fmtDec(state.rate, 1, lang)}%</strong></span>
            <input type="range" min="2.0" max="6.0" step="0.1" value="${state.rate.toFixed(1)}" data-bind="rate" />
          </label>
          <div class="ix-ctrl ix-ctrl-seg">
            <span>${T.tInc}</span>
            <div class="ix-seg">
              <button type="button" data-inc="irs">${T.tIncIrs}</button>
              <button type="button" data-inc="custom">${T.tIncCustom}</button>
            </div>
          </div>
          <label class="ix-ctrl ix-ctrl-sm" data-inc-box style="display:none;">
            <span>${T.tMonthly}</span>
            <input type="number" min="500" max="20000" step="100" value="${state.customIncome}" data-bind="customIncome" class="ix-num" />
          </label>
          <div class="ix-ctrl ix-ctrl-search">
            <span>&nbsp;</span>
            <input type="text" list="muns-308-list" placeholder="${T.tAddPh}" class="ix-search" data-add="table" />
          </div>
        </div>
        <div data-t-output></div>
      </div>
    `;

    host.querySelectorAll("input[data-bind]").forEach((inp) => {
      const k = inp.getAttribute("data-bind");
      inp.addEventListener("input", (e) => {
        const val = parseFloat(e.target.value);
        if (!Number.isNaN(val)) {
          state[k] = val;
          syncAllTables(inp);
        }
      });
    });

    host.querySelectorAll("button[data-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.incomeMode = btn.getAttribute("data-inc");
        syncAllTables(null);
      });
    });

    const addInp = host.querySelector('input[data-add="table"]');
    if (addInp) {
      const tryAdd = () => {
        const code = byNameNorm[norm(addInp.value)];
        if (code) {
          if (!state.tableCodes.includes(code)) {
            state.tableCodes.push(code);
            state.customTableCodes.add(code);
          }
          addInp.value = "";
          syncAllTables(null);
        }
      };
      addInp.addEventListener("change", tryAdd);
      addInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          tryAdd();
        }
      });
    }

    host.querySelector('[data-act="reset-table"]').addEventListener("click", () => {
      state.area = 90;
      state.rate = 3.0;
      state.incomeMode = "irs";
      state.customIncome = 2200;
      state.sortCol = "v25";
      state.sortDir = -1;
      state.tableCodes = DATA.anchors.slice();
      state.customTableCodes.clear();
      syncAllTables(null);
    });
  }

  function updateTableView(host, activeInput) {
    const lang = host.getAttribute("data-wlang") || "pt";
    const T = I18N[lang];

    host.querySelector('[data-lbl="area"]').textContent = `${state.area} m²`;
    host.querySelector('[data-lbl="rate"]').textContent = `${fmtDec(state.rate, 1, lang)}%`;
    const areaInp = host.querySelector('input[data-bind="area"]');
    const rateInp = host.querySelector('input[data-bind="rate"]');
    const incInp = host.querySelector('input[data-bind="customIncome"]');
    if (areaInp && areaInp !== activeInput) areaInp.value = state.area;
    if (rateInp && rateInp !== activeInput) rateInp.value = state.rate.toFixed(1);
    if (incInp && incInp !== activeInput) incInp.value = state.customIncome;

    host.querySelectorAll("button[data-inc]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-inc") === state.incomeMode);
    });
    const incBox = host.querySelector("[data-inc-box]");
    if (incBox) incBox.style.display = state.incomeMode === "custom" ? "flex" : "none";

    const rows = state.tableCodes
      .map((c) => byCode[c])
      .filter(Boolean)
      .map(computeRow);

    rows.sort((a, b) => {
      const k = state.sortCol;
      const va = a[k];
      const vb = b[k];
      if (k === "nome") return munLabel(va, lang).localeCompare(munLabel(vb, lang), lang) * state.sortDir;
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      return (va - vb) * state.sortDir;
    });

    const ths = T.cols
      .map((c) => {
        const active = state.sortCol === c.k;
        const arrow = active ? (state.sortDir === -1 ? " ↓" : " ↑") : "";
        return `<th class="sortable${active ? " sorted" : ""}" data-sort="${c.k}">${c.l}${arrow}</th>`;
      })
      .join("");

    const trs = rows
      .map((r) => {
        const cRed = r.esfC !== null && r.esfC >= 40 ? ' class="num-red"' : "";
        const rRed = r.esfR !== null && r.esfR >= 50 ? ' class="num-red"' : "";
        const eRed = r.ent !== null && r.ent >= 48 ? ' class="num-red"' : "";
        const aRed = r.al !== null && r.al >= 15 ? ' class="num-red"' : "";
        const rmBtn = r.isCustom
          ? ` <button type="button" class="rm-mun" data-rm="${r.code}" title="×">×</button>`
          : "";
        return `<tr${r.isCustom ? ' class="custom-row"' : ""}>
          <td>${munLabel(r.nome, lang)}${rmBtn}</td>
          <td>${fmtInt(r.v25, lang)}</td>
          <td>${fmtInt(r.n25, lang)}</td>
          <td>${fmtDec(r.r24, 2, lang)}</td>
          <td${cRed}>${r.esfC !== null ? fmtDec(r.esfC, 1, lang) + "%" : "-"}</td>
          <td${rRed}>${r.esfR !== null ? fmtDec(r.esfR, 1, lang) + "%" : "-"}</td>
          <td${eRed}>${r.ent !== null ? fmtDec(r.ent, 1, lang) + " " + T.moShort : "-"}</td>
          <td${aRed}>${r.al !== null ? fmtDec(r.al, 1, lang) + "%" : "-"}</td>
        </tr>`;
      })
      .join("");

    const noteTxt =
      state.incomeMode === "custom"
        ? T.tNoteCustom(state.area, state.rate, state.customIncome)
        : T.tNoteIrs(state.area, state.rate);

    const out = host.querySelector("[data-t-output]");
    out.innerHTML = `
      <div class="table-wrap" style="margin:14px 0 8px;">
        <table>
          <thead><tr>${ths}</tr></thead>
          <tbody>${trs}</tbody>
        </table>
      </div>
      <p class="table-note" style="margin-bottom:0;">${noteTxt}</p>
    `;

    out.querySelectorAll("th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.getAttribute("data-sort");
        if (state.sortCol === col) state.sortDir *= -1;
        else {
          state.sortCol = col;
          state.sortDir = col === "nome" ? 1 : -1;
        }
        syncAllTables(null);
      });
    });

    out.querySelectorAll("button[data-rm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const c = btn.getAttribute("data-rm");
        state.customTableCodes.delete(c);
        state.tableCodes = state.tableCodes.filter((x) => x !== c);
        syncAllTables(null);
      });
    });
  }

  function syncAllTables(activeInput) {
    document.querySelectorAll('[data-widget="table1"]').forEach((h) => updateTableView(h, activeInput));
  }

  // ==================== WIDGET 2: INTERACTIVE FIGURE 01 ====================
  function mountFig1Widget(host) {
    const lang = host.getAttribute("data-wlang") || "pt";
    const T = I18N[lang];
    host.innerHTML = `
      <figure class="chart-fig">
        <div class="ix-head">
          <div>
            <div class="fig-kicker">${T.f1Kicker}</div>
            <div class="fig-title" style="margin-bottom:0;">${T.f1Title}</div>
          </div>
        </div>
        <div class="ix-controls" style="margin-top:14px;">
          <label class="ix-ctrl" style="min-width:215px;">
            <span>${T.f1Cost}: <strong data-lbl="costBase">${fmtEurM2(state.costBase, lang)}</strong></span>
            <input type="range" min="900" max="1800" step="5" value="${Math.round(state.costBase)}" data-f1="costBase" />
            <div class="ix-presets">
              <button type="button" data-preset="1135.24">${T.f1P25}</button>
              <button type="button" data-preset="1234.17">${T.f1P26}</button>
              <button type="button" data-preset="1500">${T.f1PCpx}</button>
            </div>
          </label>
          <div class="ix-ctrl ix-ctrl-seg">
            <span>${T.f1Vat}</span>
            <div class="ix-seg">
              <button type="button" data-vat="0">${T.f1Vat0}</button>
              <button type="button" data-vat="6">${T.f1Vat6}</button>
              <button type="button" data-vat="23">${T.f1Vat23}</button>
            </div>
          </div>
          <div class="ix-ctrl ix-ctrl-search">
            <span>&nbsp;</span>
            <input type="text" list="muns-308-list" placeholder="${T.f1AddPh}" class="ix-search" data-add="bar" />
          </div>
        </div>
        <div data-f1-output></div>
        <figcaption>${T.f1Cap}</figcaption>
      </figure>
    `;

    const slider = host.querySelector('input[data-f1="costBase"]');
    slider.addEventListener("input", (e) => {
      state.costBase = parseFloat(e.target.value);
      syncAllFig1(slider);
    });
    host.querySelectorAll("button[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.costBase = parseFloat(btn.getAttribute("data-preset"));
        syncAllFig1(null);
      });
    });
    host.querySelectorAll("button[data-vat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.vat = parseInt(btn.getAttribute("data-vat"), 10);
        syncAllFig1(null);
      });
    });
    const addBar = host.querySelector('input[data-add="bar"]');
    const tryAdd = () => {
      const code = byNameNorm[norm(addBar.value)];
      if (code && byCode[code] && byCode[code][8] !== null) {
        if (!state.barCodes.includes(code)) {
          state.barCodes.push(code);
          state.customBarCodes.add(code);
        }
        state.hoveredBarCode = code;
        addBar.value = "";
        syncAllFig1(null);
      }
    };
    addBar.addEventListener("change", tryAdd);
    addBar.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        tryAdd();
      }
    });
  }

  function updateFig1View(host, activeInput) {
    const lang = host.getAttribute("data-wlang") || "pt";
    const T = I18N[lang];
    const effCost = state.costBase * (1 + state.vat / 100);

    host.querySelector('[data-lbl="costBase"]').textContent = fmtEurM2(state.costBase, lang);
    const slider = host.querySelector('input[data-f1="costBase"]');
    if (slider && slider !== activeInput) slider.value = Math.round(state.costBase);
    host.querySelectorAll("button[data-preset]").forEach((btn) => {
      const pv = parseFloat(btn.getAttribute("data-preset"));
      btn.classList.toggle("active", Math.abs(state.costBase - pv) < 2);
    });
    host.querySelectorAll("button[data-vat]").forEach((btn) => {
      btn.classList.toggle("active", parseInt(btn.getAttribute("data-vat"), 10) === state.vat);
    });

    let negCount = 0;
    let totalValid = 0;
    DATA.muns.forEach((m) => {
      if (m[8] !== null) {
        totalValid += 1;
        if (m[8] - effCost < 0) negCount += 1;
      }
    });
    const negPct = totalValid ? (negCount / totalValid) * 100 : 0;
    const vatSave = state.costBase * 90 * 0.17;

    const bars = state.barCodes
      .map((c) => byCode[c])
      .filter((m) => m && m[8] !== null)
      .map((m) => ({
        code: m[0],
        name: munLabel(m[1], lang),
        sale: m[8],
        res: m[8] - effCost,
        isCustom: state.customBarCodes.has(m[0]),
      }))
      .sort((a, b) => b.res - a.res);

    const maxPos = Math.max(4800, ...bars.map((b) => Math.max(0, b.res)));
    const minNeg = Math.min(-450, ...bars.map((b) => Math.min(0, b.res)));
    const rowH = 33;
    const svgH = 44 + bars.length * rowH;

    const span = maxPos - minNeg;
    const pxPerEur = 440 / span;
    const zeroX = 142 + Math.abs(minNeg) * pxPerEur;

    let gridSvg = `<line x1="${zeroX.toFixed(1)}" y1="10" x2="${zeroX.toFixed(1)}" y2="${svgH - 26}" stroke="#0a0a0a" stroke-width="1.5"/>`;
    gridSvg += `<text x="${zeroX.toFixed(1)}" y="${svgH - 8}" font-size="11" fill="#0a0a0a" text-anchor="middle" font-weight="800">${lang === "en" ? "€0" : "0 €"}</text>`;
    for (let v = 1000; v <= Math.floor(maxPos / 1000) * 1000; v += 1000) {
      const gx = zeroX + v * pxPerEur;
      if (gx < 620) {
        gridSvg += `<line x1="${gx.toFixed(1)}" y1="10" x2="${gx.toFixed(1)}" y2="${svgH - 26}" stroke="#e4e6ea" stroke-width="1" stroke-dasharray="3,3"/>`;
        gridSvg += `<text x="${gx.toFixed(1)}" y="${svgH - 8}" font-size="11" fill="#5b6472" text-anchor="middle">${fmtEur(v, lang)}</text>`;
      }
    }

    const barsSvg = bars
      .map((b, idx) => {
        const y = 18 + idx * rowH;
        const isNeg = b.res < 0;
        const w = Math.max(2, Math.abs(b.res) * pxPerEur);
        const rx = isNeg ? zeroX - w : zeroX;
        const fill = isNeg
          ? "#e13b47"
          : b.isCustom
            ? "#e13b47"
            : b.res > 3500
              ? "#e13b47"
              : b.res > 2000
                ? "#0a0a0a"
                : b.res > 500
                  ? "#4b5563"
                  : "#9ca3af";
        const op = !isNeg && b.res > 3500 && idx > 0 ? ' opacity="0.82"' : "";
        const lblX = isNeg ? zeroX + 8 : rx + w + 8;
        const lblFill = isNeg || b.isCustom ? "#e13b47" : "#0a0a0a";
        const tag = isNeg ? ` (${T.f1NegTag})` : b.res < 350 ? ` (${T.f1TightTag})` : "";
        const activeRow = state.hoveredBarCode === b.code;

        return `<g class="bar-row" data-code="${b.code}" style="cursor:pointer;">
          <rect x="0" y="${y - 4}" width="760" height="${rowH - 2}" fill="${activeRow ? "#f7f7f8" : "transparent"}"/>
          <text x="122" y="${y + 14}" font-size="12.5" fill="${isNeg || b.isCustom ? "#e13b47" : "#0a0a0a"}" text-anchor="end" font-weight="${isNeg || idx === 0 || b.isCustom ? "900" : "700"}">${b.name}</text>
          <rect x="${rx.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="19" fill="${fill}"${op}/>
          <text x="${lblX.toFixed(1)}" y="${y + 14}" font-size="12" fill="${lblFill}" font-weight="${isNeg || idx === 0 ? "900" : "700"}">${fmtEurM2(b.res, lang, true)}${tag}</text>
        </g>`;
      })
      .join("");

    const activeBar = bars.find((b) => b.code === state.hoveredBarCode);
    const readoutHtml = activeBar
      ? T.f1HoverTpl(activeBar.name, activeBar.sale, effCost, activeBar.res)
      : T.f1HoverHint;

    const customChips = Array.from(state.customBarCodes)
      .map((c) => byCode[c])
      .filter(Boolean)
      .map((m) => `<span class="ix-chip">${munLabel(m[1], lang)} <button type="button" data-rm-bar="${m[0]}">×</button></span>`)
      .join("");

    const out = host.querySelector("[data-f1-output]");
    out.innerHTML = `
      ${customChips ? `<div class="ix-chips">${customChips}</div>` : ""}
      <div class="ix-live-stats">
        <div class="ix-stat">
          <span>${T.f1StatEff}</span>
          <strong>${fmtEurM2(effCost, lang)}</strong>
        </div>
        <div class="ix-stat red">
          <span>${T.f1StatNeg}</span>
          <strong>${negCount} / ${totalValid} (${fmtDec(negPct, 1, lang)}%)</strong>
        </div>
        <div class="ix-stat">
          <span>${T.f1StatVatSave}</span>
          <strong>${fmtEur(vatSave, lang)}</strong>
        </div>
      </div>
      <div class="ix-readout" data-f1-readout>${readoutHtml}</div>
      <svg viewBox="0 0 760 ${svgH}" width="100%" role="img" aria-label="${T.f1Title}">
        ${gridSvg}
        ${barsSvg}
      </svg>
    `;

    out.querySelectorAll("button[data-rm-bar]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const c = btn.getAttribute("data-rm-bar");
        state.customBarCodes.delete(c);
        state.barCodes = state.barCodes.filter((x) => x !== c);
        syncAllFig1(null);
      });
    });

    const readoutEl = out.querySelector("[data-f1-readout]");
    out.querySelectorAll("g.bar-row").forEach((g) => {
      const setHover = () => {
        const code = g.getAttribute("data-code");
        state.hoveredBarCode = code;
        const b = bars.find((x) => x.code === code);
        if (b && readoutEl) readoutEl.innerHTML = T.f1HoverTpl(b.name, b.sale, effCost, b.res);
        out.querySelectorAll("g.bar-row > rect:first-child").forEach((r) => {
          r.setAttribute("fill", r.parentNode.getAttribute("data-code") === code ? "#f7f7f8" : "transparent");
        });
      };
      g.addEventListener("mouseenter", setHover);
      g.addEventListener("click", setHover);
    });
  }

  function syncAllFig1(activeInput) {
    document.querySelectorAll('[data-widget="fig1"]').forEach((h) => updateFig1View(h, activeInput));
  }

  // ==================== WIDGET 3: INTERACTIVE FIGURE 02 ====================
  function renderFig2Widget(host) {
    const lang = host.getAttribute("data-wlang") || "pt";
    const T = I18N[lang];
    const ag = DATA.aging;
    const ic = DATA.icchn;

    const nAg = ag.years.length;
    const axX = (i) => 46 + (i / (nAg - 1)) * 352;
    const agY = (v) => 242 - (v / 35) * 210;
    const poly = (arr) => arr.map((v, i) => `${axX(i).toFixed(1)},${agY(v).toFixed(1)}`).join(" ");

    const hi = state.agingHoverIdx;
    const hx = axX(hi);

    const buildAgReadout = (idx) => {
      const agIdx = ag.ptIdx ? ag.ptIdx[idx] : (ag.pt15[idx] > 0 ? Math.round((ag.pt55[idx] / ag.pt15[idx]) * 100) : null);
      const parts = [`<strong>${ag.years[idx]}</strong>`];
      if (state.showSeries.pt55) parts.push(`<span class="dot-red"></span>${T.f2S_pt55}: <strong>${fmtDec(ag.pt55[idx], 1, lang)}%</strong>`);
      if (state.showSeries.eu55) parts.push(`<span class="dot-grey"></span>${T.f2S_eu55}: <strong>${fmtDec(ag.eu55[idx], 1, lang)}%</strong>`);
      if (state.showSeries.es55) parts.push(`<span class="dot-mid"></span>${T.f2S_es55}: <strong>${fmtDec(ag.es55[idx], 1, lang)}%</strong>`);
      if (state.showSeries.pt15) parts.push(`<span class="dot-ink"></span>${T.f2S_pt15}: <strong>${fmtDec(ag.pt15[idx], 1, lang)}%</strong>`);
      if (state.showSeries.pt55 && state.showSeries.pt15 && agIdx) parts.push(`(${T.f2IdxWord}: <strong>${agIdx}</strong>)`);
      return parts.join(" · ");
    };

    const agHitRects = ag.years
      .map((_, i) => {
        const w = 352 / (nAg - 1);
        const x = axX(i) - w / 2;
        return `<rect x="${x.toFixed(1)}" y="18" width="${w.toFixed(1)}" height="232" fill="transparent" data-ag-idx="${i}" style="cursor:crosshair;"/>`;
      })
      .join("");

    const icLabels = lang === "en" ? ic.labels_en : ic.labels_pt;
    const nIc = icLabels.length;
    const toVal = (arr) =>
      state.icchnMode === "pct2015"
        ? arr.map((v) => ((v / arr[0]) - 1) * 100)
        : arr.slice();

    const sMo = toVal(ic.mo);
    const sMat = toVal(ic.mat);
    const sTot = toVal(ic.total);
    const minY = state.icchnMode === "pct2015" ? -5 : 75;
    const maxY = state.icchnMode === "pct2015" ? 90 : 155;
    const icX = (i) => 46 + (i / (nIc - 1)) * 352;
    const icY = (v) => 242 - ((v - minY) / (maxY - minY)) * 210;
    const icPoly = (arr) => arr.map((v, i) => `${icX(i).toFixed(1)},${icY(v).toFixed(1)}`).join(" ");

    const ci = state.icchnHoverIdx;
    const cx = icX(ci);
    const icFmt = (v) =>
      state.icchnMode === "pct2015"
        ? `${v >= 0 ? "+" : ""}${fmtDec(v, 1, lang)}%`
        : fmtDec(v, 1, lang);

    const buildIcReadout = (idx) => {
      const parts = [
        `<strong>${icLabels[idx]}</strong>`,
        `<span class="dot-red"></span>${T.f2Mo}: <strong>${icFmt(sMo[idx])}</strong>`,
        `<span class="dot-ink"></span>${T.f2Mat}: <strong>${icFmt(sMat[idx])}</strong>`,
      ];
      if (state.showIcchnTotal) parts.push(`<span class="dot-grey"></span>${T.f2Tot}: <strong>${icFmt(sTot[idx])}</strong>`);
      return parts.join(" · ");
    };

    const icTicks = state.icchnMode === "pct2015" ? [0, 20, 40, 60, 80] : [80, 100, 120, 140];
    const icGrid = icTicks
      .map((tv) => {
        const gy = icY(tv);
        const isBase = (state.icchnMode === "index" && tv === 100) || (state.icchnMode === "pct2015" && tv === 0);
        const lbl = state.icchnMode === "pct2015" ? `${tv > 0 ? "+" : ""}${tv}%` : `${tv}`;
        return `<line x1="42" y1="${gy.toFixed(1)}" x2="408" y2="${gy.toFixed(1)}" stroke="${isBase ? "#9ca3af" : "#e4e6ea"}" stroke-width="1"${isBase ? ' stroke-dasharray="3,3"' : ""}/>
                <text x="35" y="${(gy + 4).toFixed(1)}" font-size="11.5" fill="${isBase ? "#0a0a0a" : "#5b6472"}" text-anchor="end" font-weight="${isBase ? "800" : "600"}">${lbl}</text>`;
      })
      .join("");

    const icHitRects = icLabels
      .map((_, i) => {
        const w = 352 / (nIc - 1);
        const x = icX(i) - w / 2;
        return `<rect x="${x.toFixed(1)}" y="18" width="${w.toFixed(1)}" height="232" fill="transparent" data-ic-idx="${i}" style="cursor:crosshair;"/>`;
      })
      .join("");

    host.innerHTML = `
      <figure class="chart-fig red">
        <div class="fig-kicker">${T.f2Kicker}</div>
        <div class="fig-title">${T.f2Title}</div>

        <div class="fig-grid-2">
          <div>
            <div class="mini-lbl">${T.f2LeftTitle}</div>
            <div class="ix-toggles">
              <button type="button" class="ix-tog${state.showSeries.pt55 ? " active red" : ""}" data-ag-ser="pt55">${T.f2S_pt55}</button>
              <button type="button" class="ix-tog${state.showSeries.eu55 ? " active" : ""}" data-ag-ser="eu55">${T.f2S_eu55}</button>
              <button type="button" class="ix-tog${state.showSeries.es55 ? " active" : ""}" data-ag-ser="es55">${T.f2S_es55}</button>
              <button type="button" class="ix-tog${state.showSeries.pt15 ? " active" : ""}" data-ag-ser="pt15">${T.f2S_pt15}</button>
            </div>
            <div class="ix-readout-sm" data-ag-readout>${buildAgReadout(hi)}</div>
            <svg viewBox="0 0 424 275" width="100%">
              <line x1="42" y1="242" x2="408" y2="242" stroke="#0a0a0a" stroke-width="1.5"/>
              <line x1="42" y1="${agY(10).toFixed(1)}" x2="408" y2="${agY(10).toFixed(1)}" stroke="#e4e6ea" stroke-width="1"/>
              <line x1="42" y1="${agY(20).toFixed(1)}" x2="408" y2="${agY(20).toFixed(1)}" stroke="#e4e6ea" stroke-width="1"/>
              <line x1="42" y1="${agY(30).toFixed(1)}" x2="408" y2="${agY(30).toFixed(1)}" stroke="#e4e6ea" stroke-width="1"/>
              <text x="35" y="246" font-size="11.5" fill="#5b6472" text-anchor="end">0%</text>
              <text x="35" y="${(agY(10) + 4).toFixed(1)}" font-size="11.5" fill="#5b6472" text-anchor="end">10%</text>
              <text x="35" y="${(agY(20) + 4).toFixed(1)}" font-size="11.5" fill="#5b6472" text-anchor="end">20%</text>
              <text x="35" y="${(agY(30) + 4).toFixed(1)}" font-size="11.5" fill="#5b6472" text-anchor="end">30%</text>

              <text x="${axX(0).toFixed(1)}" y="264" font-size="11.5" fill="#5b6472" text-anchor="middle" font-weight="700">2008</text>
              <text x="${axX(5).toFixed(1)}" y="264" font-size="11.5" fill="#5b6472" text-anchor="middle" font-weight="700">2013</text>
              <text x="${axX(11).toFixed(1)}" y="264" font-size="11.5" fill="#5b6472" text-anchor="middle" font-weight="700">2019</text>
              <text x="${axX(17).toFixed(1)}" y="264" font-size="11.5" fill="#0a0a0a" text-anchor="middle" font-weight="900">2025</text>

              <line data-ag-xhair x1="${hx.toFixed(1)}" y1="22" x2="${hx.toFixed(1)}" y2="242" stroke="#d1d5db" stroke-width="1.2" stroke-dasharray="3,2"/>

              ${state.showSeries.eu55 ? `<polyline fill="none" stroke="#6b7280" stroke-width="2.4" stroke-dasharray="6,4" points="${poly(ag.eu55)}"/>` : ""}
              ${state.showSeries.es55 ? `<polyline fill="none" stroke="#9ca3af" stroke-width="2.4" stroke-dasharray="2,3" points="${poly(ag.es55)}"/>` : ""}
              ${state.showSeries.pt15 ? `<polyline fill="none" stroke="#0a0a0a" stroke-width="2.2" points="${poly(ag.pt15)}"/>` : ""}
              ${state.showSeries.pt55 ? `<polyline fill="none" stroke="#e13b47" stroke-width="3.6" points="${poly(ag.pt55)}"/>` : ""}

              ${state.showSeries.eu55 ? `<circle data-ag-dot="eu55" cx="${hx.toFixed(1)}" cy="${agY(ag.eu55[hi]).toFixed(1)}" r="4.5" fill="#6b7280" stroke="#fff" stroke-width="1.5"/>` : ""}
              ${state.showSeries.es55 ? `<circle data-ag-dot="es55" cx="${hx.toFixed(1)}" cy="${agY(ag.es55[hi]).toFixed(1)}" r="4.5" fill="#9ca3af" stroke="#fff" stroke-width="1.5"/>` : ""}
              ${state.showSeries.pt15 ? `<circle data-ag-dot="pt15" cx="${hx.toFixed(1)}" cy="${agY(ag.pt15[hi]).toFixed(1)}" r="4.5" fill="#0a0a0a" stroke="#fff" stroke-width="1.5"/>` : ""}
              ${state.showSeries.pt55 ? `<circle data-ag-dot="pt55" cx="${hx.toFixed(1)}" cy="${agY(ag.pt55[hi]).toFixed(1)}" r="5.8" fill="#e13b47" stroke="#fff" stroke-width="1.8"/>` : ""}

              ${agHitRects}
            </svg>
          </div>

          <div>
            <div class="mini-lbl">${T.f2RightTitle}</div>
            <div class="ix-toggles">
              <button type="button" class="ix-tog${state.icchnMode === "index" ? " active" : ""}" data-ic-mode="index">${T.f2ModeIdx}</button>
              <button type="button" class="ix-tog${state.icchnMode === "pct2015" ? " active" : ""}" data-ic-mode="pct2015">${T.f2ModePct}</button>
              <button type="button" class="ix-tog${state.showIcchnTotal ? " active" : ""}" data-ic-tot="1">${T.f2ShowTot}</button>
            </div>
            <div class="ix-readout-sm" data-ic-readout>${buildIcReadout(ci)}</div>
            <svg viewBox="0 0 424 275" width="100%">
              <line x1="42" y1="242" x2="408" y2="242" stroke="#0a0a0a" stroke-width="1.5"/>
              ${icGrid}

              <text x="${icX(0).toFixed(1)}" y="264" font-size="11.5" fill="#5b6472" text-anchor="middle" font-weight="700">2015</text>
              <text x="${icX(4).toFixed(1)}" y="264" font-size="11.5" fill="#5b6472" text-anchor="middle" font-weight="700">2019</text>
              <text x="${icX(7).toFixed(1)}" y="264" font-size="11.5" fill="#5b6472" text-anchor="middle" font-weight="700">2022</text>
              <text x="${icX(nIc - 1).toFixed(1)}" y="264" font-size="11.5" fill="#0a0a0a" text-anchor="middle" font-weight="900">${icLabels[nIc - 1]}</text>

              <line data-ic-xhair x1="${cx.toFixed(1)}" y1="22" x2="${cx.toFixed(1)}" y2="242" stroke="#d1d5db" stroke-width="1.2" stroke-dasharray="3,2"/>

              ${state.showIcchnTotal ? `<polyline fill="none" stroke="#6b7280" stroke-width="2.2" stroke-dasharray="5,4" points="${icPoly(sTot)}"/>` : ""}
              <polyline fill="none" stroke="#0a0a0a" stroke-width="2.8" points="${icPoly(sMat)}"/>
              <polyline fill="none" stroke="#e13b47" stroke-width="3.6" points="${icPoly(sMo)}"/>

              ${state.showIcchnTotal ? `<circle data-ic-dot="tot" cx="${cx.toFixed(1)}" cy="${icY(sTot[ci]).toFixed(1)}" r="4.5" fill="#6b7280" stroke="#fff" stroke-width="1.5"/>` : ""}
              <circle data-ic-dot="mat" cx="${cx.toFixed(1)}" cy="${icY(sMat[ci]).toFixed(1)}" r="4.8" fill="#0a0a0a" stroke="#fff" stroke-width="1.5"/>
              <circle data-ic-dot="mo" cx="${cx.toFixed(1)}" cy="${icY(sMo[ci]).toFixed(1)}" r="5.8" fill="#e13b47" stroke="#fff" stroke-width="1.8"/>

              ${icHitRects}
            </svg>
          </div>
        </div>
        <figcaption>${T.f2Cap}</figcaption>
      </figure>
    `;

    // Toggle buttons trigger full redraw of Fig2
    host.querySelectorAll("button[data-ag-ser]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = btn.getAttribute("data-ag-ser");
        const activeCnt = Object.values(state.showSeries).filter(Boolean).length;
        if (state.showSeries[s] && activeCnt <= 1) return;
        state.showSeries[s] = !state.showSeries[s];
        syncAllFig2();
      });
    });
    host.querySelectorAll("button[data-ic-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.icchnMode = btn.getAttribute("data-ic-mode");
        syncAllFig2();
      });
    });
    const totBtn = host.querySelector("button[data-ic-tot]");
    if (totBtn) {
      totBtn.addEventListener("click", () => {
        state.showIcchnTotal = !state.showIcchnTotal;
        syncAllFig2();
      });
    }

    // Smooth lightweight hover scrubbing (moves crosshair + dots + readout without rebuilding DOM!)
    const agReadout = host.querySelector("[data-ag-readout]");
    const agXhair = host.querySelector("[data-ag-xhair]");
    host.querySelectorAll("rect[data-ag-idx]").forEach((r) => {
      const moveAg = () => {
        const idx = parseInt(r.getAttribute("data-ag-idx"), 10);
        state.agingHoverIdx = idx;
        const x = axX(idx).toFixed(1);
        agXhair.setAttribute("x1", x);
        agXhair.setAttribute("x2", x);
        ["pt55", "eu55", "es55", "pt15"].forEach((k) => {
          const dot = host.querySelector(`[data-ag-dot="${k}"]`);
          if (dot) {
            dot.setAttribute("cx", x);
            dot.setAttribute("cy", agY(ag[k][idx]).toFixed(1));
          }
        });
        agReadout.innerHTML = buildAgReadout(idx);
      };
      r.addEventListener("mouseenter", moveAg);
      r.addEventListener("click", moveAg);
    });

    const icReadout = host.querySelector("[data-ic-readout]");
    const icXhair = host.querySelector("[data-ic-xhair]");
    host.querySelectorAll("rect[data-ic-idx]").forEach((r) => {
      const moveIc = () => {
        const idx = parseInt(r.getAttribute("data-ic-idx"), 10);
        state.icchnHoverIdx = idx;
        const x = icX(idx).toFixed(1);
        icXhair.setAttribute("x1", x);
        icXhair.setAttribute("x2", x);
        const dMo = host.querySelector('[data-ic-dot="mo"]');
        const dMat = host.querySelector('[data-ic-dot="mat"]');
        const dTot = host.querySelector('[data-ic-dot="tot"]');
        if (dMo) { dMo.setAttribute("cx", x); dMo.setAttribute("cy", icY(sMo[idx]).toFixed(1)); }
        if (dMat) { dMat.setAttribute("cx", x); dMat.setAttribute("cy", icY(sMat[idx]).toFixed(1)); }
        if (dTot) { dTot.setAttribute("cx", x); dTot.setAttribute("cy", icY(sTot[idx]).toFixed(1)); }
        icReadout.innerHTML = buildIcReadout(idx);
      };
      r.addEventListener("mouseenter", moveIc);
      r.addEventListener("click", moveIc);
    });
  }

  function syncAllFig2() {
    document.querySelectorAll('[data-widget="fig2"]').forEach(renderFig2Widget);
  }

  function init() {
    ensureDatalist();
    document.querySelectorAll('[data-widget="table1"]').forEach(mountTableWidget);
    syncAllTables(null);
    document.querySelectorAll('[data-widget="fig1"]').forEach(mountFig1Widget);
    syncAllFig1(null);
    syncAllFig2();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
