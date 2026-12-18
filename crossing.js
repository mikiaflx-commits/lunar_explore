import {t} from './locale.js'
import {railLength} from './zones.js'
import {railName,railStart,canDepart,returnStage} from './rail.js'
import {stations} from './sites.js'

export function crossingView(g,name,{title,row,btn}){
  const q=g.train
  if(!q)return false
  const label=t('静海铁路　 /　 ','LUNAR RAIL   /   ')
  if(name==='dispatch'){
    const live=g.power?.[q.zone]!==false
    const ready=canDepart(g),repair=live&&!(g.restarted?.[q.zone]??q.fixed)
    const status=!live?t('车站断电','Station offline'):
      repair?q.zone?t('应急供电 · 返程联锁离线','Emergency power · Return interlock offline'):t('应急供电 · 牵引断路','Emergency power · Traction fault'):
      q.seal>0?t('墙门关闭中 · 联锁自检','Closing gate · Interlock test'):
      q.unlock!=null?t('接驳门开启中','Opening platform doors'):
      g.stage<railStart?t('时钟不同步 · 禁止发车','Clock fault · Dispatch locked'):
      ready?t('接驳舱就绪 · 自动驾驶','Transfer lock ready · Automatic'):t('返程闭锁','Return locked')
    const interlock=!q.zone||ready?'':'<div class="eyebrow">'+t('联锁','INTERLOCK')+'　'+(g.stage-railStart)+' / '+(returnStage-railStart)+'</div>'
    title(label+railName(q.zone),status,
      '<div class="railLine"><b>'+railName(q.zone)+'</b><i>'+railLength+' m</i><b>'+railName(1-q.zone)+'</b></div>'+interlock+
      row(btn('close',t('离开','Back')),repair?btn('fixTrain',t('重启车站与列车','Restart station and train'),'primary'):ready?btn('depart',t('登车前往','Board for ')+railName(1-q.zone),'primary'):''))
    return true
  }
  if(name==='recorder'||name==='crew'){
    const log=name==='recorder'
    const entries=log?[
      ['02:32:07','W → E','+ 516 kg'],
      ['02:28:51','E → W','+ 000 kg'],
      ['02:48:00','∿∿∿','— — —']
    ]:[
      ['A · B',t('许照 / 周祺','Xu Zhao / Zhou Qi'),'·· —'],
      ['C · D',t('宋仪 / 何舟','Song Yi / He Zhou'),'·· —'],
      ['E · F',t('顾晴 / 叶南','Gu Qing / Ye Nan'),'·· —'],
      ['G','________','·']
    ]
    title(label+t('车载档案','ONBOARD ARCHIVE'),log?t('黑匣子','Black box'):t('夜班名册','Night shift'),
      entries.map(([a,b,c])=>'<div class="caseEvent"><b>'+a+'</b><span>'+b+'</span><span>'+c+'</span></div>').join('')+
      row(btn('close',t('返回车厢','Back to cabin'),'primary')))
    return true
  }
  return false
}

// Only recovered audio can be replayed. Ending recordings never enter this list.
export function recoveredAudio(g){
  const field=['call','rover','outbound','inbound',...stations.map(s=>s.type)]
  const found=(g.heard||[]).filter(id=>field.includes(id))
  for(const st of stations)if(g.read.includes(st.id))found.push('log'+st.type[0].toUpperCase()+st.type.slice(1))
  return [...new Set(found)]
}
export function caseFile(g,{title,row,btn}){
  const channels={call:t('单向信道','Downlink'),rover:t('月球车','Rover'),outbound:t('行车记录 A','Rail A'),inbound:t('行车记录 B','Rail B')}
  const entries=recoveredAudio(g).reverse().map((cue,i)=>{
    const journal=cue.startsWith('log')
    const name=channels[cue]||stations.find(s=>s.type===cue.replace(/^log/,'').toLowerCase()).name
    return '<div class="caseEvent"><b>'+String(i+1).padStart(2,'0')+'　'+(journal?'LOG':'RX')+'</b><span>'+name+'</span>'+btn('play-'+cue,t('回放','Play'))+'</div>'
  }).join('')
  title(t('宇航服　 /　 EVA–07','SUIT   /   EVA–07'),t('录音存档','Recordings'),(entries||'<p>—</p>')+row(btn('close',t('返回场景','Resume'),'primary')))
}
