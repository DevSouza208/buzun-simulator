# Mapa oficial — especificação de referência

Descrição e legendas fornecidas pelo idealizador em 18/12/2026. A v0.0.20 implementou a geografia inicial; a v0.0.21 adiciona a **rede viária inicial**, com 265 trechos conectados, avenidas, ruas locais, calçadas, travessias, semáforos, postes e pontes provisórias. A v0.0.23 introduz a urbanização inicial orientada pelas ruas, com 12.077 lotes por zoneamento, terreno suavizado, rampas e 437 lombadas residenciais. A v0.0.24 adapta o mapa para 6 × 6 km, aproxima a água e a areia das vias e recalcula os lotes, lombadas e perfis. A v0.0.25 adensa as quadras urbanizáveis com 817 ligações de bairro conectadas nas duas extremidades, 106,1 km adicionais de ruas menores de 6 m com calçadas de 1,6 m e 15.577 imóveis; preserva os eixos e perfis viários originais, a costa e as áreas especiais. Túneis, equipamentos especiais e refinamentos manuais permanecem planejamento. A zona de teste da v0.0.19 permanece íntegra. As altitudes absolutas ainda serão ajustadas. As imagens de referência são os três arquivos WebP entregues pelo idealizador: zoneamento, plano e relevo. A zona de teste continua sendo a referência de escala e dos sistemas de ruas, semáforos, faixas, postes de semáforo e calçadas.

---

Agora sim, kkkkkkk. Temos três mapas complementares da mesma cidade, cada um responsável por representar uma informação diferente. O primeiro determina a ocupação do território, o segundo determina a geografia e as elevações, e o terceiro estabelece o desenho geral da cidade e de sua malha viária.

Os três deverão ser utilizados em conjunto durante a construção do novo mapa do Buzun Simulator, que terá 6 × 6 km, totalizando 36 km².

# **1. Mapa de zoneamento**

O mapa de zoneamento é a referência original do projeto. Ele determina a finalidade de cada região, a distribuição das construções, a localização dos pontos de interesse e a hierarquia das vias.

## **Legenda de cores**

Roxo

Avenidas principais e vias estruturais.

Vermelho

Ruas secundárias e locais.

Azul

Oceano e canal.

Branco

Áreas urbanizadas e quadras destinadas a construções.

Marrom-claro

Regiões residenciais.

Verde

Parques e regiões arborizadas.

Verde-limão

Campos e áreas de vegetação aberta.

Verde-claro

Parque do bairro com pista de skate.

Rosa

Parque de diversões.

Cinza-azulado

Cemitério.

Cinza-arroxeado

Área reservada para construções especiais.

Cinza-escuro

Zona industrial.

Amarelo

Faixa de areia da praia.

Preto

Início das montanhas e limites naturais.

Cinza

Território externo à área explorável.

## **Região central**

O centro da cidade é formado por duas grandes concentrações urbanas, separadas parcialmente por um parque central alongado e irregular, que se estende no sentido norte-sul.

Uma avenida principal acompanha parte desse parque, enquanto ruas transversais conectam os dois lados da região central.

Ao redor do parque deverá existir uma concentração comercial significativa. Conforme as construções se afastam desse núcleo, a ocupação passa gradualmente a ser mais residencial.

A parte centro-oeste possui uma malha viária mais fragmentada, com ruas diagonais, cruzamentos e quadras irregulares. A parte centro-leste possui uma organização mais arredondada, acompanhando o contorno das avenidas principais.

Essas duas regiões deverão apresentar alta densidade de construções.

## **Região norte**

A região norte é formada por uma grande extensão urbana, delimitada por uma avenida principal ao norte e outra ao sul.

Diferentemente do centro, suas ruas apresentam um traçado predominantemente horizontal, com diversas conexões diagonais e transversais.

Dentro dessa região encontra-se o parque com a pista de skate, representado pela pequena área verde-clara.

No extremo norte, entre a avenida e o início das montanhas, encontra-se a zona industrial. Ela deverá possuir uma identidade própria, com galpões, instalações industriais e vegetação separando parte dessa região dos bairros próximos.

## **Região nordeste**

O nordeste apresenta uma grande concentração de vegetação junto às montanhas.

Dentro dessa área existe uma pequena região residencial isolada, acessada por uma rua que atravessa a avenida principal e sobe em direção às encostas.

Essa rua possui ramificações e termina dentro da própria região, sem formar uma ligação completa com outros bairros.

A proposta é criar uma área residencial mais exclusiva, arborizada e tranquila, contrastando com a densidade do restante da cidade.

## **Região leste**

A região leste é delimitada pelas montanhas e pela avenida principal que contorna o núcleo urbano.

Entre essa avenida e os limites naturais existe uma área reservada para construções especiais, representada em cinza-arroxeado. Ela possui uma rua secundária própria, com um pequeno circuito interno.

Mais ao sul encontra-se o acesso leste da cidade, que atravessa o limite montanhoso e segue para fora da região explorável.

A localização definitiva da base espacial ainda deverá ser ajustada, considerando a intenção de posicioná-la mais ao norte, próxima às montanhas.

## **Região oeste**

O oeste possui uma configuração geográfica diferente do restante da cidade, principalmente pela presença do canal e do litoral rochoso.

O canal se estende aproximadamente no sentido norte-sul, separando uma faixa territorial costeira do núcleo urbano principal.

Nessa faixa costeira estão distribuídos o parque de diversões, campos, áreas de vegetação, pequenas regiões urbanizadas e o cemitério.

O parque de diversões ocupa a extremidade noroeste dessa faixa, enquanto o cemitério está localizado mais ao sul, próximo às conexões com a ilha.

Uma estrada costeira acompanha o contorno irregular do litoral, conectando essas diferentes regiões.

A ocupação urbana deverá ser menos intensa nessa parte do mapa, proporcionando um contraste com o centro.

## **Região sul**

O sul é formado por uma extensa faixa litorânea arenosa, acompanhada por uma avenida costeira.

Entre essa avenida e a avenida principal que delimita o centro existe uma faixa urbanizada relativamente estreita, com ruas predominantemente horizontais e diversas conexões transversais.

Na extremidade sudeste, essa faixa se amplia e forma um pequeno bairro com quadras irregulares e áreas verdes.

A praia acompanha praticamente toda a extensão sul da cidade, sem se prolongar por todo o litoral oeste, que possui características predominantemente rochosas.

## **Ilha sudoeste**

A ilha está localizada separadamente do continente, na extremidade sudoeste do mapa.

Seu acesso ocorre por uma única ponte conectada à malha viária da região oeste.

A ilha possui uma pequena rede de ruas internas, com quadras irregulares e vias sem saída. Sua ocupação será residencial de alto padrão, com construções mais espaçadas e maior presença de vegetação.

O desenho original apresenta um contorno predominantemente rochoso, e não uma grande praia ao redor de toda a ilha.

# **2. Mapa de relevo**

O mapa de relevo representa a mesma cidade, preservando sua malha viária, mas substituindo as cores de zoneamento por uma representação das diferentes altitudes do terreno.

Sua finalidade é orientar a construção tridimensional da geografia antes da distribuição das edificações.

## **Legenda de elevação**

Azul

Nível do mar, oceano e canal.

Verde

Terrenos baixos, próximos ao nível do mar.

Amarelo

Terrenos de altitude intermediária.

Laranja

Transição para terrenos mais elevados.

Marrom

Encostas e regiões de maior altitude.

Preto

Montanhas e regiões inacessíveis.

As diferentes tonalidades representam transições graduais de altitude. Não deverão ser interpretadas como plataformas separadas por degraus.

## **Relevo central**

A região central apresenta um relevo relativamente diversificado, mesmo estando localizada em uma das partes mais baixas da cidade.

O centro-oeste possui pequenas elevações internas, representadas pelas manchas amarelas entre as quadras urbanas.

O centro-leste apresenta uma área predominantemente baixa, com elevações suaves em suas extremidades.

O parque central está localizado em uma região de menor altitude, formando uma espécie de vale urbano entre os dois núcleos de construções.

Isso permitirá que determinadas ruas residenciais apresentem subidas e descidas mesmo dentro da região mais urbanizada.

## **Relevo norte**

A altitude aumenta progressivamente conforme o terreno se aproxima do norte.

Os bairros localizados acima da avenida transversal central encontram-se predominantemente em terrenos de altitude intermediária.

Após esses bairros, o terreno continua subindo em direção à avenida que contorna a região norte.

A zona industrial está localizada em uma região elevada, próxima à base das montanhas, onde deverão existir terrenos suficientemente nivelados para acomodar grandes construções.

Atrás da região industrial, as elevações continuam aumentando até alcançar as montanhas inacessíveis.

## **Relevo nordeste**

O nordeste apresenta uma das elevações mais expressivas dentro da área explorável.

As diferentes tonalidades de marrom formam uma elevação alongada, acompanhando a pequena região residencial exclusiva.

A rua desse bairro deverá acompanhar o terreno, apresentando subidas e curvas naturais.

Essa região poderá oferecer uma visão privilegiada das áreas mais baixas da cidade, justamente por sua posição elevada.

## **Relevo leste**

O leste apresenta terrenos predominantemente intermediários e elevados, formando uma transição entre o núcleo urbano e as montanhas.

A altitude diminui gradualmente em direção ao sudeste e ao litoral.

O acesso leste atravessa essa região e avança em direção ao território montanhoso inacessível.

## **Relevo oeste**

O oeste apresenta uma combinação de terrenos baixos próximos ao canal e elevações próximas ao litoral rochoso.

A faixa territorial onde estão localizados o parque de diversões, os campos e o cemitério possui variações de altitude mais perceptíveis do que a região da praia.

A estrada costeira deverá acompanhar essas variações, criando um percurso com subidas, descidas e curvas condicionadas pela geografia.

O canal, por sua vez, deverá permanecer no nível da água, independentemente da altitude dos terrenos ao seu redor.

## **Relevo sul**

A região sul concentra os terrenos mais baixos da cidade.

A praia começa no nível do mar, seguida pela avenida costeira e pelas primeiras quadras urbanizadas.

Conforme o terreno avança em direção ao centro, a altitude aumenta suavemente.

Essa região deverá possuir uma condução predominantemente plana, com pequenas inclinações nas ruas que conectam a orla aos bairros internos.

## **Relevo da ilha**

A ilha possui suas próprias variações suaves de altitude.

Seu contorno permanece próximo ao nível do mar, enquanto a região interna apresenta uma pequena elevação.

Não deverá ser completamente plana, mas também não deverá possuir montanhas ou inclinações tão acentuadas quanto as regiões norte e nordeste.

## **Comportamento geral do terreno**

O relevo deverá ser construído como uma superfície contínua, considerando tanto as grandes elevações quanto as pequenas irregularidades dentro dos bairros.

As ruas deverão acompanhar essa superfície, enquanto os terrenos destinados às construções poderão receber nivelamentos localizados.

A intenção é evitar tanto uma cidade completamente plana quanto uma cidade composta por montanhas artificiais isoladas.

As altitudes exatas em metros ainda não estão definidas. O mapa estabelece a relação de altura entre as regiões, não valores absolutos.

# **3. Mapa plano**

O mapa plano é a representação mais limpa da estrutura urbana. Ele elimina as informações de altitude e suaviza as cores do zoneamento, permitindo visualizar com maior clareza o formato da cidade, suas quadras, avenidas, ruas e conexões.

Será a principal referência para a construção da malha viária.

## **Estrutura das avenidas principais**

As vias principais estão representadas pelas linhas largas de cor azul-acinzentada.

A estrutura é formada por diversos circuitos interligados, e não por uma única avenida linear.

**Eixo oeste:** começa no acesso norte, desce pela margem oeste do canal e continua até a região da praia. Funciona como uma das principais ligações entre o norte e o sul da cidade.

**Eixo transversal central:** parte do eixo oeste e atravessa a cidade horizontalmente, separando os bairros do norte dos dois grandes núcleos urbanos centrais.

**Circuito norte:** começa na avenida transversal central, sobe pela região noroeste do núcleo urbano, contorna os bairros do norte, acompanha a base das montanhas e desce pelo nordeste até se conectar novamente à estrutura central.

**Circuito central:** parte da avenida transversal, contorna a região centro-leste, segue em direção ao sul e retorna horizontalmente até o eixo oeste, formando um grande circuito ao redor do núcleo urbano.

**Eixo do parque central:** conecta a avenida transversal central à avenida inferior, passando ao lado do parque central por um percurso curvo. Divide parcialmente os dois grandes núcleos urbanos.

**Eixo costeiro:** acompanha o litoral oeste, contorna a região do cemitério, chega à praia e segue por toda a extensão sul até o sudeste, onde se conecta à via do acesso leste.

**Acesso leste:** parte do circuito central, atravessa a região leste e segue em direção ao limite externo do mapa.

**Acesso à ilha:** deriva da malha viária oeste e atravessa o oceano por uma ponte, conectando o continente à pequena região residencial insular.

As avenidas principais deverão possuir três faixas por sentido. As demais vias poderão utilizar duas ou uma faixa por sentido, dependendo de sua função.

## **Estrutura das ruas secundárias**

As ruas secundárias estão representadas pelas linhas brancas e mais estreitas.

Elas estabelecem o formato das quadras, conectam as avenidas principais e permitem a circulação interna pelos bairros.

Cada região apresenta uma organização diferente:

| Região       | Característica das ruas                                                    |
| ------------ | -------------------------------------------------------------------------- |
| Norte        | Ruas predominantemente horizontais, com conexões diagonais e transversais. |
| Centro-oeste | Malha irregular, densa, com numerosas diagonais e cruzamentos.             |
| Centro-leste | Ruas curvas e diagonais, acompanhando o formato arredondado do bairro.     |
| Nordeste     | Rua residencial isolada, com ramificações e trechos sem saída.             |
| Leste        | Pequeno circuito destinado à área especial.                                |
| Oeste        | Poucas ruas, conectando regiões mais afastadas e menos urbanizadas.        |
| Sul          | Ruas alongadas, predominantemente paralelas à praia.                       |
| Sudeste      | Pequenas quadras irregulares próximas ao litoral.                          |
| Ilha         | Rede residencial compacta e independente.                                  |

A geometria das ruas deverá preservar essa diversidade. Não será utilizada uma grade quadriculada uniforme para toda a cidade, nem serão adicionadas rotatórias nesta etapa.

## **Travessias e conexões**

O mapa apresenta diferentes pontos de conexão que deverão receber atenção especial durante a construção.

O canal oeste possui diversas travessias, tanto por avenidas principais quanto por ruas secundárias, permitindo a circulação entre a faixa costeira e o núcleo urbano.

O parque central também possui conexões transversais entre os bairros posicionados em suas duas margens.

A ilha possui apenas uma ligação com o continente.

Os acessos norte e leste deverão continuar visualmente para fora da cidade, terminando em túneis fechados junto às montanhas, criando a impressão de que existem outras cidades além dos limites jogáveis.

## **Densidade e preenchimento das quadras**

O mapa plano representa a estrutura principal da cidade, mas não necessariamente todas as ruas que existirão na versão final.

As grandes áreas delimitadas pelas vias poderão receber subdivisões internas, novas ruas locais e quadras menores, respeitando o zoneamento e o relevo.

Isso é particularmente importante porque a cidade deverá manter a densidade que já alcançamos na versão v0.0.19.

A região atualmente construída servirá como referência de proporção, densidade, espaçamento e tamanho das edificações. Ela representa apenas uma pequena parte da dimensão pretendida para a nova cidade.

O objetivo não é ampliar as construções existentes, mas multiplicar a quantidade de construções e ruas.

# **4. Utilização conjunta dos três mapas**

| Referência         | Informação que determina                       |
| ------------------ | ---------------------------------------------- |
| Mapa de zoneamento | O que deverá existir em cada região.           |
| Mapa de relevo     | A altitude e a geometria vertical do terreno.  |
| Mapa plano         | O posicionamento das vias, quadras e conexões. |

Os três mapas deverão ser sobrepostos conceitualmente durante o desenvolvimento, mantendo o alinhamento entre as regiões.

Em caso de divergência entre as versões, o desenho original de zoneamento deverá prevalecer quanto à finalidade das regiões e aos limites geográficos. O mapa de relevo deverá prevalecer quanto às elevações, e o mapa plano servirá como referência para o traçado viário refinado.

Existem pequenas diferenças introduzidas durante a transformação do desenho original, especialmente no contorno da ilha, nas montanhas e nas tonalidades das zonas. Elas não deverão ser interpretadas automaticamente como alterações no projeto.

Também é importante considerar que as imagens possuem proporções retangulares, enquanto o terreno definitivo terá dimensões quadradas de 6 × 6 km. O desenho deverá ser adaptado preservando suas proporções naturais, sem simplesmente deformar toda a cidade para preencher o terreno.

# **5. Definições gerais do mapa**

| Parâmetro                       | Definição                           |
| ------------------------------- | ----------------------------------- |
| Dimensão do terreno             | 6.000 × 6.000 m                     |
| Área total                      | 36 km²                              |
| Densidade urbana                | Alta                                |
| Estilo                          | Low poly                            |
| Relevo                          | Contínuo e variado                  |
| Acessos externos                | Norte e leste                       |
| Avenidas principais             | 3 faixas por sentido                |
| Vias intermediárias             | 2 faixas por sentido                |
| Ruas locais                     | 1 faixa por sentido                 |
| Rotatórias                      | Não                                 |
| Percurso desejado entre acessos | Aproximadamente 10 km               |
| Tempo desejado entre acessos    | 15 minutos reais a 40 km/h de média |
| Ferrovia                        | Planejada para etapa posterior      |
| Física dos veículos             | Preservar a atual                   |
| Modelos de construções          | Reutilizar os disponíveis           |
| Altitudes absolutas             | A definir                           |

Nesta primeira etapa, a prioridade será construir o terreno, a geografia, a malha viária e a ocupação urbana. A definição individual de estabelecimentos, a implementação das ferrovias e a expansão das mecânicas de transporte deverão acontecer posteriormente.

**A cidade deverá ser construída primeiro como uma cidade de verdade, para depois receber as funcionalidades do simulador.**
### v0.0.27 — Canal e bairros mais densos
- Mapa mantido em 6 × 6 km. Compressão localizada da posição das duas vias marginais, com a mesma projeção aplicada ao terreno e às zonas. Canal central agora com aproximadamente 40–65 m de água na maior parte do percurso; as pontes existentes acompanham a nova largura.
- 1.395 ligações auxiliares de bairro (153 km) e 23.671 lotes de edifícios, sem ocupar parques, praia, cemitério e áreas especiais. As fachadas permanecem ligadas às ruas e o teste geométrico permite ocupar melhor os cantos das quadras.
- Passagens pavimentadas junto às traseiras/laterais das residências onde houver espaço. Árvores do kit Suburban e pinheiros/bancos do Graveyard (Kenney, CC0) instanciados apenas nos chunks ativos, sem colisor próprio.
- A geometria, terrenos, edifícios e a vegetação continuam seguindo a distância de renderização. A zona de teste permanece separada.
