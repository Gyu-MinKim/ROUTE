'use strict';
// D2/D4 local fixtures. Never imported by server.js. One condition per process.
const express=require('express');
const path=require('node:path');
const fs=require('node:fs');
const {start}=require('../lib/infinity/run');
const {generate}=require('../lib/infinity/generator');
const {solve}=require('../lib/infinity/solver');
const cases={
  control:['비교 기준',4200,100,[]],
  money:['자금 부족',0,100,[]],
  stamina:['체력 부족',4200,4,[]],
  build1:['조합 A',4200,100,['TRANSFER','EXPRESS','SWITCHBACK']],
  build2:['조합 B',4200,100,['SHORTCUT','SWITCHBACK','TRANSFER']]
};
function practice(name) {
  if (!Object.hasOwn(cases,name)) throw Error('Choose '+Object.keys(cases).join(' | '));
  const [label,money,stamina,traits]=cases[name];
  const newRun=()=>{
    const r=start('00000000000000000000000000000003',generate,'trial-1');
    Object.assign(r.state,{money,stamina});
    r.context={...r.context,traits};
    return r;
  };
  const {context,state}=newRun();
  if (!solve(context,state).state) throw Error('Invalid fixture');
  const store=require('../lib/infinity/store').open(':memory:',generate,'trial-1',newRun);
  const app=express();
  const dir=path.join(__dirname,'../public');
  const home=fs.readFileSync(path.join(dir,'infinity.html'),'utf8')
    .replace(' / INFINITY',' / 연습 · '+label)
    .replace('<main ', '<p>연습 전용 · 서버 종료 시 기록이 사라집니다.</p><main ');
  app.get(['/','/infinity.html'],(req,res)=>res.type('html').send(home));
  for (const file of ['infinity.js','infinity.css'])
    app.get('/'+file,(req,res)=>res.sendFile(path.join(dir,file)));
  app.use('/api/infinity',require('../lib/infinity/router').router(store,'ri_practice_'+name));
  return {app,store};
}
if (require.main===module) {
  const {app}=practice(process.argv[2]);
  const port=Number(process.env.PORT||3010);
  app.listen(port,'127.0.0.1',()=>console.log('연습 전용 http://127.0.0.1:'+port));
}
module.exports={practice};
