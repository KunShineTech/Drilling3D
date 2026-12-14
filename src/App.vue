<script setup lang="ts">
import { ref, computed, shallowRef, onMounted, watch, triggerRef } from 'vue'
import Icon from './Icon.vue'
import Trend from './Trend.vue'
import { readFrame, at, floorIndex, tau, forecast, score, type Dataset, type Row } from './data'
import { createScene } from './scene'
import { presets, record, download, type Shot } from './story'
const { data } = defineProps<{ data: Dataset }>()
const { survey, neighbor, logs, frames } = data
const pages = import.meta.env.MODE === 'pages'
const modes = pages ? ['time', 'depth'] : ['time', 'depth', 'live']
const stages = ['井身结构', '钻具组合', '定向预测', '地层与邻井', '钻井液循环', '钻柱力学', '讲解动画']
const icons = [
  'Layers3',
  'Workflow',
  'Compass',
  'Orbit',
  'Waves',
  'ChartNoAxesCombined',
  'Clapperboard',
]
const tips = [
  '井径放大 · 套管设计值 · 地层示意',
  '局部视图 · 轴向压缩 · 顶驱转速驱动',
  '局部视图 · KNN 实验预测 · 工具面示意',
  '相对坐标 · 靶区及地层示意',
  '流量驱动 · 流向及岩屑示意',
  '等截面圆管 · 扭转示意',
]
const layers = ['地层剖面', '套管与井壁', '邻井 16B', '空间网格', '完整测斜线', '示意靶区', '场景标注']
const channels = ['机械钻速', '钻压', '顶驱转速', '入口排量', '泵压', '顶驱扭矩']
const units = ['m/h', 'kN', 'rpm', 'L/s', 'MPa', 'kN·m']
const colors = ['#34e0bc', '#f4b562', '#71aaff', '#b59aff', '#5dd6fb', '#fc9282']
const stage = ref(0),
  layer = ref([true, true, false, true, true, false, true]),
  opacity = ref(0.89),
  spread = ref(0),
  face = ref(45)
const mode = ref('time'),
  idx = ref(2925),
  playing = ref(false),
  speed = ref(60),
  channel = ref(0),
  quality = ref(1.5)
const full = ref(false),
  panel = ref(''),
  status = ref(''),
  err = ref(''),
  pick = ref('iso'),
  message = ref('')
const stageEl = ref<HTMLElement>(),
  fps = ref(0),
  calls = ref(0),
  triangles = ref(0),
  rate = ref(0),
  age = ref(0)
let scene: ReturnType<typeof createScene> | undefined,
  source: EventSource | undefined,
  received = 0,
  lastPacket = 0
const live = shallowRef<Row[]>([]),
  sample = shallowRef<Row | null>(null)
const online = computed(() => mode.value === 'live')
const depth = computed(() => mode.value === 'depth')
const story = computed(() => stage.value === 6)
const shots = ref<Shot[]>(structuredClone(presets)),
  shot = ref(0),
  elapsed = ref(0),
  voice = ref(false),
  saving = ref(false)
const cut = computed(() => shots.value[shot.value]),
  view = computed(() => (story.value ? cut.value.stage : stage.value))
const local = computed(() => [1, 4, 5].includes(view.value))
const limit = computed(() => (depth.value ? logs.length - 1 : frames.length - 1))
const row = computed<Row>(() =>
  online.value
    ? sample.value || [0, null, null, null, null, null, null]
    : depth.value
      ? logs[idx.value]
      : readFrame(frames, idx.value),
)
const md = computed(() => row.value[0])
const station = computed(() => at(survey, md.value))
const noData = computed(() =>
  online.value ? !sample.value : !depth.value && frames[idx.value][1] == null,
)
const predictions = computed(() => forecast(survey, md.value)),
  scores = score(survey)
const stress = computed(() => tau(row.value[6] ?? 0, 127, 108.6))
const fmt = (x: number | null | undefined, d = 1) => (x == null ? '—' : x.toFixed(d))
const time = computed(() =>
  online.value
    ? status.value
    : depth.value
      ? 'MD ' + fmt(md.value) + ' m'
      : frames[idx.value][0].replace(/^(\d+)\/(\d+)\/20 /, '2020-12-0$2 '),
)
const series = computed(() =>
  (depth.value ? logs : frames).map((r) => r[channel.value + (depth.value ? 1 : 2)] as number | null),
)
const history = computed(() =>
  online.value
    ? live.value
    : depth.value
      ? logs.slice(Math.max(0, idx.value - 99), idx.value + 1)
      : frames.slice(Math.max(0, idx.value - 99), idx.value + 1),
)
const small = computed(() =>
  channels.map((_, i) =>
    history.value.map((r) => r[i + (depth.value || online.value ? 1 : 2)] as number | null),
  ),
)
const events = frames
  .map((f, i) => ({ i, v: f[7] ?? 0 }))
  .filter((a, i) => a.v > 0 && frames[i][8] === 1)
  .sort((a, b) => b.v - a.v)
const near = computed(() => {
  const s = station.value
  return neighbor.reduce(
    (a, p) => Math.min(a, Math.hypot(p[3] - s[3], p[4] - s[4], p[5] - s[5])),
    Infinity,
  )
})
const description = computed(
  () => ['井身结构', '钻具装配', '工具面与趋势', '双井对比', '环空返流', '扭转应力'][view.value],
)
function toast(text: string) {
  message.value = text
  setTimeout(() => {
    if (message.value === text) message.value = ''
  }, 3500)
}
function select(i: number) {
  stop()
  stage.value = i
  panel.value = ''
  pick.value = 'iso'
  if (i === 6) {
    setMode('depth')
    go(0)
  } else if (depth.value && idx.value < 1) idx.value = 6500
  layer.value[2] = i === 3
  layer.value[5] = i === 3
  if (i === 2) layer.value[4] = true
  if (i === 5) channel.value = 5
  if (i === 4) channel.value = 3
  if (i === 0) channel.value = 0
  scene?.invalidate()
}
function reset(dir = 'iso') {
  pick.value = dir
  scene?.reset(dir)
}
function setMode(m: string) {
  stop()
  source?.close()
  source = undefined
  sample.value = null
  live.value = []
  age.value = 0
  lastPacket = 0
  received = 0
  mode.value = m
  idx.value = m === 'depth' ? floorIndex(logs, 2543) : 2925
  speed.value = m === 'depth' ? 30 : 60
  if (!pages && m === 'live') {
    status.value = '连接中'
    source = new EventSource('/api/events')
    source.onopen = () => (status.value = '等待数据')
    source.onerror = () => (status.value = '重连中')
    source.onmessage = (e) => {
      const f = JSON.parse(e.data)
      if (f.ts <= lastPacket) return
      lastPacket = f.ts
      received++
      status.value = '接收中'
      pending = [
        f.md,
        f.rop,
        f.wob,
        f.rpm,
        f.flow,
        f.pressure,
        f.torque,
        f.onBottom == null ? null : +f.onBottom,
      ]
    }
  }
  pending = null
}
let pending: Row | null = null,
  writer: ReturnType<typeof record> | null = null
function stop() {
  playing.value = false
  if (writer) {
    writer.stop()
    writer = null
    saving.value = false
  }
  if (voice.value) window.speechSynthesis?.cancel()
}
function speak() {
  if (!voice.value || !window.speechSynthesis) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(cut.value.caption)
  u.lang = 'zh-CN'
  speechSynthesis.speak(u)
}
function go(n: number) {
  shot.value = n
  elapsed.value = 0
  idx.value = floorIndex(logs, cut.value.from)
  layer.value[2] = layer.value[5] = cut.value.stage === 3
  layer.value[4] = true
  if (playing.value) speak()
  scene?.invalidate()
}
function validate() {
  return shots.value.every(
    (s) =>
      s.seconds >= 1 &&
      s.seconds <= 120 &&
      s.from >= 39.624 &&
      s.to <= 3339.084 &&
      s.to > s.from &&
      s.caption.length > 0,
  )
}
function toggle() {
  if (playing.value) {
    stop()
    return
  }
  if (story.value) {
    if (!validate()) {
      toast('请检查分镜时间和井深范围')
      return
    }
    if (elapsed.value >= cut.value.seconds) go(0)
    speak()
  } else if (idx.value >= limit.value) idx.value = 0
  playing.value = true
}
function describe() {
  if (!validate()) return toast('请检查分镜设置')
  const s = cut.value,
    l = logs[floorIndex(logs, s.to)],
    end = at(survey, l[0]),
    p = forecast(survey, l[0])
  const text = [
    '推进至测深 ' + fmt(l[0]) + ' 米，插值垂深 ' + fmt(end[3]) + ' 米，套管显示设计深度。',
    '近景展示示意钻具。终点录井转速 ' + fmt(l[3]) + ' 转每分，钻压 ' + fmt(l[2]) + ' 千牛。',
    p
      ? '在 ' +
        fmt(p.anchor[0]) +
        ' 米测站，KNN 预测后续 30 米井斜为 ' +
        fmt(p.next[1], 2) +
        ' 度，仅供实验。'
      : '此段早期测点不足，暂不提供实验预测。',
    '蓝色曲线为 16B。16A 终点相对井口向东 ' + fmt(end[5]) + ' 米，向北 ' + fmt(end[4]) + ' 米。',
    '录井排量在本镜末端为 ' + fmt(l[4]) + ' 升每秒，环空流动与携岩过程为示意。',
    '终点录井扭矩 ' +
      fmt(l[6]) +
      ' 千牛米。按等截面模型估算，外壁剪应力 ' +
      fmt(l[6] == null ? null : tau(l[6], 127, 108.6)) +
      ' 兆帕。',
  ]
  s.caption = text[s.stage]
}
function storeShots() {
  if (!validate()) return toast('分镜须在 40–3339 m 之间，时长 1–120 秒，终深大于起深')
  localStorage.setItem('forge.shots', JSON.stringify(shots.value))
  toast('已保存在本机浏览器')
}
function exportMovie() {
  if (!scene || !validate()) return toast('请检查分镜设置')
  try {
    stop()
    go(0)
    writer = record(scene.canvas)
    saving.value = true
    toggle()
  } catch {
    toast('当前浏览器不支持 WebM 录制')
  }
}
function snapshot() {
  if (!scene) return
  capture = true
  scene.invalidate()
}
let capture = false
function seek(n: number) {
  stop()
  idx.value = Math.min(limit.value, Math.max(0, n))
}
function peak() {
  select(5)
  setMode('time')
  idx.value = events[0].i
}
function clearViews() {
  full.value = false
  panel.value = ''
}
function switchLayer(i: number) {
  layer.value[i] = !layer.value[i]
}
let redraw = true
watch(
  [idx, stage, layer, opacity, spread, quality, face, sample, view, mode, shot],
  () => (redraw = true),
  { deep: true },
)
onMounted(() => {
  try {
    try {
      const stored = localStorage.getItem('forge.shots')
      if (stored) {
        const saved = JSON.parse(stored)
        if (
          Array.isArray(saved) &&
          saved.length &&
          saved.every(
            (s) =>
              s &&
              Number.isInteger(s.stage) &&
              s.stage >= 0 &&
              s.stage < 6 &&
              typeof s.caption === 'string',
          )
        )
          shots.value = saved
      }
    } catch {
      toast('已载入默认分镜')
    }
    scene = createScene(stageEl.value!, data)
  } catch (e) {
    err.value = '三维初始化失败，请检查 WebGL 2 支持。' + String(e)
    return
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') clearViews()
  })
  let last = performance.now(),
    renderTime = last,
    stats = last,
    count = 0,
    accum = 0,
    ui = 0
  function loop(now: number) {
    requestAnimationFrame(loop)
    if (!scene || document.hidden) {
      last = now
      return
    }
    const dt = Math.min(0.25, (now - last) / 1000)
    last = now
    if (pending && now - ui > 50) {
      sample.value = pending
      live.value.push(pending)
      if (live.value.length > 100) live.value.shift()
      triggerRef(live)
      pending = null
      ui = now
    }
    if (playing.value) {
      if (story.value) {
        elapsed.value += dt
        const s = cut.value
        idx.value = floorIndex(logs, s.from + (s.to - s.from) * Math.min(1, elapsed.value / s.seconds))
        if (elapsed.value >= s.seconds) {
          if (shot.value + 1 < shots.value.length) go(shot.value + 1)
          else stop()
        }
        scene.orbit(dt)
      } else {
        accum += (dt * speed.value) / (depth.value ? 1 : 10)
        if (accum >= 1) {
          idx.value = Math.min(limit.value, idx.value + Math.floor(accum))
          accum %= 1
        }
        if (idx.value >= limit.value) stop()
      }
    }
    if (now - stats >= 1000) {
      fps.value = Math.round((count * 1000) / (now - stats))
      calls.value = scene.renderer.info.render.calls
      triangles.value = scene.renderer.info.render.triangles
      rate.value = Math.round((received * 1000) / (now - stats))
      count = 0
      stats = now
      received = 0
      if (online.value && lastPacket) {
        age.value = Math.max(0, Date.now() - lastPacket)
        if (age.value > 5000 && status.value === '接收中') status.value = '数据过期'
      }
    }
    if (now - renderTime < 15 && !capture) return
    const p = view.value === 2 ? predictions.value : null
    const animate =
      (story.value && playing.value) ||
      (local.value && (playing.value || (online.value && status.value === '接收中')))
    const drawn = scene.draw(
      {
        stage: view.value,
        md: md.value,
        layers: layer.value,
        opacity: opacity.value,
        spread: spread.value,
        rpm: row.value[3] ?? 0,
        flow: row.value[4] ?? 0,
        stress: stress.value,
        face: face.value,
        pred: p?.next ?? null,
        anchor: p?.anchor ?? null,
        quality: quality.value,
      },
      animate ? Math.min(0.12, (now - renderTime) / 1000) : 0,
      redraw || capture,
    )
    if (drawn) {
      count++
      renderTime = now
      redraw = false
      if (writer)
        writer.frame(
          'Drilling3D    /    ' +
            description.value +
            '    ·    MD ' +
            fmt(md.value) +
            ' m   |   FORGE 16A  示意',
          cut.value.caption,
        )
      if (capture) {
        capture = false
        scene.canvas.toBlob((b) => b && download(b, 'Drilling3D.png'))
      }
    }
  }
  requestAnimationFrame(loop)
})
</script>
<template>
  <div class="app" :class="{ full }">
    <header>
      <div class="brand">
        <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
          <path d="M17 2 34 11 17 20 1 11Z" fill="#37e8c1" />
          <path d="m2 17 15 9 16-9M2 24l15 9 16-9" stroke="#37e8c1" stroke-width="3.5" />
          <path d="m17 7 7 4-7 4-7-4Z" fill="#0b1a23" /></svg
        >Drilling<span>3D</span>
      </div>
      <button class="well" @click="panel = 'data'">
        <Icon name="MapPin" /> Utah FORGE <b>16A(78)-32</b><Icon name="ChevronDown" />
      </button>
      <div class="grow"></div>
      <div class="modes" v-if="!story">
        <button v-for="(m, i) in modes" :key="m" :class="{ on: mode === m }" @click="setMode(m)">
          <Icon :name="['Clock3', 'Layers3', 'Radio'][i]" />{{
            ['时序回放', '全井深度', '实时接入'][i]
          }}
        </button>
      </div>
      <button class="ico info" @click="panel = 'data'" title="数据来源">
        <Icon name="Database" />
      </button>
      <button class="ico" @click="panel = 'settings'" title="显示设置">
        <Icon name="Settings2" />
      </button>
    </header>
    <aside class="left">
      <h4>工作场景 <span>07</span></h4>
      <nav>
        <button
          v-for="(s, i) in stages"
          :key="s"
          @click="select(i)"
          :class="{ active: stage === i }"
          :disabled="saving"
        >
          <Icon :name="icons[i]" />{{ s }} <small>0{{ i + 1 }}</small>
        </button>
      </nav>
      <div class="rule"></div>
      <h4>场景图层<Icon name="Layers3" /></h4>
      <div v-for="(n, i) in layers" :key="i">
        <button
          v-if="(local ? [1, 6] : view === 2 ? [4, 6] : [0, 1, 2, 3, 4, 5, 6]).includes(i)"
          class="layer"
          :class="{ off: !layer[i] }"
          @click="switchLayer(i)"
        >
          <i
            :style="{
              background: ['#c49c73', '#acbfce', '#78a7ff', '#7b93a9', '#d9e4ec', '#ffbd5e', '#4ed5c1'][
                i
              ],
            }"
          ></i
          >{{ n }}<Icon :name="layer[i] ? 'Eye' : 'EyeOff'" />
        </button>
      </div>
      <div class="grow"></div>
      <button class="perf" @click="panel = 'settings'">
        <Icon name="Activity" />{{ playing || online || fps > 8 ? fps + ' FPS' : '按需渲染' }}
        <span>WebGL 2</span>
      </button>
    </aside>
    <main>
      <div class="viewport" ref="stageEl"></div>
      <div class="hud">
        <div class="eyebrow">
          <i></i>{{ story ? '讲解动画' : online ? status : depth ? '录井剖面' : '历史回放'
          }}<span>/</span> {{ story ? '0' + (shot + 1) : '0' + (stage + 1) }}
        </div>
        <h1>{{ description }}</h1>
        <div class="hint">{{ tips[view] }}</div>
      </div>
      <div class="angles">
        <button
          v-for="(name, i) in ['三维', '正视', '俯视']"
          @click="reset(['iso', 'side', 'top'][i])"
          :class="{ on: pick === ['iso', 'side', 'top'][i] }"
        >
          {{ name }}
        </button>
      </div>
      <div class="tools">
        <button @click="reset()" title="恢复视角"><Icon name="RotateCcw" /></button>
        <button @click="scene?.zoom(1.25)" title="放大"><Icon name="Plus" /></button>
        <button @click="scene?.zoom(0.8)" title="缩小"><Icon name="Minus" /></button>
        <button @click="snapshot" title="导出透明背景三维截图"><Icon name="Camera" /></button>
        <button @click="full = !full" title="切换专注视图">
          <Icon :name="full ? 'Minimize' : 'Maximize'" />
        </button>
      </div>
      <div v-if="err" class="notice">{{ err }}</div>
      <div class="footlegend" v-if="!story">
        <template v-if="!local"
          ><span><i></i>{{ view === 2 ? '已钻段' : '16A 井眼' }}</span
          ><span v-if="layer[4]"><i class="dashed"></i>完整测斜</span
          ><span><i class="point"></i>井深进度</span
          ><span v-if="layer[2]"><i style="background: #78a7ff"></i>16B</span></template
        >
        <template v-else>{{
          view === 4
            ? '蓝色下行 · 绿色上返 · 橙色岩屑'
            : view === 5
              ? '青 → 红  ·  0–60 MPa  示意色标'
              : 'Blender  /  GLB  ·  组件示意'
        }}</template>
      </div>
      <div class="subtitle" v-else>{{ cut.caption }}</div>
      <div class="warning" v-if="noData || (online && status !== '接收中')">
        {{ online ? '外部输入 · ' + status + ' · 尚无有效新帧' : '井深缺测 · 保持上次位置' }}
      </div>
    </main>
    <aside class="right" v-if="!story">
      <div class="section">
        <h3>
          <Icon name="ScanLine" />井眼位置
          <small>{{ noData ? '缺测' : row[7] == null ? '16A' : row[7] ? '触底' : '离底' }}</small>
        </h3>
        <div class="md">
          <label>测量井深 <b>MD</b></label
          ><strong>{{ noData ? '—' : fmt(md, 2) }} <em>m</em></strong>
        </div>
        <div class="geo">
          <div v-for="(title, i) in ['垂深 TVD', '井斜 INC', '方位 AZI', '狗腿度 DLS']">
            <label>{{ title }}</label><b
              >{{ noData ? '—' : fmt(station[[3, 1, 2, 6][i]], 2)
              }}<em>{{ [' m', '°', '°', ' °/30m'][i] }}</em></b
            >
          </div>
        </div>
      </div>
      <div class="section special" v-if="view !== 0">
        <h3><Icon :name="icons[view]" />{{ description }}</h3>
        <template v-if="view === 1"
          ><p>钻杆 / 测量短节 / 螺杆段 / 稳定器 / PDC</p>
          <p>装配教学模型，未匹配实井钻具清单。</p></template
        >
        <template v-if="view === 2">
          <p>
            示意工具面 <b>{{ face }}°</b>
          </p>
          <input type="range" v-model.number="face" min="0" max="359" />
          <p v-if="predictions">
            末站 +30 m 井斜 / 方位<br /><b
              >{{ fmt(predictions.next[1], 2) }}° / {{ fmt(predictions.next[2], 2) }}°</b
            >
          </p>
          <p v-else>可用历史测点不足</p>
          <p>
            井斜回测 MAE {{ fmt(scores[1], 2) }}°，保持井斜
            {{ fmt(scores[2], 2) }}°。仅实验，不用于导向。
          </p></template
        >
        <template v-if="view === 3"
          ><p>
            至最近 16B 测点 <b>≈ {{ fmt(near) }} m</b>
          </p>
          <p>相对井口近似配准，非防碰评估。</p></template
        >
        <template v-if="view === 4"
          ><p>
            入口排量 <b>{{ fmt(row[4]) }} L/s</b>
          </p>
          <p>粒子速度随排量变化，未求解流场。</p></template
        >
        <template v-if="view === 5"
          ><p>
            外壁剪应力 <b>{{ row[6] == null ? '—' : fmt(stress) }} MPa</b>
          </p>
          <p>假设外径 127、内径 108.6 mm，顶驱扭矩均匀传递。</p>
          <button class="link" @click="peak">回看触底时最大扭矩 <Icon name="ArrowRight" /></button
        ></template>
      </div>
      <div class="section telemetry">
        <h3>
          <Icon name="Activity" />钻井参数<small>{{
            online ? rate + ' Hz' : depth ? 'LAS' : '10 s 采样'
          }}</small>
        </h3>
        <button
          v-for="(name, i) in channels"
          :key="name"
          :class="{ chosen: channel === i }"
          @click="channel = i"
        >
          <div>
            <label
              ><i :style="{ background: colors[i] }"></i
              >{{ depth && i === 2 ? '录井转速' : depth && i === 5 ? '录井扭矩' : name }}</label
            ><b
              >{{ fmt(row[i + 1], i === 4 ? 2 : 1) }} <em>{{ units[i] }}</em></b
            >
          </div>
          <Trend :values="small[i]" :color="colors[i]" />
        </button>
      </div>
      <div class="source">
        <button @click="panel = 'data'">
          <Icon name="Info" />{{ online ? '接口说明' : '公开数据 · CC BY 4.0'
          }}<Icon name="ChevronRight" />
        </button>
      </div>
    </aside>
    <aside class="right editor" v-else>
      <div class="section">
        <h3>
          <Icon name="Clapperboard" />分镜编辑 <small>{{ shots.length }} 镜</small>
        </h3>
        <button
          class="shot"
          v-for="(s, i) in shots"
          :class="{ active: i === shot }"
          @click="(stop(), go(i))"
          :disabled="saving"
        >
          0{{ i + 1 }}　{{ stages[s.stage] }}<small>{{ s.seconds }} s</small>
        </button>
      </div>
      <fieldset class="section" :disabled="playing">
        <label
          >场景<select v-model.number="cut.stage" @change="go(shot)">
            <option v-for="(name, i) in stages.slice(0, 6)" :value="i">{{ name }}</option>
          </select></label
        >
        <div class="col">
          <label>起深 m<input type="number" v-model.number="cut.from" /></label
          ><label>终深 m<input type="number" v-model.number="cut.to" /></label
          ><label>时长 s<input type="number" min="1" max="120" v-model.number="cut.seconds" /></label>
        </div>
        <button class="link" @click="describe"><Icon name="Activity" />按本镜数据生成讲解词</button
        ><label>讲解字幕<textarea v-model="cut.caption" rows="3" maxlength="66"></textarea></label>
        <div class="col">
          <button @click="(shots.splice(shot + 1, 0, { ...cut }), go(shot + 1))">复制镜头</button
          ><button :disabled="shots.length === 1" @click="(shots.splice(shot, 1), go(0))">删除</button
          ><button @click="storeShots">保存</button>
        </div>
        <p><input type="checkbox" v-model="voice" /> 中文朗读（仅预览）</p>
        <button class="primary" @click="exportMovie"><Icon name="Video" />录制字幕视频 · WebM</button>
        <p>录制期间保持页面可见。视频仅含三维画面和字幕。</p>
      </fieldset>
    </aside>
    <footer>
      <template v-if="!online">
        <div class="transport">
          <button
            class="ico"
            @click="story ? (stop(), go(Math.max(0, shot - 1))) : seek(idx - 1)"
            :disabled="saving"
            title="上一步"
          >
            <Icon name="SkipBack" />
          </button>
          <button class="play" @click="toggle" :title="playing ? '暂停' : '播放'">
            <Icon :name="playing ? 'Pause' : 'Play'" />
          </button>
          <button
            class="ico"
            @click="story ? (stop(), go(Math.min(shots.length - 1, shot + 1))) : seek(idx + 1)"
            :disabled="saving"
            title="下一步"
          >
            <Icon name="SkipForward" />
          </button>
          <select v-if="!story" v-model.number="speed" title="回放速度">
            <option v-for="s in [1, 5, 10, 30, 60, 120, 300, 600]" :value="s">
              {{ s }}{{ depth ? ' 点/s' : '×' }}
            </option>
          </select>
        </div>
        <div class="track" v-if="!story">
          <div class="row">
            <span
              ><i :style="{ background: colors[channel] }"></i
              >{{
                depth && channel === 2
                  ? '录井转速'
                  : depth && channel === 5
                    ? '录井扭矩'
                    : channels[channel]
              }}
              · {{ units[channel] }}</span
            ><b>{{ time }}</b
            ><span>{{ idx + 1 }} / {{ limit + 1 }}</span>
          </div>
          <div class="trace">
            <Trend :values="series" :color="colors[channel]" large />
            <div class="mask" :style="{ left: (idx / limit) * 100 + '%' }"></div>
            <input
              type="range"
              min="0"
              :max="limit"
              v-model.number="idx"
              @input="stop"
              aria-label="回放位置"
            />
          </div>
          <div class="ticks">
            <span v-for="i in 6">{{
              depth
                ? fmt(logs[Math.round((limit * (i - 1)) / 5)][0], 0) + ' m'
                : frames[Math.round((limit * (i - 1)) / 5)][0].split(' ')[1]
            }}</span>
          </div>
        </div>
        <div class="track" v-else>
          {{ saving ? '录制中' : '讲解预览' }}　镜头 {{ shot + 1 }}　{{ fmt(elapsed) }} /
          {{ cut.seconds }} s<progress :value="elapsed" :max="cut.seconds"></progress>
        </div>
      </template>
      <template v-else
        ><Icon name="Radio" /><b>16A · 外部数据</b> {{ status }}　{{ rate }} Hz　最近帧
        {{ age ? age + ' ms' : '—' }}
        <div class="grow"></div>
        <button class="link" @click="panel = 'data'">本机接口说明 <Icon name="ArrowRight" /></button
      ></template>
    </footer>
    <div class="veil" v-if="panel" @click.self="panel = ''">
      <article>
        <button class="close ico" @click="panel = ''"><Icon name="X" /></button>
        <template v-if="panel === 'settings'"
          ><h2>显示与性能</h2>
          <label
            >像素比上限<select v-model.number="quality">
              <option :value="1">1.0 · 性能</option>
              <option :value="1.5">1.5 · 均衡</option>
              <option :value="2">2.0 · 清晰</option>
            </select></label
          >
          <p>地层不透明度　{{ fmt(opacity * 100, 0) }}%</p>
          <input type="range" v-model.number="opacity" min=".1" max="1" step=".01" />
          <p>地层展开间距　{{ spread }} m</p>
          <input type="range" v-model.number="spread" min="0" max="56" />
          <p>最近一秒 {{ fps }} 帧 · {{ calls }} 次绘制 / 帧 · {{ triangles }} 三角形 / 帧</p>
          <p>拖动旋转，右键平移，滚轮缩放。静止时按需渲染。</p></template
        >
        <template v-else
          ><h2>Utah FORGE · 16A / 16B</h2>
          <p>
            John McLennan 等 · University of Utah · GDR ·
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank">CC BY 4.0</a>
          </p>
          <p>
            <a href="https://gdr.openei.org/submissions/1283" target="_blank">16A(78)-32 ↗</a>　422
            个测斜点、10,826 个录井点。时序节选 2020-12-08 至 09 日，共 5,785
            帧。时间戳精确到分钟，按名义 10 秒间隔回放。井深表示总进尺。
          </p>
          <p>
            <a href="https://gdr.openei.org/submissions/1516" target="_blank">16B(78)-32 ↗</a>　428
            个测点，按井口位置与高程近似配准。轨迹和角度按测深插值，单位已转换。
          </p>
          <p>
            前三段套管深度按
            <a
              href="https://gdr.openei.org/files/1409/Phase3AYr1%20Annual%20Report.pdf#page=53"
              target="_blank"
              >16A 井身设计图</a
            >，非完井实测。地层、靶区、工具面和设备为示意。KNN 使用最近已完成测站及之前的数据，后 25%
            测站滚动回测 {{ scores[0] }} 次。仅供研究展示。
          </p>
          <p v-if="pages">
            GitHub Pages 展示公开历史数据。需要接入实时数据时，请使用本机 Web 或 WPF 版。
          </p>
          <template v-else>
            <h3>接入本机外部流</h3>
            <p>
              切换至「实时接入」后，可向本机 POST /api/telemetry 推送 16A 数据。测试命令
              <code>node tools/push.mjs 10 600</code> 使用公开历史记录。输入来源由发送方决定，5
              秒无新帧提示过期。
            </p>
          </template>
        </template>
      </article>
    </div>
    <div v-if="message" class="notice">{{ message }}</div>
  </div>
</template>
