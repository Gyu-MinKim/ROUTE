// Display-only: an unpainted secret is a connection, not a surface road.
// Mark the ends distinctly rather than drawing a chord over scenery.
export function routeInk(edge,nodes) {
 if(edge.kind!=='secret') return edge.d;
 const a=nodes.find(n=>n.id===edge.a), b=nodes.find(n=>n.id===edge.b), r=8;
 if(!a||!b)return '';
 return [a,b].map(({x,y})=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`).join('');
}
export function routePose(edge,nodes,path,from,t,length=path.getTotalLength()) {
 if(edge.kind==='secret'){
  const id=t<.5?from:(from===edge.a?edge.b:edge.a),stop=nodes.find(n=>n.id===id);
  return {x:stop.x,y:stop.y,opacity:Math.abs(2*t-1)};
 }
 const p=path.getPointAtLength((from===edge.b?1-t:t)*length);
 return {x:p.x,y:p.y,opacity:1};
}
