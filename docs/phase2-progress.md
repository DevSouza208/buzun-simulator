# Fase 2 — diário de expansão
## 0.0.177 — Jardim das Flores
- Backup integral: branch `backup/v0.0.176-pre-fase2` (commit a0111373b4e85cc9567c079337d1f7cf38f1eabe).
- Primeira região construída: triângulo entre Av. das Flores, Av. da Luz e Rua das Enseadas.
- 34 trechos curvos, aproximadamente 2,916 km de vias locais, sete conexões com a malha existente, 523 lotes residenciais no levantamento inicial.
- Ruas nomeadas, lotes geminados com muros e portões, modelos diferentes em ruas de perfil popular, misto e jardim. Relevo e traçado calculados juntos, com as cotas das avenidas preservadas e inclinações locais limitadas.
- O sistema existente preenche frestas elegíveis com muros, e espaços livres verificados com bancos, árvores, jardins e carrinhos. Calçadas e circulação geradas pela malha real. Semáforos apenas nas entradas arteriais entre os novos cruzamentos; ruas internas sem semáforos.
- Acesso pelo menu de spawn Jardim das Flores, e bairro identificado no mapa atual. A planta conceitual continua preservada; o restante ainda não é jogável.
- A validar visualmente: muros nas esquinas curvas, degraus/acessos nas ladeiras, pavimento e sensação de densidade; bolsões irregulares ainda podem existir.

## Próximos passos
1. Validar Jardim das Flores em jogo; corrigir lacunas, relevo, circulação e estética antes de avançar.
2. Encosta do Mirante: morros populares interligados a bairros existentes, curvas, vielas e pontos referenciais.
3. Vila dos Ipês, Vila do Canal, Vila da Catedral, Centro da Luz, Alto da Enseada — por setores, sem grade perfeita; misturar perfis sociais e preservar acessos.
4. Só depois do preenchimento, ampliar contorno e área campal; não importar todo o conceito de uma vez.

## 0.0.178 — Encaixe dos miolos do Morro do Mirante
- Cinco travessas sem saída, cerca de 321 m de vias, com T não semaforizado e área de manobra pavimentada: Goiabeiras, Capela, Ipê, Alto e Mangueiras.
- 89 lotes voltados para as novas travessas no primeiro levantamento, casas dos dois lados, calçadas e acessos ajustados às cotas da rua de origem.
- Muros escalonados nos intervalos de fachada inclinados que passam nas verificações de espaço e acesso.
- A imagem fornecida não contém a coordenada precisa do veículo: o miolo próximo às Andorinhas foi tratado junto aos demais. Ainda falta conferir visualmente cada fundo de quadra e fechar bolsões restantes; não transformar toda área verde planejada em rua.

## 0.0.179 — Travessas brasileiras e casas em desnível
- Quatro travessas prolongadas, com perfil ascendente suave; Travessa do Ipê mantém seu traçado e a Quadra do Mirante mantém lote, posição, cota e geometria. A Viela das Goiabeiras ramifica da travessa existente, totalizando seis vias de miolo.
- Pontas retas, sem bolsões circulares nem setas de retorno. Casas voltadas ao final de cinco travessas. NPCs permanecem nas ruas conectadas: as travessas estreitas ficam acessíveis ao jogador, que pode manobrar de ré.
- Lotes estreitos e rasos onde há pouco espaço; casas em desnível com piso inferior parcialmente enterrado, janelas atrás, fundação e terreno cortado na face de jusante. Duas casas transversais têm entradas em duas ruas e cotas diferentes (Rua do Cruzeiro e Travessa das Mangueiras).
- Levantamento preliminar: 208 lotes nas travessas, contra 89 na versão anterior; 191 casas em desnível na região. A quadra permanece inalterada por solicitação do usuário.
- Conferir em jogo as vistas exatas, as rampas, os patamares e os pequenos bolsões remanescentes. As fotos não registram as coordenadas precisas; a intervenção segue as regiões indicadas no minimapa.

## 0.0.180 — Vielas e vegetação no entorno da quadra
- Final reto da Travessa do Ipê fechado por casa de dois pavimentos, lote 7 × 8 m, mantendo corredor lateral de pedestres.
- Viela do Sol: 111 m, largura 2,15 m, ligação entre Ladeira do Sol e Travessa do Ipê, 34 casas dos dois lados, 18 em desnível com piso inferior parcialmente enterrado.
- Viela da Quadra: 22 m, largura 1,85 m, acesso pela direita do fim da travessa, portão lateral de 2,2 m com abertura também na colisão. A quadra preserva sua posição, cota, dimensões, pintura e entrada principal.
- 16 árvores de copa larga em recantos não edificados, 10 inspiradas em amoreiras e 6 em ipês floridos. Troncos têm colisão; passagem, casas e acessos permanecem desobstruídos. Sem coqueiros ou pinheiros nesse conjunto.
- Vielas têm a superfície de calçada, perfil próprio e aparecem no mapa, sem carros NPC nem teleporte veicular. A passagem é estreita, não se exige acesso de carro. Verificar aparência e continuidade no jogo; as imagens são da 0.0.178.

## 0.0.181 — Ocupação de frestas e esquinas do Mirante
- Segunda passagem de construção recorta os lotes livres pela geometria real das calçadas, lotes vizinhos e rampas de entrada. Casas de planta irregular têm volume, laje, fundação, porta, janela e colisão correspondentes à planta; a malha dos volumes é agrupada por chunk.
- Pontas de travessas recebem muros de ligação escalonados quando há espaço comprovado, sem cortar a calçada, entradas ou a Viela da Quadra.
- Viela do Alto, exclusiva de pedestres, liga a Travessa do Alto à Ladeira do Sol e recebe pequenas residências voltadas à passagem. Preservadas as duas vielas anteriores, a quadra e sua vegetação planejada.
- Regra para próximos bairros: lacuna edificável vira casa; fresta sem lote utilizável vira muro; área livre ou passagem só quando planejada. Esquina acompanha o terreno e a guia, não uma grade.
- Revisão visual das fotos ainda necessária, pois não há coordenadas exatas. Testes verificam sobreposição, rampas, colisão, continuidade viária e ocupação dos cantos; não comprovam ausência absoluta de todas as frestas.

## 0.0.182 — Rodas, pontas de rua e Praça da Luz
- Rodas do catálogo GLB agora usam pivôs alinhados ao eixo +X do carro, preservando o modelo importado; o deslocamento positivo gira o pneu no sentido físico correto, e o negativo inverte.
- Casas terminais do Mirante recebem números de andares, cores e tipos de cobertura distintos, sem modificar as pontas retas e acessos existentes.
- Terreno visual junto às ruas é rebaixado sob o plano da pista em todos os vértices da célula que toca o asfalto, evitando pontas de grama vindas da interpolação da encosta.
- Praça da Luz: retirado o alargamento em funil das cinco entradas. A largura típica da avenida segue em linha reta até a interseção com o anel de três faixas; a linha externa do anel interrompe-se nas aberturas reais. As cinco saídas continuam disponíveis por faixa de entrada no grafo de tráfego.
- Revisar visualmente a anomalia exata da foto e a rotação dos modelos no navegador, que não foram reproduzidas por coordenada ou captura ao vivo.

## 0.0.183 — Calibração de deslocamento e dirigibilidade urbana
- Deslocamento do mundo igual a 1,4 vezes a velocidade nominal de jogo (40 km/h indicados = 56 km/h métricos no mapa). Velocímetro continua medindo deslocamento real, mas converte pela escala; odômetro mantém metros efetivamente percorridos. Tráfego, colisões, rotação de pneus e previsão de streaming respeitam a escala.
- Esterço recuperado em velocidade urbana: referência de sedã a 30 km/h ~18° e raio mínimo ~6,3 m; a 40 km/h ~13° e raio mínimo ~11,2 m; a 90 km/h raio >45 m. Limite lateral e inércia recalibrados por tipo de carro, preservando distinção entre chassis.
- Teclas/setas com toque curto para correções pequenas e pressão mantida para esterço crescente; controles analógicos preservam toda a faixa de comando. Teste do anel com raio de 30 m a 30 e 40 km/h.
- FOV cresce discretamente desde as velocidades urbanas, inclusive em câmera suave; motor automático troca marcha um pouco antes e reduz a intensidade da carga em baixa velocidade. 
- Calibração experimental proposta pelo usuário: confirmar sensação de velocidade, manobras e controle no navegador; a escala do velocímetro deixa de ser estritamente métrica 1:1.

## 0.0.184 — Fachadas contínuas e ocupação fina do Mirante
- Nova passagem de muros orientada pela vista da rua: amostra ambos os lados das vias do morro, procura a primeira edificação visível e fecha frestas confirmadas junto à calçada, acompanhando a curva e a cota local. Em trechos de desnível, o muro parte do terreno inferior e alcança pelo menos 1,75 m acima da calçada superior; preserva a casa que já tem acesso pela rua inferior.
- Segunda verificação de pequenos terrenos edificáveis após os encaixes existentes: seis casas compactas, com planta recortada e acesso real pela rua. Não substitui lotes existentes nem modifica a quadra.
- Recantos selecionados na Rua do Mirante recebem árvores de copa larga inspiradas em amoreiras, sem invadir pista, calçada, casas ou acessos. Os jardins e a vegetação já planejados junto à quadra permanecem protegidos.
- Validação por geometria e acessos; as imagens não fornecem coordenadas exatas, portanto falta verificar as seis vistas no jogo. Regra para as próximas expansões: fechar pelo alinhamento da rua, e não por pontos isolados entre fundos de lotes.

## 0.0.185 — Alça de entrada da Rua dos Hibiscos
- Pela posição do minimapa, foi identificado o acesso do Jardim das Flores em Hibiscos (phase2-jardim-32, antigo cruzamento 60 com a Avenida da Luz).
- O ramal de mão única passa a ter 4,2 m de largura, curva tangente à faixa direita da Luz no sentido Orla, sem travessia transversal da avenida. O nó de entrada conserva os acessos pelas ruas locais; as outras duas conexões na Luz não foram alteradas.
- Sem semáforos, zebras ou linha de retenção na confluência; as faixas centrais continuam e o bordo externo abre somente onde a alça encontra o asfalto. Retirada também a travessia semaforizada de meio de quadra demasiado próxima da confluência. Seta e placa de preferência na alça, sem lombada nem parada obrigatória.
- Grafo NPC permite entrada na avenida apenas no sentido correto; verifica a aproximação do veículo que já circula pela faixa direita antes da confluência. Testes verificam a continuidade, o acesso sem trânsito e a espera quando há veículo mais rápido na avenida.
- Faltam confirmar a identificação do ponto e a aparência do encaixe no jogo, pois as fotos não contêm coordenadas precisas.

## 0.0.186 — Terrenos e fachadas definidos pela rua
- Primeira prioridade para a frente sudoeste da Avenida da Luz: reservar lotes com entrada voltada para a avenida antes de distribuir as moradias internas de Jardim das Flores. Casas, sobrados, prédios baixos e algumas vitrines de comércio ocupam o espaço disponível sem apagar os prédios existentes.
- Nas curvas do Jardim, a fachada usa a corda da borda da calçada; os fundos acompanham os limites e são recortados contra imóveis e área pública. Os terrenos residuais também recebem encaixes menores; somente paredes realmente expostas à rua recebem janelas laterais.
- Muros seguindo a borda da calçada também no Jardim, com acessos preservados, em vez de unir apenas os fundos das casas. A vegetação aleatória dá lugar a lotes e fechamentos; as áreas verdes planejadas e a quadra do Mirante são preservadas.
- Passeio longitudinal do Jardim segue a cota viária, sem ondulações impostas pelas entradas; patamares locais ocupam somente a faixa externa e são recortados pelo espaço público, casas e vizinhos. Entradas dos lotes recortados recebem conexão nivelada com o passeio. Não houve alteração de malha viária ou física de direção.
- Validação geométrica e automatizada; ainda falta percorrer as vistas das imagens no navegador e revisar visualmente as curvas mais agudas.

## 0.0.187 — Encosta do Mirante
- Segundo setor da Fase 2 materializado ao norte do Morro do Mirante, seguindo os corredores previstos no conceito: 27 trechos veiculares (2,742 km), com quatro ligações ao morro e uma ligação independente à Avenida das Flores. As três vias longitudinais em curva recebem os nomes Rua das Amoreiras, Rua da Mina e Rua dos Cedros. Conectores são distribuídos de forma irregular, e as cotas existentes permanecem fixas.
- Duas vielas exclusivamente de pedestres (Viela das Amoreiras e Viela do Bosque, ~82,5 m no total) conectam as calçadas reais e recebem moradias menores. Elas não participam do grafo de carros NPC.
- Primeira ocupação: 642 lotes na Encosta, incluindo 25 nas vielas e 3 equipamentos locais; duas edificações adicionais voltadas à Avenida das Flores nos intervalos dos imóveis existentes. Lotes moldados pelo meio-fio, recortes de esquina, acessos e muros contínuos; fachadas de casas e comércio em alturas variadas. 96 casas apresentam piso inferior no lado de jusante, conforme a cota do terreno.
- Praça das Amoreiras, Bar da Nascente e Mercado da Mina reservados antes da ocupação residencial. A praça é o espaço público verde deliberado; não foram espalhados jardins aleatórios entre as fachadas residenciais da Encosta. Quadra do Mirante e demais equipamentos anteriores permanecem.
- Terreno do novo setor é considerado urbano/jogável, ainda que o relevo anterior estivesse classificado como montanha. Novo spawn dentro do bairro, disponível no menu e na cartografia atual.
- A conferir em jogo: continuidade visual, estreitamento de curvas e apoios de fundação, experiência de caminhar nas vielas e performance. A planta conceitual completa continua preservada para os demais setores; não foi importada indiscriminadamente.

## 0.0.188 — Revisão de passeios e fachadas
- Passeio público com cota própria da malha viária, separado dos acessos particulares; rampas planas e degraus com patamares independentes quando existe espaço.
- Terreno visível e físico usam a mesma grade de suporte, inclusive nas células cortadas por asfalto ou calçada. Muros de ligação apenas em aberturas profundas entre vizinhos ou bordas com desnível; manter recuos verdes com casas atrás.
- Remoção pontual do encaixe raso junto à Viela do Sol (1,8 m de profundidade), sem redistribuir os demais lotes. Reutilização de casa existente com entrada independente no segundo piso voltada à viela onde há caminho livre.
- Auditoria geométrica da malha completa; não equivale a uma volta visual manual por cada rua.
