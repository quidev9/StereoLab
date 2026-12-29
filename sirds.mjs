// Screen coordinates in pixels. z=1 is near. One disparity table per render.
export function geometry(width,p){
  const period=Math.max(8,Math.round(width*p.period/100))
  const mu=.46*p.depth/100, dir=p.cross?1:-1
  const table=Uint16Array.from({length:256},(_,i)=>{
    const z=mu*i/255
    const shift=period*p.power/100*z/(2-z)
    return period+dir*Math.round(Math.max(i/255,shift))
  })
  return {table,period,focus:table[p.invert?255:0]}
}
// A valid pair has both projections visible. A nearer sample to the left
// can cover the left-eye ray (right projection for crossed fusion), and
// analogously to the right. Prefix/suffix envelopes make the test linear.
export function encode(map,w,h,p,seed){
  const {table}=geometry(w,p), out=new Uint32Array(w*h)
  const left=new Int32Array(w),right=new Int32Array(w),prev=new Int32Array(w)
  const visible=new Uint8Array(w),next=new Int32Array(w)
  for(let y=0;y<h;y++){
    const row=y*w
    let edge=-Infinity
    for(let x=0;x<w;x++){
      const d=table[map[row+x]], l=x-((d+(y&1))>>1), r=l+d
      left[x]=l; right[x]=r
      const t=p.cross?r:l
      visible[x]=+(t>edge)
      edge=Math.max(edge,t)
    }
    edge=Infinity;prev.fill(-1);next.fill(-1)
    for(let x=w-1;x>=0;x--){
      const l=left[x],r=right[x],t=p.cross?l:r
      if(visible[x] && t<edge && l>=0 && r<w){prev[r]=l;next[l]=r}
      edge=Math.min(edge,t)
    }
    // Choose the member closest to the middle of each chain as its seed.
    // A tie always goes to the left pixel. This limits accumulated distortion.
    const mid=w>>1
    for(let i=mid-1;i>=0;i--){
      const j=next[i]
      out[row+i]=(j<0||i+j>=w-1)?seed[row+i]:j>=mid?seed[row+j]:out[row+j]
    }
    for(let i=mid;i<w;i++){
      const j=prev[i]
      out[row+i]=(j<0||i+j<w-1)?seed[row+i]:out[row+j]
    }
  }
  return out
}
// Decode without the depth map. Box-filter the exact correspondence
// votes over a narrow 2D window, then invert the quantized lookup table.
export function recover(pixels,w,h,p){
  const {table}=geometry(w,p),a=Math.min(table[0],table[255]),b=Math.max(table[0],table[255])
  const result=new Uint8Array(w*h),scores=new Uint16Array(w*h)
  const tmp=new Uint16Array(w*h),sum=new Uint32Array(w+1)
  for(let d=a;d<=b;d++){
    let lo=table.indexOf(d),hi=table.lastIndexOf(d)
    if(lo<0)continue
    const level=d===table[0]?0:d===table[255]?255:Math.round((lo+hi)/2)
    for(let y=0;y<h;y++){
      const row=y*w,k=(d+(y&1))>>1
      for(let x=0;x<w;x++){
        const l=x-k
        sum[x+1]=sum[x]+(l>=0&&l+d<w&&pixels[row+l]===pixels[row+l+d]?1:0)
      }
      for(let x=0;x<w;x++)tmp[row+x]=sum[Math.min(w,x+5)]-sum[Math.max(0,x-4)]
    }
    for(let x=0;x<w;x++){
      let v=0
      for(let y=-2;y<h;y++){
        const i=y*w+x
        if(y+2<h)v+=tmp[i+2*w]
        if(y>=3)v-=tmp[i-3*w]
        if(y>=0 && v>scores[i]){scores[i]=v;result[i]=level}
      }
    }
  }
  return result
}