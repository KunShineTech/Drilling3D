import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { terrain, ruler } from './terrain'
import { assembly, asset } from './assembly'
import { at, rad, type Station, type Dataset } from './data'

const pos = (s: Station) => new T.Vector3(s[5], -s[3], -s[4])
type View = {
  stage: number
  md: number
  layers: boolean[]
  opacity: number
  spread: number
  rpm: number
  flow: number
  stress: number
  face: number
  pred: Station | null
  anchor: Station | null
  quality: number
}
export function createScene(element: HTMLElement, data: Dataset) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  const canvas = renderer.domElement
  element.append(canvas)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30000)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = false
  controls.minZoom = 0.32
  controls.maxZoom = 45
  controls.zoomToCursor = true
  let dirty = true,
    stage = -1,
    width = 0,
    height = 0,
    scale = 0,
    quality = 0
  const invalidate = () => (dirty = true)
  controls.addEventListener('change', invalidate)
  const rig = new T.Group(),
    world = new T.Group(),
    earth = terrain(),
    axes = ruler(),
    device = assembly(invalidate)
  world.add(rig, earth.group, axes)
  asset(rig, 'rig', 72, invalidate)
  scene.add(world, device.root, new T.HemisphereLight(0xe2f3ff, 0x71839d, 1.65))
  for (const [x, y, z, color, power] of [
    [5, 4, 3, 0xffffff, 2.3],
    [-5, 3, -3, 0x69d4ff, 3.7],
    [-1, -3, 2, 0xffcb83, 1.1],
  ]) {
    const l = new T.DirectionalLight(color, power)
    l.position.set(x, y, z)
    scene.add(l)
  }
  const end = data.survey.at(-1)![0],
    segments = 900,
    sides = 6
  const path = Array.from({ length: segments + 1 }, (_, j) =>
    pos(at(data.survey, (j / segments) * end)),
  )
  const curve = new T.CatmullRomCurve3(path)
  function tube(c: T.Curve<T.Vector3>, r: number, color: number, order: number, opacity = 1) {
    const m = new T.Mesh(
      new T.TubeGeometry(c, segments, r, sides, false),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthTest: false,
        depthWrite: false,
      }),
    )
    m.renderOrder = order
    world.add(m)
    return m
  }
  const outer = tube(curve, 21, 0x021a20, 22, 0.9),
    core = tube(curve, 13, 0x23efcd, 23),
    glow = tube(curve, 33, 0x32efdb, 21, 0.16)
  const reference = new T.Line(
    new T.BufferGeometry().setFromPoints(path),
    new T.LineDashedMaterial({
      color: 0xe7f3ff,
      dashSize: 29,
      gapSize: 17,
      transparent: true,
      depthTest: false,
      opacity: 0.88,
    }),
  ).computeLineDistances()
  reference.renderOrder = 19
  world.add(reference)
  const other = tube(new T.CatmullRomCurve3(data.neighbor.map(pos)), 8, 0x73a6ff, 20)
  const casing = new T.Group()
  world.add(casing)
  // Utah FORGE Phase 3A Year 1, well design diagram. Not as-built casing.
  const shoes = [100, 1600, 5260].map((ft) => ft * 0.3048)
  for (const [j, d] of shoes.entries()) {
    const r = 48 - j * 9
    const m = new T.Mesh(
      new T.CylinderGeometry(r, r, d, 24, 1, true, -0.1, 4.35),
      new T.MeshPhongMaterial({
        color: [0xb4c9d4, 0x92b2c3, 0x7593b0][j],
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.76,
        depthTest: false,
      }),
    )
    m.position.y = -d / 2
    m.renderOrder = 16 + j
    casing.add(m)
    const band = new T.Mesh(
      new T.CylinderGeometry(r + 8, r + 8, 34, 24),
      new T.MeshBasicMaterial({ color: 0xffbf71, transparent: true, depthTest: false }),
    )
    band.position.y = -d
    band.renderOrder = 22
    casing.add(band)
  }
  const target = new T.Mesh(
    new T.BoxGeometry(420, 210, 330),
    new T.MeshBasicMaterial({ color: 0xffb348, transparent: true, opacity: 0.22, depthTest: false }),
  )
  target.position.copy(path.at(-1)!)
  target.renderOrder = 18
  target.add(
    new T.LineSegments(
      new T.EdgesGeometry(target.geometry),
      new T.LineBasicMaterial({ color: 0xffbd50, transparent: true, depthTest: false }),
    ),
  )
  world.add(target)
  const dot = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.MeshBasicMaterial({ color: 0xffc14d, depthTest: false, transparent: true }),
  )
  dot.renderOrder = 28
  world.add(dot)
  const predict = new T.Mesh(
    new T.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0),
    new T.MeshBasicMaterial({ color: 0xec95ff, depthTest: false, transparent: true }),
  )
  predict.renderOrder = 27
  world.add(predict)
  const drilled = tube(curve, 0.8, 0x23efcd, 25)
  const dial = new T.Group(),
    ticks: T.BufferGeometry[][] = [[], []]
  for (let j = 0; j < 36; j++) {
    const angle = j * 10 * rad
    const long = j % 9 === 0
    ticks[+long].push(
      new T.BoxGeometry(long ? 0.35 : 0.18, long ? 1.6 : 0.75, 0.1).translate(0, 11, 0).rotateZ(angle),
    )
  }
  ticks.forEach((list, i) =>
    dial.add(
      new T.Mesh(mergeGeometries(list), new T.MeshBasicMaterial({ color: i ? 0xffcb59 : 0x91b8cd })),
    ),
  )
  world.add(dial)
  const face = new T.Mesh(
    new T.ConeGeometry(0.95, 4, 12),
    new T.MeshBasicMaterial({ color: 0xffcb59, depthTest: false, transparent: true }),
  )
  face.renderOrder = 29
  world.add(face)
  const labels: { el: HTMLSpanElement; point: T.Vector3; show: () => boolean }[] = []
  function tag(point: T.Vector3, title: string, cls: string, show: () => boolean) {
    const el = document.createElement('span')
    el.className = 'label ' + cls
    el.textContent = title
    element.append(el)
    labels.push({ el, point, show })
    return el
  }

  const global = () => world.visible && stage !== 2
  tag(new T.Vector3(0, 170, 0), '16A · 井口', 'head', global)
  const mdTag = tag(dot.position, '', 'depth', () => world.visible)
  tag(pos(data.neighbor.at(-1)!), '16B · 邻井', 'offset', () => global() && other.visible)
  tag(path.at(-1)!, '示意靶区', 'goal', () => global() && target.visible)
  shoes.forEach((d, i) =>
    tag(
      new T.Vector3(0, -d, 0),
      ['导管', '表层套管', '技术套管'][i] + '  ' + d.toFixed(1) + ' m',
      'shoe',
      () => global() && casing.visible,
    ),
  )
  for (let d = 0; d <= 2500; d += 500)
    tag(
      new T.Vector3(-1190, -d, 860),
      d ? d + ' m' : 'TVD  0 m',
      'scale',
      () => global() && axes.visible,
    )
  const next = new T.Vector3()
  tag(next, 'KNN · +30 m', 'forecast', () => stage === 2 && predict.visible)
  const details = ['钻杆', '测量短节', '螺杆段', '稳定器', 'PDC 钻头']
  ;[3.8, 0.8, -1.58, -3.6, -5.15].forEach((y, i) =>
    tag(new T.Vector3(0.5, y, 0), details[i], 'part', () => device.root.visible),
  )
  const anchor = new T.Vector3()
  const focus = new T.Vector3()
  function resize() {
    width = element.clientWidth
    height = element.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality || 1.5))
    renderer.setSize(width, height, false)
    const a = width / height
    scale = device.root.visible
      ? Math.max(15, 9 / a)
      : stage === 2
        ? Math.max(118, 158 / a)
        : Math.max(4080, 4580 / a)
    camera.top = scale / 2
    camera.bottom = -scale / 2
    camera.left = (-scale * a) / 2
    camera.right = (scale * a) / 2
    camera.updateProjectionMatrix()
    invalidate()
  }
  new ResizeObserver(resize).observe(element)
  function reset(direction = 'iso') {
    focus.set(300, -1420, -95)
    if (device.root.visible) focus.set(0, 0, 0)
    if (stage === 2) focus.copy(dot.position)
    const v =
      direction === 'side'
        ? new T.Vector3(0, 0, 1)
        : direction === 'top'
          ? new T.Vector3(0, 1, 0.0001)
          : device.root.visible
            ? new T.Vector3(0.57, 0.22, 1)
            : stage === 2
              ? new T.Vector3(0.84, 0.24, 1)
              : new T.Vector3(0.54, 0.42, 1)
    camera.zoom = 1
    camera.position.copy(focus).addScaledVector(v.normalize(), device.root.visible ? 28 : 6000)
    controls.target.copy(focus)
    controls.update()
    resize()
  }
  function draw(v: View, dt: number, force = false) {
    const changed = stage !== v.stage
    stage = v.stage
    device.root.visible = [1, 4, 5].includes(stage)
    world.visible = !device.root.visible
    if (!force && !dirty && dt === 0 && !changed && v.quality === quality) return false
    dot.position.copy(pos(at(data.survey, v.md)))
    if (changed) reset()
    if (v.quality !== quality) {
      quality = v.quality
      resize()
    }
    if (device.root.visible) {
      device.update(stage, dt, v.rpm, v.flow, v.stress, v.layers[1])
    } else {
      earth.group.visible = stage !== 2 && v.layers[0]
      earth.materials.forEach((m) => (m.opacity = v.opacity))
      earth.group.children.slice(0, 9).forEach((s, i) => (s.position.y = -v.spread * i))
      casing.visible = v.layers[1] && stage !== 2
      other.visible = v.layers[2] && stage !== 2
      axes.visible = v.layers[3] && stage !== 2
      reference.visible = v.layers[4]
      target.visible = v.layers[5]
      rig.visible = stage !== 2
      // Arc length differs slightly from rounded source MD. Keep the marker on the exact survey interpolation.
      const count = Math.round((segments * v.md) / end) * sides * 6
      for (const m of [outer, core, glow]) {
        m.visible = stage !== 2
        m.geometry.setDrawRange(0, count)
      }
      drilled.visible = dial.visible = stage === 2
      drilled.geometry.setDrawRange(0, count)
      reference.material.dashSize = stage === 2 ? 2 : 29
      reference.material.gapSize = stage === 2 ? 1.5 : 17
      if (stage === 2) {
        const shift = dot.position.clone().sub(focus)
        camera.position.add(shift)
        controls.target.add(shift)
        focus.copy(dot.position)
      }
      dot.scale.setScalar((stage === 2 ? 1.05 : 31) / Math.sqrt(camera.zoom))
      predict.visible = stage === 2 && !!v.pred
      face.visible = stage === 2
      if (stage === 2) {
        if (v.pred && v.anchor) {
          anchor.copy(pos(v.anchor))
          next.copy(pos(v.pred))
          const dir = next.clone().sub(anchor)
          predict.position.copy(anchor)
          predict.scale.y = dir.length()
          predict.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
        }
        const s = at(data.survey, v.md),
          az = s[2] * rad,
          inc = s[1] * rad
        const normal = new T.Vector3(
          Math.sin(az) * Math.cos(inc),
          Math.sin(inc),
          -Math.cos(az) * Math.cos(inc),
        )
        const along = new T.Vector3(
          Math.sin(az) * Math.sin(inc),
          -Math.cos(inc),
          -Math.cos(az) * Math.sin(inc),
        )
        dial.position.copy(dot.position)
        dial.quaternion.setFromRotationMatrix(
          new T.Matrix4().makeBasis(normal.clone().cross(along), normal, along),
        )
        normal.applyAxisAngle(along, v.face * rad)
        face.position.copy(dot.position).addScaledVector(normal, 8)
        face.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), normal)
      }
      mdTag.classList.toggle('nearby', stage === 2)
      mdTag.textContent = 'MD  ' + v.md.toFixed(1) + ' m'
    }
    controls.update()
    renderer.render(scene, camera)
    for (const l of labels) {
      const p = l.point.clone().project(camera)
      l.el.hidden =
        !v.layers[6] || !l.show() || Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1
      if (!l.el.hidden)
        l.el.style.transform =
          'translate(' +
          Math.round(((1 + p.x) * width) / 2) +
          'px,' +
          Math.round(((1 - p.y) * height) / 2) +
          'px)'
    }
    dirty = false
    return true
  }
  function zoom(n: number) {
    camera.zoom = T.MathUtils.clamp(camera.zoom * n, 0.32, 45)
    camera.updateProjectionMatrix()
    invalidate()
  }
  function orbit(dt: number) {
    camera.position
      .sub(controls.target)
      .applyAxisAngle(new T.Vector3(0, 1, 0), dt * 0.1)
      .add(controls.target)
    controls.update()
    invalidate()
  }
  return { draw, orbit, zoom, reset, canvas, renderer, invalidate, camera }
}
