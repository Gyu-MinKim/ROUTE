'use strict';
const express=require('express');
const {identify,cookieName,originFor,sameSite}=require('../db/guest');
const {koreaDay,challengeStatus,leaderboard}=require('../db/challenges');
const {open}=require('./store');
const {version,modes}=require('./catalog');
const {view,reject}=require('./run');
const uuid=x=>typeof x==='string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(x);
function runView(run) {
  const outcome=challengeStatus(run);
  if (!outcome.expired) return {...view(run),expired:false};
  const ended={...run,...outcome,pendingReward:null,next:null,risk:null,alternatives:null,lastRescue:null};
  return {...view(ended),expired:true};
}
function validate(type,b) {
  if (!b || typeof b!=='object' || Array.isArray(b)) reject('INVALID_INPUT');
  let fields=['actionId','expectedVersion'];
  if (type==='start') {
    fields=['startRequestId'];
    if (!uuid(b.startRequestId)) reject('INVALID_INPUT');
  } else if (!uuid(b.actionId) || !Number.isSafeInteger(b.expectedVersion) || b.expectedVersion<0) reject('INVALID_INPUT');
  if (type==='move') {
    fields.push('edgeId','to','mode');
    if (!Number.isInteger(b.edgeId)||!Number.isInteger(b.to)||!modes.includes(b.mode)) reject('INVALID_INPUT');
  }
  if (type==='service') {
    fields.push('offerId');
    if (typeof b.offerId!=='string' || !b.offerId || b.offerId.length>128) reject('INVALID_INPUT');
  }
  if (type==='reward') {
    fields.push('rewardId','missionOfferId','districtId');
    if ('districtId' in b && typeof b.districtId!=='string') reject('INVALID_INPUT');
    if ('missionOfferId' in b && typeof b.missionOfferId!=='string') reject('INVALID_INPUT');
    if (typeof b.rewardId!=='string') reject('INVALID_INPUT');
  }
  if (Object.keys(b).some(k=>!fields.includes(k))) reject('INVALID_INPUT');
}
function router(store=open(process.env.ROUTE_INFINITY_DB || require('node:path').resolve(__dirname,'../../data/infinity.sqlite')),name=cookieName) {
  const api=express.Router();
  const samplesEnabled=store.memoryOnly===true || process.env.ROUTE_INFINITY_SAMPLES==='1';
  const design=samplesEnabled?require('./design').designStore():null;
  const owner=(g,id)=>design?.owns(g,id)?design.store:store;
  function response(source,run) {
    const result=runView(run);
    if(source===design?.store) delete result.seed;
    return result;
  }
  const limits=new Map();
  let until=0;
  function count(key,max) {
    if (Date.now()>=until) {limits.clear();until=Date.now()+60000;}
    const n=(limits.get(key)||0)+1;
    if (n>max) reject('RATE_LIMITED',429);
    limits.set(key,n);
  }
  api.use((req,res,next)=>{
    res.set('Cache-Control','no-store');
    count('all',2400);
    const post=req.method==='POST';
    if (!sameSite(req) || (post && (req.get('origin')!==originFor(req) || !req.is('application/json'))))
      reject('INVALID_INPUT');
    const bootstrap = req.method==='GET' && req.path==='/bootstrap';
    const g=identify(store,req,res,{name,create:bootstrap,migrate:bootstrap});
    if (!g) reject('RUN_NOT_FOUND',404);
    count(g,300);
    req.guest=g;
    next();
  });
  api.use(express.json({limit:'2kb',inflate:false}));
  api.get('/bootstrap',({guest:g},res)=>res.json({enabled:true,rulesetVersion:version,journalEnabled:true,samplesEnabled,
    currentRunId:store.current(g)||null,best:store.best(g)}));
  api.get('/journal',({guest:g},res)=>res.json(store.journal(g)));
  api.get('/history',({guest:g,query},res)=>{
    const n=Number(query.limit??10);
    if (!Number.isSafeInteger(n) || n<1) reject('INVALID_INPUT');
    res.json({best:store.best(g),history:store.history(g,Math.min(n,20))});
  });
  if(design) api.post('/design',(req,res)=>{
    const run=design.start(req.guest,req.body);
    res.json({...response(design.store,run),duplicate:false});
  });
  api.get('/runs/:id',(req,res)=>{
    const source=owner(req.guest,req.params.id);
    res.json(response(source,source.get(req.guest,req.params.id)));
  });
  api.get('/daily',({guest:g},res)=>{
    const day=koreaDay();
    res.json({day,currentRunId:store.current(g,day)||null,best:store.best(g,day)});
  });
  api.get('/leaderboard',({guest:g,query},res)=>{
    const day=query.day==='today'?koreaDay():query.day??'';
    if (typeof day!=='string' || (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day || day>koreaDay())))
      reject('INVALID_INPUT');
    res.json(leaderboard(store.db,g,day));
  });
  api.post(['/runs','/daily/runs'],(req,res)=>{
    validate('start',req.body);
    count(req.guest+'/start',20);
    const {run,duplicate}=store.create(req.guest,req.body.startRequestId,req.path.startsWith('/daily/'));
    res.json({...runView(run),duplicate});
  });
  for (const type of ['move','service','reward','retire','abandon']) api.post('/runs/:id/'+type,(req,res)=>{
    validate(type,req.body);
    const source=owner(req.guest,req.params.id);
    const {run,duplicate}=source.act(req.guest,req.params.id,type,req.body);
    res.json({...response(source,run),duplicate});
  });
  api.use((err,req,res,next)=>{
    if (err.type || err instanceof URIError) return res.status(400).json({error:'INVALID_INPUT'});
    if (err.status) return res.status(err.status).json({error:err.message});
    res.status(503).json({error:'STORAGE_UNAVAILABLE'});
  });
  api.closeDesign=()=>design?.store.db.close();
  return api;
}
module.exports={router};
