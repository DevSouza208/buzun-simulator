# Fase 2 — Orla da Enseada

Planta conceitual residencial aprovada pelo criador: 261 trechos de rua e
2.922 lotes esquemáticos dentro do mapa atual. Os dados vetoriais são mantidos
em `src/phase2-*-data*.js` e visualizados pelo mapa de planejamento (M > Fase 2).
A planta não substitui as 46 vias jogáveis atuais. Entradas nos bairros futuros
são pontos nas vias atuais, não teletransportes para terreno sem infraestrutura.

## Identidade urbana

Vila do Canal, Vila dos Ipês, Alto da Enseada, Vila da Catedral, Jardim das Flores,
Encosta do Mirante e Centro da Luz; preservar Vila das Enseadas e Morro do Mirante.
Misturar padrões construtivos por rua e quadra, não segregar classes sociais por
setor. Manter orla, avenida do Canal, avenida dos Ipês, avenida das Flores,
avenida da Luz, Praça da Luz e pontos referenciais atuais.

## Regras de construção (obrigatórias ao materializar)

- Ocupação contínua: paredes geminadas ou fechamento por muro do terreno.
  Folga de parede compartilhada de até 5 cm, não corredores laterais abertos.
- Lotes podem ter perímetros curvos, triangulares, chanfrados ou irregulares.
  Muros acompanham o meio-fio/calçada; portões ficam em uma face acessível.
  A casa não precisa ocupar o perímetro inteiro do lote.
- Avenidas com fachadas próximas e ruas residenciais paralelas nos fundos.
  Conectores em T, Y, X, curvas suaves, algumas ruas sem saída e vielas.
  Evitar malha quadriculada perfeita e entradas em cima da rotatória.
- Respeitar relevo: ladeiras, perfis contínuos, casas niveladas e calçadas
  escalonadas onde necessário. Lotes de esquina fecham os espaços residuais.
- Não deixar vazios sem função: praça, canteiro, árvore, quintal fechado,
  pequena quadra esportiva, comércio ou construção adequada ao espaço.
- Conferir pontes e travessias do canal, curvas, colisões e espaço de manobra.
- Preservar LOD, frustum culling, streaming e colisão de câmera.
- Só tornar uma rua jogável depois de validar a geometria, inclinações,
  cruzamentos, sinalização, grafo NPC e calçadas; não carregar a planta como
  se fosse uma rede viária pronta.

As pequenas formas na planta são apenas símbolos de lotes e não representam
a forma final das construções. A regra de fachada contínua prevalece.
