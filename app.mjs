import icons from './icons.mjs'
import {W,H,canvas,layer,item,pattern,palettes,textures,defaults,drawLayer,depthMap,loadImage,pixels,grayscale,names,demo,preset} from './art.mjs'
import {geometry,encode,recover} from './sirds.mjs'
import {readMesh,renderMesh,relief} from './mesh.mjs'
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
function icon(id){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[id].map(([el,attrs])=>'<'+el+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
}
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i))
function btn(id,ic,label='',cls='',title=''){
  return '<button id="'+id+'" class="'+cls+'" title="'+(title||label)+'">'+(ic?icon(ic):'')+label+'</button>'
}
const modal=$('modal'),side=$('side'),screen=$('screen'),frame=$('frame'),stage=$('stage')
let timer,db,saveTimer
function toast(msg){clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=msg;timer=setTimeout(()=>$('toast').hidden=true,3100)}
function show(title,html,cls=''){
  modal.className=cls;modal.innerHTML='<div class="row"><h2>'+title+'</h2>'+btn('close','X','','','Закрыть')+'</div>'+html
  if(!modal.open)modal.showModal()
  modal.scrollTop=0;on('close',()=>modal.close())
}
modal.addEventListener('click',e=>{if(e.target===modal&&e.clientX<modal.getBoundingClientRect().left)modal.close()})
let p={...defaults},layers=demo(4),name='Орбита',li=1,oi=-1,mode='stereo',tool='select',zoom=1,panX=0,panY=0
let undo=[],redo=[],drag=null,pen=35,tone=255,txt='Объём',font='Arial',angle=[-.38,.47],mesh,request=0,seedKey='',pending,job=false
const current=()=>layers[li],obj=()=>current()?.items[oi]
function state(){return {version:1,layers,p,name,li}}
const snap=()=>JSON.stringify(state())
function save(){
  clearTimeout(saveTimer)
  saveTimer=setTimeout(()=>{
    if(!db)return
    const tx=db.transaction('editor','readwrite');tx.objectStore('editor').put(state(),'project')
    tx.onabort=()=>toast('Не удалось сохранить черновик. Скачайте проект через меню «Файл».')
  },350)
}
function historyButtons(){$('undo').disabled=!undo.length;$('redo').disabled=!redo.length}
function record(old){
  if(old===snap())return
  undo.push(old);if(undo.length>45)undo.shift();redo=[];historyButtons();save()
}
function change(fn){const old=snap();fn();record(old);refresh()}
function restore(s){
  layers=s.layers;p={...defaults,...s.p};name=s.name;li=s.li;oi=-1;drag=null
  refresh();save()
}
function travel(a,b){if(a.length){b.push(snap());restore(JSON.parse(a.pop()))}}
on('undo',()=>travel(undo,redo));on('redo',()=>travel(redo,undo))
async function openProject(s,remember=true){
  if(s.version!==1||!Array.isArray(s.layers)||!s.layers[s.li]||!s.p||typeof s.name!=='string')throw Error('Неверный формат проекта')
  for(const k in defaults)if(typeof s.p[k]!==typeof defaults[k]||typeof defaults[k]==='number'&&!Number.isFinite(s.p[k]))throw Error('Ошибка параметров проекта')
  if(s.p.blur<0||s.p.blur>16||s.p.depth<5||s.p.depth>100||s.p.power<5||s.p.power>100||s.p.grain>10||s.p.density<10)throw Error('Неверные параметры глубины')
  if(![960,1280,1920,2560,3840].includes(s.p.res)||!palettes[s.p.palette]||!textures[s.p.style]||s.p.grain<1||s.p.density>100||s.p.period<4||s.p.period>20)throw Error('Недопустимые настройки проекта')
  for(const l of s.layers){if(!Array.isArray(l.items)||typeof l.name!=='string'||!Number.isFinite(l.depth))throw Error('Неверный слой')
    for(const o of l.items){
      if(![o.x,o.y,o.w,o.h,o.angle,o.scale,o.tone].every(Number.isFinite)||o.scale<=0)throw Error('Неверные координаты объекта')
      if(o.type==='image')await loadImage(o.src)
      if(['brush','erase','line'].includes(o.type)&&!Array.isArray(o.points))throw Error('Неверный контур')
      if(o.type==='gradient'&&(!Array.isArray(o.ends)||o.ends.length!==4))throw Error('Неверный градиент')
    }
  }
  if(s.p.custom)await loadImage(s.p.custom)
  const old=snap();restore(s);if(remember)record(old);setMode('stereo')
}
async function startup(){
  try{
    const req=indexedDB.open('stereolab',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('editor')
    db=await new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=no})
    const read=db.transaction('editor').objectStore('editor').get('project')
    read.onsuccess=()=>{if(read.result&&!undo.length)openProject(read.result,false).catch(()=>toast('Не удалось восстановить сеанс'))}
  }catch{toast('Черновики недоступны. Сохраняйте проекты через «Файл».')}
}
function display(c){
  screen.width=c.width;screen.height=c.height
  screen.getContext('2d').drawImage(c,0,0)
  if(mode==='draw'&&tool==='select'&&obj()&&current().show){
    const o=obj(),g=screen.getContext('2d'),s=screen.width/W
    g.scale(s,s);g.translate(o.x,o.y);g.rotate(o.angle*Math.PI/180)
    const a=o.w*o.scale/2,b=o.h*o.scale/2
    g.lineWidth=2;g.strokeStyle='#8662ff';g.strokeRect(-a,-b,2*a,2*b)
    g.fillStyle='white'
    for(const x of [-a,a])for(const y of [-b,b]){g.fillRect(x-4,y-4,8,8);g.strokeRect(x-4,y-4,8,8)}
  }
}
function fit(){
  const gap=document.body.classList.contains('full')?0:stage.clientWidth<650?18:Math.min(86,stage.clientWidth*.082)
  const top=mode==='stereo'&&p.dots?65:12
  const size=Math.max(20,Math.min(stage.clientWidth-gap,(stage.clientHeight-top)*16/9))*zoom
  frame.style.width=size+'px'
  frame.style.transform='translate('+panX+'px,'+panY+'px)'
  $('fit').textContent=Math.round(zoom*100)+'%'
  $('marks').hidden=mode!=='stereo'||!p.dots
  $('marks').style.setProperty('--space',geometry(1280,p).focus/1280*100+'%')
}
new ResizeObserver(fit).observe(stage)
function zoomBy(v){
  if(!v){zoom=1;panX=panY=0}
  else{const z=Math.min(5,Math.max(.35,zoom*v));panX*=z/zoom;panY*=z/zoom;zoom=z}
  fit()
}
on('fit',()=>zoomBy(0));on('plus',()=>zoomBy(1.2));on('minus',()=>zoomBy(1/1.2))
stage.onwheel=e=>{e.preventDefault();zoomBy(e.deltaY>0?.9:1/.9)}
function full(){
  const enabled=document.body.classList.toggle('full')
  if(enabled)$('workspace').requestFullscreen?.().catch(()=>{})
  else if(document.fullscreenElement)document.exitFullscreen()
  zoomBy(0)
}
on('full',full);on('exitFull',full)
document.onfullscreenchange=()=>{if(!document.fullscreenElement)document.body.classList.remove('full')}
let worker
try{
  worker=new Worker('worker.mjs',{type:'module'})
  worker.onmessage=({data:{id,result}})=>{
    job=false;if(id===request)display(mode==='debug'?grayscale(result,1280,720):pixels(result,1280,720))
    if(pending){pending=false;render()}
  }
  worker.onerror=()=>{worker.terminate();worker=null;job=false;render()}
}catch{}
function key(p,w){return [w,p.seed,p.density,p.grain,p.palette,p.style,p.period,p.custom].join(':')}
function render(){
  const id=++request
  fit();miniature()
  if(mode==='relief'){
    mesh=relief(depthMap(layers,p,384,216),384,216);rotate();return
  }
  const w=1280,h=720
  if(mode==='draw'||mode==='depth'){
    display(grayscale(depthMap(layers,p,w,h,mode==='draw'),w,h,mode==='draw'));return
  }
  if(job){pending=true;return}
  const map=depthMap(layers,p,w,h),debug=mode==='debug'
  if(!worker){
    const a=encode(map,w,h,p,pattern(p,w,h));display(debug?grayscale(recover(a,w,h,p),w,h):pixels(a,w,h));return
  }
  const k=key(p,w),source=k!==seedKey?pattern(p,w,h):null
  job=true;seedKey=k
  worker.postMessage({id,map,w,h,p:{...p,custom:null},debug,source},source?[map.buffer,source.buffer]:[map.buffer])
}
function rotate(){display(renderMesh(mesh,...angle,1152,648,true))}
let miniatureKey,miniatureSeed,miniatureTimer
function miniature(){
  const el=$('miniStereo')
  el.hidden=mode!=='draw'&&mode!=='depth'
  $('how').hidden=!el.hidden
  clearTimeout(miniatureTimer)
  if(el.hidden)return
  miniatureTimer=setTimeout(()=>{
    const w=384,h=216,k=key(p,w)
    if(miniatureKey!==k){miniatureKey=k;miniatureSeed=pattern(p,w,h)}
    el.replaceChildren(pixels(encode(depthMap(layers,p,w,h),w,h,p,miniatureSeed),w,h))
  },85)
}
on('miniStereo',()=>setMode('stereo'))
let raf
function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(render)}
function refresh(){
  $('name').textContent=name;$('resolution').innerHTML=p.res+' × '+p.res*9/16+' '+icon('ChevronDown')
  historyButtons();panel();toolbar();schedule()
}
const modes=[['draw','Paintbrush','Рисунок'],['depth','Layers','Карта глубины'],['stereo','ScanEye','Стереограмма'],['relief','Box','3D-вид']]
const tools=[['select','MousePointer2','Выделение и перемещение','V'],['hand','Hand','Перемещение холста','H'],null,['brush','Brush','Кисть','B'],['erase','Eraser','Ластик','E'],['fill','PaintBucket','Заливка','G'],['gradient','Blend','Градиент глубины','D'],null,['rect','Square','Прямоугольник','R'],['ellipse','Circle','Эллипс','O'],['line','Minus','Линия','L'],['text','Type','Текст','T'],null,['import','ImagePlus','Импорт','I']]
$('tools').innerHTML=tools.map(t=>t?btn('t-'+t[0],t[1],'','',t[2]+' ('+t[3]+')'):'<hr>').join('')
for(const t of tools.filter(Boolean)){
  const id='t-'+t[0],el=$(id)
  on(id,()=>choose(t[0]))
  el.onmouseenter=()=>{const tip=$('tip');tip.hidden=false;tip.textContent=el.title;tip.style.top=el.getBoundingClientRect().top+'px';tip.style.left=el.getBoundingClientRect().right+10+'px'}
  el.onmouseleave=()=>$('tip').hidden=true
}
function choose(t){
  if(t==='import')return pick('image')
  tool=t;if(t!=='select')oi=-1
  setMode(t==='hand'?mode:'draw')
}
function setMode(m){mode=m;side.classList.remove('open');toolbar();schedule()}
function toolbar(){
  $('modes').innerHTML=modes.map(([k,i,t])=>btn('m-'+k,i,t,k===mode?'active':'')).join('')
  for(const [k] of modes)on('m-'+k,()=>setMode(k))
  for(const t of tools.filter(Boolean))$('t-'+t[0]).classList.toggle('active',tool===t[0])
  stage.style.cursor=mode==='relief'||tool==='hand'||mode!=='draw'?'grab':tool==='select'?'default':'crosshair'
  const bar=$('brushbar');bar.hidden=true
  if(mode==='debug'){bar.hidden=false;bar.innerHTML='Восстановлено по совпадениям пикселей '+btn('dbgClose','X','','mini','Закрыть');on('dbgClose',()=>setMode('stereo'));return}
  if(mode!=='draw'||tool==='hand')return
  const o=obj()
  if(tool==='select'){
    if(!o)return
    bar.hidden=false;bar.innerHTML='Размер <input aria-label="Размер объекта" id="scale" type="range" min="10" max="300" value="'+o.scale*100+'"> Угол <input aria-label="Угол" id="angle" type="range" min="-180" max="180" value="'+o.angle+'">'+btn('dup','Copy','','mini','Дублировать')+btn('del','Trash2','','mini','Удалить объект')
    bindRange('scale',o,'scale',100);bindRange('angle',o,'angle')
    on('dup',()=>change(()=>{current().items.push({...o,x:o.x+28,y:o.y+20});oi=current().items.length-1}))
    on('del',()=>change(()=>{current().items.splice(oi,1);oi=-1}))
    return
  }
  bar.hidden=false
  bar.innerHTML=(tool==='text'?'<input aria-label="Текст" type="text" maxlength="100" id="txt" value="'+esc(txt)+'"><select aria-label="Шрифт" id="font">'+['Arial','Georgia','Verdana','Impact','Courier New','Trebuchet MS','Times New Roman'].map(f=>'<option '+(f===font?'selected':'')+'>'+f+'</option>').join('')+'</select>':'')+
    (['brush','erase','line','text'].includes(tool)?'Размер <input aria-label="Размер кисти" id="pen" type="range" min="2" max="180" value="'+pen+'"><span id="penVal">'+pen+'</span>':'')+
    (tool!=='erase'?'Тон <input aria-label="Тон" id="tone" type="range" min="0" max="255" value="'+tone+'"><span id="shade" style="border:1px solid #888;border-radius:50%;width:18px;height:18px"></span>':'')
  if($('pen'))$('pen').oninput=()=>{$('penVal').textContent=pen=+$('pen').value;track($('pen'))}
  if($('tone')){$('tone').oninput=()=>{tone=+$('tone').value;$('shade').style.background='rgb('+[255-tone,255-tone,255-tone].join(',')+')';track($('tone'))};$('tone').oninput()}
  if($('txt')){$('txt').oninput=e=>txt=e.target.value;$('font').onchange=e=>font=e.target.value}
  bar.querySelectorAll('input[type=range]').forEach(track)
}
function track(el){
  el.style.setProperty('--pct',(el.value-el.min)/(el.max-el.min)*100+'%')
  const out=$(el.id+'Out')
  if(out)out.textContent=el.value+out.dataset.unit
}
function slider(id,label,min,max,val,unit='%',step=1){
  return '<label class="slider"><span class="row">'+label+'<output id="'+id+'Out" data-unit="'+unit+'">'+val+unit+'</output></span><input id="'+id+'" type="range" min="'+min+'" max="'+max+'" value="'+val+'" step="'+step+'"></label>'
}
function toggle(id,label,v){
  return '<label class="toggle">'+label+'<input type="checkbox" id="'+id+'" '+(v?'checked':'')+'></label>'
}
function bindRange(id,target=p,k=id,div=1,after){
  const el=$(id);track(el);let before
  el.oninput=()=>{before??=snap();target[k]=+el.value/div;track(el);schedule();after?.()}
  el.onchange=()=>{if(before)record(before);before=null;thumbs()}
}
function heading(ic,t,buttons=''){return '<div class="row"><div class="heading">'+icon(ic)+t+'</div><div class="actions">'+buttons+'</div></div>'}
function thumbs(){
  layers.forEach((l,i)=>{const holder=$('thumb'+i);if(holder)holder.replaceChildren(drawLayer(l,128,72))})
}
function sample(){
  $('swatch').replaceChildren(pixels(pattern(p,192,108),192,108))
  $('sname').textContent=textures[p.style];$('pname').textContent=p.style===1?'Чёрно-белый':p.style===8?'Из файла':palettes[p.palette][0]
}
function panel(){
  side.innerHTML='<div class="block">'+heading('SlidersHorizontal','Стереограмма',btn('reset','RotateCcw','','mini','Сбросить параметры'))+
    '<div class="segment small">'+btn('up','Mountain','Выпуклая',p.invert?'':'active')+btn('down','FlipVertical2','Вогнутая',p.invert?'active':'')+'</div>'+
    slider('depth','Глубина',5,100,p.depth)+slider('power','Интенсивность 3D',5,100,p.power)+slider('period','Ширина узора',5,16,p.period,'%',.5)+
    toggle('dots','Точки фокусировки',p.dots)+btn('advanced','Settings2','Дополнительные настройки')+'</div>'+
    '<div class="block">'+heading('Palette','Текстура',btn('random','Shuffle','','mini','Новый узор'))+
    '<button id="sample"><span id="swatch"></span><span class="ellipsis"><span id="sname"></span><small id="pname"></small></span><span class="spacer"></span>'+icon('ChevronRight')+'</button></div>'+
    '<div class="block" id="stack">'+heading('Layers','Слои',btn('add','Plus','','mini','Добавить слой'))+
    layers.map((l,i)=>'<div class="layer '+(li===i?'chosen':'')+'" id="l'+i+'">'+btn('vis'+i,l.show?'Eye':'EyeOff','','mini','Видимость')+'<div id="thumb'+i+'"></div><span class="ellipsis">'+esc(l.name)+'</span><span class="amount">'+l.depth+'%</span>'+btn('edit'+i,'Ellipsis','','mini','Параметры слоя')+'</div>').reverse().join('')+
    slider('level','Глубина слоя',0,100,current().depth)+'</div>'
  sample();thumbs()
  for(const k of ['depth','power','period'])bindRange(k)
  bindRange('level',current(),'depth',1,()=>$('l'+li).querySelector('.amount').textContent=current().depth+'%')
  on('reset',()=>change(()=>{for(const k of ['depth','power','period','dots','invert','cross','blur','sharp','size'])p[k]=defaults[k]}))
  on('dots',()=>change(()=>p.dots=$('dots').checked))
  on('up',()=>change(()=>p.invert=false));on('down',()=>change(()=>p.invert=true))
  on('advanced',advanced);on('sample',texturePanel);on('random',randomize)
  on('add',()=>{change(()=>{layers.push(layer('Слой '+(layers.length+1)));li=layers.length-1;oi=-1});choose('brush')})
  layers.forEach((l,i)=>{
    on('l'+i,()=>{li=i;oi=-1;refresh()})
    on('vis'+i,e=>{e.stopPropagation();change(()=>l.show=!l.show)})
    on('edit'+i,e=>{e.stopPropagation();li=i;oi=-1;refresh();editLayer()})
  })
}
function editLayer(){
  const l=current()
  show('Слой','<input style="width:100%" type="text" id="lname" maxlength="50" value="'+esc(l.name)+'">'+slider('layerZ','Глубина',0,100,l.depth)+slider('bevel','Скругление рельефа',0,160,l.bevel||0,' пкс')+'<p>Скругление плавно поднимает поверхность от краёв к центру фигуры. Для отдельных объектов используйте разные слои.</p>'+
    '<div class="bottom">'+btn('raise','ArrowUp','','soft','Выше')+btn('lower','ArrowDown','','soft','Ниже')+btn('copyL','Copy','','soft','Копия слоя')+btn('deleteL','Trash2','','soft','Удалить слой')+btn('okL','Check','Готово','primary')+'</div>')
  bindRange('bevel',l)
  bindRange('layerZ',l,'depth',1,()=>{$('level').value=l.depth;track($('level'));$('l'+li).querySelector('.amount').textContent=l.depth+'%'})
  $('raise').disabled=li===layers.length-1;$('lower').disabled=li===0
  for(const [id,fn] of Object.entries({
    raise:()=>{layers.splice(li,1);layers.splice(++li,0,l)},
    lower:()=>{layers.splice(li,1);layers.splice(--li,0,l)},
    copyL:()=>{layers.splice(++li,0,{...structuredClone(l),name:l.name+' — копия'})},
    deleteL:()=>{layers.splice(li,1);if(!layers.length)layers.push(layer('Слой 1'));li=Math.min(li,layers.length-1)},okL:()=>{}
  }))on(id,()=>{change(()=>{l.name=$('lname').value.trim()||l.name;fn()});modal.close()})
}
function advanced(){
  show('Параметры рельефа','<div class="segment small">'+btn('parallel','','Параллельный',!p.cross?'active':'')+btn('cross','','Перекрёстный',p.cross?'active':'')+'</div>'+
    slider('size','Размер изображения',25,170,p.size)+slider('blur','Сглаживание границ',0,16,p.blur,' пкс')+slider('sharp','Резкость карты глубины',0,100,p.sharp)+
    '<p id="range"></p><div class="bottom">'+btn('debug','ScanEye','Восстановить карту','soft')+btn('done','','Готово','primary')+'</div>')
  const {table}=geometry(p.res,p)
  $('range').textContent='Период от '+table[0]+' до '+table[255]+' пкс при ширине '+p.res+' пкс. Восстановление ищет совпадения в готовой стереограмме.'
  for(const k of ['size','blur','sharp'])bindRange(k)
  on('parallel',()=>{change(()=>p.cross=false);advanced()});on('cross',()=>{change(()=>p.cross=true);advanced()})
  on('done',()=>modal.close());on('debug',()=>{modal.close();setMode('debug')})
}
function randomize(){change(()=>p.seed=Math.floor(Math.random()*4294967295));if($('grains')&&modal.open)texturePanel()}
function texturePanel(){
  show('Текстуры','<div class="grid" id="grains">'+textures.map((t,i)=>'<button class="card '+(p.style===i?'active':'')+'" id="tex'+i+'"><div></div><span>'+t+'</span></button>').join('')+'</div>'+
    '<div class="row"><b>Палитра</b><small id="palName">'+palettes[p.palette][0]+'</small></div><div class="swatches panel">'+palettes.map(([t,c],i)=>'<button title="'+t+'" id="pal'+i+'" class="'+(p.palette===i?'active':'')+'" style="background:linear-gradient(115deg,'+c.split(' ').filter((_,j)=>j%2===0).map(x=>'#'+x).join(',')+')"></button>').join('')+'</div>'+
    slider('grain','Размер элементов',1,10,p.grain,' пкс')+slider('density','Плотность',10,100,p.density)+'<div class="bottom">'+(p.custom?btn('replaceTex','Upload','Заменить','soft'):'')+btn('again','Shuffle','Новый узор','soft')+btn('okT','','Готово','primary')+'</div>','medium')
  const preview=i=>{
    const box=$('tex'+i).firstChild
    if(i===8&&!p.custom){box.style.cssText='display:grid;place-items:center;aspect-ratio:2.6';box.innerHTML=icon('Upload')}
    else box.replaceChildren(pixels(pattern({...p,style:i,grain:p.grain*3},208,80),208,80))
  }
  textures.forEach((_,i)=>{preview(i);on('tex'+i,()=>{if(i===8&&!p.custom)return pick('texture');change(()=>p.style=i);texturePanel()})})
  palettes.forEach((_,i)=>on('pal'+i,()=>{change(()=>p.palette=i);texturePanel()}))
  for(const k of ['grain','density'])bindRange(k,p,k,1,()=>{preview(p.style);sample()})
  if($('replaceTex'))on('replaceTex',()=>pick('texture'))
  on('again',randomize);on('okT',()=>{modal.close();setMode('stereo')})
}
on('mobileTex',texturePanel)
for(const id of ['params','mobileLayers'])on(id,()=>{
  if(side.classList.contains('open')&&side.dataset.which===id)side.classList.remove('open')
  else{side.classList.add('open');side.dataset.which=id;side.scrollTop=id==='params'?0:side.scrollHeight}
})
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('aside,#mobileBar,dialog'))side.classList.remove('open')
  if(!e.target.closest('#file,#popup'))$('popup').hidden=true
})
function coord(e){
  const r=screen.getBoundingClientRect();return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]
}
function onHandle(x,y){
  const o=obj()
  if(!o||!current().show)return false
  const a=o.angle*Math.PI/180,dx=x-o.x,dy=y-o.y
  const u=Math.abs(dx*Math.cos(a)+dy*Math.sin(a)),v=Math.abs(dy*Math.cos(a)-dx*Math.sin(a))
  const margin=Math.min(24,10*W/screen.getBoundingClientRect().width)
  return Math.abs(u-o.w*o.scale/2)<margin&&Math.abs(v-o.h*o.scale/2)<margin
}
function hit(x,y){
  for(let i=layers.length-1;i>=0;i--){
    if(!layers[i].show)continue
    const list=layers[i].items
    for(let j=list.length-1;j>=0;j--){
      const o=list[j],a=o.angle*Math.PI/180,dx=(x-o.x)/o.scale,dy=(y-o.y)/o.scale
      if(o.type==='erase'||Math.abs(dx*Math.cos(a)+dy*Math.sin(a))>o.w/2+3||Math.abs(dy*Math.cos(a)-dx*Math.sin(a))>o.h/2+3)continue
      if(drawLayer({items:[o]},W,H).getContext('2d').getImageData(x,y,1,1).data[3])return [i,j]
    }
  }
  return [li,-1]
}
function shape(t,x,y,X,Y,pts){
  const w=Math.max(1,Math.abs(X-x)),h=Math.max(1,Math.abs(Y-y)),cx=(X+x)/2,cy=(Y+y)/2
  if(t==='text')return item(t,x,y,Math.max(pen,txt.length*pen*.75),pen,{text:txt,font,tone})
  if(t==='brush'||t==='erase'||t==='line'){
    const points=t==='line'?[[x,y],[X,Y]]:pts
    let l=x,r=x,a=y,b=y
    for(const [u,v] of points){l=Math.min(l,u);r=Math.max(r,u);a=Math.min(a,v);b=Math.max(b,v)}
    const mx=(l+r)/2,my=(a+b)/2
    return item(t,mx,my,r-l+pen,b-a+pen,{points:points.map(([u,v])=>[u-mx,v-my]),tone,pen})
  }
  return item(t,cx,cy,w,h,{tone,ends:[x-cx,y-cy,X-cx,Y-cy]})
}
async function raster(c){
  const url=c.toDataURL();await loadImage(url);return url
}
async function flood(x,y){
  const l=current(),c=drawLayer(l,W,H),g=c.getContext('2d'),a=g.getImageData(0,0,W,H),src=new Uint32Array(a.data.buffer)
  const dest=new Uint32Array(W*H),i=Math.floor(x)+W*Math.floor(y),base=src[i],stack=[i],color=(0xff000000+tone*65793)>>>0
  if(color===base)return
  while(stack.length){
    const k=stack.pop()
    if(dest[k]||src[k]!==base)continue
    dest[k]=color
    if(k%W)stack.push(k-1);if(k%W<W-1)stack.push(k+1)
    if(k>=W)stack.push(k-W);if(k<W*(H-1))stack.push(k+W)
  }
  const url=await raster(pixels(dest,W,H))
  change(()=>l.items.push(item('image',W/2,H/2,W,H,{src:url})))
}
let space=false
stage.onpointerdown=e=>{
  if(drag||e.button>1)return
  const [x,y]=coord(e);let t=e.button===1||space||tool==='hand'&&mode!=='relief'?'pan':mode==='relief'?'spin':mode!=='draw'?'pan':tool
  if(!['pan','spin'].includes(t)&&(x<0||y<0||x>=W||y>=H))return
  if(t==='select'&&onHandle(x,y))t='resize'
  if(t==='select'){[li,oi]=hit(x,y);refresh();if(!obj())return}
  if(!['pan','spin'].includes(t)&&!current().show)return toast('Включите видимость слоя')
  if(t==='fill')return flood(x,y)
  stage.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,t,x,y,px:e.clientX,py:e.clientY,panX,panY,angle:[...angle],pts:[[x,y],[x+.01,y]],old:snap(),ox:obj()?.x,oy:obj()?.y}
  if(!['spin','pan','select','resize'].includes(t)){
    current().items.push(shape(t,x,y,x+.01,y+.01,drag.pts));oi=current().items.length-1;schedule()
  }
}
stage.onpointermove=e=>{
  if(!drag){
    if(mode==='draw'&&tool==='select')stage.style.cursor=onHandle(...coord(e))?'nwse-resize':'default'
    return
  }
  if(e.pointerId!==drag.id)return
  const d=drag,dx=e.clientX-d.px,dy=e.clientY-d.py
  if(d.t==='pan'){panX=d.panX+dx;panY=d.panY+dy;fit();return}
  if(d.t==='spin'){angle=[d.angle[0]+dx*.009,d.angle[1]+dy*.009];cancelAnimationFrame(raf);raf=requestAnimationFrame(rotate);return}
  let [x,y]=coord(e)
  if(d.t==='resize'){
    const o=obj();o.scale=Math.max(.1,Math.min(3,2*Math.hypot(x-o.x,y-o.y)/Math.hypot(o.w,o.h)))
    $('scale').value=Math.round(o.scale*100);track($('scale'))
  }else if(d.t==='select'){obj().x=d.ox+x-d.x;obj().y=d.oy+y-d.y}
  else{
    if(e.shiftKey)y=d.y+Math.sign(y-d.y)*Math.abs(x-d.x)
    d.pts.push([x,y]);current().items[oi]=shape(d.t,d.x,d.y,x,y,d.pts)
  }
  schedule()
}
stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return
  if(!['spin','pan'].includes(drag.t)){record(drag.old);thumbs()}
  drag=null
}
function pick(kind){
  const input=$('upload')
  input.accept=kind==='project'?'.stereolab,.json':'.png,.jpg,.jpeg,.webp,.svg'+(kind==='texture'?'':',.obj,.glb')
  input.value=''
  input.onchange=async()=>{
    const f=input.files[0];if(!f)return
    try{
      if(kind==='project'){await openProject(JSON.parse(await f.text()));modal.close();return}
      if(/\.(obj|glb)$/i.test(f.name)){modelPanel(await readMesh(f),f.name);return}
      const url=URL.createObjectURL(f),im=new Image()
      try{im.src=url;await im.decode()}finally{URL.revokeObjectURL(url)}
      if(!im.width||!im.height)throw Error('Неизвестный размер изображения')
      if(kind==='texture'){
        const scale=Math.min(1,1500/Math.max(im.width,im.height)),c=canvas(Math.max(1,im.width*scale),Math.max(1,im.height*scale))
        c.getContext('2d').drawImage(im,0,0,c.width,c.height)
        const src=await raster(c);change(()=>{p.custom=src;p.style=8});texturePanel()
      }else imagePanel(im,f.name,kind==='map')
    }catch(e){show('Импорт не выполнен','<p>Проверьте формат файла. '+esc(e.message||'Не удалось прочитать файл.')+'</p>')}
  }
  input.click()
}
async function insertImage(c,n,w,h){
  const src=await raster(c)
  change(()=>{layers.push(layer(n,100,[item('image',480,270,w,h,{src})]));li=layers.length-1;oi=0;tool='select'})
  modal.close();setMode('depth')
}
function imagePanel(im,n,isMap){
  const scale=Math.min(W/im.width,H/im.height)*(isMap?1:.82),w=im.width*scale,h=im.height*scale
  const orig=canvas(Math.max(1,w*2),Math.max(1,h*2)),g=orig.getContext('2d');g.drawImage(im,0,0,orig.width,orig.height)
  const raw=g.getImageData(0,0,orig.width,orig.height),c=canvas(orig.width,orig.height),ctx=c.getContext('2d')
  let alpha=false
  for(let i=3;i<raw.data.length;i+=4)if(raw.data[i]<245){alpha=true;break}
  show('Импорт изображения','<div id="imBox"></div><label class="option">Режим<select id="howIm"><option value="depth">Карта глубины</option><option value="mask">Силуэт</option><option value="alpha">Альфа-канал</option></select></label>'+
    slider('cut','Порог выделения',0,255,140,'')+slider('contrast','Контраст',-100,100,0)+toggle('negative','Инверсия яркости',!isMap&&!alpha)+
    '<p>Белое ближе, чёрное дальше. Прозрачные участки сохраняют нижние слои.</p><div class="bottom">'+btn('addIm','Plus','Добавить слой','primary')+'</div>')
  c.className='preview';c.style.maxHeight='26dvh';$('imBox').append(c)
  $('howIm').value=isMap?'depth':alpha?'alpha':'mask'
  function update(){
    const a=new ImageData(c.width,c.height),src=raw.data,mode=$('howIm').value
    $('cut').parentElement.hidden=mode!=='mask';$('contrast').parentElement.hidden=mode==='alpha';$('negative').parentElement.hidden=mode==='alpha'
    const inv=$('negative').checked,contrast=2**(+$('contrast').value/35),cut=+$('cut').value
    for(let i=0;i<src.length;i+=4){
      const y=.2126*src[i]+.7152*src[i+1]+.0722*src[i+2]
      const v=((inv?255-y:y)-127.5)*contrast+127.5
      a.data[i]=a.data[i+1]=a.data[i+2]=mode==='depth'?v:255
      a.data[i+3]=mode==='mask'&&v<cut?0:src[i+3]
    }
    ctx.putImageData(a,0,0)
  }
  for(const k of ['cut','contrast'])track($(k))
  for(const k of ['cut','contrast','negative','howIm'])$(k).oninput=()=>{if($(k).type==='range')track($(k));update()}
  update();on('addIm',()=>insertImage(c,n,w,h))
}
function modelPanel(model,n){
  show('Ракурс модели','<div id="meshBox"></div>'+slider('yaw','Поворот',-180,180,20,'°')+slider('pitch','Наклон',-90,90,10,'°')+'<p>Перетащите модель, чтобы выбрать вид. В слой попадёт видимая поверхность.</p><div class="bottom">'+btn('addModel','Layers','Создать карту глубины','primary')+'</div>','medium')
  const c=canvas(640,360);c.className='preview';$('meshBox').append(c)
  const draw=w=>renderMesh(model,+$('yaw').value*Math.PI/180,+$('pitch').value*Math.PI/180,w,w*9/16)
  const update=()=>{track($('yaw'));track($('pitch'));c.getContext('2d').clearRect(0,0,640,360);c.getContext('2d').drawImage(draw(640),0,0)}
  let d
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);d=[e.clientX,e.clientY,+$('yaw').value,+$('pitch').value]}
  c.onpointermove=e=>{if(!d)return;$('yaw').value=d[2]+(e.clientX-d[0])*.6;$('pitch').value=d[3]+(e.clientY-d[1])*.6;update()}
  c.onlostpointercapture=()=>d=null
  $('yaw').oninput=$('pitch').oninput=update;update()
  on('addModel',()=>insertImage(draw(1920),n,W,H))
}
function rename(){
  show('Название проекта','<input type="text" id="newName" maxlength="50" style="width:100%" value="'+esc(name)+'"><div class="bottom">'+btn('okN','Check','Готово','primary')+'</div>')
  $('newName').select();on('okN',()=>{change(()=>name=$('newName').value.trim()||'Без названия');modal.close()})
  $('newName').onkeydown=e=>{if(e.key==='Enter')$('okN').click()}
}
function loadScene(i){
  change(()=>{
    layers=i<0?[layer('Слой 1')]:demo(i);li=layers.length-1;oi=-1;name=i<0?'Без названия':names[i]
    p=i<0?{...defaults,res:p.res}:preset(i);tool=i<0?'brush':'select'
  })
  modal.close();zoomBy(0);setMode(i<0?'draw':'stereo')
}
function download(blob,filename){
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
const saveProject=()=>download(new Blob([snap()],{type:'application/json'}),name+'.stereolab')
const files=[
 ['FilePlus2','Новый проект',()=>loadScene(-1)],['FolderOpen','Открыть проект',()=>pick('project')],['Save','Сохранить проект',saveProject],['Pencil','Переименовать',rename],['ImagePlus','Изображение или 3D-модель',()=>pick('image')],['Layers','Импорт карты глубины',()=>pick('map')],['ScanEye','Восстановить карту',()=>setMode('debug')],['Gamepad2','Угадай фигуру',()=>quiz()],['Info','О StereoLab',about]
]
on('title',rename)
$('popup').innerHTML=files.map(([ic,t],i)=>btn('f'+i,ic,t)).join('')
files.forEach((f,i)=>on('f'+i,()=>{$('popup').hidden=true;f[2]()}))
on('file',()=>$('popup').hidden=!$('popup').hidden)
function setTheme(light){document.body.classList.toggle('light',light);$('theme').innerHTML=icon(light?'Moon':'Sun');try{localStorage.setItem('theme',light?'light':'dark')}catch{}}
try{setTheme(localStorage.getItem('theme')==='light')}catch{}
on('theme',()=>setTheme(!document.body.classList.contains('light')))
function stereo(ls,settings,w,marks=false){
  const h=w*9/16,map=depthMap(ls,settings,w,h),c=pixels(encode(map,w,h,settings,pattern(settings,w,h)),w,h)
  if(marks&&settings.dots){
    const g=c.getContext('2d'),d=geometry(w,settings).focus
    for(const x of [w/2-d/2,w/2+d/2]){
      g.beginPath();g.arc(x,w*.022,w*.006,0,Math.PI*2);g.fillStyle='white';g.fill();g.strokeStyle='black';g.lineWidth=w*.0025;g.stroke()
    }
  }
  return c
}
function exportPanel(){
  show('Экспорт','<label class="option">Разрешение<select id="res">'+[960,1280,1920,2560,3840].map(w=>'<option value="'+w+'" '+(p.res===w?'selected':'')+'>'+w+' × '+w*9/16+(w===1920?' · Full HD':w===3840?' · 4K':'')+'</option>').join('')+'</select></label>'+
    toggle('edots','Точки фокусировки в PNG',p.dots)+'<div class="list">'+btn('png','Download','Стереограмма · PNG','primary')+btn('depthPng','Layers','Карта глубины · PNG','soft')+btn('project','Save','Редактируемый проект','soft')+btn('share','Share2','Поделиться изображением','soft')+'</div><p id="exportMsg">Файлы создаются на этом устройстве.</p>')
  $('res').onchange=()=>change(()=>p.res=+$('res').value)
  $('edots').onchange=()=>change(()=>p.dots=$('edots').checked)
  on('project',saveProject)
  for(const k of ['png','depthPng','share'])on(k,async()=>{
    const msg=$('exportMsg'),w=p.res,h=w*9/16,isMap=k==='depthPng'
    msg.textContent='Подготовка файла…'
    try{
      await new Promise(ok=>setTimeout(ok,30))
      const c=isMap?grayscale(depthMap(layers,p,w,h),w,h):stereo(layers,p,w,true)
      const blob=await new Promise(ok=>c.toBlob(ok,'image/png'))
      if(!blob)throw Error('Не удалось создать PNG')
      const filename=name+(isMap?' — глубина':'')+'.png'
      if(k==='share'){
        const data={files:[new File([blob],filename,{type:'image/png'})]}
        if(navigator.canShare?.(data)){await navigator.share(data);msg.textContent='Готово';return}
        if(navigator.clipboard?.write&&window.ClipboardItem){
          try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);msg.textContent='Изображение скопировано. Вставьте его в сообщение.';return}catch{}
        }
        msg.textContent='Системная отправка недоступна. Скачанный PNG можно прикрепить к сообщению.'
      }else msg.textContent='Готово · '+w+' × '+h+' пкс'
      download(blob,filename)
    }catch(e){msg.textContent=e.name==='AbortError'?'Отправка отменена':'Не удалось завершить экспорт. Попробуйте меньшее разрешение.'}
  })
}
on('export',exportPanel);on('resolution',exportPanel)

function gallery(){
  show('Галерея','<div class="row"><p>15 сцен. Выберите любую, чтобы открыть её в редакторе.</p>'+btn('play','Gamepad2','Угадай фигуру','primary')+'</div><div class="grid">'+names.map((n,i)=>'<button id="demo'+i+'" class="card"><div style="aspect-ratio:16/9"></div><span>'+n+'</span></button>').join('')+'</div>','wide')
  on('play',()=>quiz())
  names.forEach((_,i)=>{
    const el=$('demo'+i)
    el.onclick=()=>loadScene(i)
    setTimeout(()=>{if(el.isConnected)el.firstChild.append(stereo(demo(i),preset(i),400))},i*12)
  })
}
function shuffled(values){
  const a=[...values]
  for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a
}
function quiz(round=0,score=0,order=shuffled(names.keys())){
  if(round===5){
    show('Результат игры','<h2>'+score+' из 5</h2><p>В каждой новой игре случайно выбираются пять сцен.</p><div class="bottom">'+btn('againQ','RefreshCw','Сыграть ещё','primary')+'</div>')
    on('againQ',()=>quiz());return
  }
  const id=order[round],ls=demo(id),q=shuffled([id,...shuffled([...names.keys()].filter(x=>x!==id)).slice(0,3)])
  show('Угадай фигуру · '+(round+1)+' / 5','<div id="challenge"></div><div class="actions">'+q.map(i=>btn('ans'+i,'',names[i],'soft')).join('')+'</div><div class="row"><p id="answer">Счёт — '+score+'</p>'+btn('next','ArrowRight','Дальше','primary')+'</div>','wide')
  const c=stereo(ls,{...defaults,seed:Math.floor(Math.random()*99999)},1280,true);c.className='preview';$('challenge').append(c)
  $('next').disabled=true
  for(const i of q)on('ans'+i,()=>{
    q.forEach(j=>$('ans'+j).disabled=true);$('next').disabled=false
    $('answer').textContent=i===id?'Верно!':'Ответ — '+names[id]
    if(i===id)score++
    const z=grayscale(depthMap(ls,defaults,960,540),960,540);z.className='preview';c.replaceWith(z)
  })
  on('next',()=>quiz(round+1,score,order))
}
function learn(level=0){
  const i=[0,1,13][level],ls=demo(i),settings={...defaults,period:[8,9,10][level],depth:[60,72,80][level],cross:p.cross}
  show('Как увидеть объём','<p>Глаза совмещают соседние повторы узора. Там, где расстояние между ними меняется, появляется ощущение глубины.</p><div class="segment small">'+['1 · Силуэт','2 · Объём','3 · Сцена'].map((t,i)=>btn('step'+i,'',t,i===level?'active':'')).join('')+'</div>'+
    '<ol><li>Держите экран прямо. Пара точек сверху должна быть хорошо видна.</li><li>'+(p.cross?'Смотрите на кончик пальца между экраном и глазами. Медленно уберите палец, сохраняя направление взгляда.':'Расслабьте взгляд и смотрите сквозь экран, словно на далёкий предмет за ним.')+'</li><li>Когда вместо двух точек увидите три, удерживайте среднюю. Медленно переведите внимание на узор.</li></ol><div id="training"></div><div class="row">'+btn('answerT','Eye','Показать фигуру','soft')+btn('nextT','ArrowRight',level===2?'К игре':'Дальше','primary')+'</div><p>Если точки не сливаются, попробуйте уменьшить картинку. При дискомфорте остановитесь и сделайте перерыв.</p>','wide')
  const c=stereo(ls,settings,1280,true),z=grayscale(depthMap(ls,settings,1280,720),1280,720)
  c.className=z.className='preview';$('training').append(c)
  for(let j=0;j<3;j++)on('step'+j,()=>learn(j))
  on('answerT',()=>{const reveal=c.isConnected;$('training').replaceChildren(reveal?z:c);$('answerT').innerHTML=icon('Eye')+(reveal?names[i]+' · Назад':'Показать фигуру')})
  on('nextT',()=>level===2?quiz():learn(level+1))
}
function about(){
  show('StereoLab','<p>Идея от 14 апреля 2024 года. Редактор автостереограмм работает локально. Последний проект автоматически сохраняется в этом браузере, если доступно локальное хранилище.</p><p>Нажмите «Файл → Новый проект» и рисуйте чёрным. Выберите «Стереограмма», чтобы увидеть результат. Для перемещения объекта используйте стрелку на панели инструментов.</p><p>Удерживайте пробел, чтобы двигать холст. Shift при рисовании задаёт равные стороны. F открывает полный экран. Ctrl+S сохраняет проект.</p><p id="offline"></p>'+btn('verify','ScanEye','Проверить 15 стереограмм','soft'))
  on('verify',verifyGallery)
  $('offline').textContent=location.protocol==='file:'?'Автономный файл. Интернет не требуется.':navigator.serviceWorker?.controller?'Офлайн-режим подключён.':'Для офлайн-работы откройте приложение через HTTPS или Start.bat и перезагрузите страницу.'
}
on('gallery',gallery);on('learn',()=>learn());on('how',()=>learn())
document.onkeydown=e=>{
  if(modal.open||e.target.matches('input,select,textarea')||drag)return
  const k=e.code
  if(e.ctrlKey||e.metaKey){
    if(['KeyY','KeyZ','KeyS'].includes(k)){e.preventDefault();if(k==='KeyS')saveProject();else $(k==='KeyY'||e.shiftKey?'redo':'undo').click()}
    return
  }
  if(k==='Space'){space=true;e.preventDefault()}
  if(k==='Escape'){$('popup').hidden=true;side.classList.remove('open');if(document.body.classList.contains('full'))full()}
  if(k==='KeyF')full()
  if(k==='Delete'&&mode==='draw'&&tool==='select'&&obj())$('del')?.click()
  for(const t of tools.filter(Boolean))if(k==='Key'+t[3])choose(t[0])
}
document.onkeyup=e=>{if(e.code==='Space')space=false};window.onblur=()=>space=false
refresh();startup()
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Офлайн-режим недоступен'))

// Compare against the original only after blind pixel matching has finished.
async function verifyGallery(){
  show('Проверка стереограмм','<p>На каждой сцене измеряем корреляцию рельефа с картой, восстановленной из пар пикселей. Ближе к 1 означает лучшее совпадение.</p><div id="metrics"></div><p id="progress"></p>','medium')
  const root=$('metrics'),status=$('progress')
  const w=960,h=540
  for(let i=0;i<names.length;i++){
    status.textContent='Проверяем сцену '+(i+1)+' из 15…'
    await new Promise(r=>setTimeout(r,20))
    if(!modal.open||!root.isConnected)return
    const settings=preset(i),m=depthMap(demo(i),settings,w,h)
    const stereoPixels=encode(m,w,h,settings,pattern(settings,w,h))
    const z=recover(stereoPixels,w,h,settings)
    let xx=0,yy=0,xy=0,sx=0,sy=0,n=0
    for(let j=0;j<m.length;j++){
      if(j%w<=55||j%w>=w-55)continue
      const x=m[j],y=z[j]
      xx+=x*x;yy+=y*y;xy+=x*y;sx+=x;sy+=y;n++
    }
    const score=(n*xy-sx*sy)/Math.sqrt((n*xx-sx*sx)*(n*yy-sy*sy))
    const row=document.createElement('div')
    row.className='row';row.innerHTML='<span>'+names[i]+'</span><output>'+score.toFixed(4).replace('.',',')+'</output>'
    root.append(row)
  }
  status.textContent='Готово. Размер 960 × 540. Боковые поля без полных пар исключены. Этот тест не оценивает зрительное восприятие.'
}