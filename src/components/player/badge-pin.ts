import fragment from './badge-pin.frag?raw'
import digits from './badge-pin-digits.png'
import { BADGE_METAL } from '@/lib/fixed-colours'

/* TRAK-887: the premium badge, an enamel pin with a liquid chrome edge (Badges.pen, "Trak Player Badges · Premium";
   badge-pin.frag is that page's shader). One WebGL context draws every pin, since a browser allows about 16 on a page.
   A still front is drawn once per badge and size and kept as a picture; a turning pin copies each frame onto its own
   canvas. Where there's no WebGL, or a pin fails, the badge keeps its flat artwork. */

/** The Premium page's finish: enamel polish, metal thickness, the chrome rim and its liquid flow, the tier tint. */
const FINISH = { polish: 0.8, depth: 0.035, rim: 0.034, chromeMetal: 1.13, dispersion: 0.8, liquid: 1.45, flow: 0.65, tint: 0.22, cycle: 10.4 }
const NAMES = ['resolution', 'time', 'motion', 'metal', 'earnedDate', 'dateGlyphs', ...Object.keys(FINISH)]
const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'
// The rim's liquid flow runs on the clock: a phone's mediump floats lose it within minutes.
const PRECISION = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n'

type Pins = {
  gl: WebGLRenderingContext; canvas: HTMLCanvasElement; at: Record<string, WebGLUniformLocation | null>
  /** The engraving's ten digits and dot (the Pen page's atlas), once loaded. */
  glyphs?: Promise<WebGLTexture | null>
}
let shared: Pins | null | undefined

/** The one context, made on first use: null where there's no WebGL or the shader doesn't build. */
function pins(): Pins | null {
  if (shared !== undefined) return shared
  shared = null
  if (typeof WebGLRenderingContext === 'undefined') return null
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, PRECISION + fragment]] as const) {
    const shader = gl.createShader(kind)
    if (!program || !shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const at = Object.fromEntries(NAMES.map(name => [name, gl.getUniformLocation(program, `u_${name}`)])) as Pins['at']
  for (const [name, value] of Object.entries(FINISH)) gl.uniform1f(at[name], value)
  gl.uniform1i(at.dateGlyphs, 1)
  // A phone can take the context back (low memory, a long time in the background): the next pin makes a new one.
  canvas.addEventListener('webglcontextlost', () => { shared = undefined })
  return shared = { gl, canvas, at }
}

/** Whether pins can be drawn here at all. */
export const pinsWork = () => !!pins()

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)

/** The artwork, with the gold centre spot painted on the halfway line of a pitch pin (`dot`: its top, 0–1). */
async function artwork(src: string, dot?: number) {
  const image = new Image()
  image.src = src
  await image.decode()
  if (dot === undefined) return image
  const art = document.createElement('canvas')
  art.width = image.naturalWidth
  art.height = image.naturalHeight
  const paint = art.getContext('2d')
  if (!paint) return image
  paint.drawImage(image, 0, 0)
  paint.fillStyle = BADGE_METAL.centre
  paint.beginPath()
  paint.arc(art.width / 2, art.height * dot, Math.max(art.width * 0.0075, 0.5), 0, 2 * Math.PI)
  paint.fill()
  return art
}

function upload({ gl }: Pins, art: TexImageSource) {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR)
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
  return texture
}

/** The engraving's digits on texture unit 1, uploaded once per context. */
function glyphs(pin: Pins) {
  pin.glyphs ??= artwork(digits).then(art => {
    const { gl } = pin
    gl.activeTexture(gl.TEXTURE1)
    const texture = upload(pin, art)
    gl.activeTexture(gl.TEXTURE0)
    return texture
  }).catch(() => null)
  return pin.glyphs
}

/** One frame of the pin, `px` square, `seconds` into its turn (or the still front), its back engraved with `date`. */
function draw({ gl, canvas, at }: Pins, texture: WebGLTexture | null, px: number, metal: number[], seconds: number, turning: boolean,
  date: readonly number[] = [0, 0, 0]) {
  if (canvas.width !== px || canvas.height !== px) canvas.width = canvas.height = px
  gl.viewport(0, 0, px, px)
  gl.uniform2f(at.resolution, px, px)
  gl.uniform1f(at.time, seconds)
  gl.uniform1f(at.motion, turning ? 1 : 0)
  gl.uniform3fv(at.metal, metal)
  gl.uniform3fv(at.earnedDate, date)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}

const fronts = new Map<string, Promise<string | null>>()
const drawn = new Map<string, string | null>()
let queue: Promise<unknown> = Promise.resolve()

/** A still front already drawn: its picture, null if it failed, undefined if it's not drawn yet. */
export const frontNow = (src: string, px: number) => drawn.get(`${src} ${px}`)

/** The still front as a picture (an object URL), drawn one at a time; null where it can't be drawn. */
export function pinFront(src: string, px: number, metal: string, dot?: number) {
  const key = `${src} ${px}`
  let front = fronts.get(key)
  if (!front) {
    front = queue.then(async () => {
      const art = await artwork(src, dot)
      const pin = pins()
      if (!pin || pin.gl.isContextLost()) return null
      const texture = upload(pin, art)
      draw(pin, texture, px, rgb(metal), 0, false)
      pin.gl.deleteTexture(texture)
      const picture = await new Promise<Blob | null>(done => pin.canvas.toBlob(done))
      return picture && URL.createObjectURL(picture)
    }).catch(() => null).then(url => { drawn.set(key, url); return url })
    fronts.set(key, front)
    queue = front
  }
  return front
}

/** Turns the pin on `target` from its front, about 30 frames a second, until the returned stop; null if it can't. Its
 *  back is engraved with the day it was earned ([year, month, day]), or plain without one. */
export async function turnPin(target: HTMLCanvasElement, src: string, px: number, metal: string, dot?: number, date?: readonly number[]) {
  const art = await artwork(src, dot).catch(() => null)
  const pin = pins()
  const out = target.getContext('2d')
  if (!art || !pin || !out || pin.gl.isContextLost()) return null
  // Without its digits the back stays plain rather than engraved with nothing.
  const engraved = date && await glyphs(pin) ? date : undefined
  target.width = target.height = px
  const texture = upload(pin, art)
  const colour = rgb(metal), start = performance.now()
  let frame = 0, last = -Infinity
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    // A lost context draws nothing: keep the last frame rather than a blank pin.
    if (now - last < 32 || pin.gl.isContextLost()) return
    last = now
    draw(pin, texture, px, colour, (now - start) / 1000, true, engraved)
    out.clearRect(0, 0, px, px)
    out.drawImage(pin.canvas, 0, 0)
  }
  tick(start)
  return () => { cancelAnimationFrame(frame); pin.gl.deleteTexture(texture) }
}
