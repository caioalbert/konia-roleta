/** Inteiro uniforme em [0, n): descarta a sobra para nenhum nome ter chance maior. */
export function inteiroSeguro(n: number) {
  const limite = Math.floor(2 ** 32 / n) * n
  const b = new Uint32Array(1)
  do crypto.getRandomValues(b)
  while (b[0] >= limite)
  return b[0] % n
}

export function embaralhar<T>(itens: T[]) {
  const a = [...itens]
  for (let i = a.length - 1; i > 0; i--) {
    const j = inteiroSeguro(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
