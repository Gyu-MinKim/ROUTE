import {initMessage,pack,seedFor,header} from './scene.mjs'
import {layout} from './layout.mjs'
import {instantiate} from './wasm.mjs'

let ready
async function init(msg){
  const expected=initMessage(msg.backend)
  if(Object.keys(expected).some(k=>JSON.stringify(msg[k])!==JSON.stringify(expected[k])))throw Error('VERSION')
  if(msg.backend==='js')return {layout}
  const url=new URL('./city-v3.wasm',import.meta.url)
  const module=await WebAssembly.compileStreaming(fetch(url))
  return instantiate(module)
}

async function receive(msg){
  let stage='init'
  try{
    if(msg?.type==='init'){
      ready=init(msg)
      await ready
      return
    }
    if(!ready)throw Error('NOT_INITIALIZED')
    const engine=await ready
    stage='input'
    const start=performance.now()
    const input=pack(msg)
    if(await seedFor(msg.input)!==msg.sceneSeed)throw Error('SEED')
    stage='generate'
    const t=performance.now()
    const metrics={prepareMs:t-start,copyMs:0}
    const output=engine.layout(input,metrics)
    const end=performance.now()
    metrics.coreMs??=end-t
    metrics.workerMs=end-start
    metrics.resultBytes=output.byteLength
    postMessage({...header(msg),buffer:output.buffer,metrics},[output.buffer])
  }catch(e){
    postMessage({type:'sceneError',requestId:msg?.requestId??null,stage,reason:stage==='init'&&e.message!=='VERSION'&&e.message!=='NOT_INITIALIZED'?'MODULE':e.message})
  }
}
let queue=Promise.resolve()
self.onmessage=({data})=>{queue=queue.then(()=>receive(data))}
