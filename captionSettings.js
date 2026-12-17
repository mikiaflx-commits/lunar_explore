import {t} from './locale.js'

// The UI locale and the language of received transmissions are independent.
export function captionSettings(selected){
  const label=t('无线电字幕','Radio subtitles')
  const options=[['zh',t('中文','Chinese')],['en','English'],['off',t('关闭','Off')]]
  return '<div class="captionSettings" role="group" aria-label="'+label+'"><span>'+label+'</span>'+
    options.map(([value,name])=>'<button data-caption="'+value+'" aria-pressed="'+(selected===value)+'">'+name+'</button>').join('')+'</div>'
}
