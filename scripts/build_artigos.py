"""
Gerador estático de Artigos & Notas Técnicas para tiagojoaor.github.io.

Fluxo de edição direta:
  1. Editar os ficheiros Markdown em src/artigos/<pasta>/pt.md, en.md e meta.json.
  2. Executar: python scripts/build_artigos.py (ou duplo clique em scripts/atualizar_artigos.bat).
  3. O script gera automaticamente:
     - artigos/<slug>.html (com tradução integral PT/EN, suporte a ?lang=en e OpenGraph)
     - artigos/index.html (arquivo ordenado por data decrescente)
     - secção #artigos em index.html (entre marcadores ARTICLES_START / ARTICLES_END)

Zero dependências externas (apenas biblioteca padrão Python 3).
"""

from __future__ import annotations

import html
import json
import re
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SRC_ARTIGOS_DIR = ROOT_DIR / "src" / "artigos"
OUT_ARTIGOS_DIR = ROOT_DIR / "artigos"
HOME_HTML = ROOT_DIR / "index.html"

# Opcional: colar aqui o snippet de analytics (ex.: GoatCounter, Umami ou Cloudflare Web Analytics)
# para ser injetado automaticamente em todas as páginas de artigos.
ANALYTICS_SNIPPET = ""


def format_inline(text: str) -> str:
    """Convert inline Markdown (**bold**, *italic*, `code`, [links](url), !!red!!) to safe HTML."""
    # Preserve explicit inline code spans first
    code_tokens: list[str] = []

    def _stash_code(m: re.Match) -> str:
        code_tokens.append(f"<code>{html.escape(m.group(1))}</code>")
        return f"\x00CODE{len(code_tokens) - 1}\x00"

    text = re.sub(r"`([^`]+)`", _stash_code, text)

    # Links [label](href)
    link_tokens: list[str] = []

    def _stash_link(m: re.Match) -> str:
        label = format_inline_basic(html.escape(m.group(1)))
        href = html.escape(m.group(2), quote=True)
        ext = ' target="_blank" rel="noopener"' if href.startswith(("http://", "https://")) else ""
        link_tokens.append(f'<a href="{href}"{ext}>{label}</a>')
        return f"\x00LINK{len(link_tokens) - 1}\x00"

    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", _stash_link, text)

    # Escape remaining raw HTML
    text = html.escape(text)
    text = format_inline_basic(text)

    for idx, tok in enumerate(link_tokens):
        text = text.replace(f"\x00LINK{idx}\x00", tok)
    for idx, tok in enumerate(code_tokens):
        text = text.replace(f"\x00CODE{idx}\x00", tok)
    return text


def format_inline_basic(escaped: str) -> str:
    escaped = re.sub(r"!!([^!]+)!!", r'<span class="num-red">\1</span>', escaped)
    escaped = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", escaped)
    return escaped


def parse_table(lines: list[str]) -> str:
    rows = []
    for ln in lines:
        cells = [c.strip() for c in ln.strip().strip("|").split("|")]
        rows.append(cells)
    if len(rows) < 2:
        return ""
    header = rows[0]
    body = rows[2:]  # skip separator row

    thead = "".join(f"<th>{format_inline(c)}</th>" for c in header)
    tbody_rows = []
    for r in body:
        tds = []
        for c in r:
            if c.startswith("!!") and c.endswith("!!") and c.count("!!") == 2:
                tds.append(f'<td class="num-red">{html.escape(c[2:-2])}</td>')
            else:
                tds.append(f"<td>{format_inline(c)}</td>")
        tbody_rows.append("<tr>" + "".join(tds) + "</tr>")

    return (
        '<div class="table-wrap"><table>'
        f"<thead><tr>{thead}</tr></thead>"
        f'<tbody>{"".join(tbody_rows)}</tbody>'
        "</table></div>"
    )


def markdown_to_html(md_text: str, charts: dict[str, str] | None = None, lang: str = "pt") -> str:
    """Convert clean technical Markdown into editorial HTML blocks."""
    charts = charts or {}
    lines = md_text.replace("\r\n", "\n").split("\n")
    out: list[str] = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i].rstrip()
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Interactive widget shortcode [[WIDGET:id]]
        m_wid = re.match(r"^\[\[WIDGET:([a-zA-Z0-9_-]+)\]\]$", stripped)
        if m_wid:
            wid = html.escape(m_wid.group(1), quote=True)
            out.append(f'<div class="ix-host" data-widget="{wid}" data-wlang="{lang}"></div>')
            i += 1
            continue

        # Chart shortcode [[CHART:id]]
        m_chart = re.match(r"^\[\[CHART:([a-zA-Z0-9_-]+)\]\]$", stripped)
        if m_chart:
            cid = m_chart.group(1)
            if cid in charts:
                out.append(charts[cid])
            i += 1
            continue

        # Callout block :::callout Title  OR  :::callout-red Title
        m_call = re.match(r"^:::(callout(?:-red)?)\s*(.*)$", stripped)
        if m_call:
            kind = m_call.group(1)
            title = m_call.group(2).strip()
            block_lines = []
            i += 1
            while i < n and lines[i].strip() != ":::":
                block_lines.append(lines[i])
                i += 1
            i += 1  # consume :::
            inner_html = markdown_to_html("\n".join(block_lines), charts, lang)
            cls = "callout red" if kind == "callout-red" else "callout"
            title_html = f'<div class="callout-title">{format_inline(title)}</div>' if title else ""
            out.append(f'<div class="{cls}">{title_html}{inner_html}</div>')
            continue

        # Note paragraph (starts with > note: ...)
        if stripped.startswith("> "):
            note_lines = []
            while i < n and lines[i].strip().startswith("> "):
                note_lines.append(lines[i].strip()[2:])
                i += 1
            out.append(f'<p class="table-note">{format_inline(" ".join(note_lines))}</p>')
            continue

        # Headings
        if stripped.startswith("## "):
            out.append(f"<h2>{format_inline(stripped[3:].strip())}</h2>")
            i += 1
            continue
        if stripped.startswith("### "):
            out.append(f"<h3>{format_inline(stripped[4:].strip())}</h3>")
            i += 1
            continue

        # Table block
        if stripped.startswith("|") and i + 1 < n and re.match(r"^\|[\s:|-]+\|$", lines[i + 1].strip()):
            tbl_lines = []
            while i < n and lines[i].strip().startswith("|"):
                tbl_lines.append(lines[i])
                i += 1
            out.append(parse_table(tbl_lines))
            continue

        # Unordered list
        if stripped.startswith("- "):
            items = []
            while i < n and lines[i].strip().startswith("- "):
                items.append(f"<li>{format_inline(lines[i].strip()[2:])}</li>")
                i += 1
            out.append("<ul>" + "".join(items) + "</ul>")
            continue

        # Ordered list
        if re.match(r"^\d+\.\s+", stripped):
            items = []
            while i < n and re.match(r"^\d+\.\s+", lines[i].strip()):
                item_txt = re.sub(r"^\d+\.\s+", "", lines[i].strip())
                items.append(f"<li>{format_inline(item_txt)}</li>")
                i += 1
            out.append("<ol>" + "".join(items) + "</ol>")
            continue

        # Image ![alt](src)
        m_img = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", stripped)
        if m_img:
            alt = html.escape(m_img.group(1), quote=True)
            src = html.escape(m_img.group(2), quote=True)
            out.append(
                f'<figure class="chart-fig"><img src="{src}" alt="{alt}" style="width:100%;height:auto;display:block;" />'
                + (f"<figcaption>{alt}</figcaption>" if alt else "")
                + "</figure>"
            )
            i += 1
            continue

        # Standard paragraph (merge consecutive plain lines)
        para_lines = [stripped]
        i += 1
        while i < n:
            nxt = lines[i].strip()
            if (
                not nxt
                or nxt.startswith(("#", "- ", "> ", "|", ":::", "[[CHART:", "!["))
                or re.match(r"^\d+\.\s+", nxt)
            ):
                break
            para_lines.append(nxt)
            i += 1
        out.append(f"<p>{format_inline(' '.join(para_lines))}</p>")

    return "\n      ".join(out)


def render_tags(tags: list) -> str:
    parts = []
    for t in tags:
        if isinstance(t, dict):
            pt = html.escape(t["pt"], quote=True)
            en = html.escape(t.get("en", t["pt"]), quote=True)
            parts.append(f'<span class="pill" data-pt="{pt}" data-en="{en}">{t["pt"]}</span>')
        else:
            parts.append(f'<span class="pill">{html.escape(str(t))}</span>')
    return "\n            ".join(parts)


def render_article_page(
    meta: dict,
    body_pt_html: str,
    body_en_html: str,
    data_json_raw: str | None = None,
    interactive_js: str | None = None,
) -> str:
    slug = meta["slug"]
    url = f"https://tiagojoaor.github.io/artigos/{slug}.html"
    og_img = f"https://tiagojoaor.github.io/{meta['og_image'].lstrip('./')}"

    tags_html = render_tags(meta.get("tags", []))

    kpis_html_parts = []
    for k in meta.get("kpis", []):
        cls = "kpi-card red" if k.get("accent") else "kpi-card"
        val_pt = html.escape(k["value_pt"])
        val_en = html.escape(k.get("value_en", k["value_pt"]))
        txt_pt = html.escape(k["label_pt"], quote=True)
        txt_en = html.escape(k["label_en"], quote=True)
        kpis_html_parts.append(
            f'<div class="{cls}">'
            f'<div class="kpi-num" data-pt="{val_pt}" data-en="{val_en}">{val_pt}</div>'
            f'<div class="kpi-txt" data-pt="{txt_pt}" data-en="{txt_en}">{k["label_pt"]}</div>'
            f"</div>"
        )
    kpis_html = "\n      ".join(kpis_html_parts)

    cta = meta.get("cta", {})
    cta_links = []
    if cta.get("primary_url"):
        cta_links.append(
            f'<a href="{html.escape(cta["primary_url"], quote=True)}" target="_blank" rel="noopener" class="btn-ink" '
            f'data-pt="{html.escape(cta["primary_pt"], quote=True)}" data-en="{html.escape(cta["primary_en"], quote=True)}">{cta["primary_pt"]}</a>'
        )
    for sec in cta.get("secondary", []):
        cta_links.append(
            f'<a href="{html.escape(sec["url"], quote=True)}" target="_blank" rel="noopener" class="btn-link-dark" '
            f'data-pt="{html.escape(sec["pt"], quote=True)}" data-en="{html.escape(sec["en"], quote=True)}">{sec["pt"]}</a>'
        )
    cta_links_html = "\n        ".join(cta_links)

    analytics_block = f"\n  {ANALYTICS_SNIPPET}\n" if ANALYTICS_SNIPPET.strip() else ""
    interactive_block = ""
    if data_json_raw or interactive_js:
        parts = []
        if data_json_raw:
            safe_json = data_json_raw.replace("</", "<\\/")
            parts.append(f"  <script>window.__ARTICLE_DATA__ = {safe_json};</script>")
        if interactive_js:
            parts.append(f"  <script>\n{interactive_js}\n  </script>")
        interactive_block = "\n" + "\n".join(parts) + "\n"

    return f"""<!DOCTYPE html>
<html lang="pt-PT">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{html.escape(meta["page_title"])}</title>
  <meta name="description" content="{html.escape(meta["og_description"], quote=True)}" />
  <meta name="author" content="Tiago Rodrigues" />

  <!-- OpenGraph / LinkedIn Preview -->
  <meta property="og:type" content="article" />
  <meta property="og:locale" content="pt_PT" />
  <meta property="og:locale:alternate" content="en_US" />
  <meta property="og:title" content="{html.escape(meta["og_title"], quote=True)}" />
  <meta property="og:description" content="{html.escape(meta["og_description"], quote=True)}" />
  <meta property="og:url" content="{url}" />
  <meta property="og:image" content="{og_img}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="article:published_time" content="{html.escape(meta["date_iso"], quote=True)}" />
  <meta property="article:author" content="https://www.linkedin.com/in/tiagojoaoar/" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{html.escape(meta["og_title"], quote=True)}" />
  <meta name="twitter:description" content="{html.escape(meta["og_description"], quote=True)}" />
  <meta name="twitter:image" content="{og_img}" />

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />{analytics_block}
  <style>
    :root {{
      --bg: #ffffff;
      --surface: #f7f7f8;
      --surface2: #f1f2f4;
      --ink: #0a0a0a;
      --ink2: #1f2937;
      --muted: #5b6472;
      --line: #e4e6ea;
      --crimson: #e13b47;
    }}
    * {{ box-sizing: border-box; }}
    html {{ scroll-behavior: smooth; }}
    body {{
      margin: 0;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.72;
      -webkit-font-smoothing: antialiased;
    }}
    .read-progress {{
      position: fixed; top: 0; left: 0; height: 3px; width: 0%;
      background: var(--crimson); z-index: 100; transition: width 0.08s linear;
    }}
    .top-stripe {{ display: flex; height: 4px; width: 100%; }}
    .top-stripe-dark {{ flex: 0 0 78%; background: var(--ink); }}
    .top-stripe-red {{ flex: 1; background: var(--crimson); }}

    .topbar {{
      position: sticky; top: 0; z-index: 60;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--line);
      padding: 13px 24px;
    }}
    .topbar-inner {{
      max-width: 1180px; margin: 0 auto;
      display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap;
    }}
    .brand-bar {{ display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--ink); }}
    .brand-name {{ font-size: 0.92rem; font-weight: 900; letter-spacing: -0.02em; text-transform: uppercase; }}
    .brand-sep {{ width: 1px; height: 18px; background: var(--line); }}
    .brand-portal {{ font-size: 0.72rem; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--crimson); }}
    .nav-links {{ display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }}
    .nav-links a {{
      color: var(--ink2); text-decoration: none;
      font-size: 0.72rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
      padding: 6px 8px; border-bottom: 2px solid transparent; transition: 0.15s;
    }}
    .nav-links a:hover, .nav-links a.active {{ color: var(--crimson); border-bottom-color: var(--crimson); }}
    .lang-btn {{
      background: transparent; color: var(--crimson);
      border: 1px solid var(--crimson);
      padding: 5px 10px; margin-left: 8px;
      font-size: 0.72rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
      cursor: pointer; transition: 0.15s;
    }}
    .lang-btn:hover {{ background: var(--crimson); color: #fff; }}

    .article-shell {{ max-width: 820px; margin: 0 auto; padding: 34px 24px 80px; }}

    .breadcrumb {{
      display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
      font-size: 0.73rem; font-weight: 800; letter-spacing: 0.09em; text-transform: uppercase;
      color: var(--muted); margin-bottom: 22px;
    }}
    .breadcrumb a {{ color: var(--ink2); text-decoration: none; border-bottom: 1px solid var(--line); }}
    .breadcrumb a:hover {{ color: var(--crimson); border-color: var(--crimson); }}

    header.art-header {{
      padding-bottom: 28px; border-bottom: 2px solid var(--ink); margin-bottom: 30px;
    }}
    .art-eyebrow {{
      font-size: 0.74rem; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
      color: var(--crimson); margin-bottom: 14px; display: flex; align-items: center; gap: 10px;
    }}
    .art-eyebrow::before {{ content: ""; display: inline-block; width: 22px; height: 2px; background: var(--crimson); }}
    .art-header h1 {{
      margin: 0 0 18px; font-size: clamp(1.78rem, 4vw, 2.7rem); font-weight: 900;
      line-height: 1.05; letter-spacing: -0.035em; color: var(--ink);
    }}
    .art-header h1 .accent {{ color: var(--crimson); }}
    .art-lead {{
      margin: 0 0 22px; font-size: 1.04rem; color: var(--ink2); line-height: 1.66;
      padding-left: 16px; border-left: 3px solid var(--crimson);
    }}
    .art-byline {{
      display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap;
      font-size: 0.78rem; color: var(--muted); padding-top: 14px; border-top: 1px solid var(--line);
    }}
    .art-byline strong {{ color: var(--ink); }}
    .art-tags {{ display: flex; gap: 6px; flex-wrap: wrap; }}
    .pill {{
      font-size: 0.68rem; font-weight: 700; padding: 3px 8px;
      background: var(--surface); border: 1px solid var(--line); color: var(--muted);
    }}

    .kpi-strip {{
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 26px 0 34px;
    }}
    @media (max-width: 680px) {{ .kpi-strip {{ grid-template-columns: 1fr; }} }}
    .kpi-card {{
      background: var(--surface); border: 1px solid var(--line); border-top: 3px solid var(--ink);
      padding: 16px 18px;
    }}
    .kpi-card.red {{ border-top-color: var(--crimson); }}
    .kpi-num {{ font-size: 1.7rem; font-weight: 900; letter-spacing: -0.03em; line-height: 1.05; }}
    .kpi-card.red .kpi-num {{ color: var(--crimson); }}
    .kpi-txt {{ font-size: 0.78rem; color: var(--ink2); margin-top: 5px; line-height: 1.4; }}

    .lang-view {{ display: none; }}
    .lang-view.active {{ display: block; }}

    .prose h2 {{
      margin: 42px 0 14px; font-size: 1.36rem; font-weight: 900; letter-spacing: -0.025em;
      line-height: 1.24; padding-bottom: 8px; border-bottom: 1px solid var(--line);
    }}
    .prose h3 {{
      margin: 26px 0 10px; font-size: 1.04rem; font-weight: 800; letter-spacing: -0.015em; color: var(--ink);
    }}
    .prose p {{ margin: 0 0 16px; font-size: 0.98rem; color: var(--ink2); }}
    .prose strong {{ color: var(--ink); }}
    .prose ul, .prose ol {{ margin: 0 0 18px; padding-left: 22px; color: var(--ink2); font-size: 0.97rem; }}
    .prose li {{ margin-bottom: 8px; }}
    .prose a {{ color: var(--crimson); font-weight: 600; text-decoration: none; border-bottom: 1px solid rgba(225, 59, 71, 0.35); }}
    .prose a:hover {{ color: var(--ink); border-bottom-color: var(--ink); }}
    .prose code {{
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.85em; background: var(--surface); border: 1px solid var(--line);
      padding: 1px 5px; color: var(--ink);
    }}

    .callout {{
      background: var(--surface); border: 1px solid var(--line); border-left: 4px solid var(--ink);
      padding: 16px 20px; margin: 24px 0; font-size: 0.92rem; color: var(--ink2); line-height: 1.62;
    }}
    .callout.red {{ border-left-color: var(--crimson); }}
    .callout p:last-child, .callout ol:last-child, .callout ul:last-child {{ margin-bottom: 0; }}
    .callout-title {{
      font-size: 0.74rem; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase;
      color: var(--crimson); margin-bottom: 8px;
    }}

    .table-wrap {{
      overflow-x: auto; margin: 24px 0 10px;
      border: 1px solid var(--line); background: var(--bg);
    }}
    table {{
      width: 100%; border-collapse: collapse; font-size: 0.82rem; min-width: 620px;
    }}
    thead th {{
      background: var(--ink); color: #fff; text-align: right;
      padding: 10px 11px; font-weight: 800; font-size: 0.72rem; letter-spacing: 0.05em; text-transform: uppercase;
    }}
    thead th:first-child {{ text-align: left; }}
    tbody td {{
      padding: 9px 11px; border-bottom: 1px solid var(--line); text-align: right;
      color: var(--ink2); font-variant-numeric: tabular-nums;
    }}
    tbody td:first-child {{ text-align: left; font-weight: 800; color: var(--ink); }}
    tbody tr:nth-child(even) {{ background: var(--surface); }}
    .num-red {{ color: var(--crimson); font-weight: 900; }}
    .table-note {{ font-size: 0.76rem; color: var(--muted); margin: 0 0 24px; line-height: 1.5; }}

    figure.chart-fig {{
      margin: 28px 0; padding: 20px 22px 16px;
      background: var(--bg); border: 1px solid var(--line); border-top: 3px solid var(--ink);
    }}
    figure.chart-fig.red {{ border-top-color: var(--crimson); }}
    .fig-kicker {{
      font-size: 0.7rem; font-weight: 900; letter-spacing: 0.13em; text-transform: uppercase;
      color: var(--crimson); margin-bottom: 4px;
    }}
    .fig-title {{ font-size: 1rem; font-weight: 900; letter-spacing: -0.02em; margin: 0 0 14px; color: var(--ink); }}
    .fig-grid-2 {{ display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }}
    @media (max-width: 680px) {{ .fig-grid-2 {{ grid-template-columns: 1fr; }} }}
    .mini-lbl {{
      font-size: 0.74rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em;
      color: var(--ink); margin-bottom: 6px;
    }}
    figcaption {{
      margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line);
      font-size: 0.76rem; color: var(--muted); line-height: 1.5;
    }}
    .lbl-halo {{ paint-order: stroke; stroke: #ffffff; stroke-width: 5px; stroke-linejoin: round; }}

    /* INTERACTIVE SWISS EDITORIAL CONTROLS */
    .ix-panel {{
      margin: 26px 0 28px; padding: 18px 20px 16px;
      background: var(--bg); border: 1px solid var(--line); border-top: 3px solid var(--ink);
    }}
    .ix-head {{
      display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;
    }}
    .ix-reset {{
      background: transparent; color: var(--muted); border: 1px solid var(--line);
      padding: 4px 10px; font-size: 0.68rem; font-weight: 800; letter-spacing: 0.08em;
      text-transform: uppercase; cursor: pointer; transition: 0.15s;
    }}
    .ix-reset:hover {{ border-color: var(--ink); color: var(--ink); }}
    .ix-controls {{
      display: flex; flex-wrap: wrap; gap: 12px 16px; align-items: flex-end;
      background: var(--surface); border: 1px solid var(--line); padding: 12px 14px; margin-top: 10px;
    }}
    .ix-ctrl {{
      display: flex; flex-direction: column; gap: 5px; min-width: 155px; flex: 1 1 165px;
      font-size: 0.71rem; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em;
    }}
    .ix-ctrl strong {{ color: var(--ink); font-weight: 900; }}
    .ix-ctrl input[type="range"] {{
      width: 100%; accent-color: var(--crimson); cursor: pointer; height: 18px; margin: 0;
    }}
    .ix-ctrl-seg {{ flex: 0 0 auto; min-width: max-content; }}
    .ix-ctrl-sm {{ flex: 0 0 120px; min-width: 112px; }}
    .ix-ctrl-search {{ flex: 1 1 210px; min-width: 210px; }}
    .ix-num, .ix-search {{
      width: 100%; padding: 6px 9px; border: 1px solid var(--line); background: var(--bg);
      color: var(--ink); font-family: inherit; font-size: 0.79rem; font-weight: 600; outline: none;
    }}
    .ix-num:focus, .ix-search:focus {{ border-color: var(--ink); }}
    .ix-seg {{ display: inline-flex; width: max-content; border: 1px solid var(--line); background: var(--bg); }}
    .ix-seg button {{
      border: none; border-right: 1px solid var(--line); background: transparent; color: var(--ink2);
      padding: 6px 9px; font-family: inherit; font-size: 0.69rem; font-weight: 800;
      letter-spacing: 0.05em; text-transform: uppercase; cursor: pointer; transition: 0.12s; white-space: nowrap;
    }}
    .ix-seg button:last-child {{ border-right: none; }}
    .ix-seg button.active {{ background: var(--ink); color: #fff; }}
    .ix-seg button:hover:not(.active) {{ background: var(--surface); color: var(--crimson); }}
    .ix-presets {{ display: flex; gap: 5px; flex-wrap: wrap; margin-top: 2px; }}
    .ix-presets button {{
      border: 1px solid var(--line); background: var(--bg); color: var(--muted);
      padding: 2px 7px; font-family: inherit; font-size: 0.65rem; font-weight: 700;
      cursor: pointer; transition: 0.12s;
    }}
    .ix-presets button.active {{ border-color: var(--crimson); color: var(--crimson); background: #fff; }}
    .ix-presets button:hover {{ border-color: var(--ink); color: var(--ink); }}

    .ix-chips {{ display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }}
    .ix-chip {{
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 0.7rem; font-weight: 800; padding: 3px 8px;
      background: var(--surface); border: 1px solid var(--crimson); color: var(--crimson);
    }}
    .ix-chip button, .rm-mun {{
      border: none; background: transparent; color: var(--crimson); font-weight: 900;
      cursor: pointer; padding: 0 2px; font-size: 0.85rem; line-height: 1;
    }}
    .ix-live-stats {{
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0 10px;
    }}
    @media (max-width: 640px) {{ .ix-live-stats {{ grid-template-columns: 1fr; }} }}
    .ix-stat {{
      background: var(--surface); border: 1px solid var(--line); border-left: 3px solid var(--ink);
      padding: 9px 12px; display: flex; flex-direction: column; gap: 2px;
    }}
    .ix-stat.red {{ border-left-color: var(--crimson); }}
    .ix-stat span {{
      font-size: 0.66rem; font-weight: 800; letter-spacing: 0.07em; text-transform: uppercase; color: var(--muted);
    }}
    .ix-stat strong {{ font-size: 1.02rem; font-weight: 900; color: var(--ink); font-variant-numeric: tabular-nums; }}
    .ix-stat.red strong {{ color: var(--crimson); }}

    .ix-readout {{
      font-size: 0.79rem; color: var(--ink2); background: var(--surface);
      border: 1px solid var(--line); padding: 8px 12px; margin-bottom: 10px; line-height: 1.45;
    }}
    .ix-readout-sm {{
      font-size: 0.73rem; color: var(--ink2); background: var(--surface);
      border: 1px solid var(--line); padding: 6px 9px; margin: 6px 0 8px;
      line-height: 1.4; min-height: 32px; font-variant-numeric: tabular-nums;
    }}
    .ix-toggles {{ display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 4px; }}
    .ix-tog {{
      border: 1px solid var(--line); background: var(--bg); color: var(--muted);
      padding: 3px 8px; font-family: inherit; font-size: 0.67rem; font-weight: 800;
      letter-spacing: 0.04em; cursor: pointer; transition: 0.12s;
    }}
    .ix-tog.active {{ background: var(--ink); border-color: var(--ink); color: #fff; }}
    .ix-tog.active.red {{ background: var(--crimson); border-color: var(--crimson); color: #fff; }}
    .dot-red, .dot-ink, .dot-grey, .dot-mid {{
      display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 4px; vertical-align: 1px;
    }}
    .dot-red {{ background: var(--crimson); }}
    .dot-ink {{ background: var(--ink); }}
    .dot-grey {{ background: #6b7280; }}
    .dot-mid {{ background: #9ca3af; }}

    th.sortable {{ cursor: pointer; user-select: none; transition: background 0.12s; }}
    th.sortable:hover {{ background: #1f2937; }}
    th.sortable.sorted {{ box-shadow: inset 0 -3px 0 var(--crimson); }}
    tr.custom-row td:first-child {{ box-shadow: inset 3px 0 0 var(--crimson); }}

    .cta-box {{
      margin-top: 40px; padding: 26px 28px;
      background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--crimson);
    }}
    .cta-box h3 {{
      margin: 0 0 8px; font-size: 1.12rem; font-weight: 900; letter-spacing: -0.02em;
    }}
    .cta-box p {{ margin: 0 0 18px; font-size: 0.9rem; color: var(--ink2); }}
    .cta-actions {{ display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }}
    .btn-ink {{
      background: var(--ink); color: #fff; border: 1px solid var(--ink);
      padding: 11px 18px; font-size: 0.74rem; font-weight: 800; letter-spacing: 0.1em;
      text-transform: uppercase; text-decoration: none; display: inline-flex; align-items: center; gap: 8px;
      transition: 0.15s;
    }}
    .btn-ink:hover {{ background: var(--crimson); border-color: var(--crimson); }}
    .btn-link-dark {{
      color: var(--ink); text-decoration: none; font-size: 0.74rem; font-weight: 800;
      letter-spacing: 0.09em; text-transform: uppercase; border-bottom: 1px solid var(--ink); padding-bottom: 2px;
      transition: 0.15s;
    }}
    .btn-link-dark:hover {{ color: var(--crimson); border-color: var(--crimson); }}

    footer {{
      margin-top: 52px; border-top: 2px solid var(--ink); padding-top: 22px;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;
      font-size: 0.8rem; color: var(--muted);
    }}
    .footer-links {{ display: flex; gap: 18px; flex-wrap: wrap; }}
  </style>
</head>
<body>
  <div class="read-progress" id="readProgress"></div>
  <div class="top-stripe"><div class="top-stripe-dark"></div><div class="top-stripe-red"></div></div>
  <nav class="topbar">
    <div class="topbar-inner">
      <a href="../index.html" class="brand-bar">
        <span class="brand-name">Tiago Rodrigues</span>
        <span class="brand-sep"></span>
        <span class="brand-portal">Civil · Data &amp; AI for AEC</span>
      </a>
      <div class="nav-links">
        <a href="../index.html#ecossistema" data-pt="Ecossistema" data-en="Ecosystem">Ecossistema</a>
        <a href="../index.html#projetos" data-pt="Projetos" data-en="Projects">Projetos</a>
        <a href="./index.html" class="active" data-pt="Artigos" data-en="Articles">Artigos</a>
        <a href="../index.html#metodologia" data-pt="Transparência" data-en="Transparency">Transparência</a>
        <a href="../index.html#percurso" data-pt="Percurso" data-en="Experience">Percurso</a>
        <button class="lang-btn" id="langToggle" onclick="toggleLang()">EN</button>
      </div>
    </div>
  </nav>

  <article class="article-shell">
    <div class="breadcrumb">
      <a href="../index.html" data-pt="Portfólio" data-en="Portfolio">Portfólio</a>
      <span>/</span>
      <a href="./index.html" data-pt="Artigos" data-en="Articles">Artigos</a>
      <span>/</span>
      <span data-pt="{html.escape(meta["badge_pt"], quote=True)}" data-en="{html.escape(meta["badge_en"], quote=True)}">{html.escape(meta["badge_pt"])}</span>
    </div>

    <header class="art-header">
      <div class="art-eyebrow" data-pt="{html.escape(meta["eyebrow_pt"], quote=True)}" data-en="{html.escape(meta["eyebrow_en"], quote=True)}">
        {html.escape(meta["eyebrow_pt"])}
      </div>
      <h1 data-pt="{html.escape(meta["title_html_pt"], quote=True)}" data-en="{html.escape(meta["title_html_en"], quote=True)}">
        {meta["title_html_pt"]}
      </h1>
      <p class="art-lead" data-pt="{html.escape(meta["lead_pt"], quote=True)}" data-en="{html.escape(meta["lead_en"], quote=True)}">
        {html.escape(meta["lead_pt"])}
      </p>
      <div class="art-byline">
        <div>
          <strong>Tiago Rodrigues</strong> ·
          <span data-pt="{html.escape(meta["date_read_pt"], quote=True)}" data-en="{html.escape(meta["date_read_en"], quote=True)}">{html.escape(meta["date_read_pt"])}</span>
        </div>
        <div class="art-tags">
          {tags_html}
        </div>
      </div>
    </header>

    <div class="kpi-strip">
      {kpis_html}
    </div>

    <div class="prose lang-view active" id="view-pt">
      {body_pt_html}
    </div>

    <div class="prose lang-view" id="view-en">
      {body_en_html}
    </div>

    <section class="cta-box">
      <h3 data-pt="{html.escape(cta.get("title_pt", ""), quote=True)}" data-en="{html.escape(cta.get("title_en", ""), quote=True)}">
        {html.escape(cta.get("title_pt", ""))}
      </h3>
      <p data-pt="{html.escape(cta.get("desc_pt", ""), quote=True)}" data-en="{html.escape(cta.get("desc_en", ""), quote=True)}">
        {html.escape(cta.get("desc_pt", ""))}
      </p>
      <div class="cta-actions">
        {cta_links_html}
      </div>
    </section>

    <footer>
      <div>© 2026 Tiago Rodrigues · Viseu, Portugal · Civil Engineer | Data &amp; AI Engineer for AEC</div>
      <div class="footer-links">
        <a href="./index.html" class="btn-link-dark" data-pt="← Todos os Artigos" data-en="← All Articles">← Todos os Artigos</a>
        <a href="../index.html" class="btn-link-dark" data-pt="Portfólio" data-en="Portfolio">Portfólio</a>
      </div>
    </footer>
  </article>

  <script>
    let currentLang = 'pt';
    const pageTitlePt = {json.dumps(meta["page_title"], ensure_ascii=False)};
    const pageTitleEn = {json.dumps(meta.get("page_title_en", meta["page_title"]), ensure_ascii=False)};

    function applyLang(lang) {{
      currentLang = lang === 'en' ? 'en' : 'pt';
      document.getElementById('langToggle').textContent = currentLang === 'pt' ? 'EN' : 'PT';
      document.documentElement.lang = currentLang === 'pt' ? 'pt-PT' : 'en';
      document.title = currentLang === 'pt' ? pageTitlePt : pageTitleEn;
      document.querySelectorAll('[data-pt][data-en]').forEach(el => {{
        el.innerHTML = el.getAttribute('data-' + currentLang);
      }});
      document.getElementById('view-pt').classList.toggle('active', currentLang === 'pt');
      document.getElementById('view-en').classList.toggle('active', currentLang === 'en');
      try {{ localStorage.setItem('site_lang', currentLang); }} catch (e) {{}}
    }}

    function toggleLang() {{
      applyLang(currentLang === 'pt' ? 'en' : 'pt');
    }}

    (function initLang() {{
      const params = new URLSearchParams(window.location.search);
      const qLang = params.get('lang');
      let saved = null;
      try {{ saved = localStorage.getItem('site_lang'); }} catch (e) {{}}
      if (qLang === 'en' || qLang === 'pt') applyLang(qLang);
      else if (saved === 'en') applyLang('en');
    }})();

    window.addEventListener('scroll', () => {{
      const h = document.documentElement;
      const denom = Math.max(1, h.scrollHeight - h.clientHeight);
      const pct = (h.scrollTop / denom) * 100;
      document.getElementById('readProgress').style.width = Math.min(100, Math.max(0, pct)) + '%';
    }}, {{ passive: true }});
  </script>{interactive_block}
</body>
</html>
"""


def render_archive_card(meta: dict, home_mode: bool = False) -> str:
    href = f"./artigos/{meta['slug']}.html" if home_mode else f"./{meta['slug']}.html"
    tags_html = render_tags(meta.get("tags", []))
    cta = meta.get("cta", {})

    kpis_parts = []
    for k in meta.get("kpis", []):
        cls = ("art-kpi red" if k.get("accent") else "art-kpi") if home_mode else ("kpi-item red" if k.get("accent") else "kpi-item")
        vcls = "art-kpi-val" if home_mode else "kpi-val"
        lcls = "art-kpi-lbl" if home_mode else "kpi-lbl"
        v_pt = html.escape(k["value_pt"])
        v_en = html.escape(k.get("value_en", k["value_pt"]))
        l_pt = html.escape(k["label_pt"], quote=True)
        l_en = html.escape(k["label_en"], quote=True)
        kpis_parts.append(
            f'<div class="{cls}">'
            f'<div class="{vcls}" data-pt="{v_pt}" data-en="{v_en}">{v_pt}</div>'
            f'<div class="{lcls}" data-pt="{l_pt}" data-en="{l_en}">{k["label_pt"]}</div>'
            f"</div>"
        )
    kpis_html = "\n          ".join(kpis_parts)

    if home_mode:
        app_link = ""
        if cta.get("primary_url"):
            app_link = (
                f'\n            <a href="{html.escape(cta["primary_url"], quote=True)}" target="_blank" rel="noopener" '
                f'class="card-link" data-pt="{html.escape(cta["primary_pt"], quote=True)}" data-en="{html.escape(cta["primary_en"], quote=True)}">{cta["primary_pt"]}</a>'
            )
        return f"""      <article class="article-feature">
        <div>
          <div class="art-top">
            <span class="art-kicker" data-pt="{html.escape(meta["eyebrow_pt"], quote=True)}" data-en="{html.escape(meta["eyebrow_en"], quote=True)}">{html.escape(meta["eyebrow_pt"])}</span>
            <span class="art-meta-txt" data-pt="{html.escape(meta["short_meta_pt"], quote=True)}" data-en="{html.escape(meta["short_meta_en"], quote=True)}">{html.escape(meta["short_meta_pt"])}</span>
          </div>
          <h3>
            <a href="{href}" data-pt="{html.escape(meta["title_plain_pt"], quote=True)}" data-en="{html.escape(meta["title_plain_en"], quote=True)}">
              {html.escape(meta["title_plain_pt"])}
            </a>
          </h3>
          <p data-pt="{html.escape(meta["summary_pt"], quote=True)}" data-en="{html.escape(meta["summary_en"], quote=True)}">
            {html.escape(meta["summary_pt"])}
          </p>
          <div class="card-meta">
            {tags_html}
          </div>
          <div class="card-links-row">
            <a href="{href}" class="card-link primary" data-pt="Ler Artigo Completo →" data-en="Read Full Article →">Ler Artigo Completo →</a>
            <a href="./artigos/index.html" class="card-link" data-pt="Ver Arquivo de Artigos →" data-en="Browse All Articles →">Ver Arquivo de Artigos →</a>{app_link}
          </div>
        </div>
        <aside class="art-kpis">
          {kpis_html}
        </aside>
      </article>"""

    app_btn = ""
    if cta.get("primary_url"):
        app_btn = (
            f'\n            <a href="{html.escape(cta["primary_url"], quote=True)}" target="_blank" rel="noopener" '
            f'class="btn-link-dark" data-pt="{html.escape(cta["primary_pt"], quote=True)}" data-en="{html.escape(cta["primary_en"], quote=True)}">{cta["primary_pt"]}</a>'
        )
    return f"""      <article class="featured-article">
        <div>
          <div class="art-meta-top">
            <span class="art-num" data-pt="{html.escape(meta["eyebrow_pt"], quote=True)}" data-en="{html.escape(meta["eyebrow_en"], quote=True)}">{html.escape(meta["eyebrow_pt"])}</span>
            <span class="art-date" data-pt="{html.escape(meta["date_read_pt"], quote=True)}" data-en="{html.escape(meta["date_read_en"], quote=True)}">{html.escape(meta["date_read_pt"])}</span>
          </div>
          <h2>
            <a href="{href}" data-pt="{html.escape(meta["title_plain_pt"], quote=True)}" data-en="{html.escape(meta["title_plain_en"], quote=True)}">
              {html.escape(meta["title_plain_pt"])}
            </a>
          </h2>
          <p class="art-excerpt" data-pt="{html.escape(meta["summary_pt"], quote=True)}" data-en="{html.escape(meta["summary_en"], quote=True)}">
            {html.escape(meta["summary_pt"])}
          </p>
          <div class="art-pills">
            {tags_html}
          </div>
          <div class="art-actions">
            <a href="{href}" class="btn-ink" data-pt="Ler Artigo Completo →" data-en="Read Full Article →">Ler Artigo Completo →</a>{app_btn}
          </div>
        </div>
        <aside class="art-kpis">
          <div class="kpi-head" data-pt="Destaques Auditados" data-en="Audited Highlights">Destaques Auditados</div>
          {kpis_html}
        </aside>
      </article>"""


def render_archive_page(articles: list[dict]) -> str:
    cards_html = "\n".join(render_archive_card(a, home_mode=False) for a in articles)
    og_img = (
        f"https://tiagojoaor.github.io/{articles[0]['og_image'].lstrip('./')}"
        if articles
        else "https://tiagojoaor.github.io/assets/og-artigo-01-habitacao.png"
    )
    analytics_block = f"\n  {ANALYTICS_SNIPPET}\n" if ANALYTICS_SNIPPET.strip() else ""

    return f"""<!DOCTYPE html>
<html lang="pt-PT">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Artigos &amp; Notas Técnicas | Tiago Rodrigues</title>
  <meta name="description" content="Artigos técnicos e ensaios baseados em dados reais de obra, engenharia de custos, habitação, visão computacional e IA aplicada ao setor AEC." />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Artigos &amp; Notas Técnicas | Tiago Rodrigues" />
  <meta property="og:description" content="Ensaios técnicos de Engenharia Civil, Dados e IA aplicada à Construção (AEC), ligados diretamente às demos interativas e repositórios abertos." />
  <meta property="og:url" content="https://tiagojoaor.github.io/artigos/" />
  <meta property="og:image" content="{og_img}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />{analytics_block}
  <style>
    :root {{
      --bg: #ffffff;
      --surface: #f7f7f8;
      --ink: #0a0a0a;
      --ink2: #1f2937;
      --muted: #5b6472;
      --line: #e4e6ea;
      --crimson: #e13b47;
    }}
    * {{ box-sizing: border-box; }}
    html {{ scroll-behavior: smooth; }}
    body {{
      margin: 0;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.56;
      -webkit-font-smoothing: antialiased;
    }}
    .top-stripe {{ display: flex; height: 4px; width: 100%; }}
    .top-stripe-dark {{ flex: 0 0 78%; background: var(--ink); }}
    .top-stripe-red {{ flex: 1; background: var(--crimson); }}

    .topbar {{
      position: sticky; top: 0; z-index: 60;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--line);
      padding: 13px 24px;
    }}
    .topbar-inner {{
      max-width: 1180px; margin: 0 auto;
      display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap;
    }}
    .brand-bar {{ display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--ink); }}
    .brand-name {{ font-size: 0.92rem; font-weight: 900; letter-spacing: -0.02em; text-transform: uppercase; }}
    .brand-sep {{ width: 1px; height: 18px; background: var(--line); }}
    .brand-portal {{ font-size: 0.72rem; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--crimson); }}
    .nav-links {{ display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }}
    .nav-links a {{
      color: var(--ink2); text-decoration: none;
      font-size: 0.72rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
      padding: 6px 8px; border-bottom: 2px solid transparent; transition: 0.15s;
    }}
    .nav-links a:hover, .nav-links a.active {{ color: var(--crimson); border-bottom-color: var(--crimson); }}
    .lang-btn {{
      background: transparent; color: var(--crimson);
      border: 1px solid var(--crimson);
      padding: 5px 10px; margin-left: 8px;
      font-size: 0.72rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
      cursor: pointer; transition: 0.15s;
    }}
    .lang-btn:hover {{ background: var(--crimson); color: #fff; }}

    .wrap {{ max-width: 1180px; margin: 0 auto; padding: 36px 24px 80px; }}

    header.page-hero {{
      padding: 12px 0 32px;
      border-bottom: 2px solid var(--ink);
      margin-bottom: 40px;
    }}
    .eyebrow {{
      font-size: 0.75rem; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
      color: var(--crimson); margin-bottom: 12px; display: flex; align-items: center; gap: 10px;
    }}
    .eyebrow::before {{ content: ""; display: inline-block; width: 22px; height: 2px; background: var(--crimson); }}
    .page-hero h1 {{
      margin: 0 0 14px; font-size: clamp(1.9rem, 4.2vw, 3rem); font-weight: 900;
      line-height: 0.99; letter-spacing: -0.04em; text-transform: uppercase;
    }}
    .page-hero h1 .accent {{ color: var(--crimson); }}
    .page-lead {{ max-width: 780px; margin: 0; font-size: 0.98rem; color: var(--ink2); line-height: 1.62; }}

    .article-list {{ display: grid; grid-template-columns: 1fr; gap: 22px; margin-bottom: 56px; }}
    .featured-article {{
      display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 28px; align-items: stretch;
      background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--crimson);
      padding: 28px; transition: border-color 0.15s, transform 0.15s;
    }}
    .featured-article:hover {{ border-color: var(--ink); transform: translateY(-2px); }}
    @media (max-width: 820px) {{ .featured-article {{ grid-template-columns: 1fr; }} }}
    .art-meta-top {{
      display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
      margin-bottom: 12px;
    }}
    .art-num {{ font-size: 0.7rem; font-weight: 900; letter-spacing: 0.13em; text-transform: uppercase; color: var(--crimson); }}
    .art-date {{ font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }}
    .featured-article h2 {{
      margin: 0 0 12px; font-size: clamp(1.3rem, 2.3vw, 1.75rem); font-weight: 900;
      letter-spacing: -0.025em; line-height: 1.15;
    }}
    .featured-article h2 a {{ color: var(--ink); text-decoration: none; }}
    .featured-article h2 a:hover {{ color: var(--crimson); }}
    .art-excerpt {{ margin: 0 0 18px; font-size: 0.92rem; color: var(--ink2); line-height: 1.62; }}
    .art-pills {{ display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 20px; }}
    .pill {{
      font-size: 0.69rem; font-weight: 700; padding: 3px 8px;
      background: var(--bg); border: 1px solid var(--line); color: var(--muted);
    }}
    .art-actions {{ display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }}
    .btn-ink {{
      background: var(--ink); color: #fff; border: 1px solid var(--ink);
      padding: 10px 18px; font-size: 0.74rem; font-weight: 800; letter-spacing: 0.1em;
      text-transform: uppercase; text-decoration: none; display: inline-flex; align-items: center; gap: 8px;
      transition: 0.15s;
    }}
    .btn-ink:hover {{ background: var(--crimson); border-color: var(--crimson); }}
    .btn-link-dark {{
      color: var(--ink); text-decoration: none; font-size: 0.74rem; font-weight: 800;
      letter-spacing: 0.09em; text-transform: uppercase; border-bottom: 1px solid var(--ink); padding-bottom: 2px;
      transition: 0.15s;
    }}
    .btn-link-dark:hover {{ color: var(--crimson); border-color: var(--crimson); }}

    .art-kpis {{
      background: var(--bg); border: 1px solid var(--line); padding: 20px;
      display: flex; flex-direction: column; justify-content: space-between; gap: 14px;
    }}
    .kpi-head {{
      font-size: 0.69rem; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase;
      color: var(--muted); border-bottom: 1px solid var(--line); padding-bottom: 8px;
    }}
    .kpi-item {{ border-left: 3px solid var(--ink); padding-left: 12px; }}
    .kpi-item.red {{ border-left-color: var(--crimson); }}
    .kpi-val {{ font-size: 1.35rem; font-weight: 900; letter-spacing: -0.02em; line-height: 1.1; }}
    .kpi-item.red .kpi-val {{ color: var(--crimson); }}
    .kpi-lbl {{ font-size: 0.77rem; color: var(--ink2); margin-top: 2px; line-height: 1.35; }}

    footer {{
      border-top: 2px solid var(--ink); padding-top: 24px;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;
      font-size: 0.82rem; color: var(--muted);
    }}
    .footer-links {{ display: flex; gap: 18px; flex-wrap: wrap; }}
  </style>
</head>
<body>
  <div class="top-stripe"><div class="top-stripe-dark"></div><div class="top-stripe-red"></div></div>
  <nav class="topbar">
    <div class="topbar-inner">
      <a href="../index.html" class="brand-bar">
        <span class="brand-name">Tiago Rodrigues</span>
        <span class="brand-sep"></span>
        <span class="brand-portal">Civil · Data &amp; AI for AEC</span>
      </a>
      <div class="nav-links">
        <a href="../index.html#ecossistema" data-pt="Ecossistema" data-en="Ecosystem">Ecossistema</a>
        <a href="../index.html#projetos" data-pt="Projetos" data-en="Projects">Projetos</a>
        <a href="./index.html" class="active" data-pt="Artigos" data-en="Articles">Artigos</a>
        <a href="../index.html#metodologia" data-pt="Transparência" data-en="Transparency">Transparência</a>
        <a href="../index.html#percurso" data-pt="Percurso" data-en="Experience">Percurso</a>
        <button class="lang-btn" id="langToggle" onclick="toggleLang()">EN</button>
      </div>
    </div>
  </nav>

  <main class="wrap">
    <header class="page-hero">
      <div class="eyebrow" data-pt="Arquivo Editorial · Engenharia, Dados &amp; Estaleiro" data-en="Editorial Archive · Engineering, Data &amp; Jobsite">
        Arquivo Editorial · Engenharia, Dados &amp; Estaleiro
      </div>
      <h1 data-pt="Artigos &amp; <span class='accent'>Notas Técnicas</span>." data-en="Articles &amp; <span class='accent'>Field Notes</span>.">
        Artigos &amp; <span class="accent">Notas Técnicas</span>.
      </h1>
      <p class="page-lead"
         data-pt="Ensaios técnicos preparados em paralelo com as minhas partilhas no LinkedIn. Cada texto parte de dados verificados, regras de engenharia civil e liga diretamente às ferramentas interativas do ecossistema."
         data-en="Technical essays written alongside my LinkedIn posts. Each piece is grounded in audited datasets, civil engineering rules, and links directly to the live interactive tools in this ecosystem.">
        Ensaios técnicos preparados em paralelo com as minhas partilhas no LinkedIn. Cada texto parte de dados verificados, regras de engenharia civil e liga diretamente às ferramentas interativas do ecossistema.
      </p>
    </header>

    <section class="article-list">
{cards_html}
    </section>

    <footer>
      <div>© 2026 Tiago Rodrigues · Viseu, Portugal · Civil Engineer | Data &amp; AI Engineer for AEC</div>
      <div class="footer-links">
        <a href="../index.html" class="btn-link-dark" data-pt="← Voltar ao Portfólio" data-en="← Back to Portfolio">← Voltar ao Portfólio</a>
        <a href="https://www.linkedin.com/in/tiagojoaoar/" target="_blank" rel="noopener" class="btn-link-dark">LinkedIn ↗</a>
        <a href="https://github.com/TiagoJoaoR" target="_blank" rel="noopener" class="btn-link-dark">GitHub ↗</a>
      </div>
    </footer>
  </main>

  <script>
    let currentLang = 'pt';
    function applyLang(lang) {{
      currentLang = lang === 'en' ? 'en' : 'pt';
      document.getElementById('langToggle').textContent = currentLang === 'pt' ? 'EN' : 'PT';
      document.documentElement.lang = currentLang === 'pt' ? 'pt-PT' : 'en';
      document.querySelectorAll('[data-pt][data-en]').forEach(el => {{
        el.innerHTML = el.getAttribute('data-' + currentLang);
      }});
      try {{ localStorage.setItem('site_lang', currentLang); }} catch (e) {{}}
    }}
    function toggleLang() {{ applyLang(currentLang === 'pt' ? 'en' : 'pt'); }}
    (function initLang() {{
      const qLang = new URLSearchParams(window.location.search).get('lang');
      let saved = null;
      try {{ saved = localStorage.getItem('site_lang'); }} catch (e) {{}}
      if (qLang === 'en' || qLang === 'pt') applyLang(qLang);
      else if (saved === 'en') applyLang('en');
    }})();
  </script>
</body>
</html>
"""


def sync_homepage(articles: list[dict]) -> None:
    if not HOME_HTML.exists():
        return
    html_src = HOME_HTML.read_text(encoding="utf-8")
    # Show up to 3 most recent articles on homepage
    home_cards = "\n\n".join(render_archive_card(a, home_mode=True) for a in articles[:3])
    pattern = r"(<!-- ARTICLES_START -->).*?(<!-- ARTICLES_END -->)"
    updated, count = re.subn(
        pattern,
        lambda m: f"{m.group(1)}\n{home_cards}\n      {m.group(2)}",
        html_src,
        count=1,
        flags=re.S,
    )
    if count == 1:
        HOME_HTML.write_text(updated, encoding="utf-8")
        print(f"Atualizada secção #artigos em {HOME_HTML.name} ({min(len(articles), 3)} artigo(s) em destaque).")
    else:
        print("Aviso: marcadores <!-- ARTICLES_START --> ... <!-- ARTICLES_END --> não encontrados em index.html.")


def main() -> None:
    OUT_ARTIGOS_DIR.mkdir(parents=True, exist_ok=True)
    articles_meta: list[dict] = []

    for folder in sorted(SRC_ARTIGOS_DIR.iterdir()):
        if not folder.is_dir():
            continue
        meta_path = folder / "meta.json"
        pt_path = folder / "pt.md"
        en_path = folder / "en.md"
        if not (meta_path.exists() and pt_path.exists() and en_path.exists()):
            continue

        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        charts_pt: dict[str, str] = {}
        charts_en: dict[str, str] = {}
        charts_path = folder / "charts.json"
        if charts_path.exists():
            raw_charts = json.loads(charts_path.read_text(encoding="utf-8"))
            for cid, pair in raw_charts.items():
                charts_pt[cid] = pair.get("pt", "")
                charts_en[cid] = pair.get("en", pair.get("pt", ""))

        body_pt = markdown_to_html(pt_path.read_text(encoding="utf-8"), charts_pt, lang="pt")
        body_en = markdown_to_html(en_path.read_text(encoding="utf-8"), charts_en, lang="en")

        data_path = folder / "data.json"
        js_path = folder / "interactive.js"
        data_raw = data_path.read_text(encoding="utf-8").strip() if data_path.exists() else None
        js_raw = js_path.read_text(encoding="utf-8") if js_path.exists() else None

        out_file = OUT_ARTIGOS_DIR / f"{meta['slug']}.html"
        out_file.write_text(render_article_page(meta, body_pt, body_en, data_raw, js_raw), encoding="utf-8")
        print(f"Gerado artigo: {out_file.relative_to(ROOT_DIR)}")
        articles_meta.append(meta)

    articles_meta.sort(key=lambda m: (m.get("date_iso", ""), m.get("order", 0)), reverse=True)
    archive_file = OUT_ARTIGOS_DIR / "index.html"
    archive_file.write_text(render_archive_page(articles_meta), encoding="utf-8")
    print(f"Gerado arquivo: {archive_file.relative_to(ROOT_DIR)} ({len(articles_meta)} artigo(s))")
    sync_homepage(articles_meta)


if __name__ == "__main__":
    main()
