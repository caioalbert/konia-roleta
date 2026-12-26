let audio: AudioContext | undefined

/** Navegadores só liberam áudio dentro de um clique; chame no começo do sorteio. */
export function preparaSom() {
  audio ??= new AudioContext()
  void audio.resume()
}

export function toca(freq: number, dur: number, vol = 0.12, tipo: OscillatorType = 'triangle', atraso = 0) {
  if (!audio) return
  const o = audio.createOscillator()
  const g = audio.createGain()
  const t = audio.currentTime + atraso
  o.type = tipo
  o.frequency.value = freq
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(audio.destination)
  o.start(t)
  o.stop(t + dur)
}

export const tique = () => toca(1400, 0.04, 0.06, 'square')
export const fanfarra = () => [523, 659, 784, 1047].forEach((f, i) => toca(f, 0.35, 0.14, 'triangle', i * 0.11))
