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
  power:['line0','line3','line5','line6'],
  relay:['freq+','freq+','phase-','phase-',...Array(10).fill('gain+')],
  ice:[1,0,2,3,1,3,1,0,1].flatMap((n,i)=>Array(n).fill('remoteI'+i)),
  clock:[...'01112222222'].map(k=>'remoteC'+k),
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
console.log('Five solutions, feedback, localization and JSON round trips passed.')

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
  const g={puzzles:{},extras:{},read:[],taken:[],stage:0,elapsed:300,indoor:null,aimReady:true,cans:2,oxygen:65,menu:''}
  let saved=0
  const d=ui.dialogs(g,{release(){},sound(){},save(){saved++},solved(){g.stage++}})
  const check=()=>{
    assert.doesNotMatch(panel.innerHTML,/undefined|NaN/)
    if(lang==='en')assert.doesNotMatch(panel.innerHTML,/\p{Script=Han}/u)
  }
  for(const page of ['pause','restart','help']){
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
  assert.equal(g.stage,5)
  assert.ok(panel.innerHTML.includes('data-act="message"'))
  assert.match(panel.innerHTML,/B-6/)
  d.handle('message');check()
  assert.match(panel.innerHTML,/小栩|Xiaoxu/)
}
console.log('Bilingual dialogs, journal actions, five-log bonus and puzzle slot isolation passed.')
