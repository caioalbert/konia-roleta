/** Inteiro uniforme em [0, n): descarta a sobra para nenhum nome ter chance maior. */
export function inteiroSeguro(n: number) {
  const limite = Math.floor(2 ** 32 / n) * n
  const b = new Uint32Array(1)
  do crypto.getRandomValues(b)
  while (b[0] >= limite)
  return b[0] % n
}

/** Índice sorteado conforme a chance de cada um; as chances podem somar qualquer total. */
export function sorteiaPorChance(chances: number[]) {
  const total = chances.reduce((s, c) => s + c, 0)
  let ponto = (inteiroSeguro(2 ** 32) / 2 ** 32) * total
  for (let i = 0; i < chances.length; i++) {
    ponto -= chances[i]
    if (ponto < 0) return i
  }
  return chances.length - 1 // sobra de arredondamento
}

export function embaralhar<T>(itens: T[]) {
  const a = [...itens]
  for (let i = a.length - 1; i > 0; i--) {
    const j = inteiroSeguro(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
