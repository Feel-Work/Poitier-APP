// Rafraîchissement animé : on tire l'écran vers le bas (téléphone) ou on appuie sur F5 (PC).
// Une bande s'ouvre en haut de la page sur un ciel de nuit mat : le dragon (vidéo détourée,
// planche src/assets/dragon/atlas.webp + atlas.json) entre par la droite, attrape le ballon
// venu de la gauche et poursuit son vol jusqu'à sortir à gauche, une seule fois.
// Si les données ne sont pas encore rechargées, la bande reste ouverte sur le ciel seul.
// Maj+F5 et Ctrl+F5 restent un vrai rechargement de la page.
import { useEffect, useRef } from 'react'
import atlasUrl from '../assets/dragon/atlas.webp'
import meta from '../assets/dragon/atlas.json'

/** [x, y, l, h] dans la planche, puis [ox, oy, l, h] dans la vidéo d'origine (1280 px de large). */
type Piece = [number, number, number, number, number, number, number, number]
interface Meta {
  fps: number
  vw: number
  top: number
  bottom: number
  driftStart: number
  driftEnd: number
  frames: (Piece | null)[]
  ball: (Piece | null)[]
}
const M = meta as unknown as Meta

const STAGE = 120 // hauteur de la scène (px)
const OPEN = 120 // hauteur de la bande pendant le rafraîchissement
const TRIGGER = 78 // tirer au moins de ça pour lancer
const MAX_PULL = 150
const LAST = M.frames.length - 1

// Ballon : premières et dernières images où il vole seul, avant d'arriver dans les bras du dragon.
const BALL_FIRST = M.ball.findIndex(b => b !== null)
const BALL_LAST = M.ball.length - 1 - [...M.ball].reverse().findIndex(b => b !== null)
const LEAD_MAX = 16 // images au plus pour amener le ballon depuis le bord gauche
const CATCH_HOLD = [Math.max(0, BALL_FIRST - 6), BALL_LAST + 2] // pas de dérive pendant l'attrapé

let sheet: Promise<HTMLImageElement | null> | null = null
function loadSheet() {
  sheet ??= new Promise<HTMLImageElement | null>(ok => {
    const i = new Image()
    i.onload = () => ok(i)
    i.onerror = () => {
      sheet = null
      ok(null)
    }
    i.src = atlasUrl
  })
  return sheet
}

/** Part de la traversée « ajoutée » à la vidéo (0 → 1), à l'arrêt pendant que le dragon attrape le ballon. */
function drift(n: number) {
  const [h0, h1] = CATCH_HOLD
  const span = (a: number, b: number) => Math.max(0, Math.min(n, b) - a)
  const total = M.driftEnd - M.driftStart - (h1 - h0)
  const done = span(M.driftStart, h0) + span(h1, M.driftEnd)
  const u = Math.max(0, Math.min(1, done / Math.max(1, total)))
  return u
}

/** Ne pas tirer pour rafraîchir quand on touche un champ, une fenêtre ouverte ou une liste déjà défilée. */
function blocked(t: EventTarget | null) {
  const el = t as Element | null
  if (!el?.closest) return true
  if (el.closest('input, textarea, select, [contenteditable], [role="dialog"], dialog, .sheet-backdrop, .sheet-panel'))
    return true
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) if (n.scrollTop > 0) return true
  return false
}

export default function PullRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const band = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const refreshRef = useRef(onRefresh)
  refreshRef.current = onRefresh

  useEffect(() => {
    const box = band.current!
    const canvas = cv.current!
    const g = canvas.getContext('2d')!
    let state: 'idle' | 'pull' | 'run' | 'close' = 'idle'
    let raf = 0
    let t0 = 0
    let settled = false
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches

    const setH = (h: number, anim: boolean) => {
      box.classList.toggle('anim', anim)
      box.style.height = `${h}px`
    }
    const size = () => {
      const dpr = Math.min(3, devicePixelRatio || 1)
      const w = box.clientWidth || innerWidth
      if (canvas.width !== Math.round(w * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(STAGE * dpr)
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      return w
    }

    // Ciel de nuit mat : quelques étoiles fixes, très discrètes, et un filet de pelouse en bas.
    const sky = (W: number) => {
      g.clearRect(0, 0, W, STAGE)
      for (let i = 0, x = 23; x < W; i++) {
        x += 47 + ((i * 53) % 71)
        const y = 10 + ((i * 37) % 62)
        g.fillStyle = `rgba(248, 249, 250, ${0.1 + ((i * 7) % 5) * 0.035})`
        g.fillRect(x, y, i % 4 === 0 ? 1.6 : 1, i % 4 === 0 ? 1.6 : 1)
      }
      g.fillStyle = 'rgba(248, 249, 250, 0.07)'
      g.fillRect(0, STAGE - 1, W, 1)
    }

    const piece = (img: HTMLImageElement, p: Piece, X: (x: number) => number, Y: (y: number) => number, k: number) =>
      g.drawImage(img, p[0], p[1], p[2], p[3], X(p[4]), Y(p[5]), p[6] * k, p[7] * k)

    /** Image n de l'animation ; renvoie false quand le dragon est sorti à gauche. */
    const draw = (n: number, img: HTMLImageElement, still = false) => {
      const W = size()
      const k = (STAGE - 6) / (M.bottom - M.top)
      const vw = M.vw * k
      const D0 = W - vw // au départ, le bord droit de la vidéo colle au bord droit de l'écran
      const Y = (y: number) => 3 + (y - M.top) * k
      sky(W)
      if (n > LAST) return false
      const off = still ? (W - vw) / 2 : D0 * (1 - drift(n))
      const X = (x: number) => off + x * k
      const body = M.frames[n]
      if (body) piece(img, body, X, Y, k)

      // Ballon : suivi de la vidéo quand il est visible, et amené depuis le bord gauche avant.
      if (!still && BALL_FIRST >= 0 && n <= BALL_LAST) {
        const b = M.ball[n]
        if (b) piece(img, b, X, Y, k)
        else if (n < BALL_FIRST) {
          const f = M.ball[BALL_FIRST]!
          const f2 = M.ball[Math.min(BALL_LAST, BALL_FIRST + 1)]!
          const offF = D0 * (1 - drift(BALL_FIRST))
          const x1 = offF + f[4] * k
          const v1 = Math.max(1, (f2[4] - f[4]) * k) // vitesse du ballon à son entrée dans la vidéo
          const w = f[6] * k
          const dist = x1 + w + 4
          const lead = Math.min(LEAD_MAX, Math.max(4, Math.ceil(dist / Math.max(v1, 26))))
          const u = 1 - (BALL_FIRST - n) / lead
          if (u >= 0) {
            const x0 = -w - 4
            // Hermite : part vite du bord, arrive à la vitesse de la vidéo
            const m0 = 1.6 * (x1 - x0)
            const m1 = v1 * lead
            const u2 = u * u
            const u3 = u2 * u
            const x = x0 * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + x1 * (-2 * u3 + 3 * u2) + m1 * (u3 - u2)
            const y = Y(f[5]) - 14 * Math.sin(Math.PI * u) * (1 - u) // petite courbe de passe
            const cx = x + w / 2
            const cy = y + (f[7] * k) / 2
            g.save()
            g.translate(cx, cy)
            g.rotate(-(1 - u) * Math.PI * 1.5)
            g.drawImage(img, f[0], f[1], f[2], f[3], -w / 2, (-f[7] * k) / 2, w, f[7] * k)
            g.restore()
          }
        }
      }
      return true
    }

    const PEEK = Math.min(6, LAST)
    const idle = async () => {
      const img = await loadSheet()
      if (img && state === 'pull') draw(PEEK, img)
    }

    const close = () => {
      state = 'close'
      cancelAnimationFrame(raf)
      raf = 0
      setH(0, true)
      setTimeout(() => {
        if (state === 'close') state = 'idle'
      }, 380)
    }

    const play = async (busy: Promise<unknown>) => {
      const img = await loadSheet()
      if (!img || reduce) {
        if (img) draw(Math.min(LAST, BALL_LAST + 6), img, true)
        await busy
        if (state === 'run') close()
        return
      }
      t0 = performance.now()
      let passed = false
      const tick = (now: number) => {
        if (state !== 'run') return
        if (passed) {
          // Une seule traversée : ensuite, le ciel seul, jusqu'à la fin du rafraîchissement.
          if (settled) {
            close()
            return
          }
          raf = requestAnimationFrame(tick)
          return
        }
        const n = Math.max(0, Math.floor(((now - t0) / 1000) * M.fps))
        if (!draw(n, img)) {
          if (settled) {
            close()
            return
          }
          passed = true
        }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }

    const start = () => {
      if (state === 'run') return
      state = 'run'
      settled = false
      setH(OPEN, true)
      const sw = navigator.serviceWorker
        ?.getRegistration?.()
        .then(r => r?.update())
        .catch(() => {})
      const busy = Promise.allSettled([refreshRef.current(), sw]).then(() => {
        settled = true
      })
      void play(busy)
    }

    // Téléphone : tirer vers le bas en haut de page
    let y0 = 0
    let x0 = 0
    let armed = false
    let pulling = false
    let pull = 0
    const top = () => (document.scrollingElement?.scrollTop ?? scrollY) <= 0
    const ts = (e: TouchEvent) => {
      armed = false
      if (state !== 'idle' || e.touches.length !== 1 || !top() || blocked(e.target)) return
      armed = true
      pulling = false
      pull = 0
      y0 = e.touches[0].clientY
      x0 = e.touches[0].clientX
      void loadSheet()
    }
    const tm = (e: TouchEvent) => {
      if (!armed) return
      const dy = e.touches[0].clientY - y0
      const dx = e.touches[0].clientX - x0
      if (!pulling) {
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return
        if (dy > 0 && dy > Math.abs(dx) * 1.4 && top()) {
          pulling = true
          state = 'pull'
          void idle()
        } else {
          armed = false
          return
        }
      }
      e.preventDefault()
      pull = Math.min(MAX_PULL, dy * 0.55)
      setH(pull, false)
      box.classList.toggle('ready', pull >= TRIGGER)
    }
    const te = () => {
      if (!pulling) {
        armed = false
        return
      }
      armed = pulling = false
      box.classList.remove('ready')
      if (pull >= TRIGGER) start()
      else close()
    }

    // PC : F5 (et Ctrl+R) rafraîchit les données avec l'animation ; Maj ou Ctrl + F5 : vrai rechargement.
    const key = (e: KeyboardEvent) => {
      const f5 = e.key === 'F5' && !e.shiftKey && !e.ctrlKey && !e.metaKey
      const ctrlR = (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'r'
      if (!f5 && !ctrlR) return
      e.preventDefault()
      if (scrollY > 0) scrollTo({ top: 0, behavior: 'smooth' })
      start()
    }

    addEventListener('touchstart', ts, { passive: true })
    addEventListener('touchmove', tm, { passive: false })
    addEventListener('touchend', te, { passive: true })
    addEventListener('touchcancel', te, { passive: true })
    addEventListener('keydown', key)
    // La planche se charge quand l'appli est au calme, pour être prête au premier geste.
    const idleLoad = setTimeout(() => void loadSheet(), 4000)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(idleLoad)
      removeEventListener('touchstart', ts)
      removeEventListener('touchmove', tm)
      removeEventListener('touchend', te)
      removeEventListener('touchcancel', te)
      removeEventListener('keydown', key)
    }
  }, [])

  return (
    <div className="ptr" ref={band} aria-hidden="true">
      <canvas ref={cv} />
    </div>
  )
}
