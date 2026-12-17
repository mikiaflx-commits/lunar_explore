import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import takes from '../voices/data.js'

const script=JSON.parse(await readFile(new URL('../voices/script.json',import.meta.url),'utf8'))
assert.deepEqual(Object.keys(takes).sort(),Object.keys(script).sort(),'Recording and script IDs must match')
const intro=Array.from({length:5},(_,i)=>'intro'+i)
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  // Advance scene transitions deterministically, leaving the real audio clock running.
  await page.addInitScript(()=>{
    let now
    const queue=[]
    window.requestAnimationFrame=cb=>queue.push(cb)
    window.tick=frames=>{
      now??=performance.now()
      for(let i=0;i<frames;i++){
        now+=250
        for(const cb of queue.splice(0))cb(now)
      }
    }
    for(const name of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced','clear'])
      WebGL2RenderingContext.prototype[name]=()=>{}
  })
  await page.goto(process.argv[2]?pathToFileURL(process.argv[2]).href:new URL('../dist/月面回声.html',import.meta.url).href)
  const lengths=await page.evaluate(async takes=>{
    const decoder=new OfflineAudioContext(1,1,44100)
    const ids=new Map(),buffers=new WeakMap(),durations={}
    for(const [id,data] of Object.entries(takes)){
      const raw=atob(data)
      ids.set(raw,id)
      const clip=await decoder.decodeAudioData(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)
      if(!clip.getChannelData(0).some(x=>Math.abs(x)>.01))throw Error('Silent clip '+id)
      durations[id]=clip.duration
    }
    // Match exact MP3 bytes, so generated noise, footsteps and music cannot count.
    const decode=AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData=async function(bytes){
      const id=ids.get(Array.from(new Uint8Array(bytes),x=>String.fromCharCode(x)).join(''))
      const buffer=await decode.call(this,bytes)
      buffers.set(buffer,id||'unknown')
      return buffer
    }
    window.spoken=[]
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      start.apply(this,args)
      const id=buffers.get(this.buffer)
      if(!id)return
      const line={id,offset:args[1]||0,when:args[0]||0,ctx:this.context,stopped:false}
      window.spoken.push(line)
      const stop=this.stop.bind(this)
      this.stop=(...args)=>{stop(...args);line.stopped=true}
    }
    return durations
  },takes)
  for(const id of intro)assert.ok(lengths[id]<4.85,id+' exceeds its shot at '+lengths[id]+' s')
  console.log('Decoded',Object.keys(lengths).length,'clips. Intro seconds:',intro.map(id=>lengths[id].toFixed(3)))
  const tick=(n=1)=>page.evaluate(count=>window.tick(count),n)
  const click=action=>page.locator('#panel [data-act="'+action+'"]').first().click()
  const key=async k=>{await page.keyboard.press(k);await tick()}
  const music=()=>page.locator('.trackLine strong,#panel [data-act="music"],#panel [data-act="sound"]').allTextContents()
  let count=0
  const heard=async id=>{
    await page.waitForFunction(i=>{
      const clip=window.spoken[i]
      return clip&&clip.ctx.currentTime>clip.when+.03
    },count,{polling:15,timeout:5000})
    const line=await page.evaluate(i=>{const {id,offset,stopped}=window.spoken[i];return {id,offset,stopped}},count++)
    assert.equal(line.id,id)
    assert.equal(line.stopped,false)
    return line.offset
  }
  const stopped=async()=>assert.ok(await page.evaluate(()=>window.spoken.at(-1).stopped),'Voice must stop')
  await tick()
  for(const [slot,lang] of ['zh','en'].entries()){
    await page.locator('[data-lang="'+lang+'"]').click()
    await page.locator('[data-slot="'+slot+'"]').click()
    await page.locator('#launch').click();await tick()
    assert.match(await page.innerText('#filmWords'),slot?/Far Horizon/:/远舟七号/)
    await heard('intro0')
    if(!slot)for(const id of intro.slice(1)){await tick(20);await heard(id)}
    await key('Space');await stopped()
    assert.ok(await page.locator('#film').isHidden())
    await key('w');await tick(5);await heard('call')
    await key('m');await stopped()
    await key('m');const resumed=await heard('call')
    assert.ok(resumed>0,'Closing the map resumes the field recording')
    await key('Escape');await stopped()
    await key('Escape');assert.ok(await heard('call')>resumed,'Resume from paused offset')
    await key('Escape');await stopped()
    const before=await music()
    assert.match(before.join(' '),/关闭配乐|Music off/)
    await click('voices')
    assert.deepEqual(await music(),before)
    assert.equal(await page.evaluate(()=>localStorage.getItem('lunar-echo.voice')),'off')
    await click('intro');await tick()
    assert.ok(await page.locator('#film').isVisible())
    assert.equal(await page.evaluate(()=>window.spoken.length),count,'Disabled voice must stay silent')
    await key('Space');await key('Escape');await click('voices')
    assert.equal(await page.evaluate(()=>localStorage.getItem('lunar-echo.voice')),'on')
    assert.deepEqual(await music(),before)
    await click('home');await tick()
  }
  assert.deepEqual(errors,[])
  console.log('Bilingual playback, skip, field calls, pause/resume and independent voice toggle passed.')
}finally{await browser.close()}
