import {restartTask,restartInfo,restartInput,restartBody} from './restart.js'
import {t} from './locale.js'
import {eastConsole,eastTask,eastInput,eastBody} from './eastPuzzles.js'
import {remoteInput,remotePuzzle,remoteClue,remoteAnswer} from './events.js'

// The two supply rails have independent breakers but share one coolant loop.
export const feeders=[[4,1],[5,4],[7,3],[8,5],[5,4],[9,3],[3,1],[7,2]]
const pulse={freq:4,phase:90,gain:75}
const receiver={freq:2,phase:270,gain:50}
const adjust={freq:[1,8,1],phase:[0,315,45],gain:[25,100,5]}
function received(state){
  const {freq,phase,gain}={...receiver,...state}
  return {freq,phase:(phase-360*freq*.0625+360)%360,gain:gain*.75}
}
// Each branch logs standby and actual draw, cooling, one-way delay and depth.
const sectors=[
  ['A-3',9,21,false,120,15],
  ['B-6',7,19,true,120,18],
  ['C-4',8,20,true,240,27],
  ['D-2',7,15,true,120,24],
  ['E-5',9,21,true,135,26],
  ['F-7',6,20,true,120,16]
]
function rescueCode([room,,,,,depth]){
  const loc=String('ABCDEF'.indexOf(room[0])+1)+room[2]+depth
  return loc+[...loc].reduce((sum,k)=>sum+Number(k),0)%10
}
const destination=sectors.find(([,idle,actual,cold,delay])=>actual-idle===6*2&&cold&&delay*2===240)
const signalCode=rescueCode(destination)
const isRemote=type=>type==='ice'||type==='clock'

export function task(type,state={}){
  if(restartTask(type))return restartInfo(type)
  if(eastConsole(type))return eastTask(type)
  if(type==='power')return {
    tag:t('能源站　 /　 配电母线','POWER   /   DISTRIBUTION'),
    title:t('重启供电母线','Restart the power bus'),
    confirm:t('接通电源','Energize'),
    hint:t('先在上排找出两组能凑出 12 kW 的开关，再对下排做一次。比较四种搭配的总流量。','Find the two pairs in the top row that make 12 kW. Repeat below, then compare the total flow of the four combinations.'),
    answer:t('只接通 A、D、F、G。上排 4 + 8，下排 9 + 3，各为 12 kW。共用泵流量为 1 + 5 + 3 + 1 = 10 L/min。','Use A, D, F and G only. Top rail 4 + 8, bottom rail 9 + 3, both 12 kW. Combined flow is 1 + 5 + 3 + 1 = 10 L/min. Press Energize.')
  }
  if(type==='relay')return {
    tag:t('中继站　 /　 信号分析','RELAY   /   SIGNAL ANALYSIS'),
    title:t('同步中继载波','Match the relay carrier'),
    confirm:t('锁定信号','Lock signal'),
    hint:t('一秒里有几个周期？62.5 ms 占了一个周期的几分之几？在波峰的 90° 上加回这段相位，再用目标峰值除以传输率。','Count the cycles per second. What fraction of one cycle is 62.5 ms? Add that angle to the 90° crest. Divide the required peak by the transmission factor.'),
    answer:t('设置 4 Hz、180°、100%。延迟为四分之一周期，会扣去 90°。满增益的 4 V 经过线路后只剩 3 V。点「锁定信号」。','Set 4 Hz, 180° and 100%. The quarter-cycle delay subtracts 90°. At full gain the 4 V signal arrives at 3 V. Lock the signal.')
  }
  if(isRemote(type)){
    const ice=type==='ice'
    return {
      tag:ice?t('冰井站　 /　 热控回路','ICE WELL   /   THERMAL LOOP'):t('授时站　 /　 时间基准','TIME LAB   /   TIME STANDARD'),
      title:ice?t('解冻冷却管路','Thaw the coolant line'):t('修正月面时钟','Correct the lunar clocks'),
      confirm:ice?t('接通加热带','Start heater'):t('同步时钟','Sync clocks'),
      hint:remoteClue(type),answer:remoteAnswer(type,state)
    }
  }
  return {
    tag:t('通信中心　 /　 上行链路','CONTROL   /   UPLINK'),
    title:t('核验地址','Verify address'),
    confirm:t('发送坐标','Send location'),
    hint:t('用实测功率减去待机功率，查找新增的 12 kW。核对管路。授时站测到的是往返时间，表格列出的是单程。最后补一位校验数。','Subtract standby from measured power to find the 12 kW increase. Check the piping. The lab measured a round trip, but the table lists one-way delays. Append the check digit.'),
    answer:t('B-6 新增 19 − 7 = 12 kW，低温管路单程 120 ms，往返 240 ms。区号 2、房号 6、深度 18，四位相加为 17。加上末位 7，输入 26187 并发送。','Only B-6 adds 19 − 7 = 12 kW with cryo cooling and a 120 ms one-way delay. Sector 2, room 6, depth 18. The digits sum to 17. Append 7 and send 26187.')
  }
}

function powerUse(state){
  const totals=[0,0,0]
  feeders.forEach(([power,flow],i)=>{
    if(state.lines?.[i]){
      totals[i<4?0:1]+=power
      totals[2]+=flow
    }
  })
  return totals
}

export function puzzleInput(type,state,action){
  if(isRemote(type))return remoteInput(type,state,action)
  if(action==='puzzleReset'){
    for(const key of Object.keys(state))delete state[key]
    return {success:false,feedback:''}
  }
  if(restartTask(type))return restartInput(type,state,action)
  if(eastConsole(type))return eastInput(type,state,action)
  let matched=false,feedback=''
  if(type==='power'){
    const lines=state.lines??=feeders.map(()=>0)
    if(/^line[0-7]$/.test(action))lines[Number(action[4])]^=1
    const [north,south,flow]=powerUse(state)
    matched=north===12&&south===12&&flow===10
    feedback=north!==12||south!==12?t('两路母线单独限流，每排都需要 12 kW。','The rails are protected separately. Each row needs 12 kW.'):t('两路功率已平衡。泵的流量不符，试着替换一对馈线。','Rails balanced. The flow is off. Try swapping a pair of feeders.')
  }else if(type==='relay'){
    const key=action.slice(0,-1)
    if(Object.hasOwn(adjust,key)&&/[+-]$/.test(action)){
      const [min,max,step]=adjust[key]
      const next=(state[key]??receiver[key])+(action.endsWith('+')?step:-step)
      state[key]=next>max?min:next<min?max:next
    }
    const signal=received(state)
    const diff=Object.keys(pulse).find(k=>signal[k]!==pulse[k])
    matched=!diff
    feedback={
      freq:t('波峰的间隔不同。先调频率。','Peak spacing differs. Adjust the frequency.'),
      phase:t('频率匹配。调节相位，让两条线从同一位置起振。','Frequency matched. Adjust phase to align the starting points.'),
      gain:t('波峰已经对齐。调节增益，匹配参考波的高度。','The peaks line up. Adjust gain to match their height.')
    }[diff]
  }else if(type==='control'){
    state.digits??=''
    if(/^num[0-9]$/.test(action)&&state.digits.length<5)state.digits+=action[3]
    if(action==='erase')state.digits=state.digits.slice(0,-1)
    matched=state.digits===signalCode
    feedback=state.digits.length<5?t('请输入四位坐标和一位校验数。','Enter the four coordinates and one check digit.'):
      state.digits.slice(0,4)===signalCode.slice(0,4)?t('校验失败。请取前四位之和的个位数。','Check failed. Use the last digit of the sum of the first four digits.'):
      t('该坐标与现场记录不符。核对耗电量、管路和延迟。','The coordinates conflict with the logs. Check load, coolant and delay.')
  }
  return {success:action==='submit'&&matched,feedback:action==='submit'&&!matched?feedback:''}
}

const resetLabel=()=>'<button class="taskReset" data-act="puzzleReset">↺　'+t('重置','Reset')+'</button>'
function bus(state){
  const [north,south,flow]=powerUse(state)
  const meter=(label,v,max,unit)=>`<div class="loadBar ${v===max?'met':v>max?'over':''}"><div>${label}<b>${v} / ${max} ${unit}</b></div>
    <i><span style="width:${Math.min(v/max*100,100)}%"></span></i></div>`
  const switches=feeders.map(([kW,litres],i)=>{
    const on=!!state.lines?.[i]
    return `<button data-act="line${i}" class="${on?'on':''}" aria-pressed="${on}">
      <span class="fusePlate"><b>${'ABCDEFGH'[i]}</b><small>${on?t('接通','ON'):t('断开','OFF')}</small></span>
      <i></i><span>${kW} kW</span><small>${litres} L/min</small></button>`
  }).join('')
  return '<p>'+t('上下两排馈线分别接入独立母线，每排都要达到 <b>12 kW</b>。两排共用一台定流量泵，流量之和必须为 <b>10 L/min</b>。','Each row feeds a separate <b>12 kW</b> rail. Both share one fixed-flow pump. Combined coolant flow must be <b>10 L/min</b>.')+'</p>'+
    '<div class="puzzle powerRack"><div class="rails">'+meter('A – D',north,12,'kW')+meter('E – H',south,12,'kW')+'</div>'+meter(t('冷却总流量','Total flow'),flow,10,'L/min')+
    '<div class="switches">'+switches+'</div><div class="remoteBar"><span>'+t('三项均达标后合闸','Match all three gauges')+'</span>'+resetLabel()+'</div></div>'
}

function waveform({freq,phase,gain}){
  return Array.from({length:321},(_,i)=>i+','+(46-39*gain/100*Math.sin(Math.PI*(i*freq/160+phase/180))).toFixed(2)).join(' ')
}

function carrier(state){
  const local={...receiver,...state}
  const dial=(k,label,unit)=>'<div class="adjust"><span>'+label+'</span>'+
    '<button data-act="'+k+'-" aria-label="'+t('降低','Decrease ')+label+'">−</button><b>'+local[k]+unit+'</b>'+
    '<button data-act="'+k+'+" aria-label="'+t('提高','Increase ')+label+'">+</button></div>'
  return '<p>'+t('参考波每 250 ms 重复一次，起点为波峰，峰值 3 V。备用线路<b>延迟 62.5 ms，只保留 75% 电压</b>。调整发射端，让接收波与参考波重合。','Reference period 250 ms, starting at a 3 V crest. The backup link <b>delays the wave by 62.5 ms and retains 75% of its voltage</b>. Adjust the transmitter to match the received trace to the reference.')+'</p>'+
    '<div class="puzzle signalRack"><div class="waveLabels"><span>'+t('参考波','Reference')+'</span><span>'+t('接收波','Received')+'</span><small>1.00 s</small></div>'+
    '<svg viewBox="0 0 320 92" class="wave" preserveAspectRatio="none"><path d="M0 46H320" stroke="#6993aa77"/>'+
    '<polyline points="'+waveform(pulse)+'" stroke="var(--amber)" stroke-width="4"/><polyline points="'+waveform(received(local))+'" stroke="var(--ice)" stroke-width="2"/></svg>'+
    dial('freq',t('频率','Frequency'),' Hz')+dial('phase',t('相位','Phase'),'°')+dial('gain',t('增益','Gain'),'%')+
    '<div class="remoteBar"><span>'+t('正弦波 · 满增益 4 V','Sine · 4 V at full gain')+'</span>'+resetLabel()+'</div></div>'
}

function report(state){
  const data=sectors.map(([room,idle,actual,cold,delay,depth])=>
    '<tr><th scope="row">'+room+'</th><td>'+idle+' → '+actual+'</td><td>'+t(cold?'低温':'常温',cold?'Cryo':'Ambient')+'</td><td>'+delay+' ms</td><td>'+depth+' m</td></tr>').join('')
  return '<p>'+t('找出唯一符合现场记录的房间。输入四位坐标，末尾加上<b>四位相加之和的个位数</b>作为校验。','Find the room matching all records. Enter its four-digit location, then append <b>the last digit of their sum</b> as a check.')+'</p>'+
    '<div class="puzzle evidence"><div class="clueStrip"><span>'+t('新增 6 × 2 kW','Added 6 × 2 kW')+'</span><span>'+t('低温管路','Cryo line')+'</span><span>'+t('往返 240 ms','Round trip 240 ms')+'</span></div>'+
    '<table><thead><tr>'+t('房间 待机→实测(kW) 管路 单程 深度','Room Idle→Now(kW) Line One-way Depth').split(' ').map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+data+'</tbody></table>'+
    '<div class="remoteBar"><span>'+t('区号 A=1、B=2… ＋ 房号 ＋ 两位深度 ＋ 校验','Sector (A=1, B=2…) + room + depth (2 digits) + check')+'</span>'+resetLabel()+'</div>'+
    '<div class="readout code">'+(state.digits||'').padEnd(5,'_').split('').join(' ')+'</div><div class="numbers">'+
    Array.from('1234567890').map(n=>'<button class="btn" data-act="num'+n+'">'+n+'</button>').join('')+
    '<button class="btn" data-act="erase" aria-label="'+t('退格','Backspace')+'">⌫</button></div></div>'
}

export function puzzleBody(type,state,feedback,hint){
  if(isRemote(type))return remotePuzzle(type,state,feedback,hint)
  const brief=task(type,state)
  return (restartTask(type)?restartBody(type,state):eastConsole(type)?eastBody(type,state):({power:bus,relay:carrier,control:report})[type](state))+
    '<div id="feedback" aria-live="polite">'+feedback+'</div>'+
    (hint===1?'<div class="note"><strong>'+t('解谜提示','Hint')+'</strong>'+brief.hint+'</div>':
      hint===2?'<div class="note warn"><strong>'+t('终端答案','Solution')+'</strong>'+brief.answer+'</div>':'')
}
