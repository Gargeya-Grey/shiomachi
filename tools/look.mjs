// Draws the scene as the app does and saves it by night and by day: node tools/look.mjs <folder> [season] [moon] [width] [height] [sharpness]
// Season runs from 0 winter to 3 autumn, moon from 0 new to 0.5 full. Judge the scene in these pictures, at the size of a
// real window, and never in a small mock: that is how a softer scene once went out unseen.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// The mod's own files name each other without an ending.
registerHooks({ resolve: (name, context, next) => next(/^\.\/\w+$/.test(name) ? `${name}.ts` : name, context) })
const { sceneFor } = await import('../hooks/scene.ts')
const [, , folder = '.', season = 0, moon = 0.45, width = 2527, height = 1455, sharpness = 1.5] = process.argv
const pictures = sceneFor(+season, +moon).window

const CHROME = process.env.CHROME ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
const profile = mkdtempSync(join(tmpdir(), 'shiomachi-'))
// The pictures lie in a real page, as in the app. Chrome 159 on a Mac crashes on a sandboxed frame in a blank one.
const page = join(profile, 'page.html')
writeFileSync(page, '<!doctype html><title>Shiomachi</title><body>')
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--disable-extensions', '--hide-scrollbars', '--remote-debugging-port=0', `--force-device-scale-factor=${sharpness}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
let said = ''
const address = await new Promise((done, fail) => {
  chrome.stderr.on('data', text => { said += text; const found = said.match(/ws:\/\/\S+/); if (found) done(found[0]) })
  setTimeout(() => fail(new Error('Chrome did not start')), 15_000)
})
const socket = new WebSocket(address), waiting = new Map()
await new Promise(done => { socket.onopen = done })
socket.onmessage = ({ data }) => {
  const { id, error, result } = JSON.parse(data), wait = waiting.get(id)
  if (wait) { waiting.delete(id); error ? wait.fail(new Error(error.message)) : wait.done(result) }
}
// Without this a Chrome that ends early leaves the tool waiting for an answer that never comes.
socket.onclose = ({ code }) => { for (const { fail } of waiting.values()) fail(new Error(`Chrome closed (socket ${code}, exit ${chrome.exitCode ?? chrome.signalCode}): ${said.slice(-600)}`)) }
let calls = 0
const send = (method, params = {}, sessionId) => new Promise((done, fail) => { waiting.set(++calls, { done, fail }); socket.send(JSON.stringify({ id: calls, method, params, sessionId })) })

// Runs in the page. The app parses the markup, writes it out again with its style sheets, leaves it blank past the limit,
// and lays each picture over the last in a frame of its own.
const lay = (sources, mode) => {
  document.body.innerHTML = `<div style="position:fixed;inset:0;color-scheme:${mode}"></div>`
  const host = document.body.firstChild.attachShadow({ mode: 'open' })

  return Promise.all(sources.map(source => {
    const { body } = new DOMParser().parseFromString(source, 'text/html')
    for (const style of body.querySelectorAll('style')) {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(style.textContent)
      style.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join('')
    }
    const written = body.innerHTML
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', '')
    frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0'
    frame.srcdoc = `<!doctype html><style>:root{color-scheme:light dark}html,body{margin:0;height:100%;background:transparent;overflow:hidden}body>svg{display:block;width:100%;height:100%}</style>${written}`
    const shown = new Promise(done => { frame.onload = done })
    host.append(frame)

    return shown.then(() => written.length)
  }))
}

try {
  for (const mode of ['dark', 'light']) {
    const { targetId } = await send('Target.createTarget', { url: pathToFileURL(page).href })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    // Chrome itself runs at that sharpness (0 leaves it so). An imitated one does not reach the frames in every Chrome.
    await send('Emulation.setDeviceMetricsOverride', { width: +width, height: +height, deviceScaleFactor: 0, mobile: false }, sessionId)
    for (let ready = false; !ready;) {
      const { result } = await send('Runtime.evaluate', { expression: "document.title === 'Shiomachi' && document.readyState === 'complete'" }, sessionId)
      ready = result.value
    }
    const look = async () => (await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true }, sessionId)).data
    const blank = await look()
    const { result } = await send('Runtime.evaluate', { expression: `(${lay})(${JSON.stringify(pictures)},'${mode}')`, awaitPromise: true, returnByValue: true }, sessionId)
    // The frames draw one after another: look until four pictures in a row are the same.
    let picture = '', same = 0
    for (let looks = 0; looks < 16 && same < 3; looks++) {
      await new Promise(done => setTimeout(done, 200))
      const next = await look()
      same = next === picture && next !== blank ? same + 1 : 0
      picture = next
    }
    if (same < 3) throw new Error(`The ${mode} scene did not settle`)
    writeFileSync(join(folder, `shiomachi-${mode}.png`), Buffer.from(picture, 'base64'))
    console.log(mode, 'characters as the app writes them (limit 131072):', result.value.join(', '))
    await send('Target.closeTarget', { targetId })
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  // There is nothing for this Chrome to save, so it is stopped at once.
  const gone = new Promise(done => { if (chrome.exitCode !== null || chrome.signalCode !== null) done(); chrome.on('exit', done) })
  chrome.kill('SIGKILL')
  await gone
  // Chrome's helpers let go of the folder a little after Chrome itself is gone.
  for (let tries = 0, left = true; left; tries++) {
    left = await rm(profile, { recursive: true, force: true }).then(() => false, error => { if (tries > 40) throw error; return true })
    if (left) await new Promise(done => setTimeout(done, 250))
  }
}
