import {t} from './locale.js'

const active=()=>!!(document.fullscreenElement||document.webkitFullscreenElement)
function available(){
  const game=document.getElementById('game')
  return (document.fullscreenEnabled??document.webkitFullscreenEnabled)!==false&&
    !!(game.requestFullscreen||game.webkitRequestFullscreen)
}

// The launcher and pause panel are rebuilt on language and settings changes.
// Read the browser state also when it exits fullscreen on its own.
export function syncFullscreen(){
  const on=active(),enabled=available()
  const label=on?t('退出全屏','Exit fullscreen'):t('进入全屏','Enter fullscreen')
  for(const button of document.querySelectorAll('[data-fullscreen]')){
    button.hidden=!enabled
    button.title=label+' (F)'
    button.setAttribute('aria-label',label)
    button.setAttribute('aria-pressed',String(on))
    button.innerHTML='<svg aria-hidden="true"><use href="#'+(on?'shrink':'expand')+'"/></svg>'+
      (button.dataset.fullscreen==='pause'?'<span>'+label+'</span><kbd>F</kbd>':'')
  }
}

export function fullscreen(){
  const game=document.getElementById('game'),notice=document.getElementById('displayNotice')
  let busy=false,timer,requested=false
  function failed(){
    notice.textContent=t('浏览器未允许全屏，可在浏览器菜单中切换。','Fullscreen unavailable. Try the browser menu.')
    notice.hidden=false
    clearTimeout(timer)
    timer=setTimeout(()=>{notice.hidden=true},3500)
  }
  function changed(){
    notice.hidden=true
    syncFullscreen()
    // Only claim a short Escape for the game's own fullscreen session. The
    // browser retains its long-press exit. P works without keyboard permission.
    const keyboard=navigator.keyboard
    const ownsScreen=(document.fullscreenElement||document.webkitFullscreenElement)===game
    if(ownsScreen&&keyboard?.lock&&!requested){
      requested=true
      try{
        keyboard.lock(['Escape']).catch(()=>{requested=false})
      }catch{requested=false}
    }else if(!ownsScreen&&requested){
      requested=false
      keyboard?.unlock?.()
    }
  }
  for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,changed)
  for(const name of ['fullscreenerror','webkitfullscreenerror'])document.addEventListener(name,failed)
  return async function toggle(){
    if(busy)return
    busy=true
    try{
      if(active())await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
      else if(available())await (game.requestFullscreen||game.webkitRequestFullscreen).call(game)
      else failed()
    }catch{failed()}
    finally{busy=false}
  }
}
