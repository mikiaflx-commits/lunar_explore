import assert from 'node:assert/strict'
import {remoteInput,remotePuzzle} from '../events.js'
import {setLanguage} from '../locale.js'

// Read the actual help text so the test also catches stale or misleading
// answers. The solver is deliberately not imported into this test.
for(const locale of ['zh','en']){
  setLanguage(locale)
  for(const [type,bases,prefix] of [
    ['ice',[2,2,4,4,2,4,4,2,2],'remoteI'],
    ['clock',[8,8,8],'remoteC']
  ]){
    const total=bases.reduce((a,b)=>a*b,1)
    const fresh={}
    assert.equal(remoteInput(type,fresh,'submit').success,false)
    const initial=structuredClone(fresh)
    for(let seed=0;seed<total;seed++){
      let n=seed
      const digits=bases.map(base=>{
        const v=n%base
        n=Math.floor(n/base)
        return v
      })
      const state=type==='ice'?{tiles:digits}:{time:digits}
      const answer=remotePuzzle(type,state,'',2)
      const matches=type==='ice'?answer.matchAll(/>([0-3])<\/span>/g):locale==='en'?answer.matchAll(/[ABC] × ([0-7])/g):answer.matchAll(/表 ([0-7]) 次/g)
      const clicks=Array.from(matches,m=>Number(m[1]))
      if(!clicks.length)assert.match(answer,/已经调好|Already aligned/)
      else assert.equal(clicks.length,bases.length)
      for(const [i,count] of clicks.entries()){
        assert.ok(answer.includes('data-act="'+prefix+i+'"'))
        for(let k=0;k<count;k++){
          assert.equal(remoteInput(type,state,prefix+i).success,false,'Only submitting can finish a puzzle')
        }
      }
      assert.equal(remoteInput(type,state,'submit').success,true,type+' missed state '+seed)
      remoteInput(type,state,'remoteReset')
      assert.deepEqual(state,initial)
    }
    console.log(locale+' '+type+': all '+total+' configurations solved using the visible answers and reset successfully.')
  }
}
