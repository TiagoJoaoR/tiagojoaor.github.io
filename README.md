# Site-Hub Pessoal — Tiago Rodrigues

Site estático pessoal e portfólio técnico de projetos em **Engenharia Civil, Dados e IA aplicada à Construção (AEC)**, com estética editorial inspirada no `Obralapse`.

## Stack
- HTML5 + CSS3 (Editorial Suíço: `#ffffff` / `#0a0a0a` / `#e13b47`) + JavaScript vanilla (alternância PT / EN).

## Como executar / Editar Artigos
- **Online (GitHub Pages):** https://tiagojoaor.github.io
- **Localmente:** abrir `index.html` diretamente no navegador (suporta `?lang=en` / `?lang=pt` com persistência em `localStorage`).
- **Editar ou criar artigos diretamente em Markdown:**
  1. Editar `src/artigos/<pasta>/pt.md`, `en.md` e `meta.json` (e `charts.json` se incluir gráficos SVG).
  2. Executar `python scripts/build_artigos.py` (ou fazer duplo clique em `scripts/atualizar_artigos.bat`).
  3. O script regenera automaticamente `artigos/<slug>.html` (com tradução integral PT/EN), `artigos/index.html` e a secção `#artigos` em `index.html`.

## Estado atual e próximos passos
- [x] Narrativa de *storytelling* em ciclo de vida AEC (5 fases + produto), distinção explícita entre sistemas completos e demos públicas (NDA/PI/RGPD) e secção de transparência (autoria humana vs. agentes de IA + limitações).
- [x] Publicado no GitHub Pages (`https://tiagojoaor.github.io`) com ligação direta às 5 aplicações web interativas (`habistats-pt`, `PREVIA`, `obralapse-cv`, `reality-capture-360`, `aec-cost-engine`) + `appshelfie.com`.
- [x] Secção editorial **Artigos & Notas Técnicas** gerada a partir de Markdown (`src/artigos/` + `scripts/build_artigos.py`): tradução integral PT/EN, suporte a `?lang=en`, OpenGraph e widgets interativos nos artigos **#01** (*Os Dois Portugais da Habitação*, 308 municípios), **#02** (*Visão Computacional e VLMs em Obra Real*, piloto de 155 dias do Obralapse CV) e **#03** (*Porque atualizar orçamentos com uma única taxa falha*, 322 meses INE ICCHN + `.BC3`).
- [x] Suite completa de CVs Editoriais 2026 em `cv/` (ignorada no repositório público): **Grupo Casais**, **Construção** e **Dados & IA** (`.html`, `.pdf` 2 págs. e `.docx`).
- [ ] Ativar métricas de tráfego sem cookies (ex.: GoatCounter ou Umami em `ANALYTICS_SNIPPET` + Google Search Console).
- [ ] Preparar o próximo artigo de alcance internacional (ex.: *Engenharia Reversa / Reality Capture 360° & MCP*).
