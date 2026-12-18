import {t} from './locale.js'

export const eastConsole=type=>['train','seismic','pump','refuge'].includes(type)
const letters='ABCDEF'
const contacts=['D','B','E','A','C']
const modules=()=>[t('牵引','Traction'),t('绝缘','Insulation'),t('制动释放','Brake release'),t('接地','Ground'),t('预充','Precharge')]
const capacities=[10,7,3]
const initial=[0,1,1,1,1,0]
const reset=()=>'<button class="taskReset" data-act="puzzleReset">↺　'+t('重置','Reset')+'</button>'
const button=(action,text,lit=false)=>'<button class="btn '+(lit?'wired':'')+'" data-act="'+action+'">'+text+'</button>'
const gauge=(n,cap)=>'<div class="vessel"><i style="height:'+100*n/cap+'%"></i><b>'+n+' / '+cap+' L</b></div>'
export function eastTask(type){
  switch(type){
    case 'train':return {
      tag:t('静海站　 /　 车辆段','TRANQUILITY   /   RAIL DEPOT'),title:t('重接牵引控制器','Rewire the traction controller'),
      confirm:t('空载试车','Test drive'),
      hint:t('把接地和绝缘看成一组，预充和牵引看成另一组。哪一组必须先完成？','Group ground with insulation, then precharge with traction. Which pair has to go first?'),
      answer:t('重置后按 D → B → E → A → C 接线，最后空载试车。','Reset. Wire D → B → E → A → C, then test the train.')
    }
    case 'seismic':return {
      tag:t('地震观测站　 /　 检波阵列','SEISMIC ARRAY   /   GEOPHONES'),title:t('同步波形','Synchronize traces'),
      confirm:t('锁定震源','Locate source'),
      hint:t('先把每一路首波移到 0，再逐个对比后面的五个波峰。','Align the first arrival on each channel with zero. Check the five remaining peaks against the reference.'),
      answer:t('重置后把 A 左移 3 格，B 右移 2 格，C 左移 4 格。补偿分别为 −30、+20、−40 ms。','Reset. Move A left 3, B right 2 and C left 4. Offsets are −30, +20 and −40 ms.')
    }
    case 'pump':return {
      tag:t('循环泵站　 /　 液封回路','PUMP HOUSE   /   SEAL CIRCUIT'),title:t('重启空气循环泵','Prime the air pumps'),
      confirm:t('启动双泵','Start pumps'),
      hint:t('先把 B 灌满，用 C 两次取走 3 L。把剩下的 1 L 留在 C，再次灌满 B。','Fill B, then use C to take out 3 L twice. Leave the remaining litre in C, then fill B again.'),
      answer:t('先重置。按顺序开阀，每次转移到源罐空或目标罐满。','Reset. Open the valves in order. Each transfer stops at empty or full.')+'<br> A→B　B→C　C→A　B→C　C→A　B→C　A→B　B→C　C→A'
    }
    case 'refuge':return {
      tag:t('深层控制站　 /　 通道遥测','DEEP CONTROL   /   TELEMETRY'),title:t('修复遥测回路','Repair telemetry circuits'),
      confirm:t('写入记录','Store record'),
      hint:t('从最左边试。决定 A 是否切换后，只有 B 能再改变 A。依次往右推，最后检查 F。','Start on the left. Once you decide on A, only B can still affect it. Continue to the right and check F.'),
      answer:t('重置后依次切换 A、C、D、F。','Reset. Toggle A, C, D and F.')
    }
  }
}
export function eastInput(type,state,a){
  let matched=false,feedback=''
  if(type==='train'){
    const chain=state.chain??=[]
    if(/^wire[A-E]$/.test(a)){
      const k=a.at(-1)
      if(chain.includes(k))chain.splice(chain.indexOf(k))
      else chain.push(k)
    }
    matched=chain.join('')===contacts.join('')
    feedback=chain.length<5?t('控制链路有断点。','Open circuit.'):t('安全联锁拒绝启动。核对牵引接触器前后的顺序。','Interlock tripped. Check both neighbors of the traction contactor.')
  }else if(type==='seismic'){
    const pads=state.pads??=[0,0,0]
    if(/^pad[0-2][+-]$/.test(a)){
      const n=+a[3]
      pads[n]=Math.max(-5,Math.min(5,pads[n]+(a[4]==='+'?1:-1)))
    }
    matched=pads.every((n,i)=>n+offsets[i]===0)
    feedback=t('三路到时未对齐。','Arrival times differ.')
  }else if(type==='pump'){
    const tanks=state.tanks??=[10,0,0]
    if(/^pour[0-2][0-2]$/.test(a)){
      const i=+a[4],j=+a[5],n=Math.min(tanks[i],capacities[j]-tanks[j])
      tanks[i]-=n;tanks[j]+=n
      if(!n)return {feedback:t('没有流量。检查源罐液位和接收罐余量。','No flow. Check the source level and destination capacity.')}
    }
    matched=tanks[0]===5&&tanks[1]===5
    feedback=t('两台泵液位不平衡，轴封无法保压。','Unequal prime. The shaft seals cannot hold pressure.')
  }else{
    const bits=state.bits??=[...initial]
    if(/^med[0-5]$/.test(a))bits.forEach((v,i)=>{if(Math.abs(i-Number(a[3]))<=1)bits[i]^=1})
    matched=bits.every(Boolean)
    feedback=t('回路未闭合。','Circuit incomplete.')
  }
  return {success:a==='submit'&&matched,feedback:a==='submit'&&!matched?feedback:''}
}
const offsets=[3,-2,4]
function trace(shift){
  const peaks=[0,3,7,9,13,18]
  const points=n=>peaks.map(k=>{
    const x=96+(k+n)*10
    return 'L'+(x-4)+' 25l3 -19 3 36 3 -17'
  }).join(' ')+'L378 25'
  return '<svg viewBox="0 0 380 50" class="knockTrace"><path d="M96 0V50" stroke="#fff6"/><path d="M1 25 '+points(0)+'" stroke="#ffaa57" stroke-width="4"/><path d="M1 25 '+points(shift)+'" stroke="#6ef5ff" stroke-width="2"/></svg>'
}
export function eastBody(type,state){
  let prompt,content,legend
  if(type==='train'){
    const chain=state.chain||[]
    prompt=t('按启动次序插回五块模块。接地后必须立刻测绝缘；预充必须紧挨牵引之前；绝缘通过后才能预充；制动最后释放。','Reinsert them in startup order. Test insulation immediately after grounding. Precharge directly before traction, but only after insulation passes. Release the brake last.')
    content='<div class="contactPath">'+Array.from({length:5},(_,i)=>'<b>'+(chain[i]||'·')+'</b>').join('—')+'</div><div class="contactBoard">'+modules().map((m,i)=>button('wire'+letters[i],'<strong>'+letters[i]+'</strong>'+m,chain.includes(letters[i]))).join('')+'</div>'
    legend=t('再次点击已接模块，可从该处拔除。','Select a wired module to disconnect from that point.')
  }else if(type==='seismic'){
    prompt=t('消除各通道的时差，使青色实测波形与橙色参考完全重合。每格 10 ms。','Cancel the time offsets until the cyan traces match the amber reference. One step equals 10 ms.')
    content=(state.pads||[0,0,0]).map((n,i)=>'<div class="phaseTrack"><b>'+letters[i]+'</b>'+button('pad'+i+'-','‹')+trace(offsets[i]+n)+button('pad'+i+'+','›')+'<span>'+n*10+' ms</span></div>').join('')
    legend=t('检波阵列 · 三路同步','Geophones · Three channels')
  }else if(type==='pump'){
    prompt=t('用 C 罐中转，让 A、B 两台泵各有 5 L 密封液。每次开阀，液体会流到源罐空或目标罐满。','Use C as a transfer tank and give A and B exactly 5 L of seal fluid each. Valves close only at empty or full.')
    content='<div class="tankRow">'+(state.tanks||[10,0,0]).map((n,i)=>'<div><b>'+letters[i]+'</b>'+gauge(n,capacities[i])+capacities.map((_,j)=>j===i?'':button('pour'+i+j,letters[i]+' → '+letters[j])).join('')+'</div>').join('')+'</div>'
    legend=t('封闭系统 · 总量 10 L','Closed circuit · 10 L total')
  }else{
    prompt=t('切换任一路也会翻转左右相邻的线路，两端不相连。让六路监测灯全亮。','Each toggle also flips its immediate neighbors. The ends are separate. Light all six monitors.')
    content='<div class="medPanel">'+(state.bits||initial).map((n,i)=>button('med'+i,'<strong>'+letters[i]+'</strong>'+(n?'▁▁╱╲▁':'────'),!!n)).join('')+'</div>'
    legend=t('G　 /　—','G　 /　—')
  }
  return '<p>'+prompt+'</p><div class="puzzle eastPanel">'+content+'<div class="remoteBar"><span>'+legend+'</span>'+reset()+'</div></div>'
}
