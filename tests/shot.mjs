import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const p=await b.newPage({viewport:{width:Number(process.argv[3]||1440),height:Number(process.argv[4]||900)},hasTouch:process.argv[2]==='phone'})
p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
p.on('pageerror',console.error)
await p.goto(pathToFileURL(resolve('dist/月面回声.html')).href)
await p.locator('#loading').waitFor({state:'hidden'})
if(process.argv[2]!=='lobby')await p.locator('#launch').click()
if(process.argv[2]!=='intro'&&process.argv[2]!=='lobby')await p.keyboard.press('Space')
await p.waitForTimeout(1000)
if(process.argv[2]==='phone'||process.argv[2]==='dish'){
  await p.keyboard.press('t')
  await p.waitForTimeout(4650)
}
await p.screenshot({path:'/tmp/moon-'+(process.argv[2]||'preview')+'.png'})
if(process.argv[2]==='measure'){
  await p.keyboard.down('w')
  console.log('Frame times, ms',await p.evaluate(async()=>{
    let last=performance.now(),times=[]
    for(let i=0;i<10;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve))
      const now=performance.now()
      times.push(Math.round(now-last));last=now
    }
    return times
  }))
  await p.keyboard.up('w')
}
await b.close()
