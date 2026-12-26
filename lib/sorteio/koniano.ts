// O personagem: um canvas 3D transparente por cima da roleta.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const MODELO = '/koniano.glb'
// medidas em relação ao diâmetro da roleta: neste ponto a mão dele alcança a borda direita
const ESCALA = 0.455,
  LUGAR = 0.305,
  PE = 0.468
const FALAS = {
  oi: 'Oi! Bora sortear?',
  puxa: 'Lá vai!',
  toque: ['Faz cócegas!', 'Quem será que leva?', 'Tô de olho na roleta!'],
}

// O modelo veio com os polegares para fora e as palmas para a frente. Só as mãos abaixadas
// são corrigidas: nas erguidas o mesmo giro estragaria o gesto.
const GIRO_PUNHO = THREE.MathUtils.degToRad(110)
const MAOS_ABAIXADAS: Record<string, ('L' | 'R')[]> = {
  Parado: ['L', 'R'],
  Andar: ['L', 'R'],
  Aceno: ['R'],
  Falar: ['R'],
  Puxar: ['R'],
}

function corrigePunhos(clipe: THREE.AnimationClip) {
  const eixo = new THREE.Vector3(0, 1, 0)
  for (const mao of MAOS_ABAIXADAS[clipe.name] ?? []) {
    const trilha = clipe.tracks.find((t) => t.name === `Hand${mao}.quaternion`)
    if (!trilha) continue
    const giro = new THREE.Quaternion().setFromAxisAngle(eixo, mao === 'L' ? GIRO_PUNHO : -GIRO_PUNHO)
    const pose = new THREE.Quaternion()
    // cópia: o loader pode reaproveitar os mesmos valores em mais de uma animação
    trilha.values = trilha.values.slice()
    for (let i = 0; i < trilha.values.length; i += 4) {
      pose.fromArray(trilha.values, i).multiply(giro).toArray(trilha.values, i)
    }
  }
}

export interface Koniano {
  /** Vai até a borda, puxa, e devolve o controle no instante em que a roda deve começar a girar. */
  puxa(): Promise<void>
  comemora(comConfete: boolean): Promise<void>
  /** Clique em cima dele: responde e avisa a página para não girar a roda. */
  toque(x: number, y: number): boolean
  descarta(): void
}

interface Opcoes {
  palco: HTMLElement
  disco: HTMLElement
  tela: HTMLCanvasElement
  fala: HTMLElement
  /** Pessoa pediu menos movimento no sistema: sem caminhada, pulo ou confete. */
  calmo: boolean
  passeia: () => boolean
}

type Tarefa = (dt: number) => boolean

export function criaKoniano({ palco, disco, tela, fala, calmo, passeia }: Opcoes): Koniano {
  const nada: Koniano = { puxa: async () => {}, comemora: async () => {}, toque: () => false, descarta: () => {} }
  let renderer: THREE.WebGLRenderer
  // sem WebGL o sorteio continua funcionando, só que sem o personagem
  try {
    renderer = new THREE.WebGLRenderer({ canvas: tela, alpha: true, antialias: true })
  } catch {
    tela.hidden = true
    return nada
  }
  // folga de resolução: a página amplia este canvas durante o giro
  renderer.setPixelRatio(Math.min(devicePixelRatio * 1.5, 2))

  const cena = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(20, 1, 0.1, 40)
  // a textura já traz a luz pintada: ambiente forte e pouca direcional
  cena.add(new THREE.AmbientLight(0xffffff, 2.6))
  const sol = new THREE.DirectionalLight(0xffffff, 1.1)
  sol.position.set(-1.5, 3, 3)
  cena.add(sol)
  const gato = new THREE.Group()
  gato.visible = false
  cena.add(gato)

  // sombra pintada: não há chão, só a página atrás
  const s = document.createElement('canvas')
  s.width = s.height = 128
  const c = s.getContext('2d')!,
    gr = c.createRadialGradient(64, 64, 4, 64, 64, 64)
  gr.addColorStop(0, 'rgba(10,16,28,.75)')
  gr.addColorStop(0.5, 'rgba(10,16,28,.45)')
  gr.addColorStop(1, 'rgba(10,16,28,0)')
  c.fillStyle = gr
  c.fillRect(0, 0, 128, 128)
  const manchaDeSombra = new THREE.CanvasTexture(s)
  function criaSombra(largura: number, fundura: number, forca: number) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(largura, fundura).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: manchaDeSombra, transparent: true, depthWrite: false }),
    )
    m.position.y = 0.002
    m.visible = false
    cena.add(m) // fora do gato: não pode subir junto quando ele pula
    return { m, forca }
  }
  // uma larga para o corpo e uma escura sob cada tênis, que é o que o prende ao chão
  const sombraCorpo = criaSombra(1, 0.95, 0.6),
    sombrasPes = (['L', 'R'] as const).map((l) => ({ ...criaSombra(0.42, 0.6, 1), osso: `Toes${l}`, chao: 0 }))
  const pe = new THREE.Vector3()
  function moveSombras() {
    let maisBaixo = Infinity
    for (const p of sombrasPes) {
      ossos[p.osso].getWorldPosition(pe)
      const altura = Math.max(0, pe.y - p.chao)
      maisBaixo = Math.min(maisBaixo, altura)
      // quanto mais alto o pé, mais fraca a sombra
      p.m.material.opacity = p.forca * Math.max(0, 1 - altura / 0.12)
      p.m.position.x = pe.x - cena.position.x
      p.m.position.z = pe.z
      p.m.visible = gato.visible
    }
    sombraCorpo.m.material.opacity = sombraCorpo.forca * Math.max(0.35, 1 - maisBaixo / 0.4)
    sombraCorpo.m.position.x = gato.position.x
    sombraCorpo.m.position.z = 0.05
    sombraCorpo.m.visible = gato.visible
  }

  // ---------------- confete
  const N = 130,
    cores = [0x2854cb, 0x9bd33c, 0x172337, 0xf3a712]
  const confete = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.045, 0.026),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    N,
  )
  const papel = Array.from({ length: N }, (_, i) => {
    confete.setColorAt(i, new THREE.Color(cores[i % 4]))
    return { p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), g: Math.random() * 6 }
  })
  confete.frustumCulled = false
  confete.visible = false
  cena.add(confete)
  const aux = new THREE.Object3D()
  function moveConfete(dt: number) {
    let algum = false
    papel.forEach((k, i) => {
      if (k.p.y > -0.6) {
        algum = true
        k.v.y = Math.max(k.v.y - dt * 2.2, -1.1)
        k.v.x *= 1 - dt * 0.8
        k.p.addScaledVector(k.v, dt)
        k.p.x += Math.sin(tempo * 3 + k.g) * dt * 0.2
      }
      aux.position.copy(k.p)
      aux.rotation.set(tempo * 5 + k.g, k.g, tempo * 2 + k.g)
      aux.updateMatrix()
      confete.setMatrixAt(i, aux.matrix)
    })
    confete.instanceMatrix.needsUpdate = true
    confete.visible = algum
  }

  // ---------------- tempo da cena (pausa junto quando a aba some)
  const esperas: { t: number; ok: () => void }[] = [],
    tarefas = new Set<Tarefa>()
  let tempo = 0
  const espera = (t: number) => new Promise<void>((ok) => esperas.push({ t, ok }))
  const faz = (f: Tarefa) =>
    new Promise<void>((ok) => {
      const k: Tarefa = (dt) => {
        if (!f(dt)) return false
        tarefas.delete(k)
        ok()
        return true
      }
      tarefas.add(k)
    })
  const suave = (t: number) => t * t * (3 - 2 * t)

  // ---------------- animações
  let mixer: THREE.AnimationMixer,
    atual: THREE.AnimationAction | undefined,
    livre = false,
    ordem = 0
  const acoes: Record<string, THREE.AnimationAction> = {},
    ossos: Record<string, THREE.Bone> = {}
  function anima(nome: string, { uma = false, ritmo = 1, passagem = 0.25 } = {}) {
    const a = acoes[nome]
    a.timeScale = ritmo
    if (a === atual) return a.getClip().duration / ritmo
    a.reset().setLoop(uma ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    a.clampWhenFinished = true
    a.fadeIn(atual ? passagem : 0).play()
    atual?.fadeOut(passagem)
    atual = a
    return a.getClip().duration / ritmo
  }
  let giroAtual = 0
  function vira(alvo: number, dur = 0.35) {
    const este = ++giroAtual,
      de = gato.rotation.y // um giro novo cancela o anterior
    let t = 0
    return faz((dt) => {
      if (este !== giroAtual) return true
      t = Math.min(1, t + dt / dur)
      gato.rotation.y = de + (alvo - de) * suave(t)
      return t === 1
    })
  }
  // ordem: quem manda por último vale; um passeio em curso é abandonado quando o sorteio começa
  async function vaiAte(x: number, ritmo: number, minha: number) {
    const lado = Math.sign(x - gato.position.x)
    if (Math.abs(x - gato.position.x) < 0.01) return
    anima('Andar', { ritmo })
    const virada = vira((lado * Math.PI) / 2, 0.25)
    // velocidade casada com o passo, para o tênis não deslizar
    await faz((dt) => {
      if (minha !== ordem) return true
      const falta = x - gato.position.x,
        anda = 0.23 * ritmo * dt
      gato.position.x = Math.abs(falta) <= anda ? x : gato.position.x + lado * anda
      return gato.position.x === x
    })
    await virada
  }
  let falando = 0
  function diz(texto: string, seg = 2.5) {
    fala.textContent = texto
    fala.classList.add('on')
    falando = seg
  }

  // ---------------- olhar
  const olho = { x: 0, y: 0, ax: 0, ay: 0, f: 0, roda: false }
  const v = new THREE.Vector3(),
    q1 = new THREE.Quaternion(),
    q2 = new THREE.Quaternion()
  let cima: THREE.Vector3, lado: THREE.Vector3, pescoco: THREE.Vector3
  const mouse = (e: PointerEvent) => {
    const m = noCanvas(e.clientX, e.clientY),
      p = naTela(v.set(gato.position.x, 0.7, 0))
    olho.ax = THREE.MathUtils.clamp((m.x - p.x) / 350, -1, 1)
    olho.ay = THREE.MathUtils.clamp((m.y - p.y) / 350, -1, 1)
  }
  // O mixer só reescreve um osso quando o valor da animação muda. Sem devolver a pose
  // dele antes de cada quadro, o desvio do olhar se somaria até o olho sumir.
  const desviados: { osso: THREE.Bone; pose: THREE.Quaternion }[] = []
  const devolve = () => {
    for (const d of desviados) d.osso.quaternion.copy(d.pose)
  }
  function segue(dt: number) {
    for (const d of desviados) d.pose.copy(d.osso.quaternion)
    const k = Math.min(1, dt * 6),
      ax = olho.roda ? -0.9 : olho.ax,
      ay = olho.roda ? -1 : olho.ay
    olho.f += ((livre || olho.roda ? 1 : 0) - olho.f) * k
    olho.x += (ax - olho.x) * k
    olho.y += (ay - olho.y) * k
    q1.setFromAxisAngle(cima, olho.x * 0.15 * olho.f).multiply(q2.setFromAxisAngle(lado, olho.y * 0.08 * olho.f))
    ossos.EyeL.quaternion.premultiply(q1)
    ossos.EyeR.quaternion.premultiply(q1)
    ossos.Head.quaternion.premultiply(q1.setFromAxisAngle(pescoco, olho.x * 0.32 * olho.f))
  }

  // ---------------- enquadramento: 1 unidade = altura do gato, presa ao tamanho da roleta
  let px = 240,
    centroX = 0,
    inicioX = -3
  function naTela(p: THREE.Vector3) {
    const q = p.clone().project(camera)
    return { x: ((q.x + 1) / 2) * tela.clientWidth, y: ((1 - q.y) / 2) * tela.clientHeight }
  }
  /** Ponto da janela em pixels do canvas, descontada a ampliação do palco durante o giro. */
  function noCanvas(x: number, y: number) {
    const r = tela.getBoundingClientRect(),
      escala = r.width / tela.clientWidth || 1
    return { x: (x - r.left) / escala, y: (y - r.top) / escala }
  }
  function ajusta() {
    // offset*, e não getBoundingClientRect: estas medidas ignoram a ampliação do palco
    const D = disco.offsetWidth,
      discoX = disco.offsetLeft,
      discoY = disco.offsetTop
    if (!D) return
    px = D * ESCALA
    // o canvas vai até a borda esquerda da página, para ele entrar de fora
    const esq = palco.offsetLeft,
      larg = esq + discoX + D + Math.min(70, innerWidth - (esq + discoX + D)),
      sobeC = 90,
      alt = D + sobeC + 40
    Object.assign(tela.style, { left: `${-esq}px`, top: `${discoY - sobeC}px`, width: `${larg}px`, height: `${alt}px` })
    renderer.setSize(larg, alt, false)
    const peY = sobeC + D / 2 + D * PE,
      tg = Math.tan(THREE.MathUtils.degToRad(10))
    const cy = (peY - alt / 2) / px
    camera.aspect = larg / alt
    camera.position.set(0, cy, alt / px / 2 / tg)
    camera.lookAt(0, cy, 0)
    camera.updateProjectionMatrix()
    // origem no centro da roleta
    centroX = (esq + discoX + D / 2 - larg / 2) / px
    inicioX = -larg / 2 / px - 0.4 - centroX
    cena.position.x = centroX
    cena.updateMatrixWorld(true)
  }
  const destino = LUGAR / ESCALA // em unidades do gato, a partir do centro da roleta

  // ---------------- roteiro
  async function entra() {
    const minha = ++ordem
    gato.visible = true
    if (calmo) {
      gato.position.x = destino
      anima('Parado')
      livre = true
      return
    }
    gato.position.x = Math.max(inicioX, destino - 3.2)
    gato.rotation.y = Math.PI / 2
    await vaiAte(destino, 2.6, minha)
    if (minha !== ordem) return
    anima('Aceno')
    await vira(0, 0.4)
    livre = true
    diz(FALAS.oi, 3)
    await espera(3)
    if (minha === ordem) anima('Parado')
    vagueia()
  }
  let vagando = false,
    descartado = false
  const observador = new ResizeObserver(ajusta)
  async function vagueia() {
    if (vagando || calmo) return
    vagando = true
    while (!descartado) {
      await espera(11 + Math.random() * 6)
      if (!livre || !passeia()) continue
      const minha = ++ordem
      await vaiAte(-destino, 1.9, minha)
      if (minha !== ordem) continue
      anima('Aceno')
      await vira(0)
      await espera(2.6)
      if (minha !== ordem) continue
      await vaiAte(destino, 1.9, minha)
      if (minha !== ordem) continue
      anima('Parado')
      await vira(0)
    }
  }

  const pronto = (async () => {
    const carrega = new GLTFLoader()
    // texturas por <img> em vez de fetch(blob:), que políticas de segurança de sites costumam barrar
    carrega.register((parser) => {
      parser.textureLoader = new THREE.TextureLoader(parser.options.manager)
      return { name: 'texturas-por-img' }
    })
    const gltf = await carrega.loadAsync(MODELO)
    if (descartado) return false // a página foi fechada durante o download
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Bone) ossos[o.name] = o
      if (o instanceof THREE.Mesh) o.frustumCulled = false // o corpo sai do lugar pelos ossos
    })
    gato.add(gltf.scene)
    gato.updateMatrixWorld(true)
    for (const p of sombrasPes) p.chao = ossos[p.osso].getWorldPosition(pe).y
    // eixos do rosto na pose original, em que a cabeça é inclinada 15 graus
    const inv = ossos.Head.getWorldQuaternion(new THREE.Quaternion()).invert()
    cima = new THREE.Vector3(-0.267, 0.963, 0).applyQuaternion(inv)
    lado = new THREE.Vector3(0.963, 0.267, 0).applyQuaternion(inv)
    pescoco = new THREE.Vector3(0, 1, 0).applyQuaternion(ossos.Head.parent!.getWorldQuaternion(new THREE.Quaternion()).invert())
    for (const o of ['EyeL', 'EyeR', 'Head']) desviados.push({ osso: ossos[o], pose: ossos[o].quaternion.clone() })
    mixer = new THREE.AnimationMixer(gltf.scene)
    for (const k of gltf.animations) {
      corrigePunhos(k)
      acoes[k.name] = mixer.clipAction(k)
    }
    ajusta()
    // só depois do enquadramento: com a câmera ainda na origem a projeção dá NaN,
    // que fica preso no olhar e faz a cabeça sumir
    addEventListener('pointermove', mouse)
    observador.observe(document.body)
    const relogio = new THREE.Clock()
    renderer.setAnimationLoop(() => {
      const dt = Math.min(relogio.getDelta(), 0.1)
      tempo += dt
      for (const k of [...esperas])
        if ((k.t -= dt) <= 0) {
          esperas.splice(esperas.indexOf(k), 1)
          k.ok()
        }
      for (const f of [...tarefas]) f(dt)
      devolve()
      mixer.update(dt)
      moveSombras()
      segue(dt)
      moveConfete(dt)
      if (falando > 0 && (falando -= dt) <= 0) fala.classList.remove('on')
      const p = naTela(v.set(gato.position.x + centroX, 1.03, 0)),
        ox = tela.offsetLeft,
        W = palco.clientWidth
      fala.style.transform = `translate(${Math.min(Math.max(0, p.x + ox - fala.offsetWidth / 2), W - fala.offsetWidth)}px,${p.y + tela.offsetTop - fala.offsetHeight - 6}px)`
      renderer.render(cena, camera)
    })
    entra()
    return true
  })().catch((e) => {
    console.error('Koniano não carregou:', e)
    tela.hidden = true
    return false
  })
  let carregou = false
  pronto.then((ok) => {
    carregou = ok
  })

  return {
    async puxa() {
      if (!carregou || calmo) return
      const minha = ++ordem
      livre = false
      if (Math.abs(gato.position.x - destino) > 0.01) await vaiAte(destino, 4, minha)
      if (gato.rotation.y) await vira(0, 0.2)
      const dur = anima('Puxar', { uma: true, passagem: 0.2 })
      diz(FALAS.puxa, 1.2)
      await espera(0.74)
      ;(async () => {
        await espera(dur - 0.84)
        if (minha !== ordem) return
        anima('Assistir')
        olho.roda = true
        vira(-1.0, 0.5) // de lado para nós, de frente para o ponteiro
      })()
    },
    async comemora(comConfete) {
      if (!carregou) return
      const minha = ++ordem
      olho.roda = false
      if (calmo) {
        diz('Parabéns!', 3)
        return
      }
      if (comConfete)
        for (const k of papel) {
          k.p.set((Math.random() - 0.5) * 1.6, 1.9, 0.5 + Math.random() * 0.4)
          k.v.set((Math.random() - 0.5) * 2.6, Math.random() * 1.4, 0)
        }
      anima('Comemorar')
      vira(0, 0.3)
      diz('Parabéns!', 3)
      await espera(2.8)
      livre = true
      // segue pulando mais um pouco, sem prender os botões
      espera(1.1).then(() => {
        if (minha === ordem) anima('Parado', { passagem: 0.4 })
      })
    },
    toque(x, y) {
      if (!carregou || !gato.visible) return false
      const m = noCanvas(x, y),
        p = naTela(v.set(gato.position.x + centroX, 0.5, 0))
      if (Math.abs(m.x - p.x) > px * 0.24 || Math.abs(m.y - p.y) > px * 0.5) return false
      if (livre && atual !== acoes.Andar) {
        const minha = ++ordem
        diz(FALAS.toque[minha % FALAS.toque.length])
        anima(minha % 2 ? 'Aceno' : 'Falar')
        espera(2.8).then(() => {
          if (minha === ordem) anima('Parado')
        })
      }
      return true
    },
    descarta() {
      descartado = true
      ordem++
      removeEventListener('pointermove', mouse)
      observador.disconnect()
      renderer.setAnimationLoop(null)
      cena.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
          for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) t?.dispose()
          m.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
