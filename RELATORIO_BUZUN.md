# Buzun Simulator — relatório técnico e de continuidade

**Versão de referência:** 0.0.19  
**Data do levantamento:** 18/12/2026  
**Repositório:** [DevSouza208/buzun-simulator](https://github.com/DevSouza208/buzun-simulator)  
**Jogar:** [Buzun Simulator](https://devsouza208.github.io/buzun-simulator/)  
**Base auditada:** `f785d5709a1ac6298b7f2c7553d86500875bc5c0` (main)  
**Estado:** protótipo jogável de direção e primeira cidade fictícia.  
**Validação local:** `npm run verify` — 91 testes aprovados, 0 falhas.

Este documento é o ponto de retomada do projeto. Complementa o README com as decisões de design, funcionamento das mecânicas, parâmetros, limitações reais e próximos passos. O relatório descreve a versão 0.0.19, não uma promessa de sistemas que ainda serão desenvolvidos.

## 1. Visão do jogo e decisões consolidadas

Buzun é um simulador urbano de direção e transporte com apresentação 3D low-poly, jogável em navegador de PC e celular. O objetivo final é circular por uma cidade, trabalhar com veículos e transporte de passageiros, cumprir rotas e evoluir economicamente. A primeira etapa é construir uma base sólida para dirigir; a segunda é construir uma cidade utilizável; depois vêm trajetos, ônibus e sistemas de progressão.

O projeto anterior, baseado em ruas de mapa real que apresentavam problemas principalmente nas junções, está preservado na branch `legacy`. A `main` foi reiniciada com um carro e terreno simples. Não se deve mesclar a geometria antiga indiscriminadamente de volta na nova base.

Decisões tomadas com o idealizador:
- Criar uma cidade fictícia antes de importar mapas reais.
- Usar arquitetura híbrida: terreno em grade métrica, ruas vetoriais contínuas e modelos 3D reutilizáveis para veículos e construções.
- Preparar a cidade para regiões residenciais, comerciais e industriais, com diferentes densidades e características.
- Dar prioridade à dirigibilidade, inclusive curvas fechadas, inércia e controles configuráveis.
- Empregar uma calibração arcade para sensação de velocidade, sem sacrificar a escala do mapa ou transformar a direção em simulação mecânica excessivamente complexa.
- Manter a experiência leve, especialmente no celular; ampliar por chunks, não desenhar milhares de objetos individuais.
- **Decisão mais recente:** congelar temporariamente a física de aclive/declive e as características dos veículos. A gravidade já tem efeito na velocidade; não é necessário adicionar uma nova simulação de torque, massa ou limite de subida agora.
- **Próxima prioridade: aumentar o tamanho da cidade**, organizando a expansão para que não volte a produzir defeitos em cruzamentos ou queda de desempenho.

## 2. Inventário da versão 0.0.19

| Sistema | Situação |
|---|---|
| Cena 3D, iluminação, sombras, neblina e terreno | Implementados |
| Grade métrica e streaming de terreno | Implementados |
| Circuito, curvas, ladeiras, X, Y e T | Protótipo implementado |
| Calçadas, faixas, retenções e semáforos | Implementados nas quatro junções do mapa |
| Cidade, setores, construções e fundações | 75 construções: 37 residenciais, 32 comerciais, 6 industriais |
| Entradas e acessos | 140 patamares/rampas/caminhos, incluindo portas traseiras identificadas |
| Colisão veículo × edifício | Cinemática, sem danos |
| Veículos jogáveis | 25 modelos, mais veículo original de contingência |
| Garagem, filtros e miniaturas | Implementados |
| Perfis individuais de desempenho | Implementados |
| Direção, aceleração, frenagem, inércia e inclinação | Implementadas em modelo arcade |
| Marchas D/N/R/P | Implementadas; não há marchas numeradas de transmissão |
| Teclado/mouse, toque, controle e ajustes | Implementados; preferências locais |
| Câmeras, velocímetro, odômetro, FPS | Implementados |
| Navegação por grafo, GPS e rotas | Ainda não implementados |
| IA de trânsito e pedestres | Ainda não implementada |
| Ônibus, pontos, embarque e desembarque | Ainda não implementados |
| Lombadas, meio-fio elevado e sinalização adicional | Ainda não implementados |
| Economia, faturamento, pagamento, garagem econômica e upgrades | Ainda não implementados |
| Editor de mapa, mapas reais, salvamento de mundo e multiplayer | Ainda não implementados |

Não há porcentagem confiável de conclusão do jogo inteiro, pois o escopo futuro ainda pode mudar.

## 3. Arquitetura técnica, execução e publicação

Aplicação estática, sem servidor de jogo, banco de dados, cadastro ou dependências npm de execução. HTML/CSS/JavaScript em módulos ES; renderização Three.js 0.180.0 e GLTFLoader da mesma versão, resolvidos por importmap/CDN. Os assets GLB e texturas são hospedados junto do jogo, na pasta `assets/kenney/`; os pacotes possuem suas licenças CC0. O jogo requer navegador com WebGL 2 e acesso à biblioteca Three.js. Se a inicialização falhar, a interface mostra um aviso em vez de continuar com uma cena vazia.

Comandos de manutenção, a partir da raiz:

```sh
npm start                    # servidor estático Python na porta 5173
npm test                     # testes Node
npm run check                # validação de sintaxe JS
npm run version-assets        # atualiza referências locais ?v=...
npm run verify               # sintaxe, coerência de versão/cache e testes
```

- Abrir localmente `http://localhost:5173`, não diretamente como arquivo.
- A publicação principal usa GitHub Pages; há configuração compatível com Vercel.
- Alterações funcionais devem atualizar `package.json` e o título/indicador de versão no `index.html`, e executar `npm run version-assets` para sincronizar referências dos módulos e CSS. Rodar `npm run verify` antes de publicar.
- Preservar `assets/kenney/`, seus binários e licenças. Ao editar via API Git, criar a árvore a partir da árvore atual; não recriar apenas os arquivos de texto.
- A pasta temporária `dist/`, quando presente no ambiente de trabalho, não é uma segunda fonte oficial do jogo.
- Relatórios isolados como este não exigem aumento da versão jogável.

## 4. Terreno, escala e chunks

### 4.1 Sistema espacial híbrido

O mundo usa **1 unidade = 1 metro**. X/Z definem posição horizontal, Y representa altura. O cabeçalho 0 aponta para -Z; +π/2 aponta para +X. O terreno é uma grade de células de **1 × 1 m**, mas nem cada célula é um cubo separado, nem o mapa é um voxel volumétrico. É um campo de alturas, excelente para ruas e ladeiras suaves; a grade organiza posição, geometria e consultas físicas. Não há escavação, cavernas nem pontes em diferentes níveis na mesma coordenada.

Cada chunk reúne 32 × 32 m (1.024 células). Chunks planos usam dois triângulos; os que têm relevo usam 33 × 33 vértices, com a mesma amostragem de altura e normais do mundo nos limites. A altitude interpolada segue a diagonal de cada célula, exatamente como a malha visual. Assim a superfície consultada pelas rodas não é uma aproximação diferente da superfície visível.

O relevo atual é uma colina de 0 a 6 m, com subida suave do sul ao norte, platô e retorno ao plano nas bordas; a altura depende de coordenadas globais, não da posição relativa dentro de cada chunk. O terreno pode ser explorado para além das ruas existentes; a cidade e as ruas, porém, são finitas.

### 4.2 Streaming, escala gráfica e desempenho

A distância configurável em Ajustes → Vídeo representa o raio, em chunks, de uma janela quadrada centrada no chunk do jogador. A janela é atualizada quando o veículo cruza limites; os chunks que permanecem na área são reaproveitados.

| Raio | Distância nominal | Total da janela |
|---:|---:|---:|
| 2 | 64 m | 25 chunks |
| 3 | 96 m | 49 chunks |
| 4 | 128 m | 81 chunks |
| 5 (padrão) | 160 m | 121 chunks |
| 6 | 192 m | 169 chunks |
| 7 | 224 m | 225 chunks |
| 8 | 256 m | 289 chunks |

A neblina e o plano distante da câmera se ajustam ao enquadramento para esconder a borda do mundo renderizado. A resolução interna pode diminuir quando o FPS cai e voltar a subir quando há folga; isso não altera a simulação de deslocamento. Limites de pixel ratio e sombras menores em aparelho touch (mapa de sombra 512 em vez de 1024); sombras dos edifícios desativadas no touch; modelos e materiais reaproveitados.

**Limitação para expansão:** o terreno e os edifícios já utilizam chunks, mas o asfalto, pinturas e semáforos do mapa pequeno são malhas globais. Construções/índices da cidade são preparados antecipadamente. A geometria viária e o índice devem ser particionados antes de expandir para muitos bairros; reduzir distância de renderização hoje não remove toda a geometria viária global.

## 5. Rede viária e junções

### 5.1 Mapa atual

O circuito fechado `test-square` tem dimensão de 96 × 96 m entre eixos, quatro retas e quatro curvas de raio 12 m. Todas as vias de teste têm 7,2 m de largura. Seu eixo é contínuo, com arcos realmente curvos em vez de blocos com cantos de 90°. Três vias adicionais formam uma diagonal e dois braços curvos da bifurcação.

| Junção | Tipo | X; Z (m) | Vias conectadas |
|---|---|---|---|
| hill-crossing | X | -48; 0 | circuito, diagonal |
| hill-fork | Y | -12; -18 | diagonal, braço superior e inferior |
| north-merge | T | 48; -32 | circuito, braço superior |
| south-merge | T | 48; 16 | circuito, braço inferior |

A diagonal começa em (-92; 22), atravessa o oeste do circuito e termina no Y. Os braços desse Y chegam ao lado leste do circuito. As curvas novas usam Bézier cúbica, amostrada por distância aproximada; retas e arcos têm cálculo analítico. A origem do veículo é (-46,2; 29), voltado para -Z, na faixa direita. Seguir cerca de 29 m leva ao cruzamento em ladeira; virar à direita conduz ao Y.

### 5.2 Como a superfície é construída

A definição da via é vetorial: seus segmentos guardam posições, comprimentos, largura e tangentes. O gerador amostra o eixo a cada 0,5 m, cria fitas de largura definida, adiciona área pavimentada nos nós para fechar cunhas entre vias e recorta/une as superfícies por célula e triângulo do terreno. Isso evita superfícies duplicadas, cintilação por sobreposição e buracos de encontro. A triangulação e o índice espacial são compartilhados com a altura consultada pelo carro. O asfalto fica 0,055 m acima do terreno.

As calçadas de 2 m acompanham o relevo, sem degrau de meio-fio. As pinturas consistem em linhas brancas laterais, faixas amarelas centrais tracejadas e faixas de travessia/linhas de retenção brancas; são recortadas nos encontros para não pintar o interior indevidamente. O cenário tem cinco malhas estáticas de rua, uma por grupo de material/sinalização, e não calcula toda a geometria a cada quadro.

A rua ainda não é um grafo navegável: as junções declaram as vias conectadas, mas não estão modeladas todas as arestas entre nós, sentidos, faixas, permissões de conversão e custos de rota. Não há piloto automático, navegação ou regras de mão aplicadas à condução livre. Passar sobre a grama é permitido.

### 5.3 Faixas de pedestre e semáforos

Quatro interseções, 13 acessos: X com 4, Y com 3 e dois T com 3 cada. Cada acesso possui travessia fora do miolo da junção, linha de retenção na aproximação e sinal veicular orientado para a via de entrada.

O ciclo agrupa as aproximações por via: 15 s de verde, 3 s de amarelo, 1 s de vermelho geral antes de liberar a próxima fase. As junções têm defasagem de 6 s. A representação usa três malhas instanciadas — postes, caixas e lentes — e muda cores conforme a fase. O tempo avança com o jogo e pausa com os menus.

Os semáforos já sinalizam; não há pedestres atravessando, IA obedecendo, multas, sensores, prioridade ou fases exclusivas de conversão. Em um mesmo grupo de via, sentidos opostos podem receber verde simultâneo; o controlador ainda não resolve conflitos de giro. Isso deve ser desenvolvido antes de IA de trânsito avançada.

## 6. Cidade, imóveis, portas e colisões

### 6.1 Setores e densidade

O layout atual gera lotes ao longo das vias existentes, com 75 imóveis:

| Distrito | Edifícios | Características |
|---|---:|---|
| Residencial | 37 | Casas e construções de bairro, predominantemente ao sul |
| Comercial | 32 | Lojas, edifícios e prédios mais altos, ao norte/leste |
| Industrial | 6 | Galpões e modelos industriais no oeste |

A função `districtAt` prioriza industrial onde X < -65 ou X < -57 e Z < 10; depois comercial onde Z < -23 ou X > 25; o restante é residencial. São regras provisórias para este mapa, não distritos persistentes com polígonos desenhados à mão.

O algoritmo tenta encaixar lotes dos dois lados de cada via, em candidatos separados por 5,5 m ao longo do eixo. A tangente determina a orientação da fachada; a largura da rua, calçada, profundidade do modelo e recuo separam o prédio do asfalto. Tenta recuos adicionais de 0–8 m. A caixa de ocupação recebe margem de 0,9 m nas dimensões. Lotes que invadem a rua, calçada, outros lotes ou não se acomodam ao relevo são descartados. A fundação fica nivelada, amostrando o terreno sob a construção (diferença de altura limitada a 2,4 m). Isso evita enterrar ou inclinar o prédio inteiro acompanhando a ladeira.

### 6.2 Fachadas e entradas

Alguns modelos têm portas em mais de uma face. As fachadas e âncoras das entradas foram medidas nos GLBs, não simplesmente inferidas pelo centro do prédio. O catálogo de modelos define a rotação para que a entrada principal fique voltada à rua. O gerador cria patamares e caminhos/rampas conectando a calçada a portas, garagens e acessos principais. Quando identificada, a porta traseira se conecta ao quintal em vez de exigir uma rampa atravessando o edifício. São 140 acessos, não 140 edifícios. Portas laterais não mapeadas ainda não têm conexão automática.

A inclinação longitudinal máxima de 35% é um limite geométrico do protótipo, não um padrão de acessibilidade real. O gerador testa recuos e descarta lotes cujas rampas não cabem. A malha e a consulta física dos acessos usam os mesmos triângulos. Não há navegação de pedestres por essas rampas ainda.

### 6.3 Modelos, carregamento e colisão

Os modelos city kit de Kenney (Suburban 2.0, Commercial 2.1, Industrial 2.0) usam GLB e paletas PNG sob CC0. O sistema carrega modelos de forma assíncrona, mantém placeholders simples até obter sucesso e reutiliza geometrias e materiais por tipo em instâncias agrupadas por chunk. Assim várias casas iguais não implicam várias cópias da malha original ou vários carregamentos independentes.

O índice espacial registra lotes, acessos e caixas de colisão nos chunks que abrangem. O veículo tem caixa orientada conforme seu tamanho e cabeçalho. Uma sobreposição com prédio cancela aquele passo de movimento, repõe posição/orientação e odômetro anteriores e zera velocidade. Ainda não há colisão dinâmica, deformação/dano, interior acessível de edifícios, bloqueio físico de todos os postes/props ou física detalhada das paredes das rampas. A fundação e acessos são soluções de cenário, não um sistema rígido de engenharia civil.

## 7. Direção e física do veículo

### 7.1 Relógio, aceleração e inércia

A física é JavaScript independente de Three.js, usa passo fixo de 1/120 segundo. O relógio acumula tempo real e executa quantos passos forem necessários, até 1 segundo de atraso ativo. A renderização pode operar em FPS diferente; por exemplo, a 30 FPS são aproximadamente 4 passos físicos por quadro; a 5 FPS, 24 passos. A antiga limitação de 0,1 s por quadro descartava tempo em FPS muito baixo e prejudicava o movimento. Ao pausar/ocultar a aba, o relógio recomeça sem salto de simulação. Atrasos superiores a 1s ainda são limitados intencionalmente.

A entrada do pedal varia de 0 a 1. O motor tem resposta progressiva (constante de tempo aproximada 0,15 s), e o freio que se opõe ao movimento responde mais rapidamente (0,09 s). Soltar o acelerador não zera a velocidade: a resistência de rolamento e o arrasto desaceleram naturalmente, com coeficiente arcade de `0.55 + 0.0035 × velocidade²` por segundo em rodagem livre. Cada veículo define aceleração, frenagem e limites próprios; não existem torque/RPM, consumo, multiplicação de força por transmissão, peso de carga ou simulação separada de pneus.

O pedal de freio tem prioridade sobre o acelerador, resiste ao movimento, para o carro e nunca engata a ré automaticamente. Ao frear parado, segura o veículo. A velocidade é limitada para avanço e ré segundo o perfil selecionado.

### 7.2 Câmbio seletor D/N/R/P

| Posição | Efeito |
|---|---|
| D | Motor em avanço; é a posição inicial |
| N | Motor desacoplado; a inércia e a gravidade podem mover o veículo |
| R | Motor em ré; o pedal de acelerar move no sentido contrário |
| P | Estacionamento: trava o deslocamento, inclusive na ladeira; direção ainda pode esterçar |

A seleção de direção oposta ao movimento ou P exige velocidade interna de até 0,15 m/s (aproximadamente 0,54 km/h indicados). N pode ser selecionado em movimento. Há botões no HUD no desktop e celular, atalhos e comandos configuráveis para marcha anterior/próxima. P desempenha a função de imobilização da versão atual; não há freio de mão independente nem caixa de marchas manual numerada. O freio de estacionamento separado poderá ser discutido mais tarde, conforme decisão do usuário.

### 7.3 Calibração de sensação de velocidade

A escala física do cenário não mudou. Foi resolvido um problema de percepção de movimento em baixa velocidade: os metros percorridos por segundo são maiores que a conversão direta do velocímetro abaixo de 40 km/h. A função monotônica evita salto na mudança de escala.

| Velocímetro indicado (km/h) | Deslocamento equivalente (km/h no mundo) | Metros/s no mundo |
|---:|---:|---:|
| 10 | 15 | 4,17 |
| 20 | 30 | 8,33 |
| 25 | 32,5 | 9,03 |
| 30 | 35 | 9,72 |
| 40 | 40 | 11,11 |
| 50 | 50 | 13,89 |
| 80 | 80 | 22,22 |

Até 20 indicados, o deslocamento é 1,5×; entre 20 e 40, a reta de transição vai de 30 a 40 físicos; a partir de 40, vale 1:1. A mesma curva é aplicada com sinal na ré. O velocímetro não é apenas a variável interna do motor: mede os metros realmente percorridos por tempo real em uma janela de cerca de 0,15 s e aplica a conversão inversa. O odômetro registra os metros do mundo, corrigindo a componente vertical do aclive/declive. A escala arcade é intencional; não deve ser confundida com velocidade veicular literal abaixo de 40.

### 7.4 Esterçamento e chassis

O comando alvo possui resposta progressiva. O ângulo da roda dianteira aumenta ao segurar a direção e volta ao centro ao soltar. O limite de ângulo é dependente da velocidade interna (interpolação da curva em `driving.js`): 33° parado, 31° a 4 m/s, 24° a 8, 17° a 14, 13° a 20, 11° a 26, 8° a 36, 6° a 46 e 5° a 56 m/s. Não se aplica rotação arbitrária ao carro a cada tecla, para evitar a impressão anterior de bicicleta ou de não conseguir completar curvas.

O modelo cinemático de dois eixos usa entre-eixos por veículo e calcula o ângulo de deriva geométrico `beta = atan(tan(esterçamento)/2)`, integrando posição e cabeçalho pelo arco. O mesmo deslocamento calibrado alimenta o avanço e a velocidade angular, preservando coerência do raio de curva. As rodas visuais giram e rolam, a dianteira esterça, e o carro inclina com a aceleração/ladeira. A física não simula derrapagem, suspensão independente, capotamento ou perda de aderência.

Quatro pontos na posição das rodas consultam a altura de asfalto, terreno e acessos. A distância entre eixos e bitola são próprias do modelo, e a diferença de altura entre eixos/lados produz inclinação longitudinal e lateral; o veículo inteiro segue esse plano. Não há quatro rigid bodies independentes.

### 7.5 Aclive e declive — congelado para a próxima etapa

O componente da gravidade longitudinal já é calculado a partir da inclinação `grade`: `-9.81 × grade / hypot(1, grade)`. Ele se soma à aceleração interna do veículo. Subindo, a gravidade se opõe ao avanço; descendo, favorece o avanço. Isso significa que, dependendo dos pedais, inclinação e força configurada do veículo, ele pode ganhar velocidade mais lentamente, desacelerar ou perder a capacidade de avançar. Os limites de velocidade continuam ativos na descida. A diferença de aceleração dos veículos já faz com que reajam de forma diferente a uma ladeira.

**Nuance importante:** o comportamento atual não é que todo carro em D/R parado necessariamente volte para trás. Em D/R existe retenção simplificada perto de zero se nenhum pedal estiver pressionado (o termo da gravidade é aplicado em movimento acima de 0,45 m/s, com pedal ativo ou sempre em N). Em N a gravidade pode fazê-lo voltar/rolar; com acelerador insuficiente em subida, pode parar ou mover no sentido oposto. Em P e com freio mantendo o carro parado, não rola. Em rodagem livre a troca espontânea de sinal é zerada no passo em que cruza zero. O arrasto também pode impedir movimento em inclinações suaves.

Não há curva de potência dependente da velocidade sob aceleração, massa ou capacidade de carga específica, marcha reduzida, aquecimento ou limite de rampa explícito. Não garantimos que uma determinada ladeira será intransponível para um caminhão, nem que um veículo encontre sempre uma velocidade de equilíbrio realista em aclive. Essa sofisticação fica para depois: a prioridade agora é a cidade, com a jogabilidade atual preservada.

## 8. Catálogo e desempenho de cada veículo

O sedã é o veículo padrão. A Garagem apresenta os 25 veículos completos Kenney Car Kit 3.1, divididos por categoria; não inclui acessórios soltos como veículos. Cada card tem miniatura (atlas WebP compartilhado) e estatísticas. A garagem pausa a direção. O GLB completo é carregado quando escolhido, não todos os 25 ao entrar no jogo. O modelo anterior é liberado, evitando acumular geometria/texturas. Se o sedã não carregar no início, entra o Buzun original de contingência.

A troca para o veículo selecionado mantém posição e distância acumulada quando há espaço, para o veículo e engata D; se a nova caixa colidir com imóvel, reposiciona no spawn. A seleção não é persistida entre recarregamentos. Os GLBs têm orientação corrigida, origem alinhada ao ponto médio dos eixos e altura ajustada ao chão, dimensões próprias, bitola, entre-eixos, deslocamento da caixa em relação ao eixo, animação de rodas e enquadramento adequado ao tamanho.

Os parâmetros abaixo são valores fictícios, de balanceamento; aceleração e frenagem são em m/s² da escala interna indicada, não medições de carros reais.

| Veículo | Categoria | Máx. D (km/h) | Acel. D | Freio | Máx. R (km/h) | Acel. R |
|---|---|---:|---:|---:|---:|---:|
| Sedã | Carros | 94 | 2,8 | 12 | 36 | 2,2 |
| Sedã esportivo | Carros | 145 | 4,4 | 13,2 | 32 | 2,5 |
| Hatch esportivo | Carros | 135 | 4 | 12,8 | 30 | 2,4 |
| SUV | Carros | 100 | 2,45 | 10,2 | 25 | 1,9 |
| SUV de luxo | Carros | 125 | 3,25 | 11,3 | 28 | 2,15 |
| Táxi | Carros | 105 | 2,65 | 11,8 | 28 | 2 |
| Picape | Carros | 100 | 2,35 | 9,8 | 25 | 1,85 |
| Picape plataforma | Carros | 90 | 2,05 | 9 | 22 | 1,75 |
| Van | Utilitários | 90 | 2,1 | 9,3 | 22 | 1,8 |
| Caminhão de entregas | Utilitários | 75 | 1,9 | 7,4 | 17 | 1,65 |
| Caminhão plataforma | Utilitários | 82 | 2 | 7,9 | 19 | 1,75 |
| Caminhão de lixo | Utilitários | 65 | 1,7 | 6,5 | 14 | 1,55 |
| Ambulância | Serviço | 115 | 3,05 | 10,8 | 25 | 2,1 |
| Viatura policial | Serviço | 150 | 4,6 | 13 | 30 | 2,6 |
| Caminhão de bombeiros | Serviço | 80 | 1,85 | 7,6 | 16 | 1,6 |
| Trator | Especiais | 35 | 1,85 | 6 | 12 | 1,7 |
| Trator com pá | Especiais | 28 | 1,65 | 5,5 | 10 | 1,5 |
| Trator policial | Especiais | 45 | 2,15 | 6,7 | 14 | 1,8 |
| Fórmula | Esportivos | 175 | 5,8 | 14,2 | 28 | 2,8 |
| Fórmula futurista | Esportivos | 185 | 6,1 | 14,5 | 30 | 3 |
| Kart Oobi | Karts | 48 | 3 | 9 | 12 | 1,75 |
| Kart Oodi | Karts | 52 | 3,25 | 9,4 | 13 | 1,85 |
| Kart Ooli | Karts | 55 | 3,5 | 9,7 | 14 | 2 |
| Kart Oopi | Karts | 50 | 3,15 | 9,2 | 12 | 1,8 |
| Kart Oozi | Karts | 58 | 3,75 | 10 | 15 | 2,1 |

O fallback Buzun original usa 26 m/s em D (93,6 km/h), 10 m/s em R (36 km/h), aceleração 2,8/2,2 m/s² e frenagem 12 m/s². Não se trata de um 26º item comprável; é contingência de carregamento.

Para ajustes futuros, editar o objeto `performance` no catálogo, mantendo dimensões e medidas do modelo. A física lê o perfil ativo a cada passo; não é necessário duplicar um controlador para cada veículo. Não alterar estes perfis nesta etapa de documentação.

## 9. Interface, entradas, controles e câmera

### 9.1 HUD e controles

A identidade do Buzun é low-poly, com painéis escuros e destaque verde-claro. HUD contém versão, velocidade numérica, unidade km/h, modo D/N/R/P, barra de velocidade, distância e contador de FPS. A interface tem botões de Câmera, Reiniciar, Garagem e Ajustes. O painel touch disponibiliza pedal de aceleração, freio, direção e botões do seletor. O estilo e eventos impedem seleção acidental de texto, menu de toque prolongado nos controles e captura incorreta de gestos durante a direção.

| Ação | Teclado/mouse padrão | Controle padrão |
|---|---|---|
| Acelerar | W / ↑ | RT/R2 ou A/× |
| Frear | S / ↓ | LT/L2 |
| Direção | A/D ou ←/→ | Analógico esquerdo horizontal |
| D/N/R | 1/2/3 (ou numérico) | LB/RB para percorrer o seletor |
| P | P ou 4 | LB/RB para percorrer o seletor |
| Girar câmera | Arrastar com botão esquerdo | Analógico direito horizontal |
| Alternar câmera | C | Y/triângulo |
| Reiniciar posição | R | X/quadrado |
| Ajustes/pausa | Esc | Start |

No celular, o volante é o padrão (ou setas, configurável). O volante aceita rotação total de 270°, 540° ou 900°, de batente a batente; a metade do valor é o máximo de cada lado. A amplitude normalizada controla o esterçamento físico, não gira a roda a 900°. A rotação acumula o movimento circular do dedo, captura o ponteiro independentemente dos pedais e retorna suavemente ao centro ao soltar. Pedais e direção podem ser usados ao mesmo tempo.

Ajustes → Controles possui as categorias Touch, Teclado e mouse e Controle. As duas últimas permitem cadastrar até dois comandos por ação e dispositivo, remover entradas e restaurar padrões da categoria. Conflitos são tratados para evitar que uma mesma entrada dispare duas ações. Esc cancela a captura e permanece disponível para o menu. Analógicos e gatilhos fornecem intensidade; zona morta padrão do eixo 0,15. O Gamepad API depende do navegador e reconhecimento do aparelho; não é suporte garantido a todos volantes físicos de mercado. Teclado, toque e gamepad podem coexistir. Preferências são guardadas no localStorage; não há conta ou sincronização online.

### 9.2 Câmera

Duas visões: externa de perseguição e próxima. Arrastar permite orbitar o veículo; a altura respeita o terreno. A externa começa perto, em distância base de 5,5 m no desktop e 8,3 m no retrato máximo. Conforme a velocidade cresce, suaviza o afastamento e aumenta o campo de visão, sem alterar a geometria/escala física. A abertura base é 60° no desktop; adapta-se ao retrato e ganha até 4° adicionais com velocidade. A distância, altura e ponto de olhar também recebem ajuste para dimensões do veículo. Não há cockpit completo nem câmera projetada para colisão com paredes em todos os ângulos.

O menu de ajustes e a garagem pausam a simulação; o HUD e a cena permanecem disponíveis no fundo. Reiniciar reposiciona o carro no ponto inicial. As preferências de renderização e controles persistem; não há progresso de carreira salvo.

## 10. Mapa do código-fonte

| Arquivo | Responsabilidade |
|---|---|
| `index.html`, `src/styles.css` | Estrutura de HUD, menus, catálogo e responsividade |
| `src/main.js` | Inicialização, cena, relógio, entradas, física, atualização visual, câmera, HUD e coordenação de troca de veículo |
| `src/frame-timing.js` | Acumulação de passo fixo, FPS, medidor de percurso, enquadramento responsivo |
| `src/driving.js` | Estado do carro, D/N/R/P, perfis, escala de velocidade, aceleração/frenagem, esterçamento e integração |
| `src/vehicle-ground.js` | Alturas das quatro rodas, inclinação longitudinal/lateral |
| `src/car.js` | Modelo original de contingência |
| `src/vehicle-catalog.js` | Perfis de todos os veículos, escala, dimensões, eixos e desempenho |
| `src/kit-car.js` | Carregamento GLB, alinhamento dos modelos e animação de rodas |
| `src/garage.js` | Catálogo, filtros, estatísticas, prévias e seleção |
| `src/input.js` | Entradas contínuas/ações e integração dos dispositivos |
| `src/bindings.js` | Definição de ações, atribuições, validação, persistência e intensidade de controle |
| `src/binding-settings.js` | Interface de captura e configuração de comandos |
| `src/wheel.js` | Volante, ângulos, giro acumulado, batentes e retorno |
| `src/gear-controls.js` | Botões do seletor de marchas |
| `src/settings.js` | Preferências de vídeo e controles |
| `src/chunks.js` | Coordenadas, área ativa, altura e streaming |
| `src/terrain.js` | Construção e renderização das malhas de terreno |
| `src/world.js` | Elevação, spawn, retas/arcos/cúbicas, vias e junções |
| `src/road-surface.js` | Fitas, polígonos, união e recorte, índice espacial |
| `src/roads.js` | Asfalto, calçadas, linhas e travessias |
| `src/traffic.js` | Layout de aproximações e estado de fases |
| `src/traffic-signals.js` | Instâncias dos semáforos e cores |
| `src/city-models.js` | Tipos de construções, orientação da fachada e portas |
| `src/city-layout.js` | Setores, encaixe de lotes, fundações, colisões e índice |
| `src/city-access.js` | Patamares, rampas, acessos e altura física |
| `src/city.js` | Carregamento, instâncias e agrupamento de imóveis/acessos por chunk |
| `scripts/version-assets.js` | Versionamento de referências locais |
| `tests/*.test.js` | Regressões automatizadas da lógica independente do navegador |

Fluxo de um quadro ativo: ler entradas → avançar física em passos fixos (amostrar piso → integrar → verificar colisões) → aferir distância/velocidade → atualizar sinais/ajuste de resolução → atualizar representação do veículo e chunks → câmera → HUD → renderizar. A geometria de ruas e lotes não é recalculada nesse ciclo.

## 11. Validação já existente e limitações da auditoria

Em 18/12/2026, a cópia de código correspondente à versão 0.0.19 passou em `npm run verify`: 91 testes, nenhuma falha, incluindo a verificação de sintaxe e versões dos assets. A suíte abrange, entre outros:
- Continuidade de retas/arcos, posição/tangente, amostragem, largura, spawn e elevação.
- Interpolação de terreno, organização de chunks e consulta de piso nas quatro rodas.
- União de superfície, recorte de pinturas e geometria de X, Y e T.
- Posicionamento e fases da sinalização.
- Setorização, fundações, densidade, acessos, colisões e piso das rampas.
- Perfis individuais de veículos, marcha, inércia, esterçamento, aclive/declive e calibração velocidade/deslocamento.
- Relógio fixo, enquadramento, velocímetro, cadastro de comandos, seletor e volante.

Os testes verificam a lógica e arquivos; não substituem teste visual real de WebGL, de compatibilidade touch/Gamepad, carregamento pela CDN e de FPS em aparelhos diferentes. O usuário já experimentou versões anteriores no PC e celular, mas esta auditoria de documentação não é um novo teste visual da 0.0.19. Não existe promessa de 60 FPS em toda plataforma ou mapa futuro.

Roteiro manual recomendado para cada expansão:
1. Carregar jogo no PC e celular; confirmar versão, ausência de erros iniciais e carro padrão.
2. Fazer uma volta no circuito, visitar X, Y e os dois T; inspecionar buracos, sobreposição, inclinações, faixas e orientação de semáforos.
3. Subir e descer sem modificar física; verificar avanço, inércia, N, R, P e freio.
4. Dirigir lentamente junto de imóveis e rampas, testar colisão e entrada principal/traseira. Verificar que uma casa não invadiu a rua.
5. Trocar de sedã para kart, caminhão e fórmula; testar curvas, câmera, limites e colisões.
6. Testar toque simultâneo, os três giros de volante, setas, remapeamento, gamepad quando disponível.
7. Trocar distâncias de renderização; cruzar fronteiras de chunks, observar bordas, FPS e consistência do odômetro.
8. Pausar, ocultar a aba e retomar; validar que não houve teleporte ou avanço indevido.

## 12. Próxima etapa: expansão planejada da cidade

A proposta abaixo é uma ordem técnica recomendada, não uma alteração já aplicada nem um tamanho final de mapa aprovado. **A prioridade decidida pelo usuário é crescer a cidade; a física está congelada.**

### Etapa A — estrutura para escala

- Separar definição de mapa (dados) de geração de geometria. A partir de `world.js`, dar IDs estáveis a nós, vias, segmentos e junções; representar explicitamente as conexões.
- Criar divisão espacial da superfície viária, calçadas e pinturas por chunk, aproveitando o algoritmo de recorte existente. Unir a área de uma junção de modo determinístico e gerar só os triângulos que pertencem a cada chunk, sem duplicidade nas bordas.
- Manter altura derivada das mesmas coordenadas globais; não criar alturas ou curvas independentes por chunk. O índice físico precisa responder mesmo quando o trecho ainda não está visível.
- Organizar semáforos por chunk ou conjunto de proximidade, preservando fase global determinística ao descarregar/recarregar.
- Preparar setores como regiões definidas no mapa, em vez da regra fixa X/Z, e lotes com IDs estáveis. Garantir que um imóvel grande possa atravessar fronteira sem duplicação/desaparecimento prematuro.
- Avaliar custo de geração e memória, não só FPS. Se necessário, gerar por área sob demanda, com cache e limites; compartilhar GLBs/materiais e descartar recursos temporários.
- Preservar testes de interseção, navegação livre e colisão. Criar testes para borda de chunk, curva em ladeira atravessando chunks, junções com diferentes ângulos, mapa expandido e quantidade de elementos ativos.

### Etapa B — ampliar os bairros

- Manter o circuito existente como área conhecida para regressão ou integrá-lo ao novo tecido urbano sem perder os quatro tipos de encontro testados.
- Criar bairros ligados por avenidas, vias coletoras e ruas locais. Definir o mapa fictício com quarteirões reais em escala métrica, curvas com tangência, subida/descida e trajetos que façam sentido. Escolher extensão e densidade conjuntamente com o usuário antes de uma expansão definitiva.
- Dar identidade a cada distrito: centro comercial mais denso, bairros de casas, área industrial com terrenos maiores, e futuras áreas de transição/periferia. Não aumentar apenas número de prédios; ampliar a rede de ruas, conectividade e distância útil de condução.
- Reaproveitar catálogo e sistema de fachadas/portas/fundações. Expandir variedade conforme forem enviados novos modelos, e preservar corredores para calçadas e futuros pontos de ônibus.
- Criar locais de referência e conexões claras para futuros destinos. Verificar todos os cruzamentos antes de adicionar novos conjuntos. Crescer por etapas e validar FPS e memória no PC e celular.
- Manter limite visível de chunks configurável; evitar carregar a cidade inteira no navegador. Não reintroduzir um objeto por célula.

**Critérios de aceite da próxima versão:** área viária maior e conectada; distritos distinguíveis; pelo menos todos os casos existentes de cruzamento preservados; novas junções sem buracos/cintilação/altura descontínua; acesso de imóveis correto; veículo não atravessa construções; distância de renderização ainda funciona; nenhuma regressão de direção, velocímetro, câmbio e catálogo; `npm run verify` passa e teste visual em dispositivos do usuário. O número de quilômetros ou bairros será definido conforme a expansão, não inventado neste relatório.

## 13. Roadmap após a expansão

Ordem recomendada, mantendo o plano original:

1. **Grafo viário funcional:** nós, arestas, distância, sentido, faixa, travessia, regras de conversão e acesso. Conectar a geometria renderizada à topologia, sem depender de proximidade visual para inferir rotas.
2. **Ponto A → B:** definir origem/destino, percurso pré-determinado e concluir a viagem quando chegar ao alvo.
3. **A → B → C → D...:** permitir posições ordenadas e caminhos pré-configurados. Base para itinerário de ônibus. Validar a continuidade dos segmentos.
4. **GPS para carros:** escolher caminho curto no grafo (Dijkstra ou A* como possibilidades); recalcular se desviar. Diferenciar a rota obrigatória de ônibus da navegação de carro. Futuramente considerar custo/tempo/sentidos.
5. **Infraestrutura urbana:** pontos de ônibus, lombadas e demais elementos. Lombadas precisam integrar a altura visual e a consulta das rodas; pontos devem guardar posição, lado da via e vínculo com itinerário.
6. **Ônibus jogáveis:** catálogo/plataforma de veículos adequados; dimensões, eixos, portas, parada no ponto e embarque/desembarque. Hoje ainda não existe um modelo de ônibus jogável no catálogo.
7. **Tráfego e pedestres:** agentes com percurso, regras de faixa/sinalização, conversões e travessias; simular somente área relevante, sem carregar todos os NPCs da cidade.
8. **Economia e progressão:** faturamento, pagamento/tarifas, viagens, custos, upgrades e aquisição de veículos; progressão local primeiro, regras e salvamento definidos depois. O catálogo atual não cobra nem desbloqueia veículos.
9. **Aprofundar física se desejado:** parâmetros de peso/carga/potência, perdas em subida e opções de assistência, frenagem de estacionamento separada. Decidir equilíbrio arcade/simulador após testes do mapa maior.
10. **Mapas reais:** somente quando a arquitetura de ruas, junções, terreno e navegação estiver validada no mapa fictício. Adaptar dados reais ao mesmo formato de grafo/segmentos/chunks; não substituir a base por um novo sistema desconectado.

Nenhuma etapa futura acima foi implementada por este relatório.

## 14. Checklist de retomada para outro chat ou desenvolvedor

- [ ] Abrir o repositório, ler este relatório e o README.
- [ ] Conferir HEAD da main e versão; não pressupor que 0.0.19 ainda é a última em uma futura sessão.
- [ ] Executar `npm run verify` antes das mudanças; preservar a baseline.
- [ ] Fazer somente a próxima tarefa aprovada: ampliar a cidade e preparar ruas por chunks.
- [ ] Não reescrever física, calibração de velocidade, D/N/R/P, controles ou modelos sem uma necessidade demonstrada e autorização.
- [ ] Manter a branch legacy intacta.
- [ ] Priorizar junções e terreno contínuo, escala métrica, fachadas e entradas corretas, desempenho.
- [ ] Criar testes de regressão específicos da expansão.
- [ ] Verificar no navegador, testar PC e celular quando possível e registrar limitações.
- [ ] Atualizar versão/cache para mudanças do jogo, manter README e este relatório vivos, preservar assets e publicar somente após validação.

**Resumo de continuidade:** Buzun já possui uma base de direção, terreno híbrido, ruas contínuas, cidade inicial com setores e modelos reutilizáveis, semáforos e catálogo de veículos diferenciados. A tarefa imediata é transformar esse pequeno laboratório urbano em uma cidade maior e escalável. A jogabilidade atual deve permanecer estável enquanto se constrói a fundação necessária para rotas, ônibus e economia.
