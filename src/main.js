import './style.css'

const app = document.querySelector('#app')

app.innerHTML = `
  <div class="game-shell">
    <header class="hud">
      <div class="brand">Tiny Katamari Lab</div>
      <div class="stats">
        <span data-role="size">Size 12</span>
        <span data-role="mass">Mass 0</span>
        <span data-role="target">Next: cup</span>
      </div>
    </header>
    <main class="stage-wrap">
      <canvas id="game" width="1400" height="900" aria-label="Tiny Katamari canvas"></canvas>
      <div class="overlay" data-role="message">
        Roll into smaller things. Grow. Then eat the big stuff.
      </div>
      <div class="controls-hint">Drag anywhere to steer · WASD/Arrows also work</div>
    </main>
  </div>
`

const canvas = document.querySelector('#game')
const ctx = canvas.getContext('2d')
const sizeEl = document.querySelector('[data-role="size"]')
const massEl = document.querySelector('[data-role="mass"]')
const targetEl = document.querySelector('[data-role="target"]')
const messageEl = document.querySelector('[data-role="message"]')

const world = { width: 2600, height: 1800 }
const colors = {
  bg: '#f3f0e8',
  grid: '#d9d2c3',
  player: '#1f5aa6',
  playerCore: '#ffcc33',
  text: '#1b1b1b',
  shadow: 'rgba(0,0,0,0.12)',
}

const tierDefs = [
  { name: 'crumb', base: 5, color: '#7b5c3b' },
  { name: 'berry', base: 8, color: '#b5385a' },
  { name: 'coin', base: 10, color: '#b88900' },
  { name: 'book', base: 14, color: '#2f6f4f' },
  { name: 'cup', base: 18, color: '#7e6aa8' },
  { name: 'chair', base: 28, color: '#7c4d32' },
  { name: 'bike', base: 38, color: '#58708a' },
  { name: 'car', base: 54, color: '#a63b2d' },
  { name: 'house', base: 76, color: '#4b5d73' },
]

const objectPlan = [
  ['crumb', 22],
  ['berry', 14],
  ['coin', 12],
  ['book', 11],
  ['cup', 10],
  ['chair', 8],
  ['bike', 7],
  ['car', 5],
  ['house', 3],
]

const labelMap = Object.fromEntries(tierDefs.map((tier) => [tier.name, tier]))
const foods = []
let pointer = null
const keys = new Set()
let flashTimer = 0
let win = false
let lastTime = performance.now()

const player = {
  x: world.width * 0.12,
  y: world.height * 0.2,
  vx: 0,
  vy: 0,
  radius: 12,
  mass: 0,
  angle: 0,
}

function rand(min, max) {
  return Math.random() * (max - min) + min
}

function addObject(name, radius, x, y) {
  const def = labelMap[name]
  foods.push({
    name,
    x,
    y,
    radius,
    color: def.color,
    wobble: Math.random() * Math.PI * 2,
    collected: false,
  })
}

function generateMap() {
  for (const [name, count] of objectPlan) {
    const def = labelMap[name]
    for (let i = 0; i < count; i += 1) {
      const band = tierDefs.findIndex((item) => item.name === name)
      const spread = (band + 1) / tierDefs.length
      const x = rand(120 + spread * 120, world.width - 120)
      const y = rand(120, world.height - 120)
      const radius = def.base + rand(-def.base * 0.15, def.base * 0.18)
      addObject(name, radius, x, y)
    }
  }
}

generateMap()

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const rect = canvas.getBoundingClientRect()
  canvas.width = Math.round(rect.width * dpr)
  canvas.height = Math.round(rect.height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

const resizeObserver = new ResizeObserver(resizeCanvas)
resizeObserver.observe(canvas)
resizeCanvas()

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function currentTarget() {
  const next = foods
    .filter((item) => !item.collected && item.radius > player.radius * 0.92)
    .sort((a, b) => a.radius - b.radius)[0]
  return next?.name ?? 'everything'
}

function setMessage(text) {
  messageEl.textContent = text
}

function collect(item) {
  item.collected = true
  player.mass += Math.round(item.radius)
  player.radius += item.radius * 0.12
  flashTimer = 0.18
  setMessage(`Absorbed ${item.name}. Keep rolling.`)
}

function update(dt) {
  let ax = 0
  let ay = 0

  if (pointer) {
    ax += pointer.dx
    ay += pointer.dy
  }
  if (keys.has('ArrowLeft') || keys.has('a')) ax -= 1
  if (keys.has('ArrowRight') || keys.has('d')) ax += 1
  if (keys.has('ArrowUp') || keys.has('w')) ay -= 1
  if (keys.has('ArrowDown') || keys.has('s')) ay += 1

  const len = Math.hypot(ax, ay) || 1
  ax /= len
  ay /= len

  const speed = clamp(230 - player.radius * 1.4, 90, 230)
  player.vx += ax * speed * dt
  player.vy += ay * speed * dt
  player.vx *= 0.92
  player.vy *= 0.92
  player.x = clamp(player.x + player.vx * dt, player.radius, world.width - player.radius)
  player.y = clamp(player.y + player.vy * dt, player.radius, world.height - player.radius)

  if (Math.hypot(player.vx, player.vy) > 4) {
    player.angle += Math.hypot(player.vx, player.vy) * dt * 0.04
  }

  for (const item of foods) {
    if (item.collected) continue
    const dx = item.x - player.x
    const dy = item.y - player.y
    const dist = Math.hypot(dx, dy)
    const touchDistance = player.radius + item.radius
    if (dist < touchDistance) {
      if (item.radius <= player.radius * 0.92) {
        collect(item)
      } else {
        const push = (touchDistance - dist) * 0.4
        const nx = dx / (dist || 1)
        const ny = dy / (dist || 1)
        player.x -= nx * push
        player.y -= ny * push
        player.vx -= nx * 20 * dt
        player.vy -= ny * 20 * dt
        setMessage(`Too big: ${item.name}. Grow first.`)
      }
    }
  }

  const remaining = foods.filter((item) => !item.collected)
  if (!win && remaining.length === 0) {
    win = true
    setMessage('Map cleared. Tiny katamari becomes cosmic clutter vacuum.')
  }

  sizeEl.textContent = `Size ${player.radius.toFixed(1)}`
  massEl.textContent = `Mass ${player.mass}`
  targetEl.textContent = `Next: ${currentTarget()}`
  flashTimer = Math.max(0, flashTimer - dt)
}

function drawWorld() {
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, w, h)

  const camX = clamp(player.x - w / 2, 0, world.width - w)
  const camY = clamp(player.y - h / 2, 0, world.height - h)

  ctx.save()
  ctx.translate(-camX, -camY)

  ctx.strokeStyle = colors.grid
  ctx.lineWidth = 1
  for (let x = 0; x <= world.width; x += 120) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, world.height)
    ctx.stroke()
  }
  for (let y = 0; y <= world.height; y += 120) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(world.width, y)
    ctx.stroke()
  }

  ctx.fillStyle = '#c8b79f'
  for (let i = 0; i < 18; i += 1) {
    ctx.fillRect(140 * i, 0, 12, world.height)
  }

  for (const item of foods) {
    if (item.collected) continue
    const bob = Math.sin(performance.now() * 0.0015 + item.wobble) * 2
    ctx.save()
    ctx.translate(item.x, item.y + bob)
    ctx.fillStyle = item.color
    ctx.beginPath()
    ctx.arc(0, 0, item.radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.beginPath()
    ctx.arc(-item.radius * 0.25, -item.radius * 0.25, item.radius * 0.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = colors.text
    ctx.font = `${Math.max(10, item.radius * 0.8)}px system-ui`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(item.name[0].toUpperCase(), 0, 0.5)
    ctx.restore()
  }

  ctx.save()
  ctx.translate(player.x, player.y)
  ctx.rotate(player.angle)
  ctx.fillStyle = flashTimer > 0 ? '#2d7be6' : colors.player
  ctx.beginPath()
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = colors.playerCore
  ctx.beginPath()
  ctx.arc(player.radius * 0.3, -player.radius * 0.15, Math.max(4, player.radius * 0.32), 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI * 2 * i) / 8
    ctx.fillStyle = i % 2 === 0 ? '#0d2b4f' : '#f7df87'
    ctx.beginPath()
    ctx.arc(Math.cos(a) * player.radius * 0.78, Math.sin(a) * player.radius * 0.78, Math.max(2, player.radius * 0.14), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  ctx.restore()
}

function frame(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000)
  lastTime = now
  update(dt)
  drawWorld()
  requestAnimationFrame(frame)
}

function updatePointer(clientX, clientY) {
  const rect = canvas.getBoundingClientRect()
  const x = clientX - rect.left
  const y = clientY - rect.top
  const cx = rect.width / 2
  const cy = rect.height / 2
  const dx = x - cx
  const dy = y - cy
  const mag = Math.hypot(dx, dy) || 1
  pointer = {
    dx: clamp(dx / mag, -1, 1),
    dy: clamp(dy / mag, -1, 1),
  }
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault()
  canvas.setPointerCapture(event.pointerId)
  updatePointer(event.clientX, event.clientY)
})
canvas.addEventListener('pointermove', (event) => {
  if (event.buttons === 0 && event.pointerType !== 'touch') return
  event.preventDefault()
  updatePointer(event.clientX, event.clientY)
})
canvas.addEventListener('pointerup', () => {
  pointer = null
})
canvas.addEventListener('pointercancel', () => {
  pointer = null
})

window.addEventListener('keydown', (event) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(event.key)) {
    event.preventDefault()
    keys.add(event.key)
  }
})
window.addEventListener('keyup', (event) => {
  keys.delete(event.key)
})

document.addEventListener('gesturestart', (event) => event.preventDefault())
document.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false })

setMessage('Roll into smaller things. Grow. Then eat the big stuff.')
requestAnimationFrame(frame)
