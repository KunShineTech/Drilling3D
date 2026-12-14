export interface Shot {
  stage: number
  from: number
  to: number
  seconds: number
  caption: string
}
export const presets: Shot[] = [
  { stage: 0, from: 40, to: 1550, seconds: 6, caption: '从井口到深部，剖面显示多层套管和井眼轨迹。' },
  {
    stage: 1,
    from: 1550,
    to: 1750,
    seconds: 5,
    caption: '钻柱下端连接测量短节、螺杆段、稳定器和钻头。',
  },
  {
    stage: 2,
    from: 2100,
    to: 2250,
    seconds: 6,
    caption: '沿测斜轨迹推进，紫色线段表示近邻模型的三十米预测。',
  },
  {
    stage: 3,
    from: 2250,
    to: 3339,
    seconds: 6,
    caption: '两口定向井在深部延伸。蓝线为邻井，橙色盒为示意靶区。',
  },
  {
    stage: 4,
    from: 2460,
    to: 2550,
    seconds: 6,
    caption: '蓝色粒子向下流动，绿色流体携带橙色岩屑沿环空上返。',
  },
  { stage: 5, from: 2550, to: 2700, seconds: 5, caption: '顶驱扭矩驱动理想圆管的扭转应力示意。' },
]
export function download(blob: Blob, file: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = file
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
export function record(canvas: HTMLCanvasElement) {
  const c = document.createElement('canvas')
  c.width = 1280
  c.height = 720
  const ctx = c.getContext('2d')!,
    stream = c.captureStream(30)
  const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) =>
    MediaRecorder.isTypeSupported(t),
  )
  if (!mimeType) throw Error('WebM 编码不可用')
  const writer = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 }),
    parts: Blob[] = []
  writer.ondataavailable = (e) => {
    if (e.data.size) parts.push(e.data)
  }
  writer.onstop = () => {
    stream.getTracks().forEach((t) => t.stop())
    download(new Blob(parts, { type: 'video/webm' }), 'Drilling3D.webm')
  }
  writer.start(1000)
  return {
    frame(title: string, caption: string) {
      ctx.fillStyle = '#0b1722'
      ctx.fillRect(0, 0, c.width, c.height)
      const k = Math.min(1280 / canvas.width, 612 / canvas.height)
      ctx.drawImage(
        canvas,
        (1280 - canvas.width * k) / 2,
        54 + (594 - canvas.height * k) / 2,
        canvas.width * k,
        canvas.height * k,
      )
      ctx.fillStyle = '#091420de'
      ctx.fillRect(0, 648, 1280, 72)
      ctx.fillRect(0, 0, 1280, 54)
      ctx.fillStyle = '#54ead1'
      ctx.font = 'bold 22px Microsoft YaHei'
      ctx.fillText(title, 32, 35)
      ctx.fillStyle = '#a4bacc'
      ctx.font = '16px Segoe UI'
      ctx.fillText('McLennan et al.  /  Utah FORGE 16A + 16B  ·  GDR  ·  CC BY 4.0', 796, 33, 456)
      ctx.fillStyle = 'white'
      ctx.font = '24px Microsoft YaHei'
      ctx.fillText(caption, 32, 692, 1210)
    },
    stop: () => writer.stop(),
  }
}
