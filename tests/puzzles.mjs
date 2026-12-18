import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {puzzleInput,puzzleBody,task} from '../puzzles.js'
import {setLanguage} from '../locale.js'

// Check every possible static answer, including plausible wrong answers.
const power=[]
for(let mask=0;mask<256;mask++){
  const lines=Array.from({length:8},(_,i)=>(mask>>i)&1)
  if(puzzleInput('power',{lines},'submit').success)power.push(lines.join(''))
}
assert.deepEqual(power,['10010110'])
const matched=[]
for(let freq=1;freq<=8;freq++)for(let phase=0;phase<=315;phase+=45)for(let gain=25;gain<=100;gain+=5){
  if(puzzleInput('relay',{freq,phase,gain},'submit').success)matched.push([freq,phase,gain])
}
assert.deepEqual(matched,[[4,180,100]])
const addresses=[]
for(let i=0;i<100000;i++){
  const digits=String(i).padStart(5,'0')
  if(puzzleInput('control',{digits},'submit').success)addresses.push(digits)
}
assert.deepEqual(addresses,['26187'])
console.log('Unique solutions across 256 bus states, 1024 carrier settings and 100,000 addresses.')

const paths={
  westGrid:[...'0012222'].map(i=>'turn'+i),
  eastGrid:[...'0000011112'].map(i=>'feed'+i+'+'),
  eastRail:[...'2031'].map(i=>'span'+i),
  power:['line0','line3','line5','line6'],
  relay:['freq+','freq+','phase-','phase-',...Array(10).fill('gain+')],
  ice:[1,0,2,3,1,3,1,0,1].flatMap((n,i)=>Array(n).fill('remoteI'+i)),
  clock:[...'01112222222'].map(k=>'remoteC'+k),
  train:[...'DBEAC'].map(k=>'wire'+k),
  seismic:['pad0-','pad0-','pad0-','pad1+','pad1+',...Array(4).fill('pad2-')],
  pump:['01','12','20','12','20','12','01','12','20'].map(pair=>'pour'+pair),
  refuge:[...'0235'].map(k=>'med'+k),
  control:[...'26187'].map(k=>'num'+k)
}
for(const locale of ['zh','en']){
  setLanguage(locale)
  for(const [type,actions] of Object.entries(paths)){
    let state={}
    assert.ok(puzzleInput(type,state,'submit').feedback)
    for(const action of actions){
      const content=puzzleBody(type,state,'',2)
      if(locale==='en')assert.doesNotMatch(content,/\p{Script=Han}/u)
      assert.ok(content.includes('data-act="'+action+'"'))
      assert.ok(task(type,state).answer)
      assert.equal(puzzleInput(type,state,action).success,false)
      state=JSON.parse(JSON.stringify(state))
    }
    assert.ok(puzzleInput(type,state,'submit').success,type)
    puzzleInput(type,state,'puzzleReset')
    assert.equal(puzzleInput(type,state,'submit').success,false)
  }
}
console.log('Twelve solutions, feedback, localization and JSON round trips passed.')

// Test the real dialog dispatch and save-slot boundaries without a WebGL view.
const out=await build({stdin:{resolveDir:fileURLToPath(new URL('../',import.meta.url)),contents:`
  export {dialogs} from './dialogs.js'
  export {stations} from './sites.js'
  export {setLanguage} from './locale.js'
`},format:'esm',bundle:true,platform:'node',loader:{'.jpg':'empty'},write:false})
const ui=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].contents).toString('base64'))
const panel={dataset:{},querySelector:()=>null}
globalThis.document={
  documentElement:{},querySelectorAll:()=>[],
  getElementById:id=>id==='panel'?panel:{focus(){}}
}
for(const lang of ['zh','en']){
  ui.setLanguage(lang)
  const g={puzzles:{},extras:{},read:[],heard:[],taken:[],stage:0,elapsed:300,indoor:null,aimReady:true,cans:2,oxygen:65,menu:''}
  let saved=0
  const d=ui.dialogs(g,{release(){},sound(){},save(){saved++},solved(){g.stage++}})
  const check=()=>{
    assert.doesNotMatch(panel.innerHTML,/undefined|NaN/)
    if(g.stage<ui.stations.length)assert.doesNotMatch(panel.innerHTML,/电磁锤|生命曲线|避难舱|第七席|六名队员|完整背景故事|heartbeats|refuge |seventh knock|full story|maintenance note|维护附录/i)
    if(lang==='en')assert.doesNotMatch(panel.innerHTML,/\p{Script=Han}/u)
  }
  for(const page of ['pause','restart','help','caseFile']){
    d.open(page);check()
  }
  d.open('puzzle');d.handle('line0');d.handle('answer')
  const stored=g.puzzles
  g.puzzles={}
  d.reset();d.open('puzzle')
  assert.doesNotMatch(panel.innerHTML,/aria-pressed="true"|终端答案|Solution · updates/)
  g.puzzles=stored
  d.open('puzzle')
  assert.match(panel.innerHTML,/aria-pressed="true"/)
  d.handle('puzzleReset')
  for(const s of ui.stations){
    g.indoor=s
    d.open('story')
    assert.notEqual(g.menu,'story')
    assert.equal(d.handle('story'),false)
    for(const page of ['tank','journal','lights','help']){
      d.open(page);check()
    }
    g.read.push(s.id)
    d.open('journal')
    assert.ok(panel.innerHTML.includes('data-act="extra-'+s.type+'"'))
    const old=saved
    assert.equal(d.handle('extra-'+s.type),true)
    assert.equal(g.extras[s.type],true)
    assert.equal(saved,old+1)
    check()
    d.open('help');d.handle('answer');check()
    d.open('puzzle')
    d.handle('submit');assert.equal(g.menu,'puzzle')
    d.handle('hint');check()
    d.handle('answer');check()
    for(const action of paths[s.type])d.handle(action)
    d.handle('submit');check()
    assert.equal(g.menu,s.type==='control'?'end':'')
  }
  assert.equal(g.stage,8)
  assert.ok(panel.innerHTML.includes('data-act="message"'))
  assert.doesNotMatch(panel.innerHTML,/B-6|refuge|避难舱/i)
  g.read=[]
  d.open('end');assert.ok(panel.innerHTML.includes('data-act="story"'))
  d.handle('story');check();assert.match(panel.innerHTML,/B-6/)
  d.handle('storyBack')
  g.read=ui.stations.map(s=>s.id)
  d.open('end')
  d.handle('message');check()
  assert.match(panel.innerHTML,/小栩|Xiaoxu/)
  g.train={fixed:true,aboard:true,zone:0,moving:true}
  g.indoor=null
  g.heard.push('outbound','inbound')
  for(const page of ['recorder','crew','caseFile','help']){d.open(page);check()}
  g.train.aboard=false;g.train.moving=false
  d.open('dispatch');check()
  assert.match(panel.innerHTML,/data-act="depart"/)
}
console.log('Bilingual dialogs, journal actions, eight-log bonus and puzzle slot isolation passed.')
