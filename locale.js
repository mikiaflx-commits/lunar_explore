export const gameVersion='1.2'

// Language is a player preference, independent of the selected investigation.
let language='zh'
try{if(localStorage.getItem('lunar-echo.language')==='en')language='en'}catch{}
export const isEN=()=>language==='en'
export const t=(zh,en)=>isEN()?en:zh
export function setLanguage(next){
  language=next==='en'?'en':'zh'
  try{localStorage.setItem('lunar-echo.language',language)}catch{}
  if(typeof document==='undefined')return
  document.documentElement.lang=t('zh-CN','en')
  document.title=t('月面回声 · LUNAR ECHO','Lunar Echo · The Missing Six')+' v'+gameVersion
  for(const node of document.querySelectorAll('[data-zh]'))node.textContent=t(node.dataset.zh,node.dataset.en)
  for(const node of document.querySelectorAll('[data-zh-label]'))node.setAttribute('aria-label',t(node.dataset.zhLabel,node.dataset.enLabel))
  for(const node of document.querySelectorAll('[data-cn-title]')){
    node.title=t(node.dataset.cnTitle,node.dataset.enTitle)
    node.setAttribute('aria-label',node.title)
  }
}
