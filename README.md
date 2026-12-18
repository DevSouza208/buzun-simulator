# Buzun Simulator — 0.0.6

Reinício do projeto. A versão anterior está preservada na branch `legacy`.

Nesta etapa há somente um carro em um terreno 3D com relevo fictício, células de 1 × 1 m e chunks de 32 × 32 m. Uma rua vetorial forma um circuito quadrado com cantos arredondados para validar elevações e curvas. O terreno é gerado ao redor do veículo sem limites de exploração. Ainda não há mapas reais, cruzamentos, rotas, editor, passageiros ou economia.

## Executar

```sh
npm start
```

Acesse http://localhost:5173. É necessário um navegador com WebGL 2 e acesso à CDN do Three.js (versão 0.180.0, como antes). Não é necessário instalar dependências npm. O site também é estático e mantém suporte ao deploy na Vercel.

## Controles

- W / ↑: acelerar.
- S / ↓: frear e, a partir da imobilidade, dar ré.
- A e D / ← e →: direção.
- Arrastar o mouse ou o dedo no cenário: girar a câmera.
- C: alternar câmera externa e próxima.
- R: reposicionar o carro.
- Esc / Ajustes: abrir o menu de vídeo e pausar a direção.
- Celular: volante arrastável e pedais simultâneos (padrão), ou setas nos ajustes.
- Ajustes → Controles: escolha volante (270°, 540° ou 900° de giro total) ou setas. A preferência é persistida. O volante recenteriza ao soltar e captura o toque independentemente dos pedais.
- Gamepad: analógico esquerdo, gatilhos e analógico direito para câmera.

## Arquitetura

- `src/driving.js`: física independente da renderização, em metros e segundos. Limites de aceleração e frenagem anteriores mantidos, mas a força de cada pedal cresce progressivamente. Ao soltar o acelerador, resistência de rolamento e arrasto permitem que o veículo mantenha sua inércia por mais tempo. Direção com ângulo dianteiro progressivo, retorno rápido, entre-eixos real do modelo e limite de esterçamento em função da velocidade. O acerto é arcade, para permitir curvas fechadas no circuito; a inclinação longitudinal aplica gravidade em movimento.
- `src/car.js`: modelo low-poly anterior, isolado.
- `src/input.js`: teclado, toque, volante e gamepad.
- `src/wheel.js`: ângulos, batentes, giro acumulado e retorno do volante; independente de WebGL.
- `src/chunks.js`: coordenadas de célula e chunk, amostragem de altitudes e janela de streaming independente do Three.js.
- `src/terrain.js`: malhas dos chunks. Cada região plana usa uma geometria compartilhada de dois triângulos em vez de 1.024 cubos; os chunks com relevo usam 33 × 33 vértices, com altura e normais amostradas no mundo para evitar fissuras entre regiões.
- `src/world.js`: circuito original de 96 × 96 m entre eixos, quatro retas e quatro arcos de raio 12 m, pista de 7,2 m e relevo de 0 a 6 m.
- `src/roads.js`: gera a malha do asfalto e suas marcações de forma contínua sobre a altura triangulada do terreno.
- `src/vehicle-ground.js`: consulta altura nas quatro rodas para alinhar veículo à inclinação longitudinal e lateral.
- `src/frame-timing.js`: relógio de física de tempo real, medição de FPS e enquadramento responsivo.
- `src/settings.js`: menu de vídeo e persistência da preferência no navegador.
- `src/main.js`: cena, terreno, câmera e ciclo de atualização a 120 passos de física por segundo.

## Aferição de velocidade e enquadramento

A escala continua 1 unidade = 1 metro. O velocímetro mede a distância percorrida nas coordenadas em intervalos de aproximadamente 0,15 s de tempo real, dividindo a distância pelo tempo e convertendo m/s em km/h; o contador de distância permite comparar com o deslocamento efetivo. A 25 km/h mantidos, percorre-se aproximadamente 6,94 m por segundo. O FPS exibido é medido pelo tempo real do navegador. A antiga limitação de 0,1 segundo por quadro descartava tempo abaixo de 10 FPS; agora processamos até 1 segundo de atraso ativo com passos fixos de 1/120 s. Pausar ou ocultar a aba reinicia o relógio.

A câmera externa abre o campo de visão e afasta-se em tela vertical, sem redimensionar o carro ou as ruas. A resolução de renderização se adapta ao FPS sem alterar a física.

## Ajustes de vídeo

A distância de renderização é o raio da janela quadrada de chunks em torno do chunk atual. De 2 a 8 chunks (64 a 256 metros de raio nominal), padrão 5 (160 m). A neblina é adaptada à distância e à abertura da câmera para ocultar a borda da área carregada. Apenas os chunks dentro dessa janela ficam na cena; ao cruzar uma fronteira, o sistema reaproveita os chunks compartilhados e carrega apenas os novos. A preferência é salva localmente.

Validação com `npm run verify`.

Próxima etapa: validar o circuito no celular e no PC, depois criar nós de conexão e cruzamentos entre diferentes vias. O circuito é uma única malha simples de teste; a futura malha de cidade poderá ser repartida em chunks.
