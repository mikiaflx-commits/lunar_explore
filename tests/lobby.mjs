import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {gameVersion} from '../locale.js'
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
const page=await browser.newPage({viewport:{width:1360,height:810}})
const errors=[]
page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
page.on('console',e=>{if(e.type()==='error'){console.error(e.text());errors.push(e.text())}})
await page.goto(pathToFileURL(resolve('dist/月面回声.html')).href)
page.setDefaultTimeout(10000)
const shot=async name=>{
  await page.waitForTimeout(400)
  await page.screenshot({path:'/tmp/'+name+'.png'})
}
const click=sel=>page.locator(sel).first().click()
const checkVersion=async()=>{
  assert.ok((await page.title()).endsWith(' v'+gameVersion))
  assert.ok((await page.locator('#lobby .branch').innerText()).endsWith('v'+gameVersion))
}
await page.locator('#loading').waitFor({state:'hidden'})
await checkVersion()
await shot('launcher')
await click('[data-lang="en"]')
await checkVersion()
await click('[data-slot="2"]')
await shot('english-menu')
await click('#lobby [data-item="4"]')
await shot('lost-items')
await page.keyboard.press('Escape')
await page.setViewportSize({width:390,height:844})
await shot('phone-menu')
await page.setViewportSize({width:1280,height:760})
await click('#launch')
await page.waitForTimeout(850);await shot('intro-en')
await page.keyboard.press('Space')
await shot('hud-en')
await page.keyboard.press('Escape')
await shot('pause-en')
const now=await page.locator('.trackLine strong').textContent()
await click('#panel [data-act="nextTrack"]')
assert.notEqual(await page.locator('.trackLine strong').textContent(),now)
await click('#panel [data-act="home"]')
await shot('save-en')
assert.deepEqual(errors,[])
}finally{await browser.close()}
