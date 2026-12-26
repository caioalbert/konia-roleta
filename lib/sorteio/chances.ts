/** Chances definidas à mão, em %, pelo nome. Quem não está aqui divide o que sobra. */
export type ChancesFixas = Record<string, number>

// quem está na lista sempre pode ganhar: ninguém cai abaixo de um décimo da chance igual
const piso = (total: number) => 10 / total

const ehFixa = (fixas: ChancesFixas, nome: string) => Object.hasOwn(fixas, nome)

/** Chance de cada nome da lista, em %, somando sempre 100. */
export function calculaChances(nomes: string[], fixas: ChancesFixas) {
  const livres = nomes.filter((n) => !ehFixa(fixas, n)).length
  const soma = nomes.reduce((s, n) => s + (ehFixa(fixas, n) ? fixas[n] : 0), 0)
  const teto = 100 - livres * piso(nomes.length)
  // a lista pode mudar depois da definição: sem ninguém livre, ou passando do teto, reescala
  const ajuste = soma > 0 && (livres === 0 || soma > teto) ? teto / soma : 1
  const daLivre = (100 - soma * ajuste) / livres
  return nomes.map((n) => (ehFixa(fixas, n) ? fixas[n] * ajuste : daLivre))
}

/** Fixa a chance de um nome; se faltar espaço, as outras fixas cedem na mesma proporção. */
export function defineChance(nomes: string[], fixas: ChancesFixas, nome: string, valor: number): ChancesFixas {
  const minimo = piso(nomes.length)
  const iguais = nomes.filter((n) => n === nome).length // nome repetido: vale para cada um
  const outros = nomes.filter((n) => n !== nome)
  if (!outros.length) return { [nome]: 100 / iguais }
  const nova = Math.min(Math.max(valor, minimo), (100 - outros.length * minimo) / iguais)

  const atuais = calculaChances(nomes, fixas)
  const outrasFixas = nomes.flatMap((n, i) => (n !== nome && ehFixa(fixas, n) ? [{ nome: n, chance: Math.max(atuais[i], minimo) }] : []))
  const livres = outros.length - outrasFixas.length
  const espaco = 100 - nova * iguais - livres * minimo
  const soma = outrasFixas.reduce((s, o) => s + o.chance, 0)
  const sobra = espaco - outrasFixas.length * minimo
  const acimaDoPiso = soma - outrasFixas.length * minimo
  const precisaAjustar = soma > espaco || livres === 0

  const resultado: ChancesFixas = { [nome]: nova }
  for (const o of outrasFixas) {
    if (!precisaAjustar) resultado[o.nome] = o.chance
    else if (acimaDoPiso > 1e-9) resultado[o.nome] = minimo + ((o.chance - minimo) * sobra) / acimaDoPiso
    else resultado[o.nome] = minimo + sobra / outrasFixas.length
  }
  return resultado
}
