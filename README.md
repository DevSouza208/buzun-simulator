# Buzun Simulator — 0.0.26

Reinício do projeto. A versão anterior está preservada na branch `legacy`.

## Mapas disponíveis

Use **Mapas** no HUD para selecionar:
- **Zona de teste** (padrão): circuito, 75 imóveis, 140 acessos, calçadas, faixas, 13 aproximações com postes/semáforos e toda a física da v0.0.19, sem mudança nos sistemas de direção.
- **Mapa oficial**: terreno de 6.000 × 6.000 m (36 km²) com **malha viária navegável** baseada no desenho de zoneamento e adensada dentro das quadras: aproximadamente 192 km, 2.716 trechos entre 1.806 nós ligados, travessias, semáforos, postes, calçadas e pontes. Sete entradas na faixa de rodagem (orla, margem do canal, centro, oeste, norte, nordeste e ilha); a ilha também é conectada por estrada. 15.577 construções distribuídas pelo zoneamento e 404 lombadas residenciais.

O mapa oficial preserva as proporções do desenho retangular dentro do mundo quadrado, com margens externas; utiliza uma grade de controle 257 × 257 (23,4375 m entre amostras), interpolada continuamente nos vértices de 1 m dos chunks de 32 m. Altitudes iniciais aproximadas de -18 a 225 m; são parâmetros provisórios, não alturas aprovadas. A água é uma única malha no nível 0 e chunks totalmente submersos não geram malha. Não é necessário manter todos os chunks em memória. Há bloqueio da água, do limite de mapa e da área montanhosa externa, exceto nas vias que os atravessam dentro do mapa. A física e as preferências são compartilhadas; a seleção de mapa/locais é feita via URL e recarrega a cena, evitando misturar objetos dos dois cenários.

A documentação do desenho original está em [MAPA_OFICIAL.md](MAPA_OFICIAL.md). O script offline `scripts/generate-official-terrain.py` recebe as imagens originais de zoneamento e relevo (Pillow, NumPy e SciPy apenas para geração dos dados). O jogo usa os dados numéricos pré-gerados em `src/official-terrain-data.js`, sem Python ou dependências adicionais no navegador. A malha atual é uma primeira aproximação do território, sujeita a ajuste visual e de altitude.

## Céu, ciclo de dia/noite e terminal (v0.0.26)

- Ambos os mapas iniciam às 09:00. Um segundo de jogo ativo equivale a um minuto do relógio; o ciclo inteiro dura 24 minutos reais. Pausas, carregamentos e abas ocultas congelam o relógio, e reiniciar o veículo não altera a hora.
- Três skyboxes 360° do pacote Skyboxes 1.0 da Kenney (CC0), convertidas para WebP 1536 × 768, são misturadas suavemente em uma única esfera que acompanha a câmera. Luz direcional, luz ambiente, neblina e água acompanham o céu. Os postes oficiais ganham emissão, e um único holofote sem sombras simula os faróis do veículo. Não há luz dinâmica individual por poste.
- O relógio acima do minimapa abre um terminal de testes por clique/toque ou pelas teclas de apóstrofo/crase (remapeáveis nos ajustes). O terminal pausa a direção, aceita comandos de horário e oferece seletor de hora e botões de fases. Use Esc ou Fechar para voltar.
- Comandos: `hora 18:30`, `dia`, `noite`, `amanhecer`, `entardecer`, `tempo pausar`, `tempo continuar`, `hora`, `ajuda`, `limpar`. Apenas comandos conhecidos são interpretados, sem execução de JavaScript. O relógio volta às 09:00 ao carregar outra página/mapa.

## Adensamento urbano (v0.0.25)

- 817 novas ligações de bairro, somando 106,1 km de vias menores de 6 m (uma faixa por sentido), com calçadas de 1,6 m, iluminação e travessias. Interseções locais recebem retenção; encontros com avenidas conservam sinalização semafórica. Cada nova via liga dois pontos da malha, sem ruas soltas.
- Os eixos e perfis das 265 vias originais permanecem intactos, subdivididos apenas nos novos cruzamentos. O gerador offline `scripts/generate-official-infill.js` respeita o zoneamento, inclui limites de inclinação e não cria vias nas áreas especiais reservadas.
- A ocupação passa de 8.731 para 15.577 imóveis (+78,4%): 13.913 residenciais, 1.555 comerciais e 109 industriais. Lotes e terreno urbano foram recalculados para acompanhar as novas ruas; a orla e o canal continuam iguais.
- O mapa completo e o minimapa exibem a rede atualizada. O raio de streaming e a zona de teste permanecem inalterados; instâncias e malhas são criadas apenas nos chunks ativos. A densidade local aumentou, portanto o custo de renderização real requer validação em dispositivos.

## Escala e litoral (v0.0.24)

- Área total de 36 km², com escala horizontal de 75% da versão anterior. A geometria viária mantém 265 trechos e 172 nós e as larguras, comprimento dos veículos, células de 1 m e chunks de 32 m não mudam.
- Canal, litoral e orla seguem o desenho original com uma grade costeira de 2,93 m, independente da grade de relevo de 23,4375 m. Nas margens longitudinais do canal a água começa aproximadamente 5–10 m após as calçadas; na orla sul a areia começa junto à calçada e se estende cerca de 30 m até o mar. Os atravessamentos do canal continuam sendo pontes.
- Os perfis longitudinais das marginais e da orla são calibrados junto ao nível do mar, com limites de inclinação e junções compartilhadas. As áreas molhadas não são elevadas pelo nivelamento urbano. Lotes e lombadas foram recalculados em metros reais; zonas especiais continuam reservadas.
- O mapa 2D usa a nova costa; há um local de exploração específico na margem do canal e a opção Orla sul passa a nascer na avenida costeira.

## Urbanização do mapa oficial (v0.0.23–0.0.24)

- A superfície entre as ruas é agora calculada a partir dos perfis de altura das vias, com transição suave pelas quadras. As variações naturais residuais foram amortecidas em 30%; o asfalto e as calçadas mantêm a coerência dos perfis, recalculados para 6 km na v0.0.24. A água e seus limites são definidos pela malha costeira fina.
- O zoneamento original determina lotes: 7.617 residenciais, 1.009 comerciais e 105 industriais. Os modelos existentes da Kenney são instanciados apenas nas chunks ativas. Lotes têm bases niveladas, margens interpoladas, fachadas voltadas para as vias, acessos de porta calculados quando há espaço/nível e colisão física.
- Parques, pista de skate, cemitério, parque de diversões, praia, campos e setores especiais permanecem livres de edificações genéricas para futura instalação de assets específicos. Na v0.0.24 tratava-se de uma distribuição inicial nas vias existentes; a v0.0.25 subdivide as quadras urbanizáveis.
- 313 lombadas físicas de 4 m de comprimento e 9 cm de altura máxima, com pintura amarela, espaçadas pelo menos 110 m no mesmo trecho local residencial. Evitam pontes, cruzamentos, curvas fortes e rampas com inclinação superior a 8%. A física lê os mesmos triângulos da superfície renderizada.
- Os dados de urbanização e lotes são gerados offline por `scripts/generate-official-urban.py` e `scripts/generate-official-lots.js`; o navegador usa tabelas compactas e índices espaciais, com descarte de instâncias distantes.

## Streaming e navegação (v0.0.22)

- O raio de vídeo define uma janela quadrada de chunks de 32 m. 2 chunks = 25 posições na janela, 5 = 121, 8 = 289. Terreno, asfalto, calçadas, faixas, postes, semáforos, pontes e instâncias da zona de teste são removidos imediatamente quando saem da janela. A malha da água é limitada à janela ativa. Recursos comuns de modelos, índices espaciais e dados vetoriais leves continuam em memória para reutilização e física, não são objetos distantes na cena.
- Uma fila incremental, do centro para as bordas, distribui a criação por quadro com orçamento compartilhado de 3 ms (7 ms durante carregamento). O recorte/triangulação da rede oficial é calculado em um Web Worker, com transferência de buffers e apenas um pedido em andamento. Respostas antigas não entram na cena depois de um teleporte ou redução de distância. Caso o navegador não suporte Worker de módulos, há fallback com a fila incremental no thread principal. A grade do terreno reutiliza as amostras das alturas também nas normais. As ruas pequenas da zona de teste usam templates CPU fixos, sem recriar polígonos durante a direção.
- Minimap 2D no canto inferior esquerdo, com norte, escala, ruas e posição/seta do veículo. No celular permanece acima do volante. É atualizado em até 10 Hz, apenas com mudança de posição/orientação; não renderiza uma segunda cena WebGL.
- **M** (remapeável nos ajustes) ou clique/toque no minimapa abre o mapa em tela cheia e pausa a direção. Arraste para explorar, use rolagem, pinça ou botões para zoom, centralize no carro ou ajuste ao mapa inteiro. Clique/toque no destino para teleporte de teste: tenta uma faixa próxima alinhada à rua ou o ponto exato se for seguro; bloqueia oceano, área inacessível e colisões com prédios. O veículo perde o embalo sem acrescentar distância ao odômetro; o cenário antigo é removido e a nova janela carrega antes de liberar a direção. O botão Select/View do gamepad abre e fecha o mapa por padrão.

## Rede viária oficial (v0.0.21)

- 66 trechos de avenidas de 20,4 m (3 faixas por sentido) e 199 de ruas locais de 7,2 m (1 faixa por sentido); calçadas de 2,5 m e 2 m, respectivamente. Larguras provisórias, independentes da espessura gráfica dos traços. As curvas são arredondadas, as interseções têm união das superfícies e as pinturas convencionais são interrompidas antes das travessias.
- 519 aproximações com faixas de pedestres, linhas de retenção e semáforos sincronizados por junção; 2.036 postes de iluminação (ainda decorativos, sem sistema noturno). As fases reaproveitam o sistema da zona de teste. Não há IA de trânsito, pedestres, fiscalização ou regras de conversão ainda.
- Pontes preliminares nos trechos sobre água, com deck acima do nível 3,4 m, guardas e pilares. Altura de direção calculada sobre os mesmos triângulos do asfalto. Perfis longitudinais dos eixos com limite de 10% nas avenidas e 13% nas ruas, compartilhando alturas em cada cruzamento; a interpolação lateral e nas junções pode ter inclinações locais maiores. O terreno próximo às vias se ajusta aos perfis.
- A malha vetorial em `src/official-road-data.js` é gerada offline por `scripts/generate-official-roads.py` a partir do mapa de zoneamento original (Pillow, NumPy, SciPy). `src/official-roads.js` contém índice espacial, geometria de asfalto, calçada, pintura, passabilidade e alturas. `src/official-road-render.js` gera e descarta os objetos dos chunks visíveis, com materiais compartilhados e postes/guardas instanciados.
- Ainda são necessários refinamentos manuais de relevos, largura e raio de curva de cada via, entradas da rodovia, desníveis de viadutos/túneis e detalhamento de bairros. As pontes e cruzamentos estão na fase de infraestrutura, sem geometria arquitetônica definitiva.

## Zona de teste

Nesta etapa há um carro em um terreno 3D com relevo fictício, células de 1 × 1 m e chunks de 32 × 32 m. Uma rede vetorial combina o circuito quadrado original com um cruzamento inclinado, uma bifurcação em Y com dois braços curvos e dois encontros em T. Os 13 acessos dessas quatro junções possuem faixas de pedestres, linhas de retenção e semáforos. O terreno é gerado ao redor do veículo sem limites de exploração. A primeira cidade fictícia tem 75 construções divididas em três setores: 37 residenciais ao sul, 32 comerciais ao norte/leste e 6 industriais a oeste. Ainda não há mapas reais, rotas, editor, passageiros ou economia.

## Executar

```sh
npm start
```

Acesse http://localhost:5173. É necessário um navegador com WebGL 2 e acesso à CDN do Three.js (versão 0.180.0, como antes). Não é necessário instalar dependências npm. O site também é estático e mantém suporte ao deploy na Vercel.

## Controles

- W / ↑: acelerar na marcha selecionada.
- S / ↓: frear (não engata ré automaticamente).
- Seletor abaixo do velocímetro: D (avanço), N (neutro), R (ré), P (estacionamento); teclas 1, 2, 3 e 4 (ou P), respectivamente. Inicia em D; a seleção de sentido contrário ou de P exige velocidade praticamente zero. N desacopla o motor e permite rodar por inércia e gravidade. Em P a transmissão fica travada, sem deslocamento mesmo em ladeiras, independente dos pedais.
- A e D / ← e →: direção.
- Arrastar o mouse ou o dedo no cenário: girar a câmera.
- C: alternar câmera externa e próxima.
- M: abrir/fechar o mapa completo para exploração e teleporte de teste; o minimapa também é clicável.
- R: reposicionar o carro.
- Esc / Ajustes: abrir o menu de vídeo e pausar a direção.
- Celular: volante arrastável e pedais simultâneos (padrão), ou setas nos ajustes.
- Ajustes → Controles → Touch: escolha volante (270°, 540° ou 900° de giro total) ou setas. A preferência é persistida. O volante recenteriza ao soltar e captura o toque independentemente dos pedais.
- Ajustes → Controles → Teclado e mouse / Controle: cada ação possui até 2 atribuições. Clique no comando, pressione a tecla ou use a área de captura do mouse; para o controle, pressione um botão/gatilho ou mova o analógico. Esc cancela cadastro e permanece como atalho de ajustes. Remover comando limpa uma atribuição; restaurar padrão restaura somente a categoria atual. Os dispositivos podem coexistir.
- Gamepad (padrão): analógico esquerdo, gatilhos e analógico direito para câmera; LB/RB mudam a seleção entre D, N, R e P. Y/triângulo alterna a câmera, X/quadrado reinicia e Start abre ajustes. O reconhecimento depende do Gamepad API do navegador e do aparelho.

## Arquitetura

- `src/driving.js`: física independente da renderização, em metros e segundos. O sedã padrão conserva a aceleração de 2,8 m/s² indicados e frenagem de 12 m/s². Todos os 25 veículos possuem limites de avanço/ré, aceleração em avanço/ré e potência de frenagem próprios, em calibração arcade. A força de cada pedal cresce progressivamente. Ao soltar o acelerador, resistência de rolamento e arrasto permitem que o veículo mantenha sua inércia por mais tempo. Direção com ângulo dianteiro progressivo, retorno rápido, entre-eixos real do modelo e limite de esterçamento em função da velocidade. O acerto é arcade, para permitir curvas fechadas no circuito; a inclinação longitudinal aplica gravidade em movimento.
- `src/car.js`: modelo low-poly anterior, usado como fallback se o GLB padrão falhar.
- `src/vehicle-catalog.js`, `src/kit-car.js` e `src/garage.js`: catálogo, carregamento e substituição do veículo, geometria física medida a partir dos modelos e garagem com filtros e miniaturas. A troca preserva a posição e o odômetro quando possível, para o veículo e retorna ao spawn se houver conflito de colisão.
- `src/input.js`: teclado, toque, volante e gamepad.
- `src/gear-controls.js`: botões de seleção D/N/R/P no painel.
- `src/bindings.js`: registro de ações, atribuições por dispositivo, validação, persistência e leitura de intensidade do gamepad.
- `src/binding-settings.js`: painel de cadastro, captura de entradas e tratamento de conflitos.
- `src/wheel.js`: ângulos, batentes, giro acumulado e retorno do volante; independente de WebGL.
- `src/chunks.js`: coordenadas de célula e chunk, amostragem de altitudes e janela de streaming independente do Three.js.
- `src/terrain.js`: malhas dos chunks. Cada região plana usa uma geometria compartilhada de dois triângulos em vez de 1.024 cubos; os chunks com relevo usam 33 × 33 vértices, com altura e normais amostradas no mundo para evitar fissuras entre regiões.
- `src/world.js`: circuito original de 96 × 96 m entre eixos, quatro retas e quatro arcos de raio 12 m, três vias adicionais de 7,2 m, junções declaradas por coordenadas e vias conectadas, relevo de 0 a 6 m. Curvas cúbicas amostradas por distância.
- `src/road-surface.js`: união das fitas viárias em cada triângulo da grade, sem superfícies duplicadas; índice espacial compartilhado com a consulta do solo do veículo.
- `src/roads.js`: gera cinco malhas estáticas (asfalto, calçadas, linhas de bordo, faixas centrais e pinturas de travessia/retenção), com recorte das pinturas nas junções. O asfalto segue a mesma triangulação e altura usada pelo veículo; nenhum processamento geométrico por quadro.
- `src/traffic.js`: posiciona travessias e linhas de retenção nos acessos, fora das interseções, e organiza fases de semáforos por via. Cada fase tem 15 s de verde, 3 s de amarelo e 1 s de vermelho geral; as junções têm ciclos defasados.
- `src/traffic-signals.js`: sinalização veicular com três malhas instanciadas e mudança de cor ao trocar a fase. Por enquanto não há pedestres, tráfego de NPCs, multas ou controle de conflitos de conversão.
- `src/city-layout.js`: setores declarativos, lotes orientados pelas tangentes das vias, rejeição de sobreposições, fundações niveladas e índice de colisões por chunk. Ajusta o recuo dos lotes para acomodar rampas com inclinação longitudinal de até 35% no protótipo; lotes que não cabem com segurança geométrica são descartados. Colisão cinemática simples bloqueia o movimento contra um edifício; não simula impacto ou dano.
- `src/city-access.js`: 140 acessos a entradas principais, garagens e portas traseiras, medidos a partir das vistas dos GLBs; patamares, rampas e ligações à calçada seguem o relevo, com malha agrupada por chunk e altura física interpolada pelos mesmos triângulos. As portas traseiras identificadas recebem acesso ao quintal; portas laterais não mapeadas ainda não são conectadas. Não é um sistema de acessibilidade regulamentar.
- `src/city-models.js` e `src/city.js`: catálogo de modelos low-poly GLB em escala métrica com rotação de fachada e âncoras de entradas, carregamento assíncrono e instâncias por tipo e chunk, reaproveitando modelos e materiais. Caixas provisórias mantêm a ocupação visível até o modelo carregar (ou se houver falha). Sombras dos edifícios são desativadas em dispositivos touch para reduzir custo.
- `src/vehicle-ground.js`: consulta altura nas quatro rodas para alinhar veículo à inclinação longitudinal e lateral.
- `src/frame-timing.js`: relógio de física de tempo real, medição de FPS e enquadramento responsivo.
- `src/settings.js`: menu de vídeo e persistência da preferência no navegador.
- `src/main.js`: cena, terreno, câmera e ciclo de atualização a 120 passos de física por segundo.

## Aferição de velocidade e enquadramento

A escala geométrica continua 1 unidade = 1 metro do mapa. A dirigibilidade tem calibração arcade de **1,5× até 20 km/h indicados**, com redução contínua do ganho de deslocamento até 40 km/h. A 20 indicados, percorre-se 8,33 m/s do mapa (equivalente a 30 km/h físicos); a 30, 9,72 m/s (35 físicos); a partir de 40 indicados, a velocidade física coincide com a indicada. O deslocamento entre 20 e 40 cresce linearmente de 30 a 40 km/h físicos, evitando saltos ou redução de velocidade durante a aceleração. O velocímetro mede distância por tempo real e aplica a conversão inversa da mesma curva de calibração. O odômetro exibe os metros efetivamente percorridos no mapa. O FPS exibido é medido pelo tempo real do navegador. A antiga limitação de 0,1 segundo por quadro descartava tempo abaixo de 10 FPS; agora processamos até 1 segundo de atraso ativo com passos fixos de 1/120 s. Pausar ou ocultar a aba reinicia o relógio.

A câmera externa inicia mais próxima (5,5 m atrás no PC; 8,3 m em enquadramento retrato máximo), com abertura de campo de visão e afastamento progressivo conforme ganha velocidade, retornando ao enquadramento anterior no limite. Sem redimensionar carro ou ruas. A resolução de renderização se adapta ao FPS sem alterar a física.

## Ajustes de vídeo

A distância de renderização é o raio da janela quadrada de chunks em torno do chunk atual. De 2 a 8 chunks (64 a 256 metros de raio nominal), padrão 5 (160 m). A neblina é adaptada à distância e à abertura da câmera para ocultar a borda da área carregada. Apenas os chunks dentro dessa janela ficam na cena; ao cruzar uma fronteira, o sistema reaproveita os chunks compartilhados e carrega apenas os novos. A preferência é salva localmente. O carregamento é incremental e a quantidade exibida nos ajustes é o tamanho máximo da janela, não o total de malhas, pois chunks vazios não geram objetos.

Validação com `npm run verify`. Ao atualizar a versão em package.json, execute `npm run version-assets` para que os módulos locais e a folha de estilo sejam carregados com a mesma versão, sem reutilizar o cache da publicação anterior.

## Pista de teste

Siga reto por aproximadamente 29 m desde o spawn para o cruzamento na ladeira. Vire à direita para acessar a diagonal ascendente; cerca de 40 m depois está a bifurcação em Y. O braço superior continua subindo até a lateral leste do circuito; o inferior desce até outro encontro em T.

Próxima etapa: validar os percursos do mapa oficial no PC/celular, ajustar pontes, curvas e a densidade dos novos bairros, sem alterar a zona de testes.

## Modelos da cidade

Seleção dos pacotes City Kit Suburban 2.0, Commercial 2.1 e Industrial 2.0 de [Kenney](https://www.kenney.nl), CC0. Os arquivos GLB, paletas PNG e licenças correspondentes estão em `assets/kenney/`. O Car Kit 3.1 (CC0) contém 25 veículos completos jogáveis; peças e acessórios avulsos não entram no catálogo. O sedã é padrão e o menu Garagem permite trocar sem recarregar. Cada veículo é carregado somente ao escolhê-lo; a prévia utiliza um único atlas WebP. Medidas, rodas, entre-eixos, colisão e enquadramento são individuais; a velocidade máxima, aceleração e frenagem também são individuais e aparecem no catálogo. Os valores são fictícios, não especificações automotivas reais. O mapa e a conversão entre velocidade indicada e deslocamento físico continuam iguais. O cenário atual mantém as ruas de teste; a cidade poderá crescer com novos setores e quarteirões. As calçadas têm 2 m de largura e acompanham a altura do terreno; ainda não têm meio-fio elevado.


### v0.0.117 — streaming e visibilidade

- Região de segurança 360° em torno do carro; corredor preditivo adicional, limitado a cinco chunks de avanço, com prioridade por deslocamento real e suporte a ré.
- Visibilidade por malha/câmera do Three.js, sem ocultar grupos inteiros; validação de matrizes e rotação dos itens instanciados.
- Cache LRU de dados CPU de vias (32 entradas/24 MiB), invalidado ao editar o mapa; descarte de malhas GPU fora da janela ativa permanece imediato.
- Fila de streaming com cursor e orçamento compartilhado por quadro; diagnóstico do HUD de FPS inclui vias, cidade, terreno, fila, chamadas de desenho e triângulos.
- Testes de regressão de streaming, transformação e geometria nas regiões Orla, Flores e Luz.
