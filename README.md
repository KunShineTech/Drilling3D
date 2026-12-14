# Drilling3D

定向钻井三维可视化原型，使用 Utah FORGE 16A 和 16B 公开地热井数据。Web 和 WPF 共用 Vue 3、TypeScript、Three.js 与 WebGL 2 场景。ASP.NET Core 提供静态文件、遥测校验和 SSE 推送。支持脱网演示。此版只用于教学、研究和回放，不能用于现场控制、定向指令、安全判定或防碰计算。

## 发布到 GitHub Pages

1. 在 [仓库的 Pages 设置](https://github.com/KunShineTech/Drilling3D/settings/pages) 中，找到 **Build and deployment → Source**，选择 **GitHub Actions**。只需设置一次，不用创建额外的工作流、`gh-pages` 分支或访问令牌。
2. 将项目源码提交并推送至 `main`。请保留 [工作流](.github/workflows/pages.yml)、`package-lock.json`、`tests/` 及 `public/` 下的 JSON 和 GLB 文件。推送前确认公开数据目录未混入私有井场资料。
3. 在 [Actions → Drilling3D Pages](https://github.com/KunShineTech/Drilling3D/actions/workflows/pages.yml) 查看进度。若先上传了代码，之后才选择发布来源，在此点击 **Run workflow** 并选择 `main`。部署成功后打开 [Drilling3D 演示站](https://kunshinetech.github.io/Drilling3D/)，实际网址以部署任务返回的链接为准。

提交到 `main` 后，工作流使用 Node.js 24 安装锁定版本、运行数据测试与类型检查、构建静态站，并用 Chrome 在项目子路径下验证回放、井数据及两个 GLB 模型。只有通过检查的 `main` 构建会发布。向 `main` 发起的拉取请求只运行检查。

Pages 版保留七个场景和公开数据回放。实时接入依赖 ASP.NET Core，仅在本机 Web 和 WPF 版提供。自动发布的目录为 `dist-pages/`，与本机 `dist/` 独立，两个构建目录均无需提交。详见 [GitHub Pages 发布来源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

在已安装依赖的项目根目录，可以用以下命令复验静态构建。浏览器测试在 Windows 使用 Edge，在 Linux 使用 Chrome。

```powershell
npm.cmd test
npm.cmd run build:pages
npm.cmd run check:pages
```

## 本机启动

Windows 上进入 `E:\Drilling3D`，双击 `Web.cmd` 或 `WPF.cmd`。两个入口共用 [本机服务](http://127.0.0.1:5188/)。首次从源码运行需要 Node 24、npm、.NET 10 SDK 和联网还原依赖，桌面端还需要 WebView2 Runtime。数据和 GLB 均随项目提供，无需重新运行 Blender。

可在前台运行以下命令进行开发。服务监听回环地址，已有服务时无需重复启动。更新前端后重新执行构建并刷新页面。

```powershell
Set-Location E:\Drilling3D
npm.cmd ci
npm.cmd run build
npm.cmd start
```

- `npm.cmd run dev` 在另一个终端启动 Vite 开发服务器，代理 /api 至 5188。
- `npm.cmd run desktop` 在已有服务上打开 WPF。`dotnet run --project desktop -- --smoke` 检查实际 WebView2 页面、WebGL 及 MD，退出码 0 表示通过。
- 双击启动时，服务在应用关闭后保持可用。需要关闭时，在任务管理器核对路径后结束本项目的 Drilling.Server.exe。前台启动时按 Ctrl+C 即可。
- 默认暂停在 2020 年 12 月 8 日 22 时 40 分的钻进区间。点击底部播放，拖动曲线定位，右栏选择曲线。时序回放 60× 对应每秒 6 条记录。全井深度按点数前进，不代表真实时间。
- 拖动旋转、右键平移、滚轮缩放。左侧切换图层，右上设置地层透明度、展开间距和像素比。相机图标导出透明背景 PNG，仅含三维内容。

## 七个工作场景及边界

|阶段|已实现|适用范围|
|---|---|---|
|01 井身结构|16A 测斜、全井线、进度、前三段套管设计深度、井架、剖面、标注|套管纵向简化为直段，直径放大。井深为总进尺，不推算离底钻头位置|
|02 钻具组合|钻杆、测量短节、螺杆段、稳定器、Blender PDC 钻头和井壁剖视|示意装配，长度压缩。转速按输入通道演示，没有实测井下转速|
|03 定向预测|工具面角度示意、30 m 实验预测和滚动回测|工具面手动设置，未接入井下仪器。离线井位插值使用完井测斜，仅模型特征遵守时间截断|
|04 地层与邻井|双井、最近邻测点、示意靶区、展开式分层|没有实测地层面、正式坐标校核、误差椭球或安全间距计算|
|05 钻井液|入口排量驱动 720 个粒子，示意下行、环空上返和携岩|未求解 CFD、压力或颗粒沉降|
|06 钻柱力学|扭矩曲线、回看触底最大扭矩、假定等截面圆管外壁剪应力和颜色|按 16·T·D / [π(D⁴−d⁴)] 计算，T 为 N·mm，D=127 mm、d=108.6 mm，结果 MPa。忽略摩阻、接头和动态载荷。峰值不代表事故|
|07 讲解动画|6 个默认分镜、复制删除、起止深度与时长、按录井或 KNN 结果套用模板生成字幕、本地保存、语音预览和 WebM 录制|录制时保持前台，1280×720，含三维画面和字幕。朗读由系统合成，语音可用性依赖本机，不写入视频。无外部大模型调用|

## 数据来源与转换

项目代码沿用仓库 LICENSE。以下数据按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名，未获得作者背书。公开表格经截取、换算、重新配准和 JSON 化处理。

- John McLennan, Greg Nash, Joseph Moore, Gosia Skowron, Steven Woolsey. [Utah FORGE: Well 16A(78)-32 Drilling Data](https://gdr.openei.org/submissions/1283). University of Utah, Geothermal Data Repository, 2021. DOI [10.15121/1776602](https://doi.org/10.15121/1776602)。
- John McLennan et al. [Utah FORGE: Well 16B(78)-32 Drilling Data](https://gdr.openei.org/submissions/1516). University of Utah, Geothermal Data Repository, 2023. DOI [10.15121/1998591](https://doi.org/10.15121/1998591)。
- [Utah FORGE Phase 3A Year 1 Annual Report 井身结构设计图](https://gdr.openei.org/files/1409/Phase3AYr1%20Annual%20Report.pdf#page=53) 提供前三段 100、1600、5260 ft 设计值。岩层纹理、靶区、设备外形和色标由程序生成。
- `public/sources.json` 保存原文件链接、字节范围和 SHA-256。`npm.cmd run data` 读取 work 缓存，缺少时用 curl.exe 下载。重新生成时核对清单与 Git 差异。`tools/prepare.mjs` 是字段映射的依据。
- 16A Survey.xlsx 422 站，16B Final Survey Report.txt 428 站。采用报告 TVD/N/E 列，无二次轨迹积分。16B 井口相对 16A 东 10.17 ft、北 120.76 ft，KB 高 3.65 ft。按 0.3048 m/ft 近似换算。世界轴 (东, −垂深, −北)。用 MD 二分查找，方位按最短圆弧插值。DLS 自 °/100 ft 换至 °/30 m。
- 16A Horizon Final Mud Log LAS 以 1 ft 采样，选取 130–10955 ft 和测斜相交的 10,826 点。10 秒 CSV 字节 71400000–72599999 的完整行共 5785 条，时间范围 2020-12-08 14:30 至 12-09 06:37。只保留原始分钟精度，不补造秒数。按名义间隔顺序回放，不校正采集缺口。6 条缺 MD 记录保留上一个几何位置并显示缺测。空白和 −999.25 映射为 null，保留负值与离底工况。传感器未做工程标定或清洗诊断。
- `public/forge.json` 中 survey/neighbor 每行为 MD、INC、AZI、TVD、N、E、DLS。logs 每行为 MD、ROP、WOB、RPM、流量、泵压、扭矩。frames 在开头增加原始时间，末尾增加触底标志。测量单位见下。
- 可选重新生成模型，命令为 `& 'E:\Blender 5.3\blender.exe' -b -t 4 --python-exit-code 1 -P tools/models.py`。该脚本使用空白后台场景，覆盖 public 内两个生成文件。

## 本机实时输入

先选择「实时接入」。在项目根目录运行 `node tools/push.mjs 10 600`，按约 10 Hz 将 600 条公开历史样本推送给所有本机订阅者。测试时用当前发送时间替代历史时间。外部输入只映射到 16A 固定轨迹，未接井场和 WITSML。不要与真实发送端并用。

`POST http://127.0.0.1:5188/api/telemetry`，Content-Type 为 application/json。PowerShell 示例

```powershell
$frame = @{
  well='16A'
  ts=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  md=2543.486
  rop=21.673
  wob=178.804
  rpm=69.708
  flow=40.786
  pressure=26.299
  torque=12.594
  onBottom=$true
}
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:5188/api/telemetry -ContentType application/json -Body ($frame | ConvertTo-Json)
```

- ts 为 Unix 毫秒，md 为米，rop 为 m/h，wob 为 kN，rpm 为顶驱转/分，flow 为 L/s，pressure 为 MPa，torque 为 kN·m。仅 onBottom 可省略。MD 范围 0–3339.084 m，时间戳窗口为过去 60 秒至未来 2 秒，重复或乱序返回 409，格式与范围错误返回 400。
- `GET /api/events` 订阅 SSE，`GET /api/status` 返回连接数和最近时间戳。每连接有界队列 8 帧，滞后时丢最老帧。页面最多每秒刷新 20 次数据，曲线保留最近 100 个显示样本。5 秒无新帧提示过期。此接口无持久化、鉴权、补传和多井隔离，仅限本机演示，禁止公开代理。
- 实时可视化按最新帧显示，不能代替完整采集存档。相机与局部动画按浏览器刷新率驱动。静止画面按需重绘。

## 模型评估与复验

`src/data.ts` 按最后已完成测站取方向向量和前 30 m 方向变化，比较历史邻居，等权平均最近 6 条的后续 30 m 井斜和方位增量。训练标签不得越过当前测站。紫线用两端切向量近似积分。16A 最后四分之一测站中有 104 个可验证样本。井斜平均绝对误差 KNN 2.71°，保持井斜 1.88°。模型未胜过基线，无跨井验证或不确定性校准。

```powershell
npm.cmd test
npm.cmd run build
dotnet build server
dotnet build desktop
# 在运行本机服务且无生产数据源时执行浏览器集成测试
npm.cmd run check:ui
```

测试使用已安装的 Edge，依次检查 7 个视图、GLB 请求、分镜、WebM 解码尺寸、PNG、深度拖动、非法帧、乱序、突发输入、末帧与失效提示。`$env:FULL_MOVIE='1'` 可测试完整影片。测试和数据缓存输出在 work，构建目录为 dist。
