(function () {
  const DATA = window.__ARTICLE_DATA__;
  if (!DATA) return;

  const INE = DATA.ine; // [periodo, total, materiais, mao_de_obra]
  const byPeriod = Object.create(null);
  INE.forEach((r, i) => {
    byPeriod[r[0]] = { idx: i, p: r[0], tot: r[1], mat: r[2], mo: r[3] };
  });

  const fmtDec = (v, dec, lang) => {
    if (v === null || v === undefined || Number.isNaN(v)) return "-";
    const s = Number(v).toFixed(dec);
    return lang === "en" ? s : s.replace(".", ",");
  };
  const fmtSignedPct = (v, lang) => {
    const sign = v > 0 ? "+" : "";
    return `${sign}${fmtDec(v, 1, lang)}%`;
  };
  const fmtEur = (v, lang) => {
    const s = fmtDec(v, 2, lang);
    return lang === "en" ? `€${s}` : `${s} €`;
  };
  const fmtInt = (v, lang) => {
    const s = Math.round(v).toString();
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, lang === "en" ? "," : ".");
  };

  // Shared state across PT and EN panels
  const state = {
    baseIdx: byPeriod["2022-06"] ? byPeriod["2022-06"].idx : 0,
    targetIdx: INE.length - 1,
    chartMode: "rebase", // "index" | "rebase"
    showTotal: true,
    showMat: true,
    showMo: true,
    hoverIdx: INE.length - 1,

    // Table 1: Split recalculation simulator
    profileId: "reab",
    basePrice: 42.0,
    wMat: 24,
    wMo: 62,
    wMq: 8,
    wCd: 6,
    localMatAdj: 0, // % override on materials
    localMoAdj: 0, // % override on labor
  };

  const PRESETS = [
    { id: "all", b: "2000-01", t: "2026-10", pt: "2000–2026", en: "2000–2026" },
    { id: "post", b: "2020-01", t: "2026-10", pt: "2020–2026", en: "2020–2026" },
    { id: "mat", b: "2021-01", t: "2022-06", pt: "Choque Mat. 21–22", en: "Mat. Shock 21–22" },
    { id: "mo", b: "2022-06", t: "2026-10", pt: "Choque MO 22–26", en: "Labor Shock 22–26" },
  ];

  const I18N = {
    pt: {
      reset: "Repor",
      f1Kicker: "Figura 01 · Série Oficial INE ICCHN (322 Meses, varcd=0011748)",
      f1Title: "Materiais vs. Mão de Obra: Duas Trajetórias Distintas (2000–2026)",
      baseLbl: "Período base",
      targetLbl: "Período alvo",
      modeLbl: "Escala",
      modeIdx: "Índice (2021=100)",
      modeReb: "Base 100 no Início",
      togMo: "Mão de obra",
      togMat: "Materiais",
      togTot: "Total",
      kpiTot: "Total (Global)",
      kpiMat: "Materiais",
      kpiMo: "Mão de Obra",
      hoverTxt: (r, b) => {
        const dt = ((r[1] / b[1]) - 1) * 100;
        const dm = ((r[2] / b[2]) - 1) * 100;
        const dl = ((r[3] / b[3]) - 1) * 100;
        return `Mês ${r[0]} (vs. ${b[0]}) · Total: ${fmtDec(r[1], 2, "pt")} (${fmtSignedPct(dt, "pt")}) · Materiais: ${fmtDec(r[2], 2, "pt")} (${fmtSignedPct(dm, "pt")}) · Mão de obra: ${fmtDec(r[3], 2, "pt")} (${fmtSignedPct(dl, "pt")})`;
      },
      f1Cap:
        "Fonte oficial: INE ICCHN (varcd=0011748), série mensal contínua de jan/2000 a out/2026 (322 observações). Passe o cursor no gráfico para ler qualquer mês exato.",

      t1Kicker: "Tabela Interativa · Simulador de Recálculo Híbrido (recalcular_artigo)",
      t1Title: "Índice Único vs. Decomposição Separada + Ajuste Local de Fornecedor",
      profLbl: "Perfil de obra (genérico)",
      basePriceLbl: "Preço base (€/un)",
      matAdjLbl: "Cotação local Mat.",
      moAdjLbl: "Cotação local MO",
      compHint: (m, l, q, c) => `Composição do perfil: Mat ${m}% · MO ${l}% · Maq ${q}% · Custos diretos ${c}% (recalculado sobre o novo subtotal)`,
      cols: ["Parcela", "Peso", "Preço Base", "Fator Aplicado", "Índice Único", "Diferenciado + Local"],
      rows: {
        mat: "Materiais (mt*)",
        mo: "Mão de obra (mo*)",
        mq: "Maquinaria / Outros (mq*)",
        cd: "Custos diretos (%)",
        tot: "TOTAL FINAL",
      },
      kpiSingle: "Atualização Índice Único",
      kpiSplit: "Recálculo Diferenciado",
      kpiGap: "Erro do Atalho (Desvio)",
      t1Note: (bP, tP, gPct, sPct) =>
        `Período ativo: ${bP} → ${tP}. Índice global: ${fmtSignedPct(gPct, "pt")} | Composição diferenciada: ${fmtSignedPct(sPct, "pt")}. Perfis genéricos ilustrativos (zero dados proprietários).`,

      f2Kicker: "Figura 02 · Alavancagem Relacional em v_unitarios (Base Interna Agregada)",
      f2Title: "Quantos Artigos Compostos São Recalculados por 1 Único Recurso",
      f2Cap:
        "Métricas estruturais agregadas da base SQLite (10.681 artigos compostos, 66.194 linhas de decomposição, 6.826 recursos simples únicos em v_unitarios). Sem exposição de descrições ou preços de terceiros.",
      typeNames: {
        mao_de_obra: "Mão de Obra (mo*)",
        maquinaria: "Maquinaria (mq*)",
        material: "Materiais (mt*)",
        outro: "Outros",
      },
      avgUnitLbl: "artigos / recurso",
      refsLbl: "refs",
      unitsLbl: "recursos",
    },
    en: {
      reset: "Reset",
      f1Kicker: "Figure 01 · Official INE ICCHN Series (322 Months, varcd=0011748)",
      f1Title: "Materials vs. Labor: Two Distinct Trajectories (2000–2026)",
      baseLbl: "Base month",
      targetLbl: "Target month",
      modeLbl: "Scale",
      modeIdx: "Index (2021=100)",
      modeReb: "Rebased to 100",
      togMo: "Labor",
      togMat: "Materials",
      togTot: "Total",
      kpiTot: "Headline (Total)",
      kpiMat: "Materials",
      kpiMo: "Labor",
      hoverTxt: (r, b) => {
        const dt = ((r[1] / b[1]) - 1) * 100;
        const dm = ((r[2] / b[2]) - 1) * 100;
        const dl = ((r[3] / b[3]) - 1) * 100;
        return `Month ${r[0]} (vs. ${b[0]}) · Total: ${fmtDec(r[1], 2, "en")} (${fmtSignedPct(dt, "en")}) · Materials: ${fmtDec(r[2], 2, "en")} (${fmtSignedPct(dm, "en")}) · Labor: ${fmtDec(r[3], 2, "en")} (${fmtSignedPct(dl, "en")})`;
      },
      f1Cap:
        "Official source: INE ICCHN (varcd=0011748), continuous monthly series from Jan 2000 to Oct 2026 (322 observations). Hover across the chart to inspect any month.",

      t1Kicker: "Interactive Table · Split Recalculation Simulator (recalcular_artigo)",
      t1Title: "Single Headline Index vs. Split Breakdown + Local Supplier Override",
      profLbl: "Generic work profile",
      basePriceLbl: "Base price (€/unit)",
      matAdjLbl: "Local Mat. quote",
      moAdjLbl: "Local Labor rate",
      compHint: (m, l, q, c) => `Profile mix: Mat ${m}% · Labor ${l}% · Equip ${q}% · Indirect charges ${c}% (recomputed on updated subtotal)`,
      cols: ["Component", "Share", "Base Price", "Factor Applied", "Single Index", "Split + Local"],
      rows: {
        mat: "Materials (mt*)",
        mo: "Labor (mo*)",
        mq: "Equipment / Other (mq*)",
        cd: "Indirect charges (%)",
        tot: "FINAL TOTAL",
      },
      kpiSingle: "Single Index Update",
      kpiSplit: "Split Recalculation",
      kpiGap: "Shortcut Error (Gap)",
      t1Note: (bP, tP, gPct, sPct) =>
        `Active window: ${bP} → ${tP}. Headline index: ${fmtSignedPct(gPct, "en")} | Split breakdown: ${fmtSignedPct(sPct, "en")}. Generic illustrative profiles (zero proprietary price books).`,

      f2Kicker: "Figure 02 · Relational Leverage in v_unitarios (Aggregate Metrics)",
      f2Title: "How Many Composite Articles Recalculate from 1 Simple Resource",
      f2Cap:
        "Aggregate structural metrics from the SQLite database (10,681 composite articles, 66,194 breakdown rows, 6,826 unique simple resources in v_unitarios). Zero third-party descriptions or prices exposed.",
      typeNames: {
        mao_de_obra: "Labor (mo*)",
        maquinaria: "Equipment (mq*)",
        material: "Materials (mt*)",
        outro: "Other",
      },
      avgUnitLbl: "articles / resource",
      refsLbl: "refs",
      unitsLbl: "resources",
    },
  };

  function getPeriodOptionsHtml() {
    return INE.map((r, i) => `<option value="${i}">${r[0]}</option>`).join("");
  }

  // ==================== WIDGET 1: 322-MONTH INE ICCHN EXPLORER ====================
  const fig1Hosts = [];

  function mountFig1(host) {
    const lang = host.dataset.wlang || "pt";
    const t = I18N[lang];
    host.innerHTML = `
      <figure class="ix-panel">
        <div class="ix-head">
          <div>
            <div class="fig-kicker">${t.f1Kicker}</div>
            <div class="fig-title">${t.f1Title}</div>
          </div>
          <button type="button" class="ix-reset" data-act="reset">${t.reset}</button>
        </div>
        <div class="ix-controls">
          <div class="ix-ctrl ix-ctrl-sm">
            <span>${t.baseLbl}</span>
            <select class="ix-num" data-role="sel-base">${getPeriodOptionsHtml()}</select>
          </div>
          <div class="ix-ctrl ix-ctrl-sm">
            <span>${t.targetLbl}</span>
            <select class="ix-num" data-role="sel-target">${getPeriodOptionsHtml()}</select>
          </div>
          <div class="ix-ctrl ix-ctrl-seg">
            <span>${t.modeLbl}</span>
            <div class="ix-seg">
              <button type="button" data-mode="index">${t.modeIdx}</button>
              <button type="button" data-mode="rebase">${t.modeReb}</button>
            </div>
          </div>
          <div class="ix-ctrl" style="flex:1 1 240px">
            <span>Presets</span>
            <div class="ix-presets">
              ${PRESETS.map((p) => `<button type="button" data-preset="${p.id}">${p[lang]}</button>`).join("")}
            </div>
          </div>
        </div>
        <div class="ix-live-stats" data-role="kpis"></div>
        <div class="ix-toggles">
          <button type="button" class="ix-tog active red" data-tog="showMo"><span class="dot-red"></span>${t.togMo}</button>
          <button type="button" class="ix-tog active" data-tog="showMat"><span class="dot-ink"></span>${t.togMat}</button>
          <button type="button" class="ix-tog active" data-tog="showTotal"><span class="dot-grey"></span>${t.togTot}</button>
        </div>
        <div class="ix-readout-sm" data-role="readout"></div>
        <div data-role="chart"></div>
        <figcaption>${t.f1Cap}</figcaption>
      </figure>
    `;

    host.querySelector('[data-role="sel-base"]').addEventListener("change", (e) => {
      const v = Number(e.target.value);
      state.baseIdx = Math.min(v, state.targetIdx - 1);
      if (state.baseIdx < 0) state.baseIdx = 0;
      updateAll();
    });
    host.querySelector('[data-role="sel-target"]').addEventListener("change", (e) => {
      const v = Number(e.target.value);
      state.targetIdx = Math.max(v, state.baseIdx + 1);
      if (state.targetIdx >= INE.length) state.targetIdx = INE.length - 1;
      state.hoverIdx = state.targetIdx;
      updateAll();
    });
    host.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.chartMode = btn.dataset.mode;
        updateAllFig1();
      });
    });
    host.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pr = PRESETS.find((x) => x.id === btn.dataset.preset);
        if (!pr) return;
        state.baseIdx = byPeriod[pr.b].idx;
        state.targetIdx = byPeriod[pr.t].idx;
        state.hoverIdx = state.targetIdx;
        updateAll();
      });
    });
    host.querySelectorAll("[data-tog]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state[btn.dataset.tog] = !state[btn.dataset.tog];
        updateAllFig1();
      });
    });
    host.querySelector('[data-act="reset"]').addEventListener("click", () => {
      state.baseIdx = byPeriod["2022-06"].idx;
      state.targetIdx = INE.length - 1;
      state.chartMode = "rebase";
      state.showTotal = true;
      state.showMat = true;
      state.showMo = true;
      state.hoverIdx = INE.length - 1;
      updateAll();
    });

    fig1Hosts.push(host);
  }

  function updateAllFig1() {
    const bRow = INE[state.baseIdx];
    const tRow = INE[state.targetIdx];
    const dTot = (tRow[1] / bRow[1] - 1) * 100;
    const dMat = (tRow[2] / bRow[2] - 1) * 100;
    const dMo = (tRow[3] / bRow[3] - 1) * 100;

    const slice = INE.slice(state.baseIdx, state.targetIdx + 1);
    const normVal = (val, base) => (state.chartMode === "rebase" ? (val / base) * 100 : val);

    const allVals = [];
    slice.forEach((r) => {
      if (state.showTotal) allVals.push(normVal(r[1], bRow[1]));
      if (state.showMat) allVals.push(normVal(r[2], bRow[2]));
      if (state.showMo) allVals.push(normVal(r[3], bRow[3]));
    });
    const minY = allVals.length ? Math.floor((Math.min(...allVals) - 2) / 5) * 5 : 90;
    const maxY = allVals.length ? Math.ceil((Math.max(...allVals) + 2) / 5) * 5 : 150;
    const spanY = Math.max(5, maxY - minY);

    const W = 740;
    const H = 240;
    const padL = 44;
    const padR = 20;
    const padT = 18;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xOf = (localI) => padL + (slice.length <= 1 ? 0 : (localI / (slice.length - 1)) * plotW);
    const yOf = (v) => padT + plotH - ((v - minY) / spanY) * plotH;

    const makePath = (colIdx) =>
      slice
        .map((r, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(normVal(r[colIdx], bRow[colIdx])).toFixed(1)}`)
        .join(" ");

    const hIdxGlobal = Math.max(state.baseIdx, Math.min(state.targetIdx, state.hoverIdx));
    const hLocal = hIdxGlobal - state.baseIdx;
    const hRow = INE[hIdxGlobal];
    const hx = xOf(hLocal);

    fig1Hosts.forEach((host) => {
      const lang = host.dataset.wlang || "pt";
      const t = I18N[lang];
      host.querySelector('[data-role="sel-base"]').value = String(state.baseIdx);
      host.querySelector('[data-role="sel-target"]').value = String(state.targetIdx);
      host.querySelectorAll("[data-mode]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.mode === state.chartMode);
      });
      host.querySelectorAll("[data-preset]").forEach((btn) => {
        const pr = PRESETS.find((x) => x.id === btn.dataset.preset);
        btn.classList.toggle("active", pr && byPeriod[pr.b].idx === state.baseIdx && byPeriod[pr.t].idx === state.targetIdx);
      });
      host.querySelectorAll("[data-tog]").forEach((btn) => {
        btn.classList.toggle("active", Boolean(state[btn.dataset.tog]));
      });

      host.querySelector('[data-role="kpis"]').innerHTML = `
        <div class="ix-stat"><span>${t.kpiTot} (${bRow[0]}→${tRow[0]})</span><strong>${fmtSignedPct(dTot, lang)}</strong></div>
        <div class="ix-stat"><span>${t.kpiMat}</span><strong>${fmtSignedPct(dMat, lang)}</strong></div>
        <div class="ix-stat red"><span>${t.kpiMo}</span><strong>${fmtSignedPct(dMo, lang)}</strong></div>
      `;
      host.querySelector('[data-role="readout"]').textContent = t.hoverTxt(hRow, bRow);

      const grid = [0, 0.25, 0.5, 0.75, 1]
        .map((f) => {
          const val = minY + spanY * f;
          const y = yOf(val);
          return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e4e6ea" stroke-width="1"/>
                  <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="#5b6472">${Math.round(val)}</text>`;
        })
        .join("");

      const xTickIndices = [0, Math.floor((slice.length - 1) * 0.25), Math.floor((slice.length - 1) * 0.5), Math.floor((slice.length - 1) * 0.75), slice.length - 1];
      const uniqXTicks = Array.from(new Set(xTickIndices));
      const xLabels = uniqXTicks
        .map((i) => `<text x="${xOf(i)}" y="${H - 10}" text-anchor="middle" font-size="9" font-weight="700" fill="#5b6472">${slice[i][0]}</text>`)
        .join("");

      const baseLine = state.chartMode === "rebase" && minY < 100 && maxY > 100
        ? `<line x1="${padL}" y1="${yOf(100)}" x2="${W - padR}" y2="${yOf(100)}" stroke="#9ca3af" stroke-dasharray="4,3" stroke-width="1"/>`
        : "";

      const wrap = host.querySelector('[data-role="chart"]');
      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;border:1px solid #e4e6ea;background:#ffffff;cursor:crosshair" data-role="svg-el">
          ${grid}
          ${baseLine}
          <line x1="${hx}" y1="${padT}" x2="${hx}" y2="${padT + plotH}" stroke="#0a0a0a" stroke-dasharray="3,3" stroke-width="1" opacity="0.5"/>
          ${state.showTotal ? `<path d="${makePath(1)}" fill="none" stroke="#6b7280" stroke-width="1.8" stroke-dasharray="4,2"/>` : ""}
          ${state.showMat ? `<path d="${makePath(2)}" fill="none" stroke="#0a0a0a" stroke-width="2.2"/>` : ""}
          ${state.showMo ? `<path d="${makePath(3)}" fill="none" stroke="#e13b47" stroke-width="2.4"/>` : ""}
          ${state.showTotal ? `<circle cx="${hx}" cy="${yOf(normVal(hRow[1], bRow[1]))}" r="3.2" fill="#6b7280" stroke="#fff" stroke-width="1"/>` : ""}
          ${state.showMat ? `<circle cx="${hx}" cy="${yOf(normVal(hRow[2], bRow[2]))}" r="3.8" fill="#0a0a0a" stroke="#fff" stroke-width="1"/>` : ""}
          ${state.showMo ? `<circle cx="${hx}" cy="${yOf(normVal(hRow[3], bRow[3]))}" r="4.2" fill="#e13b47" stroke="#fff" stroke-width="1"/>` : ""}
          <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#0a0a0a" stroke-width="1.2"/>
          ${xLabels}
        </svg>
      `;

      const svgEl = wrap.querySelector('[data-role="svg-el"]');
      svgEl.addEventListener("mousemove", (e) => {
        const rect = svgEl.getBoundingClientRect();
        const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
        const frac = Math.max(0, Math.min(1, (relX - padL) / plotW));
        const nextIdx = state.baseIdx + Math.round(frac * (slice.length - 1));
        if (nextIdx !== state.hoverIdx) {
          state.hoverIdx = nextIdx;
          updateAllFig1();
        }
      });
    });
  }

  // ==================== WIDGET 2: SPLIT RECALCULATION SIMULATOR ====================
  const table1Hosts = [];

  function mountTable1(host) {
    const lang = host.dataset.wlang || "pt";
    const t = I18N[lang];
    host.innerHTML = `
      <div class="ix-panel">
        <div class="ix-head">
          <div>
            <div class="fig-kicker">${t.t1Kicker}</div>
            <div class="fig-title">${t.t1Title}</div>
          </div>
          <button type="button" class="ix-reset" data-act="reset">${t.reset}</button>
        </div>
        <div class="ix-controls">
          <div class="ix-ctrl" style="flex:1 1 250px">
            <span>${t.profLbl}</span>
            <select class="ix-num" data-role="sel-prof">
              ${DATA.profiles.map((p) => `<option value="${p.id}">${p[lang]}</option>`).join("")}
            </select>
          </div>
          <div class="ix-ctrl ix-ctrl-sm">
            <span>${t.basePriceLbl}</span>
            <input type="number" class="ix-num" min="1" max="50000" step="1" data-role="in-bp" value="${state.basePrice}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.matAdjLbl}: <strong data-role="lbl-ma">0%</strong></span>
            <input type="range" min="-20" max="25" step="1" data-role="sl-ma" value="${state.localMatAdj}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.moAdjLbl}: <strong data-role="lbl-la">0%</strong></span>
            <input type="range" min="-15" max="30" step="1" data-role="sl-la" value="${state.localMoAdj}" />
          </div>
        </div>
        <div class="ix-live-stats" data-role="kpis"></div>
        <div class="ix-readout-sm" data-role="comp"></div>
        <div class="table-wrap" style="margin-top:10px;margin-bottom:8px">
          <table>
            <thead><tr>${t.cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
            <tbody data-role="tbody"></tbody>
          </table>
        </div>
        <p class="table-note" style="margin-bottom:0" data-role="note"></p>
      </div>
    `;

    host.querySelector('[data-role="sel-prof"]').addEventListener("change", (e) => {
      const p = DATA.profiles.find((x) => x.id === e.target.value);
      if (!p) return;
      state.profileId = p.id;
      state.basePrice = p.basePrice;
      state.wMat = p.mat;
      state.wMo = p.mo;
      state.wMq = p.mq;
      state.wCd = p.cd;
      updateAllTable1();
    });
    host.querySelector('[data-role="in-bp"]').addEventListener("input", (e) => {
      const v = Number(e.target.value);
      if (v > 0) {
        state.basePrice = v;
        updateAllTable1();
      }
    });
    host.querySelector('[data-role="sl-ma"]').addEventListener("input", (e) => {
      state.localMatAdj = Number(e.target.value);
      updateAllTable1();
    });
    host.querySelector('[data-role="sl-la"]').addEventListener("input", (e) => {
      state.localMoAdj = Number(e.target.value);
      updateAllTable1();
    });
    host.querySelector('[data-act="reset"]').addEventListener("click", () => {
      const p = DATA.profiles[0];
      state.profileId = p.id;
      state.basePrice = p.basePrice;
      state.wMat = p.mat;
      state.wMo = p.mo;
      state.wMq = p.mq;
      state.wCd = p.cd;
      state.localMatAdj = 0;
      state.localMoAdj = 0;
      updateAllTable1();
    });

    table1Hosts.push(host);
  }

  function updateAllTable1() {
    const bRow = INE[state.baseIdx];
    const tRow = INE[state.targetIdx];
    const fTot = tRow[1] / bRow[1];
    const fMat = tRow[2] / bRow[2];
    const fMo = tRow[3] / bRow[3];

    const fMatEff = fMat * (1 + state.localMatAdj / 100);
    const fMoEff = fMo * (1 + state.localMoAdj / 100);

    const directSum = state.wMat + state.wMo + state.wMq;
    const cdPctOnDirect = state.wCd / Math.max(1, directSum);

    const bpMat = state.basePrice * (state.wMat / 100);
    const bpMo = state.basePrice * (state.wMo / 100);
    const bpMq = state.basePrice * (state.wMq / 100);
    const bpCd = state.basePrice * (state.wCd / 100);

    // Single headline index
    const sMat = bpMat * fTot;
    const sMo = bpMo * fTot;
    const sMq = bpMq * fTot;
    const sCd = (sMat + sMo + sMq) * cdPctOnDirect;
    const singleTot = sMat + sMo + sMq + sCd;

    // Split + local overrides
    const hMat = bpMat * fMatEff;
    const hMo = bpMo * fMoEff;
    const hMq = bpMq * fTot;
    const hCd = (hMat + hMo + hMq) * cdPctOnDirect;
    const splitTot = hMat + hMo + hMq + hCd;

    const gapEur = singleTot - splitTot;
    const gapPct = ((singleTot - splitTot) / Math.max(0.01, splitTot)) * 100;

    table1Hosts.forEach((host) => {
      const lang = host.dataset.wlang || "pt";
      const t = I18N[lang];
      host.querySelector('[data-role="sel-prof"]').value = state.profileId;
      const bpEl = host.querySelector('[data-role="in-bp"]');
      if (document.activeElement !== bpEl) bpEl.value = state.basePrice;
      host.querySelector('[data-role="sl-ma"]').value = state.localMatAdj;
      host.querySelector('[data-role="sl-la"]').value = state.localMoAdj;
      host.querySelector('[data-role="lbl-ma"]').textContent = fmtSignedPct(state.localMatAdj, lang);
      host.querySelector('[data-role="lbl-la"]').textContent = fmtSignedPct(state.localMoAdj, lang);

      host.querySelector('[data-role="kpis"]').innerHTML = `
        <div class="ix-stat"><span>${t.kpiSingle}</span><strong>${fmtEur(singleTot, lang)}</strong></div>
        <div class="ix-stat"><span>${t.kpiSplit}</span><strong>${fmtEur(splitTot, lang)}</strong></div>
        <div class="ix-stat${gapEur < -0.05 ? " red" : ""}"><span>${t.kpiGap}</span><strong>${gapEur > 0 ? "+" : ""}${fmtEur(gapEur, lang)} (${fmtSignedPct(gapPct, lang)})</strong></div>
      `;
      host.querySelector('[data-role="comp"]').textContent = t.compHint(state.wMat, state.wMo, state.wMq, state.wCd);

      host.querySelector('[data-role="tbody"]').innerHTML = `
        <tr>
          <td>${t.rows.mat}</td><td>${state.wMat}%</td><td>${fmtEur(bpMat, lang)}</td>
          <td>×${fmtDec(fMatEff, 4, lang)}</td><td>${fmtEur(sMat, lang)}</td><td>${fmtEur(hMat, lang)}</td>
        </tr>
        <tr>
          <td>${t.rows.mo}</td><td>${state.wMo}%</td><td>${fmtEur(bpMo, lang)}</td>
          <td>×${fmtDec(fMoEff, 4, lang)}</td><td>${fmtEur(sMo, lang)}</td><td>${fmtEur(hMo, lang)}</td>
        </tr>
        <tr>
          <td>${t.rows.mq}</td><td>${state.wMq}%</td><td>${fmtEur(bpMq, lang)}</td>
          <td>×${fmtDec(fTot, 4, lang)}</td><td>${fmtEur(sMq, lang)}</td><td>${fmtEur(hMq, lang)}</td>
        </tr>
        <tr>
          <td>${t.rows.cd}</td><td>${state.wCd}%</td><td>${fmtEur(bpCd, lang)}</td>
          <td>${fmtDec(cdPctOnDirect * 100, 1, lang)}%</td><td>${fmtEur(sCd, lang)}</td><td>${fmtEur(hCd, lang)}</td>
        </tr>
        <tr style="border-top:2px solid #0a0a0a;font-weight:900">
          <td>${t.rows.tot}</td><td>100%</td><td>${fmtEur(state.basePrice, lang)}</td>
          <td>-</td><td>${fmtEur(singleTot, lang)}</td><td class="${gapEur < -0.05 ? "num-red" : ""}">${fmtEur(splitTot, lang)}</td>
        </tr>
      `;
      host.querySelector('[data-role="note"]').textContent = t.t1Note(
        bRow[0],
        tRow[0],
        (fTot - 1) * 100,
        ((splitTot / state.basePrice) - 1) * 100
      );
    });
  }

  // ==================== WIDGET 3: v_unitarios LEVERAGE ====================
  function mountFig2(host) {
    const lang = host.dataset.wlang || "pt";
    const t = I18N[lang];
    const items = DATA.meta.unitLeverage.slice().sort((a, b) => b.avg - a.avg);
    const maxAvg = Math.max(...items.map((x) => x.avg), 1);

    const barsHtml = items
      .map((it) => {
        const wPct = Math.max(4, (it.avg / maxAvg) * 100);
        const isMo = it.tipo === "mao_de_obra";
        const col = isMo ? "#e13b47" : "#0a0a0a";
        return `
          <div style="margin-bottom:13px">
            <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:0.8rem;margin-bottom:4px;gap:8px;flex-wrap:wrap">
              <strong style="color:${isMo ? "#e13b47" : "#0a0a0a"}">${t.typeNames[it.tipo] || it.tipo}</strong>
              <span style="color:#5b6472;font-variant-numeric:tabular-nums">
                <strong>${fmtDec(it.avg, 1, lang)}</strong> ${t.avgUnitLbl} · ${fmtInt(it.unitarios, lang)} ${t.unitsLbl} → ${fmtInt(it.refs, lang)} ${t.refsLbl}
              </span>
            </div>
            <div style="height:20px;width:100%;background:#f7f7f8;border:1px solid #e4e6ea">
              <div style="height:100%;width:${wPct.toFixed(1)}%;background:${col}"></div>
            </div>
          </div>
        `;
      })
      .join("");

    host.innerHTML = `
      <figure class="ix-panel">
        <div class="fig-kicker">${t.f2Kicker}</div>
        <div class="fig-title">${t.f2Title}</div>
        <div style="margin-top:14px">${barsHtml}</div>
        <figcaption>${t.f2Cap}</figcaption>
      </figure>
    `;
  }

  function updateAll() {
    updateAllFig1();
    updateAllTable1();
  }

  document.querySelectorAll('.ix-host[data-widget="fig1"]').forEach(mountFig1);
  document.querySelectorAll('.ix-host[data-widget="table1"]').forEach(mountTable1);
  document.querySelectorAll('.ix-host[data-widget="fig2"]').forEach(mountFig2);
  updateAll();
})();
