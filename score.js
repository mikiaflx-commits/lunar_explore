// Original cues. A phrase is scheduled on the audio clock, independent of
// the display frame rate. Pitch numbers are MIDI keys, times below are beats.
export const midi = key => 440 * Math.pow(2,(key-69)/12)
export const scores=[
  {title:['月背','Far Side'],bpm:54,beats:12,phrases:8},
  {title:['断层回声','Fault Echoes'],bpm:84,beats:10,phrases:12,play:fault},
  {title:['冰下六响','Six Below'],bpm:56,beats:6,phrases:12,play:ice},
  {title:['归航信标','Homing Beacon'],bpm:72,beats:8,phrases:16,play:home}
]

// Sparse overtone profiles leave room for the radio and suit alarms.
// PeriodicWave is band limited by the audio engine at each played pitch.
const spectra={
  viola:[1,.27,.36,.14,.095,.075,.063,.025,.01],
  flute:[1,.19,.043,.025,.012],
  reed:[1,.08,.31,.027,.077,.013,.025],
  pluck:[1,.52,.19,.124,.16,.051,.066,.026]
}
export function timbre(context,cache,name){
  if(!cache.has(name)){
    const harmonics=Float32Array.of(0,...spectra[name])
    cache.set(name,context.createPeriodicWave(new Float32Array(harmonics.length),harmonics))
  }
  return cache.get(name)
}

// Distant strings swell into a chord one part at a time. The contrary pitch
// drifts are fractions of a semitone, and the stereo image alternates by bar.
function strings(a,keys,length,volume,sign){
  keys.forEach((key,i)=>{
    const pan=sign*(i%2 ? .47:-.52)
    const hz=midi(key), attack=Math.min(2.4,length*.22)+.18*i
    const level=volume*(1-i*.115)
    a._tone(.093*i,hz,length+2.8,level,{bus:a.dry,pan,wave:'viola',attack,hold:length*.82})
    a._tone(.115+.12*i,hz*(1+.0036*pan),length+2.1,.53*level,
      {bus:a.dry,pan:-pan,wave:'flute',attack:attack+.61,hold:length*.79,to:hz})
  })
}
function lead(a,when,key,length,gain,pan){
  const f=midi(key),bus=a.keys
  a._tone(when,f*.995,length,gain,{bus,pan,wave:'flute',attack:.215,hold:length*.61,to:f*1.001})
  a._tone(when+.083,f*1.003,length,.35*gain,{bus,pan:-pan,attack:.39,hold:length*.66,to:f*.999})
  a._hiss(when,f*3,.55,.017,{bus,pan,attack:.143,to:f*2.2,q:3.8})
}

// Two bars of 5/4. A bowed fifth is interrupted by a low mechanical pulse,
// then a second voice enters on the last three beats of each response.
const faultHarmony=[
  [37,44,52,59], [33,40,49,56], [35,42,52,57], [32,39,47,54],
  [37,44,52,59], [40,47,54,61], [33,40,47,56], [35,42,51,57],
  [30,37,45,52], [33,40,47,56], [32,39,49,54], [32,39,48,54]
]
const faultSong=[
  [[1,64,2],[3,63,1.5],[7.5,56,2]],
  [[.5,61,2.5],[4.5,59,3]],
  [[1,59,1.5],[3,61,1.5],[6,64,2],[8.5,63,1.5]],
  [[1.5,59,3],[6,56,2.5]],
  [[.5,68,1.5],[2.5,64,2.5],[7,63,1.5],[8.5,61,1.5]],
  [[2.5,59,2],[5.5,66,3.5]],
  [[1,64,2.5],[4.5,59,2.5],[7,61,2.5]],
  [[.5,63,2.5],[4,66,2],[6.5,69,2.5]],
  [[.5,69,2.5],[3.5,68,1],[5,64,2],[7.5,61,1.5]],
  [[.5,64,2],[3.5,59,2.5],[7,56,2]],
  [[1.5,61,3.5],[6.5,59,2.5]],
  [[.5,60,3],[4,56,3]]
]
function fault(a,n,b){
  const [root,fifth,third,ninth]=faultHarmony[n]
  const sign=n%2?-1:1, rise=n>=4&&n<10
  strings(a,[fifth,third,ninth],10*b,.029,sign)
  a._tone(0,midi(root),12*b,.05,{bus:a.dry,attack:.51,hold:7.4*b})
  const pattern=rise?[0,1.5,2,3.5,5,6,7.5,8,9.5]:[0,1.5,3.5,5,7,8.5]
  for(const [i,x] of pattern.entries()){
    if(n===11&&x>5)break
    const down=x===0||x===5
    const hz=midi(down?root:[fifth,root+12,third,root+12][i%4])
    a._tone(x*b,hz,down?.93:.54,down?.067:.036,
      {bus:a.dry,wave:'reed',pan:i%2?-.22:.16,attack:.036,hold:.083})
    if(down){
      a._tone(x*b,99,.49,.046,{bus:a.dry,to:36,attack:.022})
      a._hiss(x*b,554,.37,.052,{bus:a.keys,to:113,pan:sign*.48})
    }
  }
  for(const [x,key,len] of faultSong[n])lead(a,x*b,key,(len+.76)*b,.027,sign*.24)
  if(rise&&n%2){
    for(const [i,key] of [third+12,ninth+12,third+12].entries()){
      const f=midi(key)
      a._tone((7.25+.75*i)*b,f,1.76,.012,{bus:a.keys,wave:'pluck',pan:-.65,attack:.022})
    }
  }
  if(n===3||n===7||n===11)
    a._hiss(6.3*b,121,5*b,.055,{bus:a.dry,to:915,attack:2.6*b,q:1.4,pan:-.2})
}

// Hollow ice: the opening pattern has a three-plus-three spacing. Metal bars
// have inharmonic overtones. A very low, slowly bent tone sits underneath.
const iceHarmony=[
  [34,41,48,56],[34,41,49,56],[30,37,46,53],[32,39,46,55],
  [34,41,48,56],[37,44,51,56],[39,46,53,61],[29,36,44,51],
  [30,37,44,53],[32,39,46,55],[34,41,49,56],[29,36,43,51]
]
const iceSong=[
  [72,68,65,72,68,65],[73,68,65,73,68,61],[70,65,61,68,65,61],
  [67,63,58,67,63,60],[72,68,65,77,75,72],[75,73,68,80,75,73],
  [77,73,70,82,77,73],[72,68,65,75,72,68],[70,65,61,68,65,61],
  [67,63,58,70,67,63],[65,61,58,68,65,61],[63,60,56,65,60,53]
]
function ice(a,n,b){
  const [root,fifth,low,high]=iceHarmony[n], sign=n%2?-1:1
  const bus=a.keys
  a._tone(0,midi(root),9*b,.056,{bus:a.dry,attack:1.66,hold:4.8*b})
  a._tone(.34,midi(fifth),7.8*b,.026,{bus:a.dry,attack:2.43,hold:4.7*b,wave:'flute'})
  a._tone(.08,midi(low)*.984,8.9*b,.026,{bus:a.dry,attack:1.89,hold:4.4*b,to:midi(low)*1.008,pan:-.39})
  a._tone(1.81,midi(high)*1.008,7.1*b,.02,{bus,attack:2.67,to:midi(high)*.997,pan:.45})
  a._hiss(.19,310,7.33*b,.071,{bus:a.dry,to:887,q:3.8,attack:3*b,pan:sign*.51})
  const pattern=[0,.55,1,3,3.5,4.065]
  iceSong[n].forEach((key,i)=>{
    if((n===3||n===11)&&i>=3)return
    const time=(.172+pattern[i])*b, hz=midi(key)
    const pan=sign*(i<3?-.44:.54), gain=[1,.56,.76,1,.57,.64][i]
    a._tone(time,hz,3.15,.039*gain,{bus,pan,attack:.034})
    a._tone(time,hz*2.731,1.314,.007*gain,{bus,pan:-pan,attack:.012})
    a._tone(time,hz*4.117,.68,.0037*gain,{bus,pan,attack:.008})
    a._tone(time,hz*.5,1.55,.018*gain,{bus,pan,attack:.083})
  })
  if(n>=4&&n<=9)lead(a,1.116*b,[61,63,65,60,58,55][n-4],5.447*b,.022,-.14)
}

// A rising seven-note beacon and an answering melody in D major. The final
// two phrases leave the third out so that the return to D minor stays open.
const homeHarmony=[
  [38,45,54,61],[33,40,52,59],[35,42,50,57],[31,38,47,54],
  [38,45,54,61],[40,47,55,62],[35,42,50,57],[33,40,52,59],
  [31,38,47,54],[33,40,49,56],[35,42,50,57],[30,37,45,52],
  [31,38,47,54],[33,40,50,57],[38,45,52,57],[38,45,52,57]
]
const homeSong=[
  [74,69,73,76],[73,69,71],[69,66,71,74],[71,69,67],
  [74,76,78,81],[79,76,74],[78,76,74,71],[73,76,69],
  [79,78,74,71],[76,73,69],[78,81,78,74],[73,69,66],
  [67,71,74,78],[76,74,69],[74,69,76],[74,69]
]
function home(a,n,b){
  const [root,fifth,third,top]=homeHarmony[n], sign=n%2?-1:1
  strings(a,[fifth,third,top],8*b,.026,sign)
  a._tone(0,midi(root),10.85*b,.058,{bus:a.dry,attack:.47,hold:5.8*b})
  const notes=[fifth,third,top,fifth+12,third+12,top,fifth+12]
  if(n<15)for(let i=0;i<14;i++){
    const x=(i%7)*.5+(i>=7?4:0)
    if(n<3&&i>=7)break
    const hz=midi(notes[i%7]+(n>=8&&n<=11&&i>=7?12:0))
    const level=(i===0||i===7?.023:.014)*(n===14?.61:1)
    a._tone(x*b,hz,1.518,level,{bus:a.keys,wave:'pluck',pan:Math.sin(i*.79)*.63,attack:.029})
  }
  const melody=homeSong[n], onsets=melody.length===4?[.1,1.58,3.06,5.12]:[.1,2.57,5.1]
  for(const [i,key] of melody.entries()){
    const at=onsets[i], len=(onsets[i+1]||8.335)-at
    lead(a,at*b,key,(len+.72)*b,.031,sign*.24)
    if(n===4||n===8||n===12)
      a._tone(at*b,midi(key-12),len*b+.84,.014,{bus:a.keys,wave:'viola',attack:.384,pan:-.47})
  }
  if(n>=4&&n<14)for(const x of [0,4]){
    a._tone(x*b,84,.994,.036,{bus:a.dry,attack:.028,to:41})
    a._hiss((x+2)*b,2740,.68,.016,{bus:a.keys,pan:sign*.67,to:880})
  }
}
