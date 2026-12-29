export const W=960,H=540
export function canvas(w=W,h=H){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
export function rng(s){
  return ()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}
}
export const palettes=[
 ['Северное сияние','211756 3a30a6 6260f9 977aff dbb5ff 31cecc 92fae8 ff8299 ffe3bb'],
 ['Коралловый риф','241536 843979 c94771 f26c6d ff9666 f9d682 9de3ce d7eee0 e89ec8'],
 ['Лагуна','032439 02486e 006b92 1799b3 12bdaf 82e4c0 dcffe1 78c3ff fcd799'],
 ['Лаванда','19162a 34275e 553594 7853d3 9e7eff c5affc f1c8ed fbf4ff 86bbf1'],
 ['Тайга','0e2827 174a41 286f55 71996b a7cf80 c8e3b2 faf4b9 f3b679 bcd2c4'],
 ['Графит','12131c 22242b 373841 515362 777a89 9999a6 bdc1ca dedfea f5f7fa']
]
export const textures=['Конфетти','Монохром','Цветные точки','Пиксели','Геометрия','Цветы','Космос','Абстракция','Своя текстура']
export const defaults={depth:65,power:80,period:10,invert:false,cross:false,dots:true,size:100,blur:1,sharp:0,res:1920,style:0,palette:0,grain:3,density:86,seed:82735}
export const images=new Map()
export async function loadImage(url){
  if(images.has(url))return images.get(url)
  if(!/^data:image\/(png|jpeg|webp);base64,/.test(url))throw Error('Неверный формат слоя')
  const im=new Image();im.src=url;await im.decode();images.set(url,im);return im
}
export function pattern(p,w,h){
  const c=canvas(w,h),g=c.getContext('2d'),r=rng(p.seed),pal=palettes[p.palette][1].split(' ').map(x=>'#'+x)
  const pick=()=>pal[Math.floor(r()*9)],u=Math.max(.7,p.grain*w/W),d=p.density/100,t=p.style
  const circle=(x,y,s)=>{g.beginPath();g.arc(x,y,s,0,Math.PI*2);g.fill()}
  g.fillStyle=t===1?'black':pal[0];g.fillRect(0,0,w,h)
  if(t===8&&images.has(p.custom)){
    const im=images.get(p.custom),a=Math.round(w*p.period/100),b=Math.max(1,Math.round(a*im.height/im.width*p.grain/3))
    for(let x=0;x<w;x+=a)for(let y=0;y<h;y+=b)g.drawImage(im,x,y,a,b)
  }else if(t===1||t===3){
    const a=Math.max(1,Math.round(t===1?u*.53:u*1.65))
    for(let y=0;y<h;y+=a)for(let x=0;x<w;x+=a){
      g.fillStyle=t===1?r()<d*.55?'white':'black':r()<d?pick():pal[0]
      g.fillRect(x,y,a,a)
    }
  }else{
    // Variable-size marks with a final fine grain to disambiguate adjacent matches.
    const n=Math.min(520000,w*h/u/u*d)
    const base=[.64,0,.92,0,.34,.16,.19,.43][t]||.55
    for(let i=0;i<n*base;i++){
      const x=r()*w,y=r()*h,s=(.26+r()**2*1.32)*u
      g.fillStyle=pick()
      if(t===2){circle(x,y,s);continue}
      g.save();g.translate(x,y);g.rotate(r()*6.28)
      if(t===4){
        if(r()>.5)g.fillRect(-s,-s,s*2,s*2)
        else{g.beginPath();g.moveTo(0,-2*s);g.lineTo(2*s,s);g.lineTo(-2*s,s);g.fill()}
        g.fillStyle=pick();g.fillRect(-s/2,-s/2,s,s)
      }else if(t===5){
        for(let k=0;k<6;k++){g.rotate(Math.PI/3);circle(1.6*s,0,.9*s)}
        g.fillStyle=pick();circle(0,0,.96*s)
      }else if(t===6){
        circle(0,0,s*.7)
        if(r()<.08){g.fillRect(-s*3,-.4*s,s*6,.8*s);g.fillRect(-.4*s,-s*3,.8*s,s*6)}
      }else if(t===7){
        g.strokeStyle=g.fillStyle;g.lineWidth=s;g.beginPath();g.arc(0,0,s*2,.4,4);g.stroke()
      }else{
        g.beginPath()
        for(let j=0;j<7;j++){const a=j*.898,b=(.6+r()*.86)*s;g.lineTo(Math.cos(a)*b,Math.sin(a)*b)}
        g.fill()
      }
      g.restore()
    }
    if(t===0||t===6){
      for(let i=0;i<n*1.6;i++){g.fillStyle=pick();circle(r()*w,r()*h,u*(.09+r()*.34))}
    }
  }
  const data=g.getImageData(0,0,w,h),buf=data.data
  if(t!==1){
    for(let i=0;i<buf.length;i+=4){
      const j=(r()-.5)*(t===8?8+p.density*.45:36)
      buf[i]+=j;buf[i+1]+=j;buf[i+2]+=j
    }
  }
  return new Uint32Array(buf.buffer)
}
export function pixels(a,w,h){
  const c=canvas(w,h)
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(a.buffer),w,h),0,0)
  return c
}
export function grayscale(m,w,h,neg=false){
  const a=new Uint32Array(w*h)
  for(let i=0;i<a.length;i++)a[i]=0xff000000+(neg?255-m[i]:m[i])*65793
  return pixels(a,w,h)
}
export const layer=(name,depth=100,items=[])=>({name,depth,items,show:true})
export const item=(type,x,y,w,h,props={})=>({type,x,y,w,h,angle:0,scale:1,tone:255,...props})
export const names=['Сердце','Сфера','Звезда','Куб','Планета с кольцами','Бабочка','Акула','Динозавр','Спираль','Пирамида','Дерево','Надпись','Волна','Горный пейзаж','Лабиринт']
const paths={
  heart:'M0 185 C-41 139 -226 38 -211 -87 C-200 -192 -63 -218 0 -115 C63 -218 200 -192 211 -87 C226 38 41 139 0 185Z',
  shark:'M-300 0 Q-216 -73 -103 -68 L-47 -155 Q-14 -139 -5 -69 Q89 -64 192 -19 L295 -120 L264 -8 L310 74 L195 21 Q90 62 -16 66 L50 146 Q-22 136 -115 73 L-198 60 L-249 29 L-151 27 L-246 13 Z M-191 -31 a12 12 0 1 0 24 0 a12 12 0 1 0 -24 0',
  dino:'M-324 33 Q-215 60 -113 -21 Q-57 -65 31 -47 L78 -152 Q110 -201 209 -168 L244 -106 L135 -102 L216 -71 L134 -65 L113 -24 L184 -1 L183 36 L115 19 L93 77 L149 161 L95 161 L19 79 L-43 68 L-91 134 L-49 169 L-132 169 L-139 69 Q-232 95 -324 33Z M128 -141 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0',
  butterfly:'M-12 0 C-247 -308 -317 -88 -144 20 C-284 114 -100 248 -12 73 Q0 142 12 73 C100 248 284 114 144 20 C317 -88 247 -308 12 0 L12 -30 L64 -120 L44 -123 L0 -53 L-44 -123 L-64 -120 L-12 -30Z',
  tree:'M0 -186 L-110 -57 L-60 -57 L-146 44 L-84 44 L-177 143 L-29 143 L-29 198 L29 198 L29 143 L177 143 L84 44 L146 44 L60 -57 L110 -57 Z',
  mountain:'M-380 110 L-204 -97 L-145 -30 L-37 -182 L117 9 L189 -106 L378 110Z',
  wave:'M-346 15 Q-287 88 -163 -36 C-27 -180 99 -180 186 -37 C61 -103 53 60 163 55 Q257 68 346 -36 L346 63 Q278 156 99 136 Q8 123 -57 36 Q-203 180 -346 90Z'
}
export function demo(i){
  const one=(type,w,h,x=480,y=270,props={})=>item(type,x,y,w,h,props)
  const icon=(shape,w,h,x,y)=>one('path',w,h,x,y,{shape})
  const objects=[icon('heart',428,380),one('sphere',365,365),one('star',410,410),one('cube',376,410),null,icon('butterfly',490,365),icon('shark',622,310),icon('dino',660,378),one('spiral',435,435),one('pyramid',386,386),icon('tree',356,400),one('text',630,185,480,270,{text:'ОБЪЁМ',font:'Arial'}),icon('wave',700,308),null,one('maze',414,414)]
  if(i===4)return [
    layer('Звёзды',48,[[203,147,68],[717,110,47],[771,341,79],[263,411,48]].map(([x,y,s])=>one('spark',s,s,x,y))),
    layer('Планета',82,[one('planet',548,332,480,270,{angle:-18})]),
    layer('Спутник',100,[one('sphere',103,103,644,418)])]
  if(i===13)return [layer('Горы',35,[icon('mountain',760,300,480,313)]),layer('Дерево',68,[item('path',342,341,356,400,{shape:'tree',scale:.7})]),layer('Сфера',100,[one('sphere',155,155,660,142)])]
  return [layer(names[i],100,[objects[i]])]
}
function gray(v){return 'rgb('+v+','+v+','+v+')'}
function paint(g,o){
  const {x,y,w,h,type,tone:v}=o,a=w/2,b=h/2
  g.save();g.translate(x,y);g.rotate(o.angle*Math.PI/180);g.scale(o.scale,o.scale)
  g.fillStyle=g.strokeStyle=gray(v);g.lineCap=g.lineJoin='round'
  const poly=(points,value)=>{g.fillStyle=gray(value);g.beginPath();points.forEach(([x,y])=>g.lineTo(x,y));g.fill()}
  const ball=(radius,min)=>{
    const grad=g.createRadialGradient(0,0,0,0,0,radius)
    for(let i=0;i<=24;i++)grad.addColorStop(i/24,gray(Math.round(v*(min+(1-min)*Math.sqrt(1-(i/24)**2)))))
    g.fillStyle=grad;g.beginPath();g.arc(0,0,radius,0,7);g.fill()
  }
  switch(type){
    case 'path':g.fill(new Path2D(paths[o.shape]),'evenodd');break
    case 'sphere':ball(a,.2);break
    case 'planet':
      g.strokeStyle=gray(v*.55);g.lineWidth=32;g.beginPath();g.ellipse(0,0,256,69,0,Math.PI,2*Math.PI);g.stroke()
      ball(157,.38);g.strokeStyle=gray(v);g.beginPath();g.ellipse(0,0,256,69,0,0,Math.PI);g.stroke();break
    case 'star':case 'spark':{
      const n=type==='star'?5:4
      poly(Array.from({length:n*2},(_,i)=>{const r=i%2?a*.42:a;return [Math.sin(i*Math.PI/n)*r,-Math.cos(i*Math.PI/n)*r]}),v);break}
    case 'cube':
      poly([[0,-b],[a,-94],[0,14],[-a,-94]],v)
      poly([[-a,-95],[0,13],[0,b],[-a,96]],v*.7);poly([[a,-95],[-1,13],[-1,b],[a,96]],v*.45);break
    case 'pyramid':{
      const grad=g.createRadialGradient(0,0,0,0,0,a*1.4);grad.addColorStop(0,gray(v));grad.addColorStop(1,gray(v*.22));g.fillStyle=grad
      for(let i=4;i>=0;i--){const k=i/4;g.fillStyle=gray(v*(1-.14*i));g.fillRect(-a*k,-a*k,w*k,w*k)}break}
    case 'spiral':case 'maze':
      g.lineWidth=type==='maze'?23:32;g.beginPath()
      if(type==='maze'){
        for(let j=0;j<4;j++){g.rotate(Math.PI/2);g.moveTo(-196,-140);g.lineTo(-196,196);g.lineTo(94,196);g.moveTo(91,196);g.lineTo(91,89);g.lineTo(20,89);g.moveTo(-140,-80);g.lineTo(-140,140);g.lineTo(-43,140);g.lineTo(-43,26)}
      }else for(let t=0;t<17;t+=.04)g.lineTo(t*11.8*Math.cos(t),t*11.8*Math.sin(t))
      g.stroke();break
    case 'text':
      g.textBaseline='middle';g.textAlign='center';g.font='900 '+h+'px '+o.font;g.fillText(o.text,0,0,w);break
    case 'image':if(images.has(o.src))g.drawImage(images.get(o.src),-a,-b,w,h);break
    case 'ellipse':g.beginPath();g.ellipse(0,0,a,b,0,0,7);g.fill();break
    case 'erase':case 'brush':case 'line':
      if(type==='erase')g.globalCompositeOperation='destination-out'
      g.lineWidth=o.pen;g.beginPath();o.points.forEach(([px,py])=>g.lineTo(px,py));g.stroke();break
    case 'gradient':{
      const grad=g.createLinearGradient(...o.ends)
      grad.addColorStop(0,gray(v));grad.addColorStop(1,gray(0))
      g.fillStyle=grad;g.fillRect(-a,-b,w,h);break}
    default:g.fillRect(-a,-b,w,h)
  }
  g.restore()
}
export function drawLayer(l,w,h){
  const c=canvas(w,h),g=c.getContext('2d')
  g.scale(w/W,h/H)
  for(const o of l.items)paint(g,o)
  return c
}
// Approximate distance to the transparent boundary (two chamfer passes).
// Convert the inward distance to a circular profile without changing the silhouette.
function bevelLayer(ctx,w,h,radius){
  const image=ctx.getImageData(0,0,w,h),rgba=image.data
  const dist=new Float32Array(w*h)
  for(let k=0;k<dist.length;k++){
    if(rgba[k*4+3]<64)continue
    const x=k%w
    dist[k]=(k<w||x===0||x===w-1||k>=dist.length-w)?1:
      Math.min(radius,dist[k-1]+1,dist[k-w]+1,dist[k-w-1]+1.414,dist[k-w+1]+1.414)
  }
  for(let k=dist.length-1;k>=0;k--){
    const x=k%w
    if(k<dist.length-w&&x&&x<w-1)
      dist[k]=Math.min(dist[k],dist[k+1]+1,dist[k+w]+1,dist[k+w-1]+1.414,dist[k+w+1]+1.414)
    const t=1-Math.min(1,dist[k]/radius)
    const shade=Math.round(rgba[4*k]*Math.sqrt(1-t*t))
    rgba[4*k]=rgba[4*k+1]=rgba[4*k+2]=shade
  }
  ctx.putImageData(image,0,0)
}
export function depthMap(layers,p,w,h,raw=false){
  const c=canvas(w,h),g=c.getContext('2d',{willReadFrequently:true})
  g.fillStyle='black';g.fillRect(0,0,w,h)
  const f=raw?1:p.size/100
  g.translate(w*(1-f)/2,h*(1-f)/2);g.scale(f,f)
  for(const l of layers)if(l.show){
    const image=drawLayer(l,w,h),ctx=image.getContext('2d')
    if(!raw&&l.bevel>0)bevelLayer(ctx,w,h,Math.max(1,l.bevel*w/W))
    if(!raw&&l.depth!==100){ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(0,0,0,'+(1-l.depth/100)+')';ctx.fillRect(0,0,W,H)}
    g.drawImage(image,0,0)
    image.width=1
  }
  const data=g.getImageData(0,0,w,h).data,m=new Uint8Array(w*h)
  c.width=1
  for(let i=0;i<m.length;i++)m[i]=data[i*4]
  if(!raw){
    if(p.blur>0)soften(m,w,h,Math.max(1,Math.round(p.blur*w/W)))
    if(p.sharp>0){
      const sm=m.slice();soften(sm,w,h,Math.max(2,Math.round(w/270)))
      for(let i=0;i<m.length;i++)m[i]=Math.max(0,Math.min(255,m[i]+(m[i]-sm[i])*p.sharp/25))
    }
    if(p.invert)for(let i=0;i<m.length;i++)m[i]=255-m[i]
  }
  return m
}
function soften(m,w,h,r){
  const tmp=new Uint8Array(m.length)
  function pass(src,dst,lines,len,stride,step){
    for(let j=0;j<lines;j++){
      const k=j*step;let s=0
      for(let i=-r;i<len;i++){
        s+=src[k+Math.min(len-1,i+r)*stride]
        if(i>=0){
          if(!i)s+=src[k]*r
          dst[k+i*stride]=Math.round(s/(r*2+1))
          s-=src[k+Math.max(0,i-r)*stride]
        }
      }
    }
  }
  pass(m,tmp,h,w,1,w);pass(tmp,m,w,h,w,1)
}
export function preset(i){
  return {...defaults,palette:[1,2,3,4,0,1,2,4,3,1,4,0,2,3,0][i],style:[2,0,3,4,0,5,0,3,2,0,0,1,7,0,2][i],seed:defaults.seed+i*917,grain:i===11?2:3}
}