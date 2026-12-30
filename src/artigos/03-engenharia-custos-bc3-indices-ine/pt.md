Em quase todas as equipas de orçamentação acontece o mesmo cenário quando chega um estudo antigo para rever: pega-se num mapa de quantidades de 2022 ou 2023, multiplica-se o total por um único fator de inflação "por cima" e segue-se para proposta.

Na prática de obra, esse atalho esconde um erro estrutural caro. Quando se abre a série oficial do **Índice de Custos de Construção de Habitação Nova (ICCHN)** do INE ao longo dos últimos **322 meses (janeiro de 2000 a outubro de 2026)**, vê-se com clareza que materiais e mão de obra não sobem ao mesmo ritmo nem nos mesmos anos.

Foi para resolver esse problema no dia a dia, sem depender de folhas de cálculo frágeis nem perder o histórico de cotações de fornecedores, que construí o motor determinístico do [AEC Cost Engine](https://tiagojoaor.github.io/aec-cost-engine/).

:::callout Nota sobre dados públicos vs. edição BYOD
A versão interna deste motor suporta mais de 10.600 artigos e 66.000 linhas de decomposição. Por respeito à propriedade intelectual de terceiros e confidencialidade de fornecedores, este artigo e a edição pública (`aec-cost-engine`) não expõem catálogos proprietários nem cotações reais: utilizam exclusivamente a **série oficial pública do INE (`varcd=0011748`)**, métricas estruturais agregadas e perfis de composição genéricos para simulação.
:::

## 1. Dois choques diferentes: por que um único índice distorce propostas

Entre janeiro de 2000 e outubro de 2026 (Base `2021 = 100`), o índice global do ICCHN subiu de `65,28` para `136,16` (**+108,6%**). Mas esse número médio esconde uma divergência profunda entre os dois grandes blocos de custo de qualquer obra:

- **Materiais:** `73,89` → `127,66` (**+72,8%** em 26 anos).
- **Mão de obra:** `52,96` → `147,06` (**+177,7%** em 26 anos).

A divergência fica ainda mais evidente quando se separa o pós-pandemia em duas fases distintas:

1. **Primeiro choque (jan/2021 a jun/2022):** a crise das cadeias de abastecimento e da energia atirou os materiais para cima **+23,8%**, enquanto a mão de obra subiu apenas **+10,8%** (total `+18,1%`).
2. **Segundo choque (jun/2022 a out/2026):** os materiais abrandaram para **+8,0%** em mais de quatro anos, mas a escassez de equipas em estaleiro fez a mão de obra disparar **+38,0%** (total `+20,4%`).

Na prática, isto significa que um orçamento atualizado pelo índice total acerta por acaso apenas num projeto com a proporção exata da média nacional. Numa **reabilitação interior** intensiva em mão de obra (ex.: `62%` mão de obra e `24%` materiais), aplicar apenas o fator global subestima sistematicamente o custo real de execução entre 2022 e 2026.

Explora abaixo a série mensal oficial completa do INE (**322 meses**) e seleciona qualquer período base e período alvo para ver a divergência real entre Materiais, Mão de Obra e Total.

[[WIDGET:fig1]]

## 2. O impacto real numa proposta: recálculo híbrido por decomposição

Em regime *open-book* ou em revisões rápidas de proposta, um orçamento não pode ser uma lista plana de preços finais. Cada artigo composto precisa de guardar a sua decomposição explícita:

- **Materiais (`mt*`)** atualizados pelo fator de materiais do ICCHN (ou substituídos por cotação local de fornecedor).
- **Mão de obra (`mo*`)** atualizada pelo fator de mão de obra do ICCHN (ou substituída pela taxa horária real da equipa/subempreiteiro).
- **Maquinaria e outros (`mq*`)** atualizados pelo fator global.
- **Custos diretos complementares (`%`)** recalculados sempre no fim, sobre o **novo subtotal direto** já atualizado, exatamente como funciona na função `recalcular_artigo` do motor.

No simulador abaixo podes escolher um perfil genérico de obra (ou ajustar diretamente os pesos de material, mão de obra e maquinaria), escolher dois meses quaisquer entre `2000-01` e `2026-10` e opcionalmente simular um desconto ou aumento numa cotação local de fornecedor. Repara no desvio real entre aplicar **um único fator global** e fazer o **recálculo diferenciado**.

[[WIDGET:table1]]

:::callout-red Lição prática de obra
Entre junho de 2022 e outubro de 2026, atualizar um trabalho de reabilitação interior intensivo em mão de obra pelo índice total em vez da decomposição separada gera um erro de orçamentação negativo que come diretamente a margem de execução antes sequer de a obra começar.
:::

## 3. Porque a camada de dados foi desenhada em SQLite WAL, FTS5 e triggers

Quem trabalha em engenharia civil com sistemas de IA e automação rapidamente descobre um princípio simples: **um LLM nunca deve fazer contas nem inventar preços de obra**. A parte determinística (quantidades, rendimentos, impostos, cotações locais e índices oficiais) pertence a uma base de dados relacional rápida e auditável.

No `AEC Cost Engine`, toda a lógica corre localmente em Python puro e SQLite (`PRAGMA user_version = 3`), sem dependências pesadas nem necessidade de servidor externo:

- **Isolamento multi-área (`uid = area:codigo`):** permite manter no mesmo ficheiro catálogos de *Obra Nova*, *Reabilitação*, *Espaços Urbanos* e ficheiros `.BC3` externos sem colisões de código.
- **Modo WAL + `ManagedConnection`:** ativa `PRAGMA journal_mode = WAL`, `foreign_keys = ON` e `busy_timeout = 5000`, garantindo fecho fiável de ligações e leitura concorrente enquanto há importações.
- **Pesquisa instantânea FTS5 com BM25:** tabela virtual sincronizada automaticamente por **3 triggers** (`artigos_ai`, `artigos_ad`, `artigos_au`) sobre área, código, título, descrição e hierarquia de capítulos.
- **Auditoria imutável de preços locais (`precos_locais_audit`):** sempre que um preço unitário de fornecedor é criado, alterado ou apagado, **3 triggers SQLite** registam automaticamente a ação (`INSERT`, `UPDATE`, `DELETE`), o valor anterior, o valor novo, o fornecedor e o timestamp UTC. Nenhuma revisão de margem desaparece sem rasto.

## 4. O efeito de alavancagem de uma base de recursos simples (`v_unitarios`)

A maior diferença entre um orçamento em Excel e um motor relacional aparece quando chega uma nova tabela de mão de obra ou um novo preço de betão pronto. Em vez de procurar dezenas de separadores manualmente, a view SQL `v_unitarios` agrega cada recurso simples único e liga-o a todos os artigos compostos que o utilizam.

Os números agregados da nossa base interna mostram bem esse efeito de multiplicação:

[[WIDGET:fig2]]

O destaque mais impressionante está na mão de obra: apenas **125 recursos simples de mão de obra** alimentam **19.204 linhas de decomposição**. Isso significa que alterar uma única taxa horária recalcula em média **153,6 artigos compostos** de forma imediata, consistente e auditada. Já nos materiais (`6.437` recursos únicos), a média é de `4,7` artigos por recurso, o que torna ainda mais importante permitir sobreposição seletiva por fornecedor (`precos_locais`) sem perder o resto do catálogo.

## 5. Interoperabilidade real: ler ficheiros FIEBDC-3 (`.BC3`) sem software proprietário

No dia a dia em Portugal e Espanha, grande parte das bases de preços e mapas de quantidades circula no formato **FIEBDC-3 (`.BC3`)**. Apesar de ser um padrão de texto simples, tem armadilhas clássicas que partem scripts improvisados: codificação antiga DOS (`CP850` / `CP437`) ou Windows ANSI (`CP1252`), múltiplos preços separados por barra invertida (`\`) e decomposições em tripletos contínuos.

O módulo `importar_bc3.py` resolve o formato nativamente em biblioteca padrão Python:

1. **Deteção automática de charset:** tenta `UTF-8` (com ou sem BOM), inspeciona o cabeçalho `~V` em caso de erro para detetar `CP850`/`CP437`, e recua de forma segura para `CP1252`.
2. **Parsing estruturado dos registos `~V`, `~C`, `~T` e `~D`:** extrai versão/origem, conceitos/unidades/preços, descrições técnicas longas e a lista de decomposições em tripletos `código\fator\rendimento`.
3. **Hierarquia automática de capítulos:** percorre os nós raiz (`##`) e capítulos (`#`) para reconstruir capítulo, subcapítulo e sub-subcapítulo de cada artigo antes de gravar numa área isolada (`bc3_<fonte>`).
4. **Classificação FIEBDC-3 nativa:** mapeia diretamente `1` para `mao_de_obra`, `2` para `maquinaria`, `3` para `material`, `4`/`5` para `residuos` e `%` para custos diretos complementares.

Em cima desta base, o servidor web local (`ThreadingHTTPServer` restrito a `127.0.0.1`) inclui proteção defensiva contra XSS, CSRF, validação de `Host`, CSP e limites de payload, além de uma suíte de testes automatizados (`tests/`) que valida migrações, recálculo, parsing `.BC3`, sanitização CSV e segurança HTTP.

## O que fica desta arquitetura

Antes de ligar agentes de IA à orçamentação ou ao controlo de custos, vale a pena garantir que a fundação determinística está sólida: uma série oficial atualizável por API (ICCHN do INE), decomposições relacionais limpas, preços locais com histórico imutável e interoperabilidade aberta (`.BC3`).

Quando essa camada funciona bem, a IA deixa de ter de "adivinhar números" e passa a fazer aquilo em que realmente acrescenta valor: pesquisar, cruzar contexto, detetar anomalias e explicar desvios sobre contas que batem sempre certo.

Podes testar o parser `.BC3` e consultar a série oficial ICCHN diretamente no laboratório público [AEC Cost Engine](https://tiagojoaor.github.io/aec-cost-engine/).
