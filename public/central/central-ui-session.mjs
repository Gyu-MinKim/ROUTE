// The preview server owns the map, guest cookie, fares, time and result.
async function api(route,body) {
  let response;
  try {
    response=await fetch('/api/infinity/'+route,{
      cache:'no-store',
      signal:AbortSignal.timeout(12000),
      ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    });
  } catch {
    throw Error('연결 상태를 확인해 주세요.');
  }
  if(!response.ok) {
    if(response.status===404)throw Object.assign(Error('저장된 진행을 찾지 못했어요.'),{missing:true});
    if(response.status===409)throw Error('다른 화면에서 진행이 변경됐어요.');
    if(response.status===429)throw Error('잠시 후 다시 시도해 주세요.');
    throw Error('진행을 불러오지 못했어요.');
  }
  return response.json();
}
export async function openRun(restart=false) {
  await api('bootstrap');
  const id=location.hash.slice(1);
  if(!restart&&/^[a-f0-9-]{36}$/.test(id))return api('runs/'+id);
  const next=await api('design',{sample:'central-demo'});
  history.replaceState(null,'','#'+next.runId);
  return next;
}
export function move(run,{edgeId,to,mode}) {
  return api('runs/'+run.runId+'/move',{
    expectedVersion:run.version,actionId:crypto.randomUUID(),edgeId,to,mode
  });
}
