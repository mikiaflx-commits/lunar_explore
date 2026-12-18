import {t} from './locale.js'

// Cold-start controls are mechanical. The suit displays instrument readings;
// no power from a dead facility is needed to use them.
export const restartTask=type=>['westGrid','eastGrid','eastRail'].includes(type)
export function restartInfo(type){
  if(type==='westGrid')return {
    tag:t('静海光伏发电站　/　手动并网','SOLAR PLANT   /   MANUAL SYNC'),
    title:t('对齐三排跟踪架','Align the solar trackers'),
    confirm:t('接通逆变器','Connect inverter'),
    hint:t('先调 A。A 会带动 B，B 会带动 C。每个棘轮转满六格回到原位。','Start with A. A also moves B, and B moves C. Each ratchet wraps after six clicks.'),
    answer:t('先重置。依次转动 A 两次、B 一次、C 四次，再接通逆变器。','Reset. Turn A twice, B once and C four times. Connect the inverter.')
  }
  if(type==='eastGrid')return {
    tag:t('回声谷燃料电池站　/　手动阀组','FUEL CELL PLANT   /   MANUAL VALVES'),
    title:t('恢复电堆供气','Prime the fuel cell stack'),
    confirm:t('启动电堆','Start stack'),
    hint:t('两路的目标流量之和为 21，氢气占三分之二。调节回流，让两个进气阀都能停在整数刻度上。','Hydrogen supplies two thirds of the 21 units. Adjust the bypass so both input valves land on whole steps.'),
    answer:t('氢阀开至 5，氧阀开至 4，回流阀开至 1。净流量分别为 14 和 7。','Set H₂ to 5, O₂ to 4 and bypass to 1. Net flows are 14 and 7.')
  }
  return {
    tag:t('回声谷站　/　返程联锁','ECHO BASIN   /   RETURN INTERLOCK'),
    title:t('校验轨道区段','Prove the track circuits'),
    confirm:t('重启调度系统','Restart dispatch'),
    hint:t('从车站向西沿轨道追踪。每一区段的输出编号必须等于下一区段的输入。','Trace the line west from the platform. Each output must match the next input.'),
    answer:t('重置，按 C、A、D、B 接续。完整线路为 17 → 42 → 26 → 51 → 08。','Reset. Connect C, A, D, B. The route is 17 → 42 → 26 → 51 → 08.')
  }
}
const circuits=[['42','26'],['51','08'],['17','42'],['26','51']]
const target=[2,3,5]
function flows([h,o,b]){return [3*h-b,2*o-b]}
export function restartInput(type,s,a){
  let correct=false
  const dial=s.dial??=[0,0,0]
  if(type==='westGrid'){
    if(/^turn[012]$/.test(a)){
      const i=Number(a.at(-1))
      for(let j=i;j<=Math.min(2,i+1);j++)dial[j]=(dial[j]+1)%6
    }
    correct=dial.every((v,i)=>v===target[i])
  }else if(type==='eastGrid'){
    if(/^feed[012][+-]$/.test(a)){
      const i=Number(a[4])
      dial[i]=Math.max(0,Math.min(i===2?4:6,dial[i]+(a.endsWith('+')?1:-1)))
    }
    const [h,o]=flows(dial)
    correct=h+o===21&&h===2*o
  }else{
    const line=s.line??=[]
    if(/^span[0-3]$/.test(a)){
      const id=Number(a.at(-1))
      if(line.includes(id))line.splice(line.indexOf(id))
      else line.push(id)
    }
    correct=line.length===4&&line.every((id,i)=>circuits[id][0]===(i?circuits[line[i-1]][1]:'17'))
  }
  return {success:a==='submit'&&correct,feedback:a==='submit'&&!correct?t('自检未通过，请核对读数。','Self-test failed. Check the readings.'):''}
}
export function restartBody(type,s){
  const dial=s.dial||[0,0,0],line=s.line||[]
  let text,controls,readout
  if(type==='westGrid'){
    text=t('将三个白色指针转到各自的橙色标记。每按一次转动 60°，同时带动右侧相邻的一排。','Match each white needle to its amber mark. One click advances a tracker and its immediate right neighbor by 60°.')
    controls=dial.map((v,i)=>'<button class="tracker" data-act="turn'+i+'"><b>'+ 'ABC'[i]+'</b><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="39" stroke="#46748b" stroke-width="2" fill="#081824"/>'+
      Array.from({length:6},(_,n)=>'<path d="M50 4V20" transform="rotate('+n*60+' 50 50)" stroke="'+(n===target[i]?'#ffae4b':'#587789')+'" stroke-width="'+(n===target[i]?6:2)+'"/>').join('')+
      '<path d="M50 57V16" stroke="#fff" stroke-width="4" transform="rotate('+60*v+' 50 50)"/><circle cx="50" cy="50" r="6" fill="#73eeff"/></svg>'+v*60+'°　↻</button>').join('')
    readout=t('对准阵列','ALIGNED')+'　'+dial.filter((v,i)=>v===target[i]).length+' / 3'
  }else if(type==='eastGrid'){
    text=t('总净流量需达到 21 格。氢气与氧气的流量比为 2∶1。回流阀每档从两条独立管路各分流 1 格。','Set a total net flow of 21 units with twice as much hydrogen as oxygen. Each bypass step diverts one unit from each line separately.')
    controls=dial.map((v,i)=>'<div class="valve"><b>'+['H₂　× 3','O₂　× 2',t('回流','BYPASS')+'　−1'][i]+'</b><strong>'+v+'</strong><div>'+['-','+'].map(k=>'<button class="btn" data-act="feed'+i+k+'">'+k+'</button>').join('')+'</div></div>').join('')
    const [h,o]=flows(dial)
    readout='H₂　'+h+'　 /　 O₂　'+o+'　　 Σ　'+(h+o)+' / 21'
  }else{
    text=t('按行车方向从 17 接到 08。点击区段将它加入线路，再点一次撤回该段及其后所有区段。','Connect all sections from 17 to 08. Select a relay to append it. Select it again to undo that section and all later ones.')
    controls=circuits.map(([a,b],i)=>'<button class="tracker" data-act="span'+i+'"><b>'+ 'ABCD'[i]+'</b>'+a+' → '+b+'<strong>'+(line.includes(i)?line.indexOf(i)+1:'·')+'</strong></button>').join('')
    readout='17　→　'+(line.map(n=>'ABCD'[n]).join('　→　')||'—')+'　→　08'
  }
  return '<p>'+text+'</p><div class="puzzle"><div class="coldStart">'+controls+'</div><div class="remoteBar"><span>'+readout+'</span><button class="taskReset" data-act="puzzleReset">↺　'+t('重置','Reset')+'</button></div></div>'
}
