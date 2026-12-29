// Indexed static triangle meshes, orthographic height capture and a CPU z-buffer.
import {pixels} from './art.mjs'
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
function transform(n){
  if(n.matrix)return n.matrix
  const [x,y,z,w]=n.rotation||[0,0,0,1],[a,b,c]=n.scale||[1,1,1]
  return [(1-2*y*y-2*z*z)*a,(2*x*y+2*w*z)*a,(2*x*z-2*w*y)*a,0,
    (2*x*y-2*w*z)*b,(1-2*x*x-2*z*z)*b,(2*z*y+2*w*x)*b,0,
    (2*x*z+2*w*y)*c,(2*z*y-2*w*x)*c,(1-2*x*x-2*y*y)*c,0,...(n.translation||[0,0,0]),1]
}
function mul(a,b){
  return identity.map((_,i)=>{let s=0;for(let k=0;k<4;k++)s+=a[i%4+4*k]*b[(i&12)+k];return s})
}
export async function readMesh(file){
  const v=[],f=[]
  if(file.size>64000000)throw Error('Выберите модель до 64 МБ')
  if(/\.obj$/i.test(file.name)){
    for(const line of (await file.text()).split(/\r?\n/)){
      const [op,...args]=line.split('#')[0].trim().split(/\s+/)
      if(op==='v')v.push(+args[0],+args[1],+args[2])
      if(op==='f'){
        const ids=args.map(a=>{let i=+a.split('/')[0];return i<0?v.length/3+i:i-1})
        for(let i=2;i<ids.length;i++)f.push(ids[0],ids[i-1],ids[i])
      }
    }
  }else{
    const buf=await file.arrayBuffer(),view=new DataView(buf)
    const u=i=>view.getUint32(i,true)
    if(u(0)!==0x46546c67||u(4)!==2||u(16)!==0x4e4f534a)throw Error('Нужен GLB 2.0')
    const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,u(12))))
    const base=28+u(12)
    function accessor(id,n){
      const a=json.accessors[id],b=json.bufferViews[a.bufferView]
      const [method,size]=({5121:['getUint8',1],5123:['getUint16',2],5125:['getUint32',4],5126:['getFloat32',4]})[a.componentType]||[]
      if(!size||!b||b.buffer||a.sparse||b.extensions?.EXT_meshopt_compression||a.count>3000000)throw Error('Нужен GLB без сжатия, со встроенной геометрией')
      const start=base+(a.byteOffset||0)+(b.byteOffset||0)
      return {count:a.count,at:(i,j=0)=>view[method](start+i*(b.byteStride||n*size)+j*size,true)}
    }
    function visit(id,parent,level){
      if(level>100)throw Error('Слишком много вложенных узлов')
      const node=json.nodes[id],m=mul(parent,transform(node))
      if(node.mesh!=null)for(const p of json.meshes[node.mesh].primitives){
        if(p.mode!=null&&p.mode!==4)continue
        if(p.extensions?.KHR_draco_mesh_compression)throw Error('Экспортируйте GLB без Draco')
        const points=accessor(p.attributes.POSITION,3),off=v.length/3
        if(off+points.count>1500000)throw Error('Слишком много вершин')
        for(let i=0;i<points.count;i++){
          const x=points.at(i),y=points.at(i,1),z=points.at(i,2)
          for(let j=0;j<3;j++)v.push(m[j]*x+m[j+4]*y+m[j+8]*z+m[j+12])
        }
        const idx=p.indices!=null?accessor(p.indices,1):null
        for(let j=0;j<(idx?.count??points.count);j++)f.push(off+(idx?idx.at(j):j))
      }
      for(const child of node.children||[])visit(child,m,level+1)
    }
    for(const n of json.scenes[json.scene||0].nodes)visit(n,identity,0)
  }
  if(!f.length||f.length%3||f.some(i=>!Number.isInteger(i)||i<0||i>=v.length/3)||!v.every(Number.isFinite))throw Error('Нет корректных треугольников')
  let lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
  v.forEach((z,i)=>{let k=i%3;lo[k]=Math.min(lo[k],z);hi[k]=Math.max(hi[k],z)})
  const d=Math.max(...hi.map((x,i)=>x-lo[i]))||1
  return {v:Float32Array.from(v,(x,i)=>(x-(lo[i%3]+hi[i%3])/2)/d),f:new Uint32Array(f)}
}
export function relief(map,w,h){
  const v=new Float32Array(w*h*3),f=new Uint32Array((w-1)*(h-1)*6)
  let n=0
  for(let i=0;i<map.length;i++){
    const x=i%w,y=Math.floor(i/w)
    v[3*i]=x/w-.5;v[3*i+1]=(.5*h-y)/w;v[3*i+2]=(map[i]/255-.5)*.155
    if(x<w-1&&y<h-1){f[n++]=i;f[n++]=i+1;f[n++]=i+w;f[n++]=i+w;f[n++]=i+1;f[n++]=i+w+1}
  }
  return {v,f}
}
export function renderMesh({v,f},yaw,pitch,w,h,lit=false){
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const a=new Float32Array(v.length),zbuf=new Float32Array(w*h).fill(-Infinity),color=new Uint32Array(w*h)
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,near=-Infinity,far=Infinity
  for(let i=0;i<v.length;i+=3){
    const z=cy*v[i+2]-sy*v[i],x=a[i]=cy*v[i]+sy*v[i+2],y=a[i+1]=sp*z-cp*v[i+1],q=a[i+2]=sp*v[i+1]+cp*z
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);near=Math.max(q,near);far=Math.min(q,far)
  }
  const s=.94*Math.min(w/(r-l),h/(b-t))
  for(let i=0;i<a.length;i+=3){a[i]=w/2+s*(a[i]-(l+r)/2);a[i+1]=h/2+s*(a[i+1]-(t+b)/2)}
  for(let k=0;k<f.length;k+=3){
    const i=f[k]*3,j=f[k+1]*3,m=f[k+2]*3,x=a[i],y=a[i+1],z=a[i+2]
    const dx=a[j]-x,dy=a[j+1]-y,ex=a[m]-x,ey=a[m+1]-y,dz=a[j+2]-z,ez=a[m+2]-z
    const det=dx*ey-dy*ex
    if(Math.abs(det)<1e-7)continue
    const x0=Math.ceil(Math.min(x,a[j],a[m])),x1=Math.max(x,a[j],a[m]),y0=Math.ceil(Math.min(y,a[j+1],a[m+1])),y1=Math.max(y,a[j+1],a[m+1])
    const nx=s*(dy*ez-ey*dz)/det,ny=s*(ex*dz-dx*ez)/det
    const light=Math.min(1,.28+.72*Math.max(0,(.68-.46*nx-.57*ny)/Math.sqrt(1+nx*nx+ny*ny)))
    const rgb=0xff000000|((light*244)<<16)|((light*190)<<8)|Math.floor(light*175)
    for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++){
      const u=((xx-x)*ey-(yy-y)*ex)/det,vv=((yy-y)*dx-(xx-x)*dy)/det
      if(u<-.00001||vv<-.00001||u+vv>1.00001)continue
      const depth=z+dz*u+ez*vv,idx=yy*w+xx
      if(depth<=zbuf[idx])continue
      zbuf[idx]=depth
      color[idx]=lit?rgb:0xff000000+65793*Math.round(48+207*(depth-far)/(near-far||1))
    }
  }
  return pixels(color,w,h)
}