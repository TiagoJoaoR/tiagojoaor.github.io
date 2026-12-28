## Porque juntei os dados numa base única

Quem acompanha obras e controlo de custos ouve frequentemente explicações simples para a falta de habitação em Portugal: a culpa é do Alojamento Local, do IVA a 23%, da burocracia ou das margens dos promotores.

Quando tentei validar estas ideias para a minha dissertação de Mestrado em Análise de Dados (ISCAC), encontrei o mesmo obstáculo que já sentia em obra. Os dados oficiais estão espalhados por cinco organismos distintos, com periodicidades diferentes, códigos territoriais que mudaram com a passagem de NUTS 2013 para NUTS 2024 e sem qualquer ligação ao custo técnico real de construir um metro quadrado.

Para cruzar tudo com consistência construí o [HabiStats PT](https://tiagojoaor.github.io/habistats-pt/). Trata-se de um pipeline em Python e SQLite que consolida **67 indicadores oficiais** do **INE**, **Eurostat**, **Banco de Portugal (BPstat)**, **Turismo de Portugal (RNAL)** e **IMPIC** para os **308 municípios** portugueses (usando o código canónico DGT `DTMN`). A base atual soma **151.175 observações municipais**, **12.677 séries macro** e **24.268 métricas derivadas**.

:::callout Regra base do pipeline · Zero imputação silenciosa
Sempre que o INE omite um município por segredo estatístico (vendas de habitação nova existem em **180/308** concelhos e rendas de novos contratos em **223/308**), o registo mantém-se explicitamente nulo e auditado. Nenhum valor em falta é preenchido com médias regionais escondidas.
:::

Ao ligar estas séries oficiais a um modelo paramétrico de custos de obra nova, os números dividem o país em duas realidades quase opostas, condicionadas pelo mesmo problema de capacidade em estaleiro.

## 1. Litoral e metrópoles: onde o rendimento local deixou de acompanhar

Nos dados do Eurostat (`prc_hpi_q`, base 2015 = 100), o Índice de Preços da Habitação em Portugal chegou a **301,4** no 2.º trimestre de 2026. Os preços mais do que triplicaram desde 2015 (**327,5** em usados e **235,2** em obra nova). No mesmo período, Espanha atingiu **200,6** e a média da **UE-27** ficou em **168,6**.

Para comparar os 308 municípios de forma homogénea, padronizei o cálculo para um **T2 de referência com 90 m²**. A prestação resulta de um crédito a 30 anos com financiamento de 80% (LTV) a uma taxa de juro de referência de 3,0%, comparada com o rendimento líquido anual mediano por agregado fiscal (IRS) de cada concelho. Na tabela abaixo podes ajustar a área, a taxa de juro, testar o teu rendimento mensal ou adicionar qualquer dos 308 concelhos portugueses.

[[WIDGET:table1]]

Olhando para os valores de referência, três pontos destacam-se:

1. **O arrendamento pesa mais do que o crédito à habitação.** Em **142 dos 223 municípios** com dados de rendas, arrendar um T2 de 90 m² ultrapassa 35% do rendimento líquido mediano do agregado fiscal. Em **Lisboa** chega a **104,3%**, em **Cascais** a **97,2%**, no **Porto** a **92,4%** e em **Albufeira** a **90,6%**.
2. **A entrada inicial tornou-se o principal filtro de acesso.** Para reunir 20% de capitais próprios mais cerca de 3% em IMT, imposto do selo e escritura, o agregado mediano precisa de **65 meses (cerca de 5,4 anos)** de rendimento líquido integral em **Lisboa** ou **Lagos**, e de **50 meses** no **Porto**. Segundo o Eurostat (`yth_demo_030`), a idade média de saída de casa dos pais em Portugal permanece nos **28,8 anos** (2025).
3. **O peso do Alojamento Local varia drasticamente por região.** No Algarve, o impacto sobre o parque habitacional é muito elevado: **Aljezur (23,5%)**, **Albufeira (23,2%, com 10.469 registos)**, **Vila do Bispo (19,7%)** e **Lagos (17,3%)**. Já em **Lisboa (3,7% do total municipal)** ou **Cascais (1,7%)**, os preços atingiram máximos mesmo com uma percentagem municipal de AL bastante menor, ainda que exista forte concentração nas freguesias históricas.

## 2. Interior e baixa densidade: quase metade dos concelhos abaixo do custo de construir

Entre 2019 e 2025, a mediana municipal do preço de venda em Portugal subiu **67%**, passando de **662 €/m²** para **1.108 €/m²**. O número impressiona quando olhado isoladamente, mas muda de significado assim que entra o custo de obra na conta.

Para ter uma referência auditável, montei um **custo técnico paramétrico de obra nova** a partir de artigos compostos reais (fundações, estrutura em betão armado, envolvente ETICS, divisórias, cobertura, vãos, revestimentos e instalações técnicas, acrescidos de 26% para estaleiro, segurança, resíduos e custos indiretos). Este valor **exclui terreno, projetos, taxas camarárias, custos financeiros e IVA**, sendo indexado historicamente ao ICCHN do INE:

- **Referência 2025:** **1.135 €/m² s/IVA** (**1.396 €/m²** com IVA a 23%)
- **Referência outubro de 2026** (ICCHN = 136,16): **1.234 €/m² s/IVA** (**1.518 €/m²** com IVA a 23%)

Subtraindo a referência de 2025 (s/IVA) ao preço mediano de venda de habitação nova (ou à venda total nos concelhos omitidos pelo INE), obtém-se o **Valor Residual Implícito do Solo e Margem**:

- Em **143 de 306 municípios (46,7%)**, este valor residual é **negativo**, antes sequer de somar IVA, compra do lote, licenciamento, projetos ou margem do promotor.
- Se compararmos a mediana geral de venda de 2025 com o custo técnico já com **IVA a 23% (1.396 €/m²)**, **196 em 306 municípios (64%)** transacionam abaixo desse patamar.

[[WIDGET:fig1]]

Esta disparidade ajuda a enquadrar o debate sobre a descida do **IVA de 23% para 6%**. Num T2 de 90 m², a redução representa uma poupança técnica estimada de cerca de **17.400 €** a custos de 2025 (ou **18.900 €** na base de outubro de 2026). Em capitais de distrito intermédias como **Viseu**, **Vila Real**, **Beja** ou **Bragança**, esta diferença pode viabilizar operações que hoje ficam paradas. Em mercados como **Lisboa** ou **Cascais**, onde solo, risco de licenciamento e margem absorvem entre 3.900 e 4.750 €/m², mexer apenas no IVA dificilmente baixa o preço final sem aumento efetivo de solo disponível e previsibilidade nos prazos camarários.

## 3. O limite físico em estaleiro: produção, salários e envelhecimento

Mesmo com terrenos disponíveis e licenciamento rápido, a capacidade física do setor impõe um travão próprio.

### Uma década com produção residual
Somando os 308 municípios no INE, Portugal passou de **26.382 fogos novos concluídos em 2011** para apenas **7.148 em 2015**. Só em **2025** voltou a ultrapassar o volume de 2011, com **27.301 fogos concluídos** face a **42.066 licenciados**. A diferença entre licenciamentos e conclusões mostra o atraso acumulado na conversão de projetos em obra acabada.

### A inflação passou dos materiais para a mão de obra
No **ICCHN do INE** (`0011748`, base 2021 = 100), o índice global subiu de **85,3 (2015)** para **136,2 (outubro de 2026)**, um aumento acumulado de **59,6%**. Em 2022, a pressão veio sobretudo dos materiais (116,7 contra 106,3 na mão de obra). Em outubro de 2026 o cenário inverteu-se: os materiais situam-se em **127,7**, enquanto a **mão de obra subiu para 147,1** (+47% face a 2021 e +80% face a 2015).

Os dados demográficos do **Eurostat (`lfsa_egan2`, setor Construção NACE F)** explicam esta pressão salarial.

[[WIDGET:fig2]]

| Indicador (Construção · NACE F) | Portugal 2008 | Portugal 2025 | Espanha 2025 | UE-27 2025 |
|---|---:|---:|---:|---:|
| Trabalhadores com ≥55 anos (%) | 10,3% | !!32,0%!! | 22,3% | 23,1% |
| Trabalhadores jovens (15-24 anos) (%) | 9,3% | 5,3% | 4,3% | 8,1% |
| Índice de Envelhecimento (≥55 / 15-24 × 100) | 111 | !!605!! | 519 | 286 |
| Rácio Emprego Construção / Turismo (F / I) | 1,74 | 1,10 | 0,84 | 1,41 |

> Fonte: Eurostat (`lfsa_egan2`), métricas derivadas no Observatório da Habitação e Construção.

Em 2008 havia quase um trabalhador jovem (15-24 anos) por cada trabalhador com 55 ou mais anos na construção em Portugal (índice 111). Em 2025 existem **6 trabalhadores acima dos 55 anos por cada jovem** (índice **605**), mais do dobro da média europeia (**286**). Quase um terço das pessoas em obra (**32,0%**) aproxima-se da reforma, ao mesmo tempo que o setor perdeu atratividade relativa face ao alojamento e restauração (o rácio de emprego Construção/Turismo desceu de **1,74** para **1,10**).

No terreno, isto traduz-se na perda progressiva de ofícios especializados: carpinteiros de cofragem, armadores de ferro, pedreiros, canalizadores e encarregados. Aumentar a oferta de habitação sem investir em industrialização, pré-fabricação, reabilitação apoiada em dados e melhor organização de obra esbarra rapidamente neste teto demográfico.

## Notas metodológicas e limitações

:::callout-red O que estes números medem e onde estão os limites
1. **Rendimento líquido mediano IRS por agregado fiscal:** inclui agregados de uma pessoa e reformados. Retrata a realidade do agregado mediano do município. Um casal jovem com dois salários acima da mediana terá uma taxa de esforço inferior, enquanto quem compra ou arrenda sozinho em início de carreira enfrentará esforço superior.
2. **Custo paramétrico de referência:** os valores de `1.135 €/m²` (2025) e `1.234 €/m²` (out. 2026) s/IVA representam uma tipologia padrão (T2 de 90 m², sem terreno, projetos, taxas nem lucro). Intervenções em centros históricos, contenções periféricas complexas ou gama alta ficam acima deste valor; construção repetitiva em escala ou pré-fabricada pode reduzi-lo.
3. **Escala municipal (`DTMN`):** as fontes oficiais publicam a maioria das séries ao nível do concelho. Em cidades como Lisboa e Porto, os valores por freguesia (tanto de venda como de pressão de AL) apresentam extremos mais marcados do que a mediana municipal.
4. **Autoria e ferramentas:** a definição do problema, o modelo económico-construtivo, a normalização territorial e a auditoria de qualidade são da minha autoria, usando Python, SQLite e agentes de IA para acelerar a escrita do pipeline ETL e da interface web.
:::
