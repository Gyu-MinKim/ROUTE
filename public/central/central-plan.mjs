// One hand-composed district. The spine of every street is also an SVG edge.
// Bridge start/end points run from the north bank towards the south bank.
const names=['서문','시장','북광장','동문','시청','공원','강변','남문'];
const localStops=[
  [57,333,35,8],[122,205,4,27],[248,161,2,-28],[348,266,-25,24],
  [282,442,32,14],[126,456,-29,17],[71,542,-3,-25],[207,768,0,26]
];
export function centralLayout(width,height){
  if(!(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0))throw RangeError('viewport');
  const s=Math.min(width/390,height/844),w=width/s,h=height/s;
  const k=Math.min(1.275,1+(w-390)/1750);
  const ox=w*.5-195*k,oy=h*.5-422,X=x=>ox+x*k,Y=y=>oy+y,xy=(x,y)=>[X(x),Y(y)];
  const unit=Math.max(1,Math.min(1.84,.78/s));
  const nodes=localStops.map(([u,v,dx,dy],id)=>{
    if(id===6&&s<.64){dx=-35;dy=-6}
    if(s<.41&&id===0){dx=31;dy=13}
    if(s<.41&&id===6){dx=-29;dy=-2}
    if(id===2&&s<.64){dx=-6;dy=28}
    const [x,y]=xy(u,v);
    return {id,name:names[id],x,y,lx:x+dx*unit,ly:y+dy*unit};
  });
  const link=(a,b,body)=>({a,b,d:'M'+xy(...localStops[a])+' '+body+' L'+xy(...localStops[b])});
  const edges=[
    link(0,1,'L'+xy(72,277)+' Q'+xy(75,250)+' '+xy(94,230)),
    link(1,2,'L'+xy(195,187)+' Q'+xy(220,181)+' '+xy(228,174)),
    link(2,3,'L'+xy(287,171)+' Q'+xy(312,176)+' '+xy(319,198)+' L'+xy(328,240)),
    link(3,4,'L'+xy(322,303)+' Q'+xy(307,320)+' '+xy(314,346)+' L'+xy(324,390)+' Q'+xy(328,406)+' '+xy(311,419)),
    link(0,5,'L'+xy(48,383)+' Q'+xy(41,412)+' '+xy(65,426)),
    link(5,4,'L'+xy(154,449)+' Q'+xy(177,442)+' '+xy(205,443)),
    link(5,6,'L'+xy(97,474)+' Q'+xy(72,489)+' '+xy(72,514)),
    link(6,7,'L'+xy(155,730)+' Q'+xy(160,750)+' '+xy(180,758)),
    link(7,4,'L'+xy(250,747)+' Q'+xy(264,740)+' '+xy(268,695)+' L'+xy(286,467))
  ].map((e,id)=>({...e,id,cross:id>6,kind:'road'}));
  const bridges=[
    {a:6,b:7,start:xy(71,542),end:xy(155,730),width:24,roadWidth:18},
    {a:7,b:4,start:xy(286,467),end:xy(268,695),width:28,roadWidth:20}
  ];
  const north=[],south=[];
  const knots=[[0,562,101],[100,605,100],[232,579,102],[390,522,103]];
  for(let j=1;X(-j*118)>-220;j++)knots.unshift([-j*118,551-24*Math.sin(j*1.54),106+8*Math.cos(j*1.2)]);
  for(let j=1;X(390+j*118)<w+220;j++)knots.push([390+j*118,526+36*Math.sin(j*1.67),99+9*Math.cos(j)]);
  for(const [x,y,d] of knots){north.push(xy(x,y));south.push(xy(x,y+d))}
  return {w,h,s,k,ox,oy,xy,nodes,edges,bridges,river:{north,south},vignette:true,
    district:'central',variant:'plaza',seed:0x43495459,goal:4,here:0,features:[]};
}
