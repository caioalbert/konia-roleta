export const VOLTA = Math.PI * 2
const MARINHO = '#172337'
const VERDE = '#9bd33c'
const CORES = [
  [MARINHO, '#fff'],
  ['#2854cb', '#fff'],
  ['#fff', MARINHO],
]

/** Onde cada fatia começa e quanto ocupa, em radianos, na proporção da chance. */
export function fatias(chances: number[]) {
  let inicio = 0
  return chances.map((chance) => {
    const fatia = { inicio, tamanho: (chance / 100) * VOLTA }
    inicio += fatia.tamanho
    return fatia
  })
}

/** Pinta a roda parada em um canvas à parte: girar vira só carimbar a imagem. */
export function pintaRoda(nomes: string[], chances: number[], px: number, familia: string) {
  const arte = document.createElement('canvas')
  arte.width = arte.height = px
  const c = arte.getContext('2d')!
  const R = px / 2
  const dentro = R * 0.952
  const n = nomes.length
  const partes = fatias(chances)
  const disco = (raio: number, cor: string) => {
    c.fillStyle = cor
    c.beginPath()
    c.arc(0, 0, raio, 0, VOLTA)
    c.fill()
  }

  c.translate(R, R)
  disco(R, MARINHO)
  if (!n) disco(dentro, '#e9eefb')

  nomes.forEach((nome, i) => {
    // com sobra 1, a última fatia ficaria da cor da primeira, que é sua vizinha
    const [fundo, letra] = CORES[n % 3 === 1 && i === n - 1 && n > 1 ? 1 : i % 3]
    const passo = partes[i].tamanho
    const a = partes[i].inicio - Math.PI / 2
    c.fillStyle = fundo
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, dentro, a, a + passo)
    c.fill()

    const corpo = Math.min(px * 0.0375, dentro * 0.62 * passo)
    if (corpo < px * 0.009) return // fatia fina demais: o nome viraria um borrão
    c.save()
    c.rotate(a + passo / 2)
    c.fillStyle = letra
    c.textAlign = 'right'
    c.textBaseline = 'middle'
    let texto = nome
    let tamanho = corpo
    const largura = () => {
      c.font = `600 ${tamanho}px ${familia}`
      c.letterSpacing = `${-tamanho * 0.025}px`
      return c.measureText(texto).width
    }
    while (largura() > dentro * 0.64 && tamanho > corpo * 0.7) tamanho -= 1
    while (largura() > dentro * 0.64) texto = `${texto.replace(/…$/, '').slice(0, -1)}…`
    c.fillText(texto, dentro * 0.945, 0)
    c.restore()
  })

  for (let i = 0; i < 20; i++) {
    const a = (i * VOLTA) / 20
    c.fillStyle = i % 2 ? '#fff' : VERDE
    c.beginPath()
    c.arc(Math.sin(a) * R * 0.977, -Math.cos(a) * R * 0.977, R * 0.0095, 0, VOLTA)
    c.fill()
  }
  return arte
}

export function desenhaRoda(tela: HTMLCanvasElement, arte: HTMLCanvasElement, angulo: number) {
  if (tela.width !== arte.width) tela.width = tela.height = arte.width
  const g = tela.getContext('2d')!
  const R = arte.width / 2
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, arte.width, arte.width)
  g.translate(R, R)
  g.rotate(angulo)
  g.drawImage(arte, -R, -R)
}
