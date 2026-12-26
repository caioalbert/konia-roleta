# Roleta Konia

Sorteio de nomes com o Koniano em 3D: ele entra andando, puxa a roleta e comemora com o vencedor.

```bash
pnpm install
pnpm dev     # http://localhost:3000
pnpm build
```

| Onde | O quê |
| --- | --- |
| `components/sorteio/` | Tela, lista de participantes, configurações e estilo |
| `lib/sorteio/koniano.ts` | Personagem 3D: caminhada, falas, olhar e confete |
| `lib/sorteio/roda.ts` | Desenho da roleta e cores das fatias |
| `lib/sorteio/aleatorio.ts` | Sorteio com `crypto.getRandomValues`, uniforme ou por chance |
| `lib/sorteio/chances.ts` | Chance de cada participante e recálculo para somar 100% |
| `public/koniano.glb` | Modelo leve para web, com esqueleto e animações |

A lista e os vencedores ficam só no `localStorage` do navegador de quem usa; nada vai para um servidor.
