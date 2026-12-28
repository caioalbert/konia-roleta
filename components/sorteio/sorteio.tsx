'use client'

import { ArrowUpRight, Maximize, Shuffle, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { embaralhar, inteiroSeguro, sorteiaPorChance } from '@/lib/sorteio/aleatorio'
import { calculaChances, type ChancesFixas, defineChance } from '@/lib/sorteio/chances'
import type { Koniano } from '@/lib/sorteio/koniano'
import { desenhaRoda, fatias, pintaRoda, VOLTA } from '@/lib/sorteio/roda'
import { fanfarra, preparaSom, tique } from '@/lib/sorteio/som'
import css from './sorteio.module.css'

const CHAVE = 'konia-sorteio'
const CONVITE = 'Adicione os participantes, gire a roleta e descubra o vencedor.\nSorteio com aleatoriedade criptográfica.'
// nomes fictícios, só para a página abrir com a roleta cheia
const EXEMPLO = [
  'Ana Souza',
  'Bruno Lima',
  'Carla Mendes',
  'Diego Rocha',
  'Eduarda Alves',
  'Felipe Costa',
  'Gabriela Nunes',
  'Henrique Dias',
  'Isabela Martins',
  'João Pereira',
]

interface Vencedor {
  nome: string
  em: number
}
const INICIAL = {
  nomes: EXEMPLO.join('\n'),
  vencedores: [] as Vencedor[],
  remover: false,
  som: true,
  chamada: 'Quem leva hoje?',
  duracao: 6,
  passeio: true,
  confete: true,
  chances: {} as ChancesFixas,
}
type Estado = typeof INICIAL

const separa = (texto: string) =>
  texto
    .split('\n')
    .map((s) => s.replace(/\t+/g, ' ').trim())
    .filter(Boolean)

const emPorcento = (valor: number, casas = 1) => valor.toLocaleString('pt-BR', { maximumFractionDigits: casas })
const temFixa = (nomes: string[], fixas: ChancesFixas) => nomes.some((n) => Object.hasOwn(fixas, n))

const animaQuadros = (segundos: number, quadro: (k: number) => void) =>
  new Promise<void>((ok) => {
    const inicio = performance.now()
    const passo = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - inicio) / 1000 / segundos))
      quadro(k)
      if (k < 1) requestAnimationFrame(passo)
      else ok()
    }
    requestAnimationFrame(passo)
  })

const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
// tempo do nome em destaque e da volta ao lugar (este casa com a transição de .palco)
const DESTAQUE = 3600
const VOLTA_AO_LUGAR = 900

interface CampoChanceProps {
  nome: string
  chance: number
  disabled: boolean
  aoDefinir: (valor: number) => void
}

function CampoChance({ nome, chance, disabled, aoDefinir }: CampoChanceProps) {
  // o que está sendo digitado só vale ao sair do campo: recalcular a cada tecla atrapalharia
  const [rascunho, setRascunho] = useState<string | null>(null)
  const confirma = () => {
    if (rascunho?.trim() && Number.isFinite(Number(rascunho))) aoDefinir(Number(rascunho))
    setRascunho(null)
  }
  return (
    <input
      type="number"
      min={0}
      max={100}
      step="any"
      aria-label={`Chance de ${nome}, em porcentagem`}
      disabled={disabled}
      value={rascunho ?? Number(chance.toFixed(2))}
      onChange={(e) => setRascunho(e.target.value)}
      onBlur={confirma}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

export function Sorteio() {
  const [est, setEst] = useState<Estado>(INICIAL)
  const [lido, setLido] = useState(false)
  const [girando, setGirando] = useState(false)
  const [vencedor, setVencedor] = useState<string | null>(null)
  const [foco, setFoco] = useState(false)
  const [recado, setRecado] = useState(CONVITE)
  const [aba, setAba] = useState<'participantes' | 'configuracoes'>('participantes')
  const [apagada, setApagada] = useState<string | null>(null)
  const [cheia, setCheia] = useState(false)

  const palco = useRef<HTMLDivElement>(null)
  const disco = useRef<HTMLDivElement>(null)
  const roda = useRef<HTMLCanvasElement>(null)
  const cena = useRef<HTMLCanvasElement>(null)
  const fala = useRef<HTMLDivElement>(null)
  const pino = useRef<SVGSVGElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const koniano = useRef<Koniano | null>(null)
  const arte = useRef<HTMLCanvasElement | null>(null)
  const angulo = useRef(0)
  const ocupado = useRef(false)
  // as animações duram segundos: leem daqui o valor atual, não o do clique
  const atual = useRef(est)
  atual.current = est

  const nomes = useMemo(() => separa(est.nomes), [est.nomes])
  const chances = useMemo(() => calculaChances(nomes, est.chances), [nomes, est.chances])
  const personalizada = temFixa(nomes, est.chances)
  const muda = useCallback((parte: Partial<Estado>) => setEst((e) => ({ ...e, ...parte })), [])

  // ---------------- dados guardados só neste navegador
  useEffect(() => {
    try {
      muda(JSON.parse(localStorage.getItem(CHAVE) ?? '{}'))
    } catch {
      // sem armazenamento, a página funciona igual
    }
    setLido(true)
  }, [muda])
  useEffect(() => {
    if (!lido) return // não sobrescreve o que estava salvo com o exemplo
    try {
      localStorage.setItem(CHAVE, JSON.stringify(est))
    } catch {
      // idem
    }
  }, [est, lido])

  // ---------------- roda
  useEffect(() => {
    const tela = roda.current!
    const pinta = () => {
      const px = Math.round(tela.clientWidth * Math.min(devicePixelRatio * 1.5, 2)) // folga para a ampliação
      if (!px) return
      arte.current = pintaRoda(nomes, chances, px, getComputedStyle(tela).fontFamily)
      desenhaRoda(tela, arte.current, angulo.current)
    }
    angulo.current = 0
    const olho = new ResizeObserver(pinta)
    olho.observe(tela)
    void document.fonts.ready.then(pinta)
    return () => olho.disconnect()
  }, [nomes, chances])

  // ---------------- personagem: baixado depois da página, para o sorteio abrir rápido
  useEffect(() => {
    let vivo = true
    void import('@/lib/sorteio/koniano').then(({ criaKoniano }) => {
      if (!vivo) return
      koniano.current = criaKoniano({
        palco: palco.current!,
        disco: disco.current!,
        tela: cena.current!,
        fala: fala.current!,
        calmo: matchMedia('(prefers-reduced-motion: reduce)').matches,
        passeia: () => atual.current.passeio && !ocupado.current,
      })
    })
    return () => {
      vivo = false
      koniano.current?.descarta()
      koniano.current = null
    }
  }, [])

  // ---------------- aproximação: leva a roleta ampliada para o centro da janela
  useEffect(() => {
    const p = palco.current!
    const d = disco.current!
    if (!foco) {
      p.style.transform = ''
      return
    }
    const enquadra = () => {
      const { clientWidth: larg, clientHeight: alt } = document.documentElement
      const D = d.offsetWidth
      const x = d.offsetLeft + D / 2
      const y = d.offsetTop + D / 2
      const escala = Math.min(1.6, (Math.min(larg, alt) * 0.92) / D)
      const dx = larg / 2 - (p.offsetLeft - scrollX + x)
      const dy = alt / 2 - (p.offsetTop - scrollY + y)
      p.style.transformOrigin = `${x}px ${y}px`
      p.style.transform = `translate(${dx}px, ${dy}px) scale(${escala})`
    }
    enquadra()
    addEventListener('resize', enquadra)
    addEventListener('scroll', enquadra)
    return () => {
      removeEventListener('resize', enquadra)
      removeEventListener('scroll', enquadra)
    }
  }, [foco])

  // ---------------- sorteio
  const sortear = useCallback(async () => {
    if (ocupado.current) return
    const lista = separa(atual.current.nomes)
    if (lista.length < 2) {
      setRecado('Coloque pelo menos dois nomes na lista para sortear.')
      setAba('participantes')
      campo.current?.focus()
      return
    }
    ocupado.current = true
    setGirando(true)
    setVencedor(null)
    setRecado('Girando a roleta…')
    preparaSom()
    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches

    setFoco(true)

    // o resultado sai antes do giro; a animação só o revela
    const comChances = temFixa(lista, atual.current.chances)
    const daLista = calculaChances(lista, atual.current.chances)
    const i = comChances ? sorteiaPorChance(daLista) : inteiroSeguro(lista.length)
    const nome = lista[i]
    const fatiaDele = fatias(daLista)[i]
    // o personagem é enfeite: se ele falhar, o sorteio segue
    await koniano.current?.puxa().catch(console.error)

    const noPonteiro = fatiaDele.inicio + (0.5 + (Math.random() - 0.5) * 0.7) * fatiaDele.tamanho
    const falta = (((-noPonteiro - angulo.current) % VOLTA) + VOLTA) % VOLTA
    const de = angulo.current
    const { duracao } = atual.current
    const delta = falta + VOLTA * (calmo ? 0 : Math.round(duracao * 0.9))
    const pinos = Math.min(lista.length, 40)
    let fatia = Math.floor((angulo.current / VOLTA) * pinos)
    let batida = 0
    await animaQuadros(calmo ? 0.5 : duracao, (k) => {
      angulo.current = de + delta * (1 - (1 - k) ** 3.4)
      const agora = Math.floor((angulo.current / VOLTA) * pinos)
      if (agora !== fatia) {
        fatia = agora
        batida = 1
        if (atual.current.som) tique()
      }
      batida *= 0.82
      if (pino.current) pino.current.style.transform = `translateX(-50%) rotate(${k < 1 ? batida * 14 : 0}deg)`
      if (roda.current && arte.current) desenhaRoda(roda.current, arte.current, angulo.current)
    })

    setVencedor(nome)
    setRecado(`Parabéns, ${nome}! Sorteio entre ${lista.length} participantes${comChances ? ', com chances personalizadas' : ''}.`)
    setEst((e) => ({ ...e, vencedores: [{ nome, em: Date.now() }, ...e.vencedores] }))
    if (atual.current.som) fanfarra()
    await Promise.all([koniano.current?.comemora(atual.current.confete).catch(console.error), pausa(DESTAQUE)])
    setFoco(false)
    await pausa(calmo ? 0 : VOLTA_AO_LUGAR)

    if (atual.current.remover) {
      const k = lista.indexOf(nome) // nomes repetidos: sai só um
      muda({ nomes: lista.filter((_, j) => j !== k).join('\n') })
    }
    ocupado.current = false
    setGirando(false)
  }, [muda])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || (e.target as Element).closest('input,textarea,button')) return
      e.preventDefault()
      void sortear()
    }
    const mudouTela = () => setCheia(Boolean(document.fullscreenElement))
    addEventListener('keydown', tecla)
    document.addEventListener('fullscreenchange', mudouTela)
    return () => {
      removeEventListener('keydown', tecla)
      document.removeEventListener('fullscreenchange', mudouTela)
    }
  }, [sortear])

  const alternaTela = async () => {
    try {
      await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())
    } catch {
      setRecado('Este navegador não permitiu a tela cheia.')
    }
  }
  const podeDesfazer = Boolean(apagada) && !est.nomes.trim()
  const limpar = () => {
    muda({ nomes: podeDesfazer ? apagada! : '' })
    setApagada(podeDesfazer ? null : est.nomes)
  }

  const palavras = (est.chamada.trim() || INICIAL.chamada).split(' ')
  const ultima = palavras.pop()
  const chance = nomes.length ? emPorcento(100 / nomes.length, nomes.length > 99 ? 2 : 1) : '0'

  return (
    <div className={css.pagina}>
      <header className={css.topo}>
        <img src="/logo-konia.png" alt="Konia" width={94} height={34} />
        <p className={css.etiqueta}>Sorteio interno</p>
        <button type="button" className={css.botao} aria-pressed={est.som} onClick={() => muda({ som: !est.som })}>
          {est.som ? <Volume2 /> : <VolumeX />}
          <span>{est.som ? 'Som ligado' : 'Som desligado'}</span>
        </button>
        <button type="button" className={css.botao} onClick={alternaTela}>
          <Maximize />
          <span>{cheia ? 'Sair da tela cheia' : 'Tela cheia'}</span>
        </button>
      </header>

      <main className={css.grade}>
        <section className={css.esquerda}>
          <h1 className={css.titulo}>
            {vencedor ? (
              <>
                <b>{vencedor}</b> leva!
              </>
            ) : (
              <>
                {palavras.join(' ')} <b>{ultima}</b>
              </>
            )}
          </h1>
          <p className={css.sub} role="status">
            {recado}
          </p>

          <div ref={palco} className={css.palco}>
            <div
              ref={disco}
              className={css.disco}
              onClick={(e) => {
                if (!koniano.current?.toque(e.clientX, e.clientY)) void sortear()
              }}
            >
              <canvas ref={roda} className={css.roda} role="img" aria-label={`Roleta com ${nomes.length} participantes`} />
              <svg ref={pino} className={css.pino} viewBox="0 0 30 44" aria-hidden="true">
                <path d="M15 43 4.5 21A13 13 0 1 1 25.5 21Z" fill="#172337" stroke="#fff" strokeWidth="1.5" />
                <circle cx="15" cy="14" r="5" fill="#9bd33c" />
              </svg>
              <button
                type="button"
                className={css.girar}
                aria-label="Girar roleta"
                aria-keyshortcuts="Space"
                title="Girar roleta (Espaço)"
                disabled={girando}
                onClick={(e) => {
                  e.stopPropagation()
                  void sortear()
                }}
              >
                <img src="/konia-mark.png" alt="" draggable={false} className={css.marcaCentro} />
              </button>
            </div>
            <canvas ref={cena} className={css.cena} aria-hidden="true" />
            <div ref={fala} className={css.fala} aria-hidden="true" />
          </div>
          <p className={css.conta}>
            <span>
              <b>{nomes.length}</b> na roleta
            </span>
            <span>
              {personalizada ? (
                <b>Chances personalizadas</b>
              ) : (
                <>
                  Chance de <b>{chance}%</b> cada
                </>
              )}
            </span>
          </p>
        </section>

        <aside className={css.lado}>
          <div className={css.abas} role="tablist">
            <button
              type="button"
              role="tab"
              id="aba-p"
              aria-controls="painel-p"
              aria-selected={aba === 'participantes'}
              onClick={() => setAba('participantes')}
            >
              Participantes
            </button>
            <button
              type="button"
              role="tab"
              id="aba-c"
              aria-controls="painel-c"
              aria-selected={aba === 'configuracoes'}
              onClick={() => setAba('configuracoes')}
            >
              Configurações
            </button>
          </div>

          <div className={css.cartao} id="painel-p" role="tabpanel" aria-labelledby="aba-p" hidden={aba !== 'participantes'}>
            <div className={css.linha}>
              <h2>
                <label htmlFor="nomes">Lista de participantes</label>
              </h2>
              <span className={css.selo}>{nomes.length === 1 ? '1 pessoa' : `${nomes.length} pessoas`}</span>
            </div>
            <textarea
              ref={campo}
              id="nomes"
              className={css.nomes}
              spellCheck={false}
              aria-describedby="dica"
              disabled={girando}
              value={est.nomes}
              onChange={(e) => {
                muda({ nomes: e.target.value })
                setApagada(null)
              }}
            />
            <p id="dica" className={css.dica}>
              Um nome por linha. Cole direto de uma planilha.
            </p>
            <div className={css.dois}>
              <button
                type="button"
                className={css.botao}
                disabled={girando}
                onClick={() => muda({ nomes: embaralhar(nomes).join('\n') })}
              >
                <Shuffle /> Embaralhar
              </button>
              <button type="button" className={css.botao} disabled={girando} onClick={limpar}>
                <Trash2 /> {podeDesfazer ? 'Desfazer' : 'Limpar'}
              </button>
            </div>
            <label className={css.marca}>
              <input type="checkbox" checked={est.remover} onChange={(e) => muda({ remover: e.target.checked })} />
              Remover o vencedor da roleta após o sorteio
            </label>
            <button type="button" className={css.sortear} disabled={girando} onClick={() => void sortear()}>
              Sortear agora
              <span>
                <ArrowUpRight />
              </span>
            </button>
          </div>

          <div className={css.cartao} id="painel-c" role="tabpanel" aria-labelledby="aba-c" hidden={aba !== 'configuracoes'}>
            <h2>Configurações</h2>
            <label className={css.campo}>
              Título da página
              <input type="text" maxLength={40} value={est.chamada} onChange={(e) => muda({ chamada: e.target.value })} />
            </label>
            <label className={css.campo}>
              <span>
                Duração do giro <output>{est.duracao} s</output>
              </span>
              <input
                type="range"
                min={3}
                max={15}
                value={est.duracao}
                onChange={(e) => muda({ duracao: Number(e.target.value) })}
              />
            </label>
            <label className={css.marca}>
              <input type="checkbox" checked={est.passeio} onChange={(e) => muda({ passeio: e.target.checked })} />
              Koniano passeia enquanto espera
            </label>
            <label className={css.marca}>
              <input type="checkbox" checked={est.confete} onChange={(e) => muda({ confete: e.target.checked })} />
              Soltar confete para o vencedor
            </label>

            <div className={css.linha}>
              <h2>Chance de cada um</h2>
              {personalizada && (
                <button type="button" className={css.botao} disabled={girando} onClick={() => muda({ chances: {} })}>
                  Igualar
                </button>
              )}
            </div>
            <p className={css.dica}>Mude a porcentagem de quem quiser: as demais se ajustam para somar 100%.</p>
            <ul className={css.chances}>
              {nomes.map((nome, i) => (
                <li key={`${i}-${nome}`} data-fixa={Object.hasOwn(est.chances, nome)}>
                  <span>{nome}</span>
                  <CampoChance
                    nome={nome}
                    chance={chances[i]}
                    disabled={girando}
                    aoDefinir={(valor) => muda({ chances: defineChance(nomes, est.chances, nome, valor) })}
                  />
                  %
                </li>
              ))}
            </ul>
          </div>

          <div className={css.cartao}>
            <div className={css.linha}>
              <h2>Vencedores</h2>
              {est.vencedores.length > 0 && (
                <button type="button" className={css.botao} onClick={() => muda({ vencedores: [] })}>
                  Limpar
                </button>
              )}
            </div>
            {est.vencedores.length ? (
              <ol className={css.lista}>
                {est.vencedores.map((v) => (
                  <li key={v.em}>
                    <span>{v.nome}</span>
                    <time dateTime={new Date(v.em).toISOString()}>
                      {new Date(v.em).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={css.vazio}>Nenhum sorteio realizado ainda.</p>
            )}
          </div>
        </aside>
      </main>

      <div className={css.veu} data-ativo={foco} aria-hidden="true" />
      {/* leitores de tela já ouvem o resultado pelo role="status" */}
      {foco && vencedor && (
        <div className={css.ganhador} aria-hidden="true">
          <span>Temos um vencedor</span>
          <b>{vencedor}</b>
        </div>
      )}
    </div>
  )
}
