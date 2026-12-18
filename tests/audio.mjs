// Exercise the real Web Audio graph in a headless browser. Set AUDIO_OUT to
// a filename to save the stereo 48 kHz signed 16-bit master alongside the test.
import { chromium } from 'playwright'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { open } from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('..',import.meta.url))
const code=await build({stdin:{contents:`
  import {AudioSystem} from './audio.js'
  import {scores} from './score.js'
  import {setLanguage} from './locale.js'
  Object.assign(window,{AudioSystem,scores,setLanguage})`,resolveDir:root},bundle:true,write:false})
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome'})
const out=process.env.AUDIO_OUT && await open(process.env.AUDIO_OUT,'w')
try{
  const page=await browser.newPage()
  await page.addScriptTag({content:code.outputFiles[0].text})
  if(out)await page.exposeFunction('saveSamples',chunk=>out.write(Buffer.from(chunk,'base64')).then(()=>{}))
  const report=await page.evaluate(async exportMaster=>{
    const names=window.scores.map(s=>s.title)
    const trackLengths=window.scores.map(s=>s.phrases*s.beats*60/s.bpm)
    const total=trackLengths.reduce((a,b)=>a+b,0)
    const rate=exportMaster?48000:16000
    const setup=(length,sampleRate)=>{
      const transport=new OfflineAudioContext(2,Math.round(length*sampleRate),sampleRate)
      const audio=new AudioSystem()
      // During deterministic scheduling steps the offline context is suspended,
      // but the game transport should behave as if the player were still active.
      audio.ctx=new Proxy(transport,{get(c,k){
        if(k==='state')return 'running'
        const value=Reflect.get(c,k,c)
        return typeof value==='function'?value.bind(c):value
      }})
      audio._setup()
      return {transport,audio}
    }
    const {transport,audio}=setup(total+4,rate)
    function check(condition,message){if(!condition)throw Error(message)}
    const schedule=(c,at,fn)=>c.suspend(at).then(()=>{try{fn()}finally{c.resume()}})
    const jobs=[],order=[]
    let at=0,maxNotes=0
    for(const [i,track] of scores.entries()){
      for(let j=0;j<track.phrases;j++){
        const trigger=()=>{
          audio.update(.025)
          check(audio.track===i&&audio.chord===j+1,'missed phrase '+i+'/'+j)
          maxNotes=Math.max(maxNotes,audio.notes.size)
          if(!j)order.push(audio.trackName())
        }
        if(!at)trigger()
        else jobs.push(schedule(transport,at-.116,trigger))
        at+=60*track.beats/track.bpm
      }
    }
    if(!exportMaster)jobs.push(schedule(transport,at-.115,()=>{
      audio.update(.025)
      check(audio.track===0&&audio.lap===1&&audio.chord===1,'playlist did not wrap')
    }))
    const began=performance.now()
    const music=await transport.startRendering()
    await Promise.all(jobs)
    const left=music.getChannelData(0),right=music.getChannelData(1)
    function stats(buf,start,end){
      start=Math.round(start);end=Math.round(end)
      let peak=0,power=0,jump=0
      for(let ch=0;ch<2;ch++){
        const data=buf.getChannelData(ch)
        for(let n=start;n<end;n++){
          const v=data[n]
          peak=Math.max(peak,Math.abs(v))
          power+=v*v
          jump=Math.max(jump,Math.abs(v-data[n? n-1:0]))
        }
      }
      return {peak,rms:Math.sqrt(power/(2*(end-start))),jump}
    }
    let cursor=0
    const levels=trackLengths.map((duration,i)=>{
      const start=Math.round(cursor*rate)
      cursor+=duration
      const stat=stats(music,start,Math.round(cursor*rate))
      check(stat.peak<.82&&stat.rms>.012&&stat.jump<.14,'unsafe mix at '+i+' '+JSON.stringify(stat))
      return {name:order[i],start:start/rate,...stat}
    })
    const ms=Math.round(performance.now()-began)
    if(exportMaster){
      const gain=.85/Math.max(...levels.map(level=>level.peak))
      for(let base=0;base<music.length;base+=98304){
        const len=Math.min(98304,music.length-base)
        const pcm=new Int16Array(2*len)
        for(let i=0;i<len;i++){
          const k=i+base,g=32767*gain*Math.min(1,(music.length-k)/(rate*4))
          pcm[2*i]=Math.round(left[k]*g)
          pcm[2*i+1]=Math.round(right[k]*g)
        }
        const bytes=new Uint8Array(pcm.buffer)
        let s=''
        for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
        await saveSamples(btoa(s))
      }
    }
    // Manual skips must not build up sustained oscillators. Music off must
    // still leave the six individually countable distress taps audible.
    const {transport:c,audio:a}=setup(13,48000)
    const control=[]
    a.setMusic(false)
    a.play('knocks')
    a.play('knocks')
    control.push(schedule(c,3.05,()=>a.play('treasure')))
    control.push(schedule(c,4.8,()=>{a.setMusic(true);a.update(.02)}))
    for(let i=1;i<=12;i++)control.push(schedule(c,4.8+i*.38,()=>{
      setLanguage(i%2?'zh':'en')
      check(a.nextTrack()===names[i%names.length][i%2?0:1],'wrong track or localization')
    }))
    control.push(schedule(c,10,()=>{a.setMuted(true);a.play('quake')}))
    control.push(schedule(c,11,()=>{a.setMuted(false);a.update(.05,{driving:true,speed:7})}))
    const effects=await c.startRendering()
    await Promise.all(control)
    for(const start of [0,.281,.568,1.414,1.714,1.989,3.05])
      check(stats(effects,Math.round(start*48000),Math.round((start+.12)*48000)).peak>.03,'missing cue')
    check(stats(effects,10.3*48000,10.99*48000).peak<.001,'mute failed')
    const fx=stats(effects,0,effects.length)
    check(fx.peak<.85 && fx.jump<.21,'effect peak or discontinuity '+JSON.stringify(fx))
    // An isolated motor should emit an unlock, coast to silence on pause,
    // resume mid-stroke without a new unlock and click once at the stop.
    const doors=['hatch','airlock','lift','platform','yardGate','railGate']
    const {transport:d,audio:m}=setup(2*doors.length,48000)
    const events=[]
    doors.forEach((name,i)=>{
      const at=i*2
      events.push(schedule(d,at+.01,()=>{m.play(name);m.setDoor(name,.08)}))
      events.push(schedule(d,at+.22,()=>m.setDoor(name,.48)))
      events.push(schedule(d,at+.58,()=>m.stopDoor()))
      events.push(schedule(d,at+1,()=>m.setDoor(name,.62)))
      events.push(schedule(d,at+1.35,()=>m.stopDoor(true)))
    })
    const motors=await d.startRendering()
    await Promise.all(events)
    doors.forEach((name,i)=>{
      const peak=(start,end)=>stats(motors,(2*i+start)*48000,(2*i+end)*48000).peak
      check(peak(.02,.18)>.03&&peak(.42,.56)>.012,name+' release / motor missing')
      check(peak(.87,.98)<.001,name+' not silent on pause')
      check(peak(1.1,1.32)>.012&&peak(1.36,1.45)>.04,name+' resume / latch missing')
      check(peak(1.73,1.99)<.001&&peak(0,2)<.65,name+' stuck / clipped')
    })
    return {order,levels,maxNotes,fx,ms,duration:total}
  },!!out)
  console.log(JSON.stringify(report,null,2))
  assert.equal(report.order.length,4)
  assert(new Set(report.order).size===4)
  assert(report.maxNotes<170)
}finally{
  if(out)await out.close()
  await browser.close()
}
