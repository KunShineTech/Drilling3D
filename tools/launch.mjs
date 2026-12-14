import { spawn, execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const url = 'http://127.0.0.1:5188'
async function ready() {
  try {
    const info = await (await fetch(url + '/api/status', { signal: AbortSignal.timeout(800) })).json()
    return info.well === '16A' && typeof info.clients === 'number'
  } catch {
    return false
  }
}
const run = (command, args, options = {}) =>
  execFileSync(command, args, { ...options, stdio: 'inherit', windowsHide: true })
if (!existsSync('dist/index.html')) {
  if (!existsSync('node_modules/.bin/vite.cmd')) run('npm.cmd', ['install'], { shell: true })
  run('npm.cmd', ['run', 'build'], { shell: true })
}
if (!(await ready())) {
  run('dotnet', ['build', 'server', '--nologo'])
  const p = spawn('dotnet', ['run', '--project', 'server', '--no-launch-profile', '--no-build'], {
    windowsHide: true,
    detached: true,
    stdio: 'ignore',
  })
  p.unref()
  for (let i = 0; i < 50 && !(await ready()); i++) await wait(250)
  if (!(await ready())) throw Error('Unable to start ' + url)
}
if (process.argv.includes('--wpf')) run('dotnet', ['run', '--project', 'desktop'])
else if (!process.argv.includes('--check')) spawn('explorer.exe', [url], { windowsHide: true }).unref()
