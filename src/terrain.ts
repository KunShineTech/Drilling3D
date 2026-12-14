import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
// Seeded bedding texture is generated once. It is illustrative, not a geological inversion.
function strata(seed: number) {
  const w = 768,
    h = 192,
    c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!,
    img = ctx.createImageData(w, h)
  let state = seed * 93873 + 51
  function rand() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  const bands = Float32Array.from({ length: 600 }, () => rand() * 40 - 20)
  for (let x = 0; x < w; x++) {
    const tilt = 6 * Math.sin(x * 0.012 + seed) + 3 * Math.sin(0.029 * x) + 0.7 * Math.cos(x * 0.082)
    for (let y = 0; y < h; y++) {
      const z = 100 + y + tilt + 3 * Math.sin(x * 0.008 + y * 0.031) + 0.7 * rand()
      const tone =
        185 +
        bands[Math.floor(z)] +
        bands[Math.floor(z * 0.24)] +
        bands[Math.floor(z * 0.09)] +
        48 * (rand() - 0.5)
      const j = (y * w + x) * 4
      img.data[j] = img.data[j + 1] = img.data[j + 2] = tone
      img.data[j + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return map
}
const colors = [
  '#97b9b2',
  '#ba9366',
  '#788d9d',
  '#bc835c',
  '#637f9c',
  '#648c93',
  '#b67456',
  '#798193',
  '#476687',
]
export const bottoms = [88, 350, 590, 940, 1260, 1590, 1900, 2310, 2770]
export function terrain() {
  const group = new T.Group()
  const materials: T.MeshBasicMaterial[] = []
  let y = 0
  for (const [i, end] of bottoms.entries()) {
    const height = end - y - 12,
      texture = strata(i)
    const side = new T.MeshBasicMaterial({
      map: texture,
      vertexColors: true,
      transparent: true,
      opacity: 0.93,
    })
    const parts: T.BufferGeometry[] = []
    materials.push(side)
    const slab = new T.Group()
    function block(x: number, X: number, z: number, Z: number) {
      const geo = new T.BoxGeometry(X - x, height, Z - z, 20, 1, 8)
      geo.translate((x + X) / 2, -y - height / 2, (Z + z) / 2)
      const p = geo.attributes.position
      for (let j = 0; j < p.count; j++) {
        const a = p.getX(j),
          b = p.getZ(j)
        p.setY(
          j,
          p.getY(j) +
            Math.min(1, -p.getY(j) / 450) *
              (42 * Math.sin(a * 0.0023 + b * 0.0014) +
                25 * Math.sin(b * 0.004 + a * 0.003) +
                0.04 * a),
        )
      }
      const color = new T.Color(colors[i]),
        top = new T.Color(i ? colors[i] : '#73999c')
      const tint = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
      for (let j = 0; j < p.count; j++) {
        const shade = geo.attributes.normal.getY(j) > 0.9 ? top : color
        tint.setXYZ(j, shade.r, shade.g, shade.b)
      }
      geo.setAttribute('color', tint)
      geo.clearGroups()
      parts.push(geo)
    }
    block(-1030, 1800, -1150, -88)
    block(-1030, -320, -88, 790)
    const surface = mergeGeometries(parts)
    const mesh = new T.Mesh(surface, side)
    mesh.renderOrder = 10 - i
    const lines = new T.LineSegments(
      new T.EdgesGeometry(surface, 45),
      new T.LineBasicMaterial({ color: 0xc4dce4, transparent: true, opacity: 0.24 }),
    )
    lines.renderOrder = 11 - i
    slab.add(mesh, lines)
    group.add(slab)
    y = end
  }
  const grid = new T.GridHelper(2700, 27, 0xb9e5dc, 0xb9e5dc)
  grid.scale.set(1.048, 1, 0.393)
  grid.position.set(385, 3, -619)
  grid.material.transparent = true
  grid.material.opacity = 0.24
  grid.renderOrder = 12
  group.add(grid)
  return { group, materials }
}
export function ruler() {
  const group = new T.Group()
  const path: T.Vector3[] = []
  for (let d = 0; d <= 2800; d += 100) {
    path.push(new T.Vector3(-1190, -d, 860), new T.Vector3(-1190 + (d % 500 ? 30 : 80), -d, 860))
  }
  path.push(new T.Vector3(-1190, 0, 860), new T.Vector3(-1190, -2800, 860))
  group.add(
    new T.LineSegments(
      new T.BufferGeometry().setFromPoints(path),
      new T.LineBasicMaterial({ color: 0x67869c }),
    ),
  )
  const grid = new T.GridHelper(6000, 30, 0x39566b, 0x284057)
  grid.position.set(300, -2870, 0)
  grid.material.transparent = true
  grid.material.opacity = 0.46
  group.add(grid)
  return group
}
