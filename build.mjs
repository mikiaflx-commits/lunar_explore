import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
const bundle=await build({entryPoints:['main.js'],bundle:true,write:false,minify:true,format:'iife',target:'es2021',loader:{'.jpg':'dataurl'}})
const css=(await Promise.all(['style.css','puzzle.css','lobby.css','captions.css'].map(f=>readFile(f,'utf8')))).join('\n')
const license=await readFile('node_modules/three/LICENSE','utf8')
const template=(await readFile('index.html','utf8')).replace('</head>', '<!-- Earth imagery: NASA Earth Observatory, Blue Marble, https://science.nasa.gov/svs/blue-marble-a-seamless-image-mosaic-of-the-earth-wms/\n'+license+'-->\n</head>')
const html=template.replace('<link rel="stylesheet" href="./captions.css">','').replace('<link rel="stylesheet" href="./puzzle.css">','').replace('<link rel="stylesheet" href="./lobby.css">','').replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>').replace('<script type="module" src="./main.js"></script>',()=>'<script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>')
await mkdir('dist',{recursive:true})
await writeFile('dist/月面回声.html',html)
