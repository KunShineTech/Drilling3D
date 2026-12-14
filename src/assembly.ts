import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
export function asset(parent: T.Object3D, file: string, scale: number, refresh: () => void) {
  new GLTFLoader().load(
    import.meta.env.BASE_URL + file + '.glb',
    ({ scene }) => {
      scene.scale.setScalar(scale)
      parent.add(scene)
      refresh()
    },
    undefined,
    () => refresh(),
  )
}
export function assembly(refresh: () => void) {
  const root = new T.Group(),
    rotor = new T.Group(),
    bore = new T.Group(),
    pipe = new T.Group()
  root.add(rotor, bore)
  rotor.add(pipe)
  const bit = new T.Group()
  rotor.add(bit)
  bit.position.y = -5.65
  const steel = 0x9fb3c8,
    bronze = 0xe69939,
    dark = 0x405770,
    teal = 0x15bda7
  const groups = new Map<number, T.BufferGeometry[]>()
  function add(g: T.BufferGeometry, c: number) {
    if (!groups.has(c)) groups.set(c, [])
    groups.get(c)!.push(g)
  }
  function rod(y: number, l: number, r: number, c: number) {
    add(new T.CylinderGeometry(r, r, l, 32).translate(0, y, 0), c)
  }
  rod(3.6, 4.5, 0.305, steel)
  rod(0.68, 2.45, 0.42, bronze)
  rod(-1.75, 2.45, 0.39, steel)
  rod(-3.63, 1.68, 0.41, dark)
  for (const y of [
    -4.16, -3.93, -3.14, -2.95, -1.88, -0.65, -0.45, 0.06, 1.28, 1.69, 1.86, 2, 3.96, 4.27, 5.48,
  ]) {
    rod(y, 0.105, y > 2 ? 0.362 : 0.443, dark)
    rod(y + 0.067, 0.034, y > 2 ? 0.349 : 0.437, steel)
  }
  rod(4.115, 0.18, 0.367, teal)
  for (const y of [-2.58, -2.38, -2.18]) rod(y, 0.12, 0.41, teal)
  for (let i = 0; i < 6; i++) {
    add(
      new T.BoxGeometry(0.15, 0.87, 0.22)
        .rotateZ(0.22)
        .translate(0, -3.56, 0.47)
        .rotateY((i * Math.PI) / 3),
      bronze,
    )
    add(
      new T.BoxGeometry(0.081, 1.04, 0.035).translate(0, 0.68, 0.416).rotateY((i * Math.PI) / 3),
      dark,
    )
  }
  for (const [c, gs] of groups)
    pipe.add(
      new T.Mesh(
        mergeGeometries(gs),
        new T.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0.52 }),
      ),
    )
  const shell = (r: number, y: number, h: number, color: number, alpha: number, angle: number) => {
    const m = new T.Mesh(
      new T.CylinderGeometry(r, r, h, 64, 1, true, angle / 2, Math.PI * 2 - angle),
      new T.MeshStandardMaterial({ color, transparent: true, opacity: alpha, side: T.DoubleSide }),
    )
    m.position.y = y
    bore.add(m)
  }
  shell(1.27, 0, 13, 0xa57558, 0.53, 2.1)
  shell(1.17, 1.1, 10.8, 0xb7c4cb, 0.57, 2.26)
  shell(1.04, 1.6, 9.8, 0x5082a1, 0.72, 2.38)
  const count = 720,
    points = new Float32Array(count * 3),
    colors = new Float32Array(count * 3)
  const geo = new T.BufferGeometry(),
    position = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', position)
  for (let i = 0; i < count; i++)
    new T.Color(i < 230 ? 0x42deff : i % 4 ? 0x3afbd3 : 0xffaa49).toArray(colors, i * 3)
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  const flow = new T.Points(
    geo,
    new T.PointsMaterial({
      size: 2.5,
      transparent: true,
      opacity: 0.91,
      vertexColors: true,
      depthTest: false,
    }),
  )
  flow.renderOrder = 10
  root.add(flow)
  const column = new T.Mesh(
    new T.CylinderGeometry(0.5, 0.5, 9.98, 36, 36),
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, wireframe: true }),
  )
  column.position.y = 0.65
  root.add(column)
  let turn = 0,
    loaded = false
  const attr = column.geometry.attributes.position
  const col = new T.BufferAttribute(new Float32Array(attr.count * 3), 3)
  column.geometry.setAttribute('color', col)
  function update(mode: number, dt: number, rpm: number, q: number, stress: number, section: boolean) {
    if (!loaded) {
      asset(bit, 'bit', 0.61, refresh)
      loaded = true
    }
    bore.visible = section
    flow.visible = mode === 4
    column.visible = mode === 5
    rotor.rotation.y += (dt * rpm * Math.PI) / 30
    if (flow.visible) {
      turn = (turn + dt * q * 0.005) % 1
      for (let i = 0; i < count; i++) {
        const a = 12.974 * i + turn * 6.283,
          r = i < 230 ? 0.12 : 0.8 + 0.16 * Math.sin(i * 13.46)
        const f = (turn + i * 0.00771) % 1
        position.setXYZ(i, r * Math.cos(a), (i < 230 ? 1 - f : f) * 11.8 - 5.84, r * Math.sin(a))
      }
      position.needsUpdate = true
      flow.frustumCulled = false
    }
    if (column.visible) {
      const color = new T.Color().setHSL(0.51 - 0.51 * Math.min(1, stress / 60), 0.94, 0.54)
      for (let i = 0; i < attr.count; i++) col.setXYZ(i, color.r, color.g, color.b)
      col.needsUpdate = true
    }
  }
  return { root, update }
}
