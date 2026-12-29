import {encode,recover} from './sirds.mjs'
let seed
onmessage=({data:{map,w,h,p,source,id,debug}})=>{
  if(source)seed=source
  const arr=encode(map,w,h,p,seed)
  const result=debug?recover(arr,w,h,p):arr
  postMessage({id,result},[result.buffer])
}