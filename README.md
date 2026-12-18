# Buzun Simulator — 0.0.4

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
- Celular: setas e pedais simultâneos.
- Gamepad: analógico esquerdo, gatilhos e analógico direito para câmera.

## Arquitetura

- `src/driving.js`: física independente da renderização, em metros e segundos. Aceleração e frenagem anteriores mantidas. Direção com ângulo dianteiro progressivo, retorno rápido, entre-eixos real do modelo e limite de esterçamento em função da velocidade. O acerto é arcade, para permitir curvas fechadas no circuito; a inclinação longitudinal aplica gravidade em movimento.
- `src/car.js`: modelo low-poly anterior, isolado.
- `src/input.js`: teclado, toque e gamepad.
- `src/chunks.js`: coordenadas de célula e chunk, amostragem de altitudes e janela de streaming independente do Three.js.
- `src/terrain.js`: malhas dos chunks. Cada região plana usa uma geometria compartilhada de dois triângulos em vez de 1.024 cubos; os chunks com relevo usam 33 × 33 vértices, com altura e normais amostradas no mundo para evitar fissuras entre regiões.
- `src/world.js`: circuito original de 96 × 96 m entre eixos, quatro retas e quatro arcos de raio 12 m, pista de 7,2 m e relevo de 0 a 6 m.
- `src/roads.js`: gera a malha do asfalto e suas marcações de forma contínua sobre a altura triangulada do terreno.
- `src/vehicle-ground.js`: consulta altura nas quatro rodas para alinhar veículo à inclinação longitudinal e lateral.
- `src/settings.js`: menu de vídeo e persistência da preferência no navegador.
- `src/main.js`: cena, terreno, câmera e ciclo de atualização a 120 passos de física por segundo.

## Ajustes de vídeo

A distância de renderização é o raio da janela quadrada de chunks em torno do chunk atual. De 2 a 8 chunks (64 a 256 metros de raio nominal), padrão 5 (160 m). A neblina é adaptada à distância e à abertura da câmera para ocultar a borda da área carregada. Apenas os chunks dentro dessa janela ficam na cena; ao cruzar uma fronteira, o sistema reaproveita os chunks compartilhados e carrega apenas os novos. A preferência é salva localmente.

Validação com `npm run verify`.

Próxima etapa: validar o circuito no celular e no PC, depois criar nós de conexão e cruzamentos entre diferentes vias. O circuito é uma única malha simples de teste; a futura malha de cidade poderá ser repartida em chunks.
