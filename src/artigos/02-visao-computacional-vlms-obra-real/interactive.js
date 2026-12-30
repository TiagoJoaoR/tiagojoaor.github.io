(function () {
  const DATA = window.__ARTICLE_DATA__;
  if (!DATA) return;

  const fmtDec = (v, dec, lang) => {
    if (v === null || v === undefined || Number.isNaN(v)) return "-";
    const s = Number(v).toFixed(dec);
    return lang === "en" ? s : s.replace(".", ",");
  };

  // Shared state across PT and EN panels
  const state = {
    // Widget 1: Structural heatmap signal simulator
    scenario: "cloud", // cloud | slab | rain | drift
    wSobel: 55,
    wClahe: 30,
    wLab: 15,
    noiseFloor: 18,

    // Widget 2: Continuity & 155-day ERA5 explorer
    rainThr: 15,
    gustThr: 55,
    lowChgThr: DATA.pilot.lowChgThresh, // 9.3
    showRain: true,
    showChg: true,
    showPours: true,
    hoverWeekIdx: 22, // W23 (176 mm storm week)

    // Widget 3: 72h Concrete curing auditor
    cureRainCrit: 35,
    cureHeatWarn: 32,
    cureColdWarn: 5,
    simRain72: 18,
    simTmin72: 7.5,
    simTmax72: 26.0,
    simGust72: 42,
    selectedPourId: "B03",
  };

  const SCENARIOS = {
    cloud: {
      pt: "Nuvem + Sombra",
      en: "Cloud + Shadow",
      descPt: "Passagem rápida de nuvens altera o brilho global da cena, sem alteração física na estrutura (apenas trabalho pontual na Zona B).",
      descEn: "Fast cloud cover shifts global exposure across the frame with no structural work except localized progress in Zone B.",
      // [naivePct, edgeSignal, lumaSignal, chromaSignal] per zone (A, B, C, D) + background sky/ground false signal
      zones: [
        { naive: 68, edge: 6, luma: 52, chroma: 10 },
        { naive: 74, edge: 76, luma: 62, chroma: 44 }, // actual work in Zone B
        { naive: 62, edge: 8, luma: 48, chroma: 12 },
        { naive: 58, edge: 10, luma: 44, chroma: 10 },
      ],
      bg: { naive: 64, edge: 4, luma: 46, chroma: 8 },
    },
    slab: {
      pt: "Laje Nova + Cofragem",
      en: "New Slab + Formwork",
      descPt: "Avanço estrutural real nas Zonas B e C (cofragem amarela e betão fresco) sob luz estável.",
      descEn: "Real structural advance in Zones B and C (yellow formwork and fresh concrete) under stable lighting.",
      zones: [
        { naive: 18, edge: 12, luma: 14, chroma: 10 },
        { naive: 72, edge: 84, luma: 64, chroma: 78 },
        { naive: 66, edge: 78, luma: 58, chroma: 70 },
        { naive: 26, edge: 22, luma: 20, chroma: 16 },
      ],
      bg: { naive: 16, edge: 6, luma: 12, chroma: 8 },
    },
    rain: {
      pt: "Chuva / Piso Molhado",
      en: "Rain / Wet Slab",
      descPt: "Betão molhado escurece toda a plataforma e altera a tonalidade sem avanço construtivo real.",
      descEn: "Wet concrete darkens the entire deck and shifts color tones with no physical progress.",
      zones: [
        { naive: 78, edge: 10, luma: 64, chroma: 42 },
        { naive: 74, edge: 12, luma: 60, chroma: 38 },
        { naive: 82, edge: 14, luma: 68, chroma: 46 },
        { naive: 70, edge: 12, luma: 58, chroma: 36 },
      ],
      bg: { naive: 72, edge: 8, luma: 56, chroma: 30 },
    },
    drift: {
      pt: "Desvio Câmara (8 px)",
      en: "Camera Drift (8 px)",
      descPt: "Sem estabilização ORB+RANSAC, um desvio de 8 px cria halos falsos em todas as arestas; estabilizado, o ruído cai para o nível residual.",
      descEn: "Without ORB+RANSAC stabilization, an 8 px camera shift creates false halos along every edge; once stabilized, residual noise collapses.",
      zones: [
        { naive: 84, edge: 12, luma: 14, chroma: 10 },
        { naive: 88, edge: 74, luma: 54, chroma: 48 },
        { naive: 80, edge: 10, luma: 12, chroma: 10 },
        { naive: 86, edge: 14, luma: 16, chroma: 12 },
      ],
      bg: { naive: 76, edge: 8, luma: 10, chroma: 8 },
    },
  };

  const I18N = {
    pt: {
      f1Kicker: "Figura 01 · Simulador Interativo do Mapa Estrutural (Camadas 1–2)",
      f1Title: "Subtração Simples vs. Fusão Ponderada (Sobel + CLAHE + LAB)",
      reset: "Repor",
      scenLbl: "Cenário de campo",
      sobelLbl: "Sobel (Arestas)",
      claheLbl: "CLAHE (Luma)",
      labLbl: "LAB (Cor)",
      noiseLbl: "Corte Ruído",
      leftTitle: "Subtração Simples (|A - B|)",
      rightTitle: "Mapa Ponderado (Estabilizado)",
      fpNaive: "Ruído Falso (Subtração)",
      fpWeighted: "Ruído Falso (Ponderado)",
      snrLbl: "Contraste Obra / Ruído",
      f1Cap:
        "Dados reais do piloto: 152/155 frames válidos (3 IR rejeitados), desvio médio de 5,67 px corrigido por ORB+RANSAC (máx. 15,65 px) e 78,5% de área enquadrada alterada ao longo do semestre. Os pesos padrão do pipeline são 55% Sobel, 30% CLAHE e 15% LAB com supressão abaixo de 18%.",

      f2Kicker: "Figura 02 · Explorador Real de 155 Dias (Open-Meteo ERA5 + Visão)",
      f2Title: "Continuidade Semanal da Obra e Impacto Climático (S01 a S27)",
      rainThrLbl: "Chuva forte",
      gustThrLbl: "Rajada alerta",
      lowChgLbl: "Limiar baixa ativ.",
      togRain: "Chuva semanal (mm)",
      togChg: "Índice visual médio",
      togPours: "Betonagens (B01–B04)",
      kpiProd: "Dias Produtivos",
      kpiDry: "Abrandamento Seco",
      kpiWx: "Impacto Intempérie",
      daysShort: "dias",
      wkPrefix: "S",
      pourWord: "betonagem",
      poursWord: "betonagens",
      wxDaysWord: "d intempérie",
      dryDaysWord: "d abrand. seco",
      f2Readout: (w) =>
        `Semana S${String(w.wk).padStart(2, "0")} (${w.days} dias capturados) · Chuva: ${fmtDec(w.rain, 1, "pt")} mm · Índice visual médio: ${fmtDec(w.avgChg, 1, "pt")} · Intempérie: ${w.wxDays} d · Abrand. seco: ${w.dryDays} d${w.pours.length ? " · Betonagem: " + w.pours.join(", ") : ""}`,
      f2Cap:
        "Série anonimizada real dos 155 dias capturados (27 semanas relativas, sem datas nem coordenadas). Total do semestre: 424,0 mm de chuva, 12 dias de chuva forte, rajadas até 70,6 km/h e máxima de 38,3 °C. Passe o cursor nas barras para inspecionar cada semana.",

      t1Kicker: "Tabela Interativa · Auditoria de Cura de Betão (Janela Crítica 72h)",
      t1Title: "Semáforo Climático das 4 Betonagens Estruturais + Simulador",
      critRainLbl: "Chuva crítica 72h",
      warnHeatLbl: "Calor alerta",
      warnColdLbl: "Frio alerta",
      simHead: "Simular Nova Betonagem (B05)",
      simRain: "Chuva 72h (mm)",
      simTmin: "T. Mín (°C)",
      simTmax: "T. Máx (°C)",
      simGust: "Rajada (km/h)",
      cols: ["ID & Elemento", "Semana", "Chuva 72h", "Pico 24h", "T. Mín / Máx", "Rajada", "Diagnóstico 72h"],
      simName: "Nova Laje (Simulação)",
      stOptimal: "Cura Ótima",
      stCautionRain: "Condicionada (Chuva)",
      stCautionHeat: "Condicionada (Calor)",
      stCautionCold: "Condicionada (Frio)",
      stCautionWind: "Condicionada (Vento)",
      stCritRain: "Crítico (Chuva 72h)",
      stCritHeat: "Crítico (Calor)",
      stCritCold: "Crítico (Frio)",
      assessOk: "Condições térmicas e hídricas favoráveis nas 72h críticas (baixo risco de retração ou lavagem).",
      assessRainCrit: (r, pk) => `Chuva intensa nas 72h (${fmtDec(r, 1, "pt")} mm; pico ${fmtDec(pk, 1, "pt")} mm/dia): verificar acabamento superficial e lavagem de pasta.`,
      assessRainWarn: (r) => `Precipitação moderada nas 72h (${fmtDec(r, 1, "pt")} mm): monitorizar drenagem e proteção inicial.`,
      assessHeatCrit: (t) => `Calor extremo nas 72h (máx. ${fmtDec(t, 1, "pt")} °C): elevado risco de retração plástica; cura húmida intensiva obrigatória.`,
      assessHeatWarn: (t) => `Temperatura elevada nas 72h (máx. ${fmtDec(t, 1, "pt")} °C): reforçar proteção contra evaporação rápida.`,
      assessColdCrit: (t) => `Mínima crítica nas 72h (${fmtDec(t, 1, "pt")} °C): abrandamento da hidratação do cimento; validar prazo de descofragem.`,
      assessColdWarn: (t) => `Noites frias nas 72h (${fmtDec(t, 1, "pt")} °C): respeitar tempos mínimos de descofragem.`,
      assessWind: (g) => `Rajadas fortes (${fmtDec(g, 1, "pt")} km/h): risco acrescido de secagem superficial.`,
      t1Note:
        "Auditoria automática cruzando cada betonagem estrutural com as 72h seguintes na API Open-Meteo ERA5. Clique em qualquer linha para ler o parecer técnico detalhado.",
    },
    en: {
      f1Kicker: "Figure 01 · Interactive Structural Map Simulator (Layers 1–2)",
      f1Title: "Raw Pixel Subtraction vs. Weighted Fusion (Sobel + CLAHE + LAB)",
      reset: "Reset",
      scenLbl: "Field scenario",
      sobelLbl: "Sobel (Edges)",
      claheLbl: "CLAHE (Luma)",
      labLbl: "LAB (Color)",
      noiseLbl: "Noise Cut",
      leftTitle: "Raw Pixel Diff (|A - B|)",
      rightTitle: "Weighted Map (Stabilized)",
      fpNaive: "False Noise (Raw Diff)",
      fpWeighted: "False Noise (Weighted)",
      snrLbl: "Work / Noise Contrast",
      f1Cap:
        "Audited pilot baseline: 152/155 valid frames (3 IR rejected), 5.67 px mean drift corrected via ORB+RANSAC (max 15.65 px), and 78.5% frame area altered over six months. Default pipeline weights are 55% Sobel, 30% CLAHE, and 15% LAB with background suppression below 18%.",

      f2Kicker: "Figure 02 · Real 155-Day Explorer (Open-Meteo ERA5 + Vision)",
      f2Title: "Weekly Site Continuity and Weather Impact (W01 to W27)",
      rainThrLbl: "Heavy rain",
      gustThrLbl: "Wind gust alert",
      lowChgLbl: "Low-activity cut",
      togRain: "Weekly rain (mm)",
      togChg: "Mean visual index",
      togPours: "Pours (B01–B04)",
      kpiProd: "Productive Days",
      kpiDry: "Dry Slowdown",
      kpiWx: "Weather Impacted",
      daysShort: "days",
      wkPrefix: "W",
      pourWord: "pour",
      poursWord: "pours",
      wxDaysWord: "d weather",
      dryDaysWord: "d dry slow",
      f2Readout: (w) =>
        `Week W${String(w.wk).padStart(2, "0")} (${w.days} captured days) · Rain: ${fmtDec(w.rain, 1, "en")} mm · Mean visual index: ${fmtDec(w.avgChg, 1, "en")} · Weather: ${w.wxDays} d · Dry slow: ${w.dryDays} d${w.pours.length ? " · Pour: " + w.pours.join(", ") : ""}`,
      f2Cap:
        "Real anonymized 155-day pilot series (27 relative weeks, zero calendar dates or coordinates). Six-month totals: 424.0 mm rainfall, 12 heavy-rain days, gusts up to 70.6 km/h, and highs up to 38.3 °C. Hover across the chart to inspect any week.",

      t1Kicker: "Interactive Table · Concrete Curing Audit (Critical 72h Window)",
      t1Title: "72-Hour Weather Traffic Light Across 4 Structural Pours + Simulator",
      critRainLbl: "Critical 72h rain",
      warnHeatLbl: "Heat alert",
      warnColdLbl: "Cold alert",
      simHead: "Simulate Custom Pour (B05)",
      simRain: "72h Rain (mm)",
      simTmin: "Min T (°C)",
      simTmax: "Max T (°C)",
      simGust: "Gust (km/h)",
      cols: ["ID & Element", "Week", "72h Rain", "24h Peak", "Min / Max T", "Gust", "72h Assessment"],
      simName: "Custom Slab (Simulated)",
      stOptimal: "Optimal Curing",
      stCautionRain: "Caution (Rain)",
      stCautionHeat: "Caution (Heat)",
      stCautionCold: "Caution (Cold)",
      stCautionWind: "Caution (Wind)",
      stCritRain: "Critical (72h Rain)",
      stCritHeat: "Critical (Heat)",
      stCritCold: "Critical (Cold)",
      assessOk: "Favorable thermal and moisture conditions across the critical 72h window (low shrinkage or washout risk).",
      assessRainCrit: (r, pk) => `Heavy rainfall over 72h (${fmtDec(r, 1, "en")} mm; peak ${fmtDec(pk, 1, "en")} mm/day): inspect surface finish and paste washout.`,
      assessRainWarn: (r) => `Moderate rainfall over 72h (${fmtDec(r, 1, "en")} mm): monitor drainage and early surface protection.`,
      assessHeatCrit: (t) => `Extreme heat over 72h (max ${fmtDec(t, 1, "en")} °C): high plastic shrinkage risk; intensive wet curing required.`,
      assessHeatWarn: (t) => `Elevated temperature over 72h (max ${fmtDec(t, 1, "en")} °C): protect against rapid surface evaporation.`,
      assessColdCrit: (t) => `Critical low over 72h (${fmtDec(t, 1, "en")} °C): slower cement hydration; verify formwork stripping schedule.`,
      assessColdWarn: (t) => `Cold nights over 72h (${fmtDec(t, 1, "en")} °C): observe minimum formwork stripping times.`,
      assessWind: (g) => `Strong gusts (${fmtDec(g, 1, "en")} km/h): increased risk of rapid surface drying.`,
      t1Note:
        "Automated audit matching each structural pour with the following 72 hours from Open-Meteo ERA5. Click any row to read the detailed engineering assessment.",
    },
  };

  function heatColor(val, alphaFloor) {
    // Swiss editorial crimson/slate heat scale
    const v = Math.max(0, Math.min(100, val));
    if (v <= alphaFloor) return "rgba(10,10,10,0.03)";
    const norm = Math.min(1, (v - alphaFloor) / Math.max(1, 100 - alphaFloor));
    const a = (0.14 + norm * 0.72).toFixed(2);
    return `rgba(225,59,71,${a})`;
  }

  // ==================== WIDGET 1: HEATMAP SIGNAL SIMULATOR ====================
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
          <div class="ix-ctrl ix-ctrl-seg">
            <span>${t.scenLbl}</span>
            <div class="ix-seg" data-role="scen-seg">
              ${Object.keys(SCENARIOS)
                .map((k) => `<button type="button" data-scen="${k}">${SCENARIOS[k][lang]}</button>`)
                .join("")}
            </div>
          </div>
          <div class="ix-ctrl">
            <span>${t.sobelLbl}: <strong data-role="lbl-sobel">55%</strong></span>
            <input type="range" min="0" max="100" step="5" data-role="sl-sobel" value="${state.wSobel}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.claheLbl}: <strong data-role="lbl-clahe">30%</strong></span>
            <input type="range" min="0" max="100" step="5" data-role="sl-clahe" value="${state.wClahe}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.labLbl}: <strong data-role="lbl-lab">15%</strong></span>
            <input type="range" min="0" max="100" step="5" data-role="sl-lab" value="${state.wLab}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.noiseLbl}: <strong data-role="lbl-noise">18%</strong></span>
            <input type="range" min="0" max="40" step="2" data-role="sl-noise" value="${state.noiseFloor}" />
          </div>
        </div>
        <div class="ix-live-stats" data-role="kpis"></div>
        <div class="ix-readout" data-role="desc"></div>
        <div class="fig-grid-2">
          <div>
            <div class="mini-lbl">${t.leftTitle}</div>
            <div data-role="svg-naive"></div>
          </div>
          <div>
            <div class="mini-lbl">${t.rightTitle}</div>
            <div data-role="svg-weighted"></div>
          </div>
        </div>
        <figcaption>${t.f1Cap}</figcaption>
      </figure>
    `;

    host.querySelectorAll("[data-scen]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.scenario = btn.dataset.scen;
        updateAllFig1();
      });
    });
    const bindSlider = (role, key) => {
      const el = host.querySelector(`[data-role="${role}"]`);
      el.addEventListener("input", () => {
        state[key] = Number(el.value);
        updateAllFig1();
      });
    };
    bindSlider("sl-sobel", "wSobel");
    bindSlider("sl-clahe", "wClahe");
    bindSlider("sl-lab", "wLab");
    bindSlider("sl-noise", "noiseFloor");

    host.querySelector('[data-act="reset"]').addEventListener("click", () => {
      state.scenario = "cloud";
      state.wSobel = 55;
      state.wClahe = 30;
      state.wLab = 15;
      state.noiseFloor = 18;
      updateAllFig1();
    });

    fig1Hosts.push(host);
  }

  function renderZoneGridSvg(vals, bgVal, floor, lang) {
    const zNames =
      lang === "en"
        ? ["Zone A · West", "Zone B · East", "Zone C · SW Front", "Zone D · Core/Crane"]
        : ["Zona A · Oeste", "Zona B · Este", "Zona C · Sudoeste", "Zona D · Núcleo"];
    const rects = [
      { x: 18, y: 26, w: 148, h: 66 },
      { x: 174, y: 26, w: 148, h: 66 },
      { x: 18, y: 100, w: 148, h: 66 },
      { x: 174, y: 100, w: 148, h: 66 },
    ];
    const bgFill = heatColor(bgVal, floor);
    const cells = rects
      .map((r, i) => {
        const v = vals[i];
        const eff = v <= floor ? 0 : Math.round(((v - floor) / Math.max(1, 100 - floor)) * 100);
        const fill = heatColor(v, floor);
        const active = eff >= 28;
        const txtCol = eff >= 58 ? "#ffffff" : "#0a0a0a";
        return `
          <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#ffffff" stroke="#d1d5db" stroke-width="1"/>
          <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fill}" stroke="${active ? "#e13b47" : "#0a0a0a"}" stroke-width="${active ? 1.8 : 1}"/>
          <text x="${r.x + 8}" y="${r.y + 18}" font-size="9.5" font-weight="800" fill="${txtCol}">${zNames[i]}</text>
          <text x="${r.x + 8}" y="${r.y + 44}" font-size="18" font-weight="900" fill="${txtCol}">${eff}%</text>
          <text x="${r.x + 8}" y="${r.y + 58}" font-size="8.5" font-weight="700" fill="${txtCol}" opacity="0.85">${lang === "en" ? "Signal" : "Sinal"} ${Math.round(v)}%</text>
        `;
      })
      .join("");

    return `
      <svg viewBox="0 0 340 184" width="100%" style="display:block;border:1px solid #e4e6ea;background:#f7f7f8;">
        <rect x="0" y="0" width="340" height="184" fill="${bgFill}"/>
        <text x="18" y="16" font-size="8.5" font-weight="800" fill="#5b6472" letter-spacing="0.06em">${lang === "en" ? "BACKGROUND NOISE" : "RUÍDO FUNDO"}: ${Math.round(bgVal <= floor ? 0 : ((bgVal - floor) / Math.max(1, 100 - floor)) * 100)}%</text>
        ${cells}
      </svg>
    `;
  }

  function updateAllFig1() {
    const sc = SCENARIOS[state.scenario];
    const sumW = Math.max(1, state.wSobel + state.wClahe + state.wLab);
    const fS = state.wSobel / sumW;
    const fL = state.wClahe / sumW;
    const fC = state.wLab / sumW;

    const naiveVals = sc.zones.map((z) => z.naive);
    const weightVals = sc.zones.map((z) => z.edge * fS + z.luma * fL + z.chroma * fC);
    const bgW = sc.bg.edge * fS + sc.bg.luma * fL + sc.bg.chroma * fC;

    const floor = state.noiseFloor;
    const effFn = (v) => (v <= floor ? 0 : ((v - floor) / Math.max(1, 100 - floor)) * 100);

    // False positive average across non-active zones + background
    const activeIdx = state.scenario === "slab" ? [1, 2] : state.scenario === "rain" ? [] : [1];
    const nonActiveNaive = [sc.bg.naive];
    const nonActiveWeight = [bgW];
    sc.zones.forEach((z, idx) => {
      if (!activeIdx.includes(idx)) {
        nonActiveNaive.push(z.naive);
        nonActiveWeight.push(weightVals[idx]);
      }
    });
    const fpN = nonActiveNaive.reduce((a, b) => a + effFn(b), 0) / nonActiveNaive.length;
    const fpW = nonActiveWeight.reduce((a, b) => a + effFn(b), 0) / nonActiveWeight.length;
    const sigW =
      activeIdx.length > 0
        ? activeIdx.reduce((a, idx) => a + effFn(weightVals[idx]), 0) / activeIdx.length
        : 0;
    const snr = activeIdx.length === 0 ? (fpW < 8 ? "OK" : `${fmtDec(fpW, 0, "en")}%`) : `${fmtDec(sigW / Math.max(1, fpW), 1, "en")}x`;

    fig1Hosts.forEach((host) => {
      const lang = host.dataset.wlang || "pt";
      const t = I18N[lang];
      host.querySelectorAll("[data-scen]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.scen === state.scenario);
      });
      host.querySelector('[data-role="sl-sobel"]').value = state.wSobel;
      host.querySelector('[data-role="sl-clahe"]').value = state.wClahe;
      host.querySelector('[data-role="sl-lab"]').value = state.wLab;
      host.querySelector('[data-role="sl-noise"]').value = state.noiseFloor;

      host.querySelector('[data-role="lbl-sobel"]').textContent = `${Math.round(fS * 100)}%`;
      host.querySelector('[data-role="lbl-clahe"]').textContent = `${Math.round(fL * 100)}%`;
      host.querySelector('[data-role="lbl-lab"]').textContent = `${Math.round(fC * 100)}%`;
      host.querySelector('[data-role="lbl-noise"]').textContent = `${state.noiseFloor}%`;

      const snrDisp =
        activeIdx.length === 0
          ? fpW < 10
            ? lang === "en"
              ? "Clean (0 false alarms)"
              : "Limpo (sem falsos alertas)"
            : `${fmtDec(fpW, 0, lang)}% ${lang === "en" ? "leakage" : "fuga"}`
          : `${fmtDec(sigW / Math.max(1, fpW), 1, lang)}×`;

      host.querySelector('[data-role="kpis"]').innerHTML = `
        <div class="ix-stat red"><span>${t.fpNaive}</span><strong>${fmtDec(fpN, 0, lang)}%</strong></div>
        <div class="ix-stat"><span>${t.fpWeighted}</span><strong>${fmtDec(fpW, 0, lang)}%</strong></div>
        <div class="ix-stat${fpW > 20 ? " red" : ""}"><span>${t.snrLbl}</span><strong>${snrDisp}</strong></div>
      `;
      host.querySelector('[data-role="desc"]').textContent = lang === "en" ? sc.descEn : sc.descPt;
      host.querySelector('[data-role="svg-naive"]').innerHTML = renderZoneGridSvg(naiveVals, sc.bg.naive, floor, lang);
      host.querySelector('[data-role="svg-weighted"]').innerHTML = renderZoneGridSvg(weightVals, bgW, floor, lang);
    });
  }

  // ==================== WIDGET 2: 155-DAY CONTINUITY & ERA5 EXPLORER ====================
  const fig2Hosts = [];

  function computeContinuity() {
    let prod = 0;
    let drySlow = 0;
    let wxImp = 0;
    const wkMap = new Map();

    // Map pour IDs by dayIdx
    const pourByDay = Object.create(null);
    DATA.pours.forEach((p) => {
      pourByDay[p.dayIdx] = p.id;
    });

    DATA.days.forEach((d) => {
      // [dayIdx, weekIdx, dow, chg, precip, phours, tmax, tmin, gust, peakW, hasVeh, isPour]
      const [dayIdx, wk, dow, chg, precip, phours, , , gust, peakW, hasVeh, isPour] = d;
      const isSev = precip >= state.rainThr || (precip >= state.rainThr * (2 / 3) && phours >= 6) || gust >= state.gustThr;
      let cat = "prod";
      if (isPour) {
        prod += 1;
        cat = "prod";
      } else if (isSev) {
        wxImp += 1;
        cat = "wx";
      } else if (dow < 5 && precip < 1.0 && chg > 0 && chg <= state.lowChgThr && peakW === 0 && !hasVeh) {
        drySlow += 1;
        cat = "dry";
      } else {
        prod += 1;
        cat = "prod";
      }

      if (!wkMap.has(wk)) {
        wkMap.set(wk, { wk, days: 0, rain: 0, chgSum: 0, chgN: 0, wxDays: 0, dryDays: 0, pours: [] });
      }
      const w = wkMap.get(wk);
      w.days += 1;
      w.rain += precip;
      if (chg > 0) {
        w.chgSum += chg;
        w.chgN += 1;
      }
      if (cat === "wx") w.wxDays += 1;
      if (cat === "dry") w.dryDays += 1;
      if (pourByDay[dayIdx]) w.pours.push(pourByDay[dayIdx]);
    });

    const weeks = Array.from(wkMap.values())
      .sort((a, b) => a.wk - b.wk)
      .map((w) => ({
        ...w,
        rain: Math.round(w.rain * 10) / 10,
        avgChg: w.chgN > 0 ? Math.round((w.chgSum / w.chgN) * 10) / 10 : 0,
      }));

    return { prod, drySlow, wxImp, total: DATA.days.length, weeks };
  }

  function mountFig2(host) {
    const lang = host.dataset.wlang || "pt";
    const t = I18N[lang];
    host.innerHTML = `
      <figure class="ix-panel">
        <div class="ix-head">
          <div>
            <div class="fig-kicker">${t.f2Kicker}</div>
            <div class="fig-title">${t.f2Title}</div>
          </div>
          <button type="button" class="ix-reset" data-act="reset">${t.reset}</button>
        </div>
        <div class="ix-controls">
          <div class="ix-ctrl">
            <span>${t.rainThrLbl}: <strong data-role="lbl-rain">15 mm/d</strong></span>
            <input type="range" min="5" max="30" step="1" data-role="sl-rain" value="${state.rainThr}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.gustThrLbl}: <strong data-role="lbl-gust">55 km/h</strong></span>
            <input type="range" min="40" max="75" step="5" data-role="sl-gust" value="${state.gustThr}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.lowChgLbl}: <strong data-role="lbl-chg">9,3</strong></span>
            <input type="range" min="4" max="15" step="0.3" data-role="sl-chg" value="${state.lowChgThr}" />
          </div>
        </div>
        <div class="ix-live-stats" data-role="kpis"></div>
        <div data-role="stack-bar" style="margin-bottom:10px"></div>
        <div class="ix-toggles" style="margin-top:8px">
          <button type="button" class="ix-tog active red" data-tog="showRain"><span class="dot-red"></span>${t.togRain}</button>
          <button type="button" class="ix-tog active" data-tog="showChg"><span class="dot-ink"></span>${t.togChg}</button>
          <button type="button" class="ix-tog active" data-tog="showPours">${t.togPours}</button>
        </div>
        <div class="ix-readout-sm" data-role="readout"></div>
        <div data-role="chart-wrap"></div>
        <figcaption>${t.f2Cap}</figcaption>
      </figure>
    `;

    const bind = (role, key) => {
      const el = host.querySelector(`[data-role="${role}"]`);
      el.addEventListener("input", () => {
        state[key] = Number(el.value);
        updateAllFig2();
      });
    };
    bind("sl-rain", "rainThr");
    bind("sl-gust", "gustThr");
    bind("sl-chg", "lowChgThr");

    host.querySelectorAll("[data-tog]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.tog;
        state[k] = !state[k];
        updateAllFig2();
      });
    });

    host.querySelector('[data-act="reset"]').addEventListener("click", () => {
      state.rainThr = 15;
      state.gustThr = 55;
      state.lowChgThr = DATA.pilot.lowChgThresh;
      state.showRain = true;
      state.showChg = true;
      state.showPours = true;
      state.hoverWeekIdx = 22;
      updateAllFig2();
    });

    fig2Hosts.push(host);
  }

  function updateAllFig2() {
    const res = computeContinuity();
    const pPct = (res.prod / res.total) * 100;
    const dPct = (res.drySlow / res.total) * 100;
    const wPct = (res.wxImp / res.total) * 100;

    const maxRain = Math.max(40, ...res.weeks.map((w) => w.rain));
    const maxChg = Math.max(20, ...res.weeks.map((w) => w.avgChg));

    const W = 740;
    const H = 240;
    const padL = 42;
    const padR = 38;
    const padT = 32;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const stepX = plotW / res.weeks.length;
    const barW = Math.max(8, stepX * 0.62);

    fig2Hosts.forEach((host) => {
      const lang = host.dataset.wlang || "pt";
      const t = I18N[lang];

      host.querySelector('[data-role="sl-rain"]').value = state.rainThr;
      host.querySelector('[data-role="sl-gust"]').value = state.gustThr;
      host.querySelector('[data-role="sl-chg"]').value = state.lowChgThr;
      host.querySelector('[data-role="lbl-rain"]').textContent = `${state.rainThr} mm/d`;
      host.querySelector('[data-role="lbl-gust"]').textContent = `${state.gustThr} km/h`;
      host.querySelector('[data-role="lbl-chg"]').textContent = fmtDec(state.lowChgThr, 1, lang);

      host.querySelectorAll("[data-tog]").forEach((btn) => {
        btn.classList.toggle("active", Boolean(state[btn.dataset.tog]));
      });

      host.querySelector('[data-role="kpis"]').innerHTML = `
        <div class="ix-stat"><span>${t.kpiProd}</span><strong>${fmtDec(pPct, 1, lang)}% (${res.prod}/${res.total})</strong></div>
        <div class="ix-stat"><span>${t.kpiDry}</span><strong>${fmtDec(dPct, 1, lang)}% (${res.drySlow}/${res.total})</strong></div>
        <div class="ix-stat red"><span>${t.kpiWx}</span><strong>${fmtDec(wPct, 1, lang)}% (${res.wxImp}/${res.total})</strong></div>
      `;

      host.querySelector('[data-role="stack-bar"]').innerHTML = `
        <div style="display:flex;height:22px;width:100%;border:1px solid #0a0a0a;overflow:hidden;font-size:0.7rem;font-weight:900;font-variant-numeric:tabular-nums">
          <div style="width:${pPct.toFixed(1)}%;background:#0a0a0a;color:#fff;display:flex;align-items:center;justify-content:center">${pPct >= 10 ? fmtDec(pPct, 1, lang) + "%" : ""}</div>
          <div style="width:${dPct.toFixed(1)}%;background:#9ca3af;color:#0a0a0a;display:flex;align-items:center;justify-content:center">${dPct >= 8 ? fmtDec(dPct, 1, lang) + "%" : ""}</div>
          <div style="width:${wPct.toFixed(1)}%;background:#e13b47;color:#fff;display:flex;align-items:center;justify-content:center">${wPct >= 8 ? fmtDec(wPct, 1, lang) + "%" : ""}</div>
        </div>
      `;

      const activeW = res.weeks[Math.min(state.hoverWeekIdx, res.weeks.length - 1)];
      host.querySelector('[data-role="readout"]').textContent = t.f2Readout(activeW);

      // Build crisp SVG
      const yRain = (v) => padT + plotH - (v / maxRain) * plotH;
      const yChg = (v) => padT + plotH - (v / maxChg) * plotH;
      const xCenter = (i) => padL + i * stepX + stepX / 2;

      const gridLines = [0, 0.25, 0.5, 0.75, 1]
        .map((f) => {
          const y = padT + plotH * (1 - f);
          const rLbl = Math.round(maxRain * f);
          const cLbl = Math.round(maxChg * f);
          return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e4e6ea" stroke-width="1"/>
            <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="#5b6472">${rLbl}</text>
            <text x="${W - padR + 6}" y="${y + 3}" text-anchor="start" font-size="9" fill="#0a0a0a">${cLbl}</text>
          `;
        })
        .join("");

      const bars = state.showRain
        ? res.weeks
            .map((w, i) => {
              const cx = xCenter(i);
              const bh = (w.rain / maxRain) * plotH;
              const y = padT + plotH - bh;
              const fill = w.wxDays > 0 ? "#e13b47" : "#cbd5e1";
              return `<rect x="${cx - barW / 2}" y="${y}" width="${barW}" height="${Math.max(0, bh)}" fill="${fill}" opacity="${i === state.hoverWeekIdx ? 1 : 0.85}"/>`;
            })
            .join("")
        : "";

      let lineSvg = "";
      if (state.showChg) {
        const pts = res.weeks.map((w, i) => `${xCenter(i).toFixed(1)},${yChg(w.avgChg).toFixed(1)}`).join(" ");
        const dots = res.weeks
          .map(
            (w, i) =>
              `<circle cx="${xCenter(i).toFixed(1)}" cy="${yChg(w.avgChg).toFixed(1)}" r="${i === state.hoverWeekIdx ? 4.5 : 2.6}" fill="#0a0a0a" stroke="#ffffff" stroke-width="1"/>`
          )
          .join("");
        lineSvg = `<polyline points="${pts}" fill="none" stroke="#0a0a0a" stroke-width="2"/>${dots}`;
      }

      const pourMarkers = state.showPours
        ? res.weeks
            .map((w, i) => {
              if (!w.pours.length) return "";
              const cx = xCenter(i);
              const cy = padT + 6;
              return `
                <polygon points="${cx},${cy - 5} ${cx + 5},${cy} ${cx},${cy + 5} ${cx - 5},${cy}" fill="#e13b47" stroke="#0a0a0a" stroke-width="1"/>
                <text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="8.5" font-weight="900" fill="#e13b47">${w.pours.join("/")}</text>
              `;
            })
            .join("")
        : "";

      const xLabels = res.weeks
        .map((w, i) => {
          if (i % 3 !== 0 && i !== res.weeks.length - 1) return "";
          return `<text x="${xCenter(i)}" y="${H - 12}" text-anchor="middle" font-size="9" font-weight="700" fill="#5b6472">${t.wkPrefix}${String(w.wk).padStart(2, "0")}</text>`;
        })
        .join("");

      const hoverX = xCenter(state.hoverWeekIdx);
      const hitZones = res.weeks
        .map(
          (_, i) =>
            `<rect x="${padL + i * stepX}" y="${padT}" width="${stepX}" height="${plotH}" fill="transparent" style="cursor:crosshair" data-widx="${i}"/>`
        )
        .join("");

      const wrap = host.querySelector('[data-role="chart-wrap"]');
      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;border:1px solid #e4e6ea;background:#ffffff">
          <text x="${padL}" y="12" font-size="8.5" font-weight="800" fill="#e13b47">${lang === "en" ? "RAIN (mm)" : "CHUVA (mm)"}</text>
          <text x="${W - padR}" y="12" text-anchor="end" font-size="8.5" font-weight="800" fill="#0a0a0a">${lang === "en" ? "VISUAL INDEX" : "ÍNDICE VISUAL"}</text>
          ${gridLines}
          <line x1="${hoverX}" y1="${padT}" x2="${hoverX}" y2="${padT + plotH}" stroke="#0a0a0a" stroke-dasharray="3,3" stroke-width="1" opacity="0.5"/>
          ${bars}
          ${lineSvg}
          ${pourMarkers}
          <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#0a0a0a" stroke-width="1.2"/>
          ${xLabels}
          ${hitZones}
        </svg>
      `;

      wrap.querySelectorAll("[data-widx]").forEach((rect) => {
        rect.addEventListener("mouseenter", () => {
          const idx = Number(rect.dataset.widx);
          if (idx !== state.hoverWeekIdx) {
            state.hoverWeekIdx = idx;
            updateAllFig2();
          }
        });
        rect.addEventListener("click", () => {
          state.hoverWeekIdx = Number(rect.dataset.widx);
          updateAllFig2();
        });
      });
    });
  }

  // ==================== WIDGET 3: 72H CONCRETE CURING AUDITOR ====================
  const table1Hosts = [];

  function evaluatePour(p, lang) {
    const t = I18N[lang];
    const critRain = state.cureRainCrit;
    const warnRain = Math.max(5, Math.round(critRain * 0.3));
    const warnHeat = state.cureHeatWarn;
    const critHeat = warnHeat + 3;
    const warnCold = state.cureColdWarn;
    const critCold = warnCold - 2.5;

    let sev = "ok"; // ok | warn | crit
    let label = t.stOptimal;
    const notes = [];

    if (p.maxRain72 >= Math.round(critRain * 0.57) || p.rain72 >= critRain) {
      sev = "crit";
      label = t.stCritRain;
      notes.push(t.assessRainCrit(p.rain72, p.maxRain72));
    } else if (p.rain72 >= warnRain) {
      sev = "warn";
      label = t.stCautionRain;
      notes.push(t.assessRainWarn(p.rain72));
    }

    if (p.tmax72 >= critHeat) {
      sev = "crit";
      label = t.stCritHeat;
      notes.push(t.assessHeatCrit(p.tmax72));
    } else if (p.tmax72 >= warnHeat) {
      if (sev === "ok") {
        sev = "warn";
        label = t.stCautionHeat;
      }
      notes.push(t.assessHeatWarn(p.tmax72));
    }

    if (p.tmin72 <= critCold) {
      sev = "crit";
      label = t.stCritCold;
      notes.push(t.assessColdCrit(p.tmin72));
    } else if (p.tmin72 <= warnCold) {
      if (sev === "ok") {
        sev = "warn";
        label = t.stCautionCold;
      }
      notes.push(t.assessColdWarn(p.tmin72));
    }

    if (p.gust72 >= 55) {
      if (sev === "ok") {
        sev = "warn";
        label = t.stCautionWind;
      }
      notes.push(t.assessWind(p.gust72));
    }

    if (!notes.length) notes.push(t.assessOk);
    return { sev, label, note: notes.join(" ") };
  }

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
          <div class="ix-ctrl">
            <span>${t.critRainLbl}: <strong data-role="lbl-cr">35 mm</strong></span>
            <input type="range" min="15" max="60" step="5" data-role="sl-cr" value="${state.cureRainCrit}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.warnHeatLbl}: <strong data-role="lbl-wh">32 °C</strong></span>
            <input type="range" min="28" max="38" step="1" data-role="sl-wh" value="${state.cureHeatWarn}" />
          </div>
          <div class="ix-ctrl">
            <span>${t.warnColdLbl}: <strong data-role="lbl-wc">5 °C</strong></span>
            <input type="range" min="0" max="8" step="1" data-role="sl-wc" value="${state.cureColdWarn}" />
          </div>
        </div>
        <div class="ix-controls" style="margin-top:8px;border-left:3px solid #e13b47">
          <div style="flex:1 1 100%;font-size:0.68rem;font-weight:900;letter-spacing:0.1em;text-transform:uppercase;color:#e13b47">${t.simHead}</div>
          <div class="ix-ctrl ix-ctrl-sm">
            <span>${t.simRain}</span>
            <input type="number" class="ix-num" min="0" max="150" step="1" data-role="in-sr" value="${state.simRain72}" />
          </div>
          <div class="ix-ctrl ix-ctrl-sm">
            <span>${t.simTmin}</span>
            <input type="number" class="ix-num" min="-5" max="30" step="0.5" data-role="in-stn" value="${state.simTmin72}" />
          </div>
          <div class="ix-ctrl ix-ctrl-sm">
            <span>${t.simTmax}</span>
            <input type="number" class="ix-num" min="0" max="45" step="0.5" data-role="in-stx" value="${state.simTmax72}" />
          </div>
          <div class="ix-ctrl ix-ctrl-sm">
            <span>${t.simGust}</span>
            <input type="number" class="ix-num" min="0" max="120" step="5" data-role="in-sg" value="${state.simGust72}" />
          </div>
        </div>
        <div class="table-wrap" style="margin-top:12px;margin-bottom:10px">
          <table>
            <thead><tr>${t.cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
            <tbody data-role="tbody"></tbody>
          </table>
        </div>
        <div class="ix-readout" data-role="assess"></div>
        <p class="table-note" style="margin-bottom:0">${t.t1Note}</p>
      </div>
    `;

    const bindNum = (role, key, selectB05) => {
      const el = host.querySelector(`[data-role="${role}"]`);
      el.addEventListener("input", () => {
        const v = Number(el.value);
        if (!Number.isNaN(v)) {
          state[key] = v;
          if (selectB05) state.selectedPourId = "B05";
          updateAllTable1();
        }
      });
    };
    bindNum("sl-cr", "cureRainCrit", false);
    bindNum("sl-wh", "cureHeatWarn", false);
    bindNum("sl-wc", "cureColdWarn", false);
    bindNum("in-sr", "simRain72", true);
    bindNum("in-stn", "simTmin72", true);
    bindNum("in-stx", "simTmax72", true);
    bindNum("in-sg", "simGust72", true);

    host.querySelector('[data-act="reset"]').addEventListener("click", () => {
      state.cureRainCrit = 35;
      state.cureHeatWarn = 32;
      state.cureColdWarn = 5;
      state.simRain72 = 18;
      state.simTmin72 = 7.5;
      state.simTmax72 = 26.0;
      state.simGust72 = 42;
      state.selectedPourId = "B03";
      updateAllTable1();
    });

    table1Hosts.push(host);
  }

  function badgeStyle(sev) {
    if (sev === "crit") return "background:#e13b47;color:#ffffff;padding:3px 7px;font-size:0.68rem;font-weight:900;text-transform:uppercase;display:inline-block";
    if (sev === "warn") return "background:#fffbeb;color:#b45309;border:1px solid #fde68a;padding:2px 7px;font-size:0.68rem;font-weight:900;text-transform:uppercase;display:inline-block";
    return "background:#ecfdf5;color:#15803d;border:1px solid #bbf7d0;padding:2px 7px;font-size:0.68rem;font-weight:900;text-transform:uppercase;display:inline-block";
  }

  function updateAllTable1() {
    const allPours = DATA.pours.concat([
      {
        id: "B05",
        weekIdx: null,
        elPt: I18N.pt.simName,
        elEn: I18N.en.simName,
        rain72: state.simRain72,
        maxRain72: Math.round(state.simRain72 * 0.65 * 10) / 10,
        tmin72: state.simTmin72,
        tmax72: state.simTmax72,
        gust72: state.simGust72,
        isCustom: true,
      },
    ]);

    table1Hosts.forEach((host) => {
      const lang = host.dataset.wlang || "pt";
      const t = I18N[lang];
      host.querySelector('[data-role="sl-cr"]').value = state.cureRainCrit;
      host.querySelector('[data-role="sl-wh"]').value = state.cureHeatWarn;
      host.querySelector('[data-role="sl-wc"]').value = state.cureColdWarn;
      host.querySelector('[data-role="lbl-cr"]').textContent = `${state.cureRainCrit} mm`;
      host.querySelector('[data-role="lbl-wh"]').textContent = `${state.cureHeatWarn} °C`;
      host.querySelector('[data-role="lbl-wc"]').textContent = `${state.cureColdWarn} °C`;

      // Sync custom inputs only if not focused
      const syncIfNotFocused = (role, val) => {
        const el = host.querySelector(`[data-role="${role}"]`);
        if (document.activeElement !== el) el.value = val;
      };
      syncIfNotFocused("in-sr", state.simRain72);
      syncIfNotFocused("in-stn", state.simTmin72);
      syncIfNotFocused("in-stx", state.simTmax72);
      syncIfNotFocused("in-sg", state.simGust72);

      let activeAssess = "";
      const rowsHtml = allPours
        .map((p) => {
          const ev = evaluatePour(p, lang);
          const sel = p.id === state.selectedPourId;
          if (sel) {
            activeAssess = `<strong>${p.id} · ${lang === "en" ? p.elEn : p.elPt}:</strong> ${ev.note}`;
          }
          const wkTxt = p.weekIdx ? `${t.wkPrefix}${String(p.weekIdx).padStart(2, "0")}` : "Sim";
          return `
            <tr data-pid="${p.id}" class="${p.isCustom ? "custom-row" : ""}" style="cursor:pointer;${sel ? "outline:1px solid #0a0a0a;background:#fff5f5" : ""}">
              <td>${p.id} · ${lang === "en" ? p.elEn : p.elPt}</td>
              <td>${wkTxt}</td>
              <td class="${ev.sev === "crit" && p.rain72 >= state.cureRainCrit ? "num-red" : ""}">${fmtDec(p.rain72, 1, lang)} mm</td>
              <td>${fmtDec(p.maxRain72, 1, lang)} mm</td>
              <td>${fmtDec(p.tmin72, 1, lang)} / ${fmtDec(p.tmax72, 1, lang)} °C</td>
              <td>${fmtDec(p.gust72, 1, lang)} km/h</td>
              <td><span style="${badgeStyle(ev.sev)}">${ev.label}</span></td>
            </tr>
          `;
        })
        .join("");

      const tbody = host.querySelector('[data-role="tbody"]');
      tbody.innerHTML = rowsHtml;
      tbody.querySelectorAll("tr[data-pid]").forEach((tr) => {
        tr.addEventListener("click", () => {
          state.selectedPourId = tr.dataset.pid;
          updateAllTable1();
        });
      });
      host.querySelector('[data-role="assess"]').innerHTML = activeAssess;
    });
  }

  // Mount all hosts on DOM ready
  document.querySelectorAll('.ix-host[data-widget="fig1"]').forEach(mountFig1);
  document.querySelectorAll('.ix-host[data-widget="fig2"]').forEach(mountFig2);
  document.querySelectorAll('.ix-host[data-widget="table1"]').forEach(mountTable1);

  updateAllFig1();
  updateAllFig2();
  updateAllTable1();
})();
