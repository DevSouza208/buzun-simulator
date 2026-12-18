# Buzun Simulator — 0.0.20

Reinício do projeto. A versão anterior está preservada na branch `legacy`.

## Mapas disponíveis

Use **Mapas** no HUD para selecionar:
- **Zona de teste** (padrão): circuito, 75 imóveis, 140 acessos, calçadas, faixas, 13 aproximações com postes/semáforos e toda a física da v0.0.19, sem mudança nos sistemas de direção.
- **Mapa oficial**: primeira versão do terreno de 8.000 × 8.000 m (64 km²), construído a partir do desenho de zoneamento e do relevo do idealizador. Oceano, canal, ilha, praia, costa rochosa e encostas; seis locais de inspeção (orla, centro, oeste, norte, nordeste e ilha). As ruas, pontes, prédios e equipamentos urbanos ainda não foram implantados neste mapa. A ilha é acessada pelo seletor de exploração por enquanto.

O mapa oficial preserva as proporções do desenho retangular dentro do mundo quadrado, com margens externas; utiliza uma grade de controle 257 × 257 (31,25 m entre amostras), interpolada continuamente nos vértices de 1 m dos chunks de 32 m. Altitudes iniciais aproximadas de -18 a 225 m; são parâmetros provisórios, não alturas aprovadas. A água é uma única malha no nível 0 e chunks totalmente submersos não geram malha. Não é necessário manter 62.500 chunks em memória. Há bloqueio da água, do limite de mapa e da área montanhosa externa. A física e as preferências são compartilhadas; a seleção de mapa/locais é feita via URL e recarrega a cena, evitando misturar objetos dos dois cenários.

A documentação do desenho original está em [MAPA_OFICIAL.md](MAPA_OFICIAL.md). O script offline `scripts/generate-official-terrain.py` recebe as imagens originais de zoneamento e relevo (Pillow, NumPy e SciPy apenas para geração dos dados). O jogo usa os dados numéricos pré-gerados em `src/official-terrain-data.js`, sem Python ou dependências adicionais no navegador. A malha atual é uma primeira aproximação do território, sujeita a ajuste visual e de altitude.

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

A distância de renderização é o raio da janela quadrada de chunks em torno do chunk atual. De 2 a 8 chunks (64 a 256 metros de raio nominal), padrão 5 (160 m). A neblina é adaptada à distância e à abertura da câmera para ocultar a borda da área carregada. Apenas os chunks dentro dessa janela ficam na cena; ao cruzar uma fronteira, o sistema reaproveita os chunks compartilhados e carrega apenas os novos. A preferência é salva localmente.

Validação com `npm run verify`. Ao atualizar a versão em package.json, execute `npm run version-assets` para que os módulos locais e a folha de estilo sejam carregados com a mesma versão, sem reutilizar o cache da publicação anterior.

## Pista de teste

Siga reto por aproximadamente 29 m desde o spawn para o cruzamento na ladeira. Vire à direita para acessar a diagonal ascendente; cerca de 40 m depois está a bifurcação em Y. O braço superior continua subindo até a lateral leste do circuito; o inferior desce até outro encontro em T.

Próxima etapa: validar a geografia do mapa oficial no PC/celular e, em seguida, implantar as avenidas da planta, com larguras variáveis, pontes e ruas por chunks. Reaproveitar os sistemas de junções, calçadas, faixas e semáforos desta zona de teste. As vias deste protótipo são finitas e agrupadas em cinco malhas estáticas; não devem ser copiadas como malhas globais para toda a cidade.

## Modelos da cidade

Seleção dos pacotes City Kit Suburban 2.0, Commercial 2.1 e Industrial 2.0 de [Kenney](https://www.kenney.nl), CC0. Os arquivos GLB, paletas PNG e licenças correspondentes estão em `assets/kenney/`. O Car Kit 3.1 (CC0) contém 25 veículos completos jogáveis; peças e acessórios avulsos não entram no catálogo. O sedã é padrão e o menu Garagem permite trocar sem recarregar. Cada veículo é carregado somente ao escolhê-lo; a prévia utiliza um único atlas WebP. Medidas, rodas, entre-eixos, colisão e enquadramento são individuais; a velocidade máxima, aceleração e frenagem também são individuais e aparecem no catálogo. Os valores são fictícios, não especificações automotivas reais. O mapa e a conversão entre velocidade indicada e deslocamento físico continuam iguais. O cenário atual mantém as ruas de teste; a cidade poderá crescer com novos setores e quarteirões. As calçadas têm 2 m de largura e acompanham a altura do terreno; ainda não têm meio-fio elevado.
