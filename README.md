# Buzun Simulator — 0.0.1

Reinício do projeto. A versão anterior está preservada na branch `legacy`.

Nesta etapa há somente um carro em um plano 3D sem limites de exploração, com grade de referência, direção livre e velocímetro. Não há mapas reais, ruas, rotas, editor, passageiros ou economia.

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
- Celular: setas e pedais simultâneos.
- Gamepad: analógico esquerdo, gatilhos e analógico direito para câmera.

## Arquitetura

- `src/driving.js`: física independente da renderização, em metros e segundos. Coeficientes da dirigibilidade anterior mantidos; sem dependências de terreno ou malha viária.
- `src/car.js`: modelo low-poly anterior, isolado.
- `src/input.js`: teclado, toque e gamepad.
- `src/main.js`: cena, plano, câmera e ciclo de atualização a 120 passos de física por segundo.

Validação com `npm run verify`.

Próxima etapa: somente depois de aprovar a direção, criar o sistema de segmentos de rua e conexões, antes de trazer rotas ou qualquer mapa real.
