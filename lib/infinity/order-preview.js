'use strict';
const {advance}=require('./run');
const {generate}=require('./generator');

const experiment='trial-order-light';
const eligible=r=>r.profile==='trial-1' && r.rulesetVersion===3 && !r.challengeDay;
const optional=c=>c?.length && c.stage>1 && c.missionTemplateId==='ORDER' && c.optionalVia!=null;

// Only store.create may opt in. The private snapshot pins the decision across
// restarts; the profile, public run schema and opening mission stay unchanged.
function pinPreview(r,flag) {
  if(flag!==experiment || !eligible(r) || r.version!==0 || r.context.stage!==1) return r;
  return {...r,orderPreview:experiment};
}

function advancePreview(old,type,input,build=generate) {
  if(old.orderPreview!==experiment || !eligible(old) || type!=='move')
    return advance(old,type,input,build);

  // Adjust a fresh copy before checkOffers solves the *actual* next mission.
  // The risk contract has a separate context and keeps its original deadline.
  const extended=new Set();
  function previewBuild(...args) {
    const item=build(...args), c=item.context;
    if(!optional(c) || c.limit>=65) return item;
    extended.add(c.district.id);
    return {...item,context:{...c,limit:c.limit+1}};
  }
  function describe(ctx) {
    if(!optional(ctx)) return ctx;
    const time=extended.has(ctx.district.id)?' · 제한 시간 1분 연장':'';
    const text=ctx.difficulty.text+time+' · 선택 의뢰 완료 시 체력 +1 추가';
    return {...ctx,difficulty:{...ctx.difficulty,text}};
  }
  // The extra point belongs to settlement only. Applying it before settlement
  // preserves the cap and ensures every reward uses the same resource balance.
  const c=old.context;
  const bonus=optional(c) && old.state.optionalVisited && input.to===c.dest;
  const source=bonus?{...old,context:{...c,recovery:c.recovery+1}}:old;
  const r=advance(source,type,input,previewBuild);
  if(bonus) r.context=c;
  if(r.status==='REWARD') {
    r.next=describe(r.next);
    if(r.alternatives) r.alternatives=r.alternatives.map(describe);
  }
  return r;
}
module.exports={experiment,pinPreview,advancePreview};
