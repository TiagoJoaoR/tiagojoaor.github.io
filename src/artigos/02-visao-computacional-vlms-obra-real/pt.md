Quase todas as obras médias e grandes têm uma câmara fixa de timelapse a acumular milhares de fotografias ao longo dos meses. No final, esse arquivo acaba quase sempre num vídeo acelerado de dois minutos para apresentação comercial, enquanto a gestão diária do estaleiro continua dependente de registos manuais fragmentados.

Durante **155 dias de acompanhamento contínuo** numa obra estrutural real, sobre um arquivo de **3.584 fotografias em 1080p**, construí o pipeline em Python do [Obralapse CV](https://tiagojoaor.github.io/obralapse-cv/) para transformar essas imagens paradas em informação operacional: evolução física por zona, presença anónima de meios, diário de obra pesquisável e auditoria climática de betonagens.

Pelo caminho, quase todas as soluções que funcionam bem numa demonstração falharam ao primeiro contacto com o estaleiro. Estas são as cinco lições técnicas mais úteis desse piloto, acompanhadas de simuladores interativos construídos sobre a série anonimizada real dos 155 dias.

:::callout Nota de confidencialidade e rigor
Por NDA e proteção de dados (RGPD e LGPD), todas as fotografias reais de obra, a identificação do projeto, o calendário exato e as coordenadas geográficas foram removidos. As séries numéricas e os simuladores abaixo utilizam os dados reais anonimizados do piloto (indexados por semana relativa `S01` a `S27`).
:::

## 1. Câmaras "fixas" mexem-se, apanham nevoeiro e mudam de enquadramento

Antes de executar qualquer rede neuronal, surgiu um problema elementar: nem todas as capturas servem para análise. Uma câmara instalada no exterior alterna para modo infravermelho a preto e branco com pouca luz, apanha nevoeiro matinal, gotas na lente e crepúsculos sem contraste.

A primeira etapa do pipeline faz uma triagem automática em OpenCV medindo três sinais básicos: a diferença média entre canais RGB (valores abaixo de `4,5` identificam modo infravermelho), a luminância média (excluindo máscaras pretas) e a nitidez pela variância do operador Laplaciano. Dos 155 frames diários selecionados, 3 foram rejeitados automaticamente por modo noturno IR, deixando **152 dias válidos em cor e foco**.

O segundo choque veio da geometria. Mesmo num suporte metálico rígido, vento, dilatação térmica e pequenos ajustes deslocam a câmara ao longo dos meses. No enquadramento principal (152 dias), o desvio médio medido foi de **5,67 píxeis**, atingindo **15,65 píxeis** nos dias extremos. Além disso, logo ao quarto dia a câmara foi reposicionada de forma definitiva.

Para estabilizar a série sem intervenção manual, o script aplicou três regras:

- **Máscara de exclusão de OSD:** removemos as margens superior e inferior com data, hora e texto da câmara, porque pontos-chave fixos nesses carimbos enganam o alinhamento da cena real.
- **ORB + RANSAC com âncora recente:** extração de até **2.500 pontos-chave ORB** e estimação de transformação afim parcial (translação, rotação e escala) alinhada a uma âncora recente do capítulo, evitando desvio acumulado ao longo de meses.
- **Deteção automática de capítulos:** o sistema só abre um novo capítulo de enquadramento quando a quebra de correspondência persiste nos dias seguintes e coincide com alteração nas máscaras pretas da câmara, impedindo falsos cortes num dia isolado de nevoeiro.

:::callout-red Lição prática #01
Num sistema de visão computacional ao ar livre, metade da fiabilidade ganha-se antes da primeira rede neuronal: na triagem automática de qualidade e na estabilização geométrica.
:::

## 2. Subtração de píxeis não mede progresso físico; a luz engana tudo

A primeira tentação para mapear a evolução de uma obra é subtrair diretamente duas fotografias estabilizadas. No exterior, essa abordagem colapsa de imediato: basta passar uma nuvem, rodar a sombra do edifício ou molhar a laje para o mapa acusar "alteração total" onde nenhum elemento construtivo mudou.

No Obralapse CV, a solução passou por equalização local de contraste (**CLAHE**) seguida da fusão ponderada de três sinais complementares:

- **55% diferença de gradientes estruturais (Sobel):** reage a novas arestas, pilares, cofragens e pré-lajes, sendo muito menos sensível a variações difusas de iluminação.
- **30% luminância normalizada:** capta novas massas e volumes depois da equalização local.
- **15% diferença cromática no espaço LAB:** ajuda a destacar a entrada de novos materiais, como betão fresco ou painéis de cofragem amarela.

Normalizando pelo percentil 98 e suprimindo o ruído abaixo de `18%`, os mapas de calor isolaram de forma limpa as frentes ativas na última semana (`56,7%`), nos últimos 30 dias (`68,6%`) e no semestre acumulado (**78,5% da área enquadrada**). Testa abaixo como os pesos e o limiar reagem a diferentes cenários de luz face à subtração simples de píxeis.

[[WIDGET:fig1]]

Assumir a limitação deste indicador foi tão importante quanto construí-lo: **alteração visual num enquadramento 2D não substitui medição física certificada**. O mapa de calor é excelente para detetar zonas ativas ou frentes paradas nas 4 zonas do estaleiro, mas não calcula metros cúbicos de betão nem vê o que ficou tapado atrás de outra parede.

## 3. O YOLO padrão não conhece um estaleiro (e precisa de ensemble e mosaico)

Correr um modelo pré-treinado no dataset COCO (como o YOLO11) diretamente sobre frames 1080p de uma câmara elevada revelou três falhas clássicas de produção:

- **Vocabulário insuficiente:** o COCO não inclui classes para escavadoras giratórias nem plataformas elevatórias, pelo que maquinaria pesada era ignorada ou classificada erradamente como camião.
- **Duplicação no mesmo veículo:** num camião visto de cima, o detetor marcava frequentemente a cabina como viatura ligeira e a caixa como veículo pesado.
- **Operários demasiado pequenos:** em ângulo picado a longa distância, uma pessoa ocupa cerca de `35×65` píxeis numa imagem 1080p e passa despercebida na inferência global.

Em vez de bloquear o projeto meses à espera de um dataset anotado manualmente, combinámos uma arquitetura pragmática em três camadas:

1. **Ensemble YOLO11m + YOLO-World v2:** o YOLO11m (com `agnostic_nms` ativado a `1024 px`) detetou veículos e pessoas, enquanto o YOLO-World v2 correu em vocabulário aberto para maquinaria de estaleiro (*excavator*, *digging machine*, *boom lift*).
2. **Fusão geométrica com regras de domínio:** combinámos IoU e razão de contenção para promover caixas sobrepostas para `machinery`, eliminar cabinas contidas em camiões (contenção acima de `28%`) e rejeitar falsos positivos nas máscaras pretas de privacidade ou nas marcas OSD.
3. **Inferência em mosaico 2×2 sobreposto (estilo SAHI):** dividimos cada frame em quatro quadrantes com `12%` de sobreposição para ganhar resolução sobre pessoas pequenas, aplicando filtros geométricos plausíveis (proporção vertical altura/largura mínima de `1,25` e limites de área) para evitar falsos positivos em postes ou escoras.

## 4. Privacidade (RGPD e LGPD) tem de correr localmente antes de qualquer API

Câmaras de estaleiro captam rostos de trabalhadores e matrículas de viaturas. Enviar fotografias brutas diretamente para serviços externos na nuvem cria exposição jurídica direta face ao **RGPD** (Europa) e à **LGPD** (Brasil), além de travar a adoção pelas equipas em campo.

No piloto, a regra de arquitetura foi inegociável: **nenhuma imagem sai do ambiente local sem anonimização prévia**. O pipeline local desfoca os `42%` superiores de cada deteção de pessoa (cabeça e rosto), reforça com deteção facial auxiliar (Haar Cascade) e mascara a faixa inferior de matrícula das viaturas ligeiras.

O tratamento combina **pixelização seguida de desfoque gaussiano**, tornando a reconstrução impraticável. Nos indicadores de atividade e presença de mão de obra, o sistema guarda apenas contagens estatísticas agregadas e anónimas, nunca identificação individual.

## 5. Onde entram os VLMs e por que o maior ganho veio dos dados climáticos

Detetores de objetos respondem bem a "o que está na imagem" (camião, giratória, pessoa), mas não interpretam engenharia. Não distinguem uma pré-laje acabada de assentar de uma betonagem concluída, nem reconhecem a montagem de uma grua-torre.

É nessa camada semântica que entram os **VLMs (Modelos de Visão e Linguagem)**, integrados num módulo independente compatível com **Gemini** (`gemini-2.5-flash`), **OpenAI** (`gpt-4o-mini`) ou **Ollama local** (`qwen2.5vl:7b`). Cada imagem devolve JSON estruturado com fase construtiva, descrição objetiva em uma a duas frases e etiquetas normalizadas. Essa estrutura organizou os 155 dias em **13 fases construtivas**, **27 semanas** e **12 marcos principais**, criando um diário de obra pesquisável.

Contudo, o resultado mais útil para a direção de obra não veio de trocar para um modelo maior. Veio de **cruzar a visão computacional com o histórico meteorológico real** daquela localização (API Open-Meteo ERA5 e Forecast), cobrindo 100% dos 155 dias: `424,0 mm` de chuva acumulada, `12` dias de chuva forte, rajadas até `70,6 km/h` e máximas até `38,3 °C`.

O primeiro diagnóstico imediato foi separar clima de gestão na **continuidade de obra**. Nos limiares padrão do piloto (`15 mm/dia` de chuva forte ou `55 km/h` de rajada), **77,4% (120 dias)** foram produtivos, **10,3% (16 dias)** sofreram impacto de intempérie e **12,3% (19 dias)** registaram abrandamento em tempo seco. Explora abaixo a série semanal real dos 155 dias e testa como a classificação reage quando ajustas as regras de engenharia.

[[WIDGET:fig2]]

O segundo diagnóstico atacou um risco invisível a qualquer câmara: a **janela crítica de 72 horas de cura pós-betonagem**. Auditámos automaticamente as 4 grandes betonagens estruturais do semestre cruzando o dia da betonagem com as 72 horas e os 7 dias seguintes.

Enquanto uma laje (`B01`) teve cura ótima (`0,2 mm` em 72h e temperaturas entre `11,4 °C` e `26,6 °C`) e duas exigiram atenção térmica (`B02` com máxima de `34,3 °C` e `B04` com mínima de `5,0 °C`), a betonagem `B03` disparou **alerta crítico de chuva intensa**: !!58,9 mm acumulados nas 72 horas seguintes!! (com pico de `58,4 mm` num único dia), sinalizando imediatamente a necessidade de verificar acabamento superficial e eventual lavagem de pasta.

Na tabela interativa seguinte podes ajustar os critérios térmicos e hídricos de engenharia e simular uma nova betonagem em tempo real.

[[WIDGET:table1]]

## O que fica de um piloto real de IA aplicada

Quando levamos visão computacional e modelos multimodais para o mundo físico, a tentação é investir quase todo o tempo a comparar o último modelo ou a polir prompts. Na prática, o que separa uma demonstração de uma ferramenta útil em campo é a engenharia à volta do modelo: triagem automática de imagem, estabilização geométrica, regras de domínio para limpar falsos positivos, privacidade local e fusão com dados externos objetivos.

Podes testar os algoritmos de mapa de calor por zonas, anonimização local e auditoria climática de 72 horas diretamente no navegador através do laboratório sanitizado [Obralapse CV](https://tiagojoaor.github.io/obralapse-cv/).
