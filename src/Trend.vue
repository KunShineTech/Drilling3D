<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
const props = defineProps<{ values: (number | null)[]; color: string; large?: boolean }>()
const el = ref<HTMLCanvasElement>()
function draw() {
  const c = el.value
  if (!c) return
  const k = Math.min(2, devicePixelRatio),
    w = (c.width = c.clientWidth * k),
    h = (c.height = c.clientHeight * k)
  if (!w || !h) return
  const ctx = c.getContext('2d')!,
    list = props.values
  const valid = list.filter((x) => x != null)
  const min = Math.min(...valid),
    max = Math.max(...valid)
  if (!valid.length) return
  ctx.lineWidth = k * 1.5
  ctx.strokeStyle = props.color
  ctx.lineJoin = 'round'
  const fill = ctx.createLinearGradient(0, 0, 0, h)
  fill.addColorStop(0, props.color + '55')
  fill.addColorStop(1, props.color + '04')
  ctx.fillStyle = fill
  let start = -1,
    last = 0
  function finish() {
    if (start < 0) return
    ctx.stroke()
    ctx.lineTo(last, h)
    ctx.lineTo(start, h)
    ctx.closePath()
    ctx.fill()
    start = -1
  }
  for (const [i, v] of list.entries()) {
    if (v == null) {
      finish()
      continue
    }
    const x = (w * i) / Math.max(1, list.length - 1),
      y = max === min ? h * 0.5 : h - 2 - ((v - min) / (max - min)) * (h - 5)
    if (start < 0) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      start = x
    } else ctx.lineTo(x, y)
    last = x
  }
  finish()
}
const observer = new ResizeObserver(draw)
onMounted(() => {
  observer.observe(el.value!)
  draw()
})
onBeforeUnmount(() => observer.disconnect())
watch(() => [props.values, props.color], draw)
</script>
<template><canvas ref="el" :class="large ? 'large' : 'spark'" /></template>
