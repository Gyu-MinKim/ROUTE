export function instantiate(module){
  const {memory,input_ptr,generate,output_ptr}=new WebAssembly.Instance(module).exports
  return {
    get bytes(){return memory.buffer.byteLength},
    layout(words,metrics){
      if(!(words instanceof Int32Array)||words.length>5320)throw Error('INVALID_LENGTH')
      const start=metrics&&performance.now()
      new Int32Array(memory.buffer,input_ptr(),words.length).set(words)
      const t=metrics&&performance.now()
      const size=generate(words.length)
      if(!size)throw Error('INVALID_LAYOUT')
      const u=metrics&&performance.now()
      // generate can grow memory. Always reacquire the heap and slice before transfer.
      const result=new Int32Array(memory.buffer,output_ptr(),size).slice()
      if(metrics){
        metrics.coreMs=u-t
        metrics.copyMs=t-start+performance.now()-u
        metrics.memoryBytes=memory.buffer.byteLength
      }
      return result
    }
  }
}
