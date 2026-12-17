import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import takes from '../voices/data.js'
import timing from '../voices/timing.js'

const script=JSON.parse(await readFile(new URL('../voices/script.json',import.meta.url),'utf8'))
assert.deepEqual(Object.keys(takes).sort(),Object.keys(script).sort(),'Recording and script IDs must match')
assert.deepEqual(Object.keys(timing).sort(),Object.keys(takes).sort(),'All recordings need cues')
for(const [id,[speaker,...parts]] of Object.entries(script)){
  assert.ok(['earth','song','zhou','xu','child'].includes(speaker),id+' must have an identified non-player speaker')
  const [duration,...marks]=timing[id]
  assert.equal(marks.length,parts.length,id+' must have a mark for every phrase')
  assert.equal(marks[0],0)
  for(const [i,[en,zh]] of parts.entries()){
    assert.match(en,/[A-Za-z]/)
    assert.match(zh,/\p{Script=Han}/u)
    assert.ok(marks[i]<duration&&(!i||marks[i]>marks[i-1]),id+' timestamps must be strictly increasing')
  }
}
const intro=Array.from({length:5},(_,i)=>'intro'+i)
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:720}})
  page.setDefaultTimeout(8000)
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
  for(const [id,duration] of Object.entries(lengths))
    assert.ok(Math.abs(timing[id][0]-duration)<.075,id+' timing must follow the encoded recording')
  console.log('Decoded',Object.keys(lengths).length,'clips. Intro seconds:',intro.map(id=>lengths[id].toFixed(3)))
  const tick=(n=1)=>page.evaluate(count=>window.tick(count),n)
  const click=action=>page.locator('#panel [data-act="'+action+'"]').first().click()
  const captions=async (layer,value)=>{
    const selector='#'+layer+' [data-caption="'+value+'"]'
    await page.locator(selector).click()
    assert.equal(await page.evaluate(()=>localStorage.getItem('lunar-echo.captions')),value)
    assert.equal(await page.locator(selector).getAttribute('aria-pressed'),'true')
  }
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
    const choice=slot?'zh':'en',col=slot?1:0
    await page.locator('[data-lang="'+lang+'"]').click()
    await captions('lobby',choice)
    await page.locator('[data-slot="'+slot+'"]').click()
    await page.locator('#launch').click();await tick()
    assert.equal(await page.innerText('#filmWords'),script.intro0[1][col])
    await heard('intro0')
    if(!slot){
      await page.waitForFunction(mark=>{
        const {ctx,when}=window.spoken[0]
        return ctx.currentTime>when+mark
      },timing.intro0[2]+.02,{polling:30})
      await tick()
      assert.equal(await page.innerText('#filmWords'),script.intro0[2][col])
      for(const id of intro.slice(1)){
        await tick(20);await heard(id)
        assert.equal(await page.innerText('#filmWords'),script[id][1][col])
      }
    }
    await key('Space');await stopped()
    assert.ok(await page.locator('#film').isHidden())
    await key('w');await tick(5);await heard('call')
    assert.equal(await page.innerText('#radioWords'),script.call[1][col])
    await key('m');await stopped()
    assert.ok(await page.locator('#radioCaption').isHidden())
    await key('m');const resumed=await heard('call')
    assert.ok(resumed>0,'Closing the map resumes the field recording')
    assert.ok(await page.locator('#radioCaption').isVisible())
    await key('Escape');await stopped()
    assert.ok(await page.locator('#radioCaption').isHidden())
    await captions('panel','off')
    await key('Escape');assert.ok(await heard('call')>resumed,'Resume from paused offset')
    assert.ok(await page.locator('#radioCaption').isHidden(),'Voice must play even with subtitles off')
    await key('Escape');await stopped()
    const before=await music()
    assert.match(before.join(' '),/关闭配乐|Music off/)
    await captions('panel',choice)
    await click('voices')
    assert.deepEqual(await music(),before)
    assert.equal(await page.evaluate(()=>localStorage.getItem('lunar-echo.voice')),'off')
    await click('intro');await tick()
    assert.ok(await page.locator('#film').isVisible())
    assert.ok(await page.locator('#filmCaption').isVisible(),'Subtitles with voice off')
    assert.equal(await page.innerText('#filmWords'),script.intro0[1][col])
    assert.equal(await page.evaluate(()=>window.spoken.length),count,'Disabled voice must stay silent')
    await key('Space');await key('Escape');await click('voices')
    assert.equal(await page.evaluate(()=>localStorage.getItem('lunar-echo.voice')),'on')
    assert.deepEqual(await music(),before)
    await click('home');await tick()
    assert.equal(await page.locator('#lobby [data-caption="'+choice+'"]').getAttribute('aria-pressed'),'true')
  }
  assert.deepEqual(errors,[])
  console.log('Bilingual phrase timing, skip, field calls, pause/resume and independent voice and caption settings passed.')
}finally{await browser.close()}
