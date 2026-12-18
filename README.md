# Buzun Simulator — 0.0.2

Reinício do projeto. A versão anterior está preservada na branch `legacy`.

Nesta etapa há somente um carro em um terreno 3D plano, dividido em células de 1 × 1 m e chunks de 32 × 32 m, com direção livre, velocímetro e ajustes de vídeo. O terreno é gerado ao redor do veículo sem limites de exploração. Não há mapas reais, ruas, rotas, editor, passageiros ou economia.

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

- `src/driving.js`: física independente da renderização, em metros e segundos. Coeficientes da dirigibilidade anterior mantidos; sem dependências de terreno ou malha viária.
- `src/car.js`: modelo low-poly anterior, isolado.
- `src/input.js`: teclado, toque e gamepad.
- `src/chunks.js`: coordenadas de célula e chunk, amostragem de altitudes e janela de streaming independente do Three.js.
- `src/terrain.js`: malhas dos chunks. Cada região plana usa uma geometria compartilhada de dois triângulos em vez de 1.024 cubos; os chunks com relevo poderão usar 33 × 33 vértices. A altura atual é sempre zero.
- `src/settings.js`: menu de vídeo e persistência da preferência no navegador.
- `src/main.js`: cena, terreno, câmera e ciclo de atualização a 120 passos de física por segundo.

## Ajustes de vídeo

A distância de renderização é o raio da janela quadrada de chunks em torno do chunk atual. De 2 a 8 chunks (64 a 256 metros de raio nominal), padrão 5 (160 m). A neblina é adaptada à distância e à abertura da câmera para ocultar a borda da área carregada. Apenas os chunks dentro dessa janela ficam na cena; ao cruzar uma fronteira, o sistema reaproveita os chunks compartilhados e carrega apenas os novos. A preferência é salva localmente.

Validação com `npm run verify`.

Próxima etapa: somente depois de aprovar a direção, criar o sistema de segmentos de rua e conexões, antes de trazer rotas ou qualquer mapa real.
