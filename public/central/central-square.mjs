// The old civic quarter. Values in the street plan use a 390 × 844 sheet.
// All architecture and shadow stamps are drawn in unscaled world coordinates.
import {materials} from './central-material.mjs';
import * as river from './central-quay.mjs';

function line(c,p,color,width){
  c.lineWidth=width;c.strokeStyle=color;c.stroke(typeof p==='string'?new Path2D(p):p);
}
function fill(c,p,color){c.fillStyle=color;c.fill(typeof p==='string'?new Path2D(p):p)}
function dots(seed){
  let z=seed>>>0;
  return ()=>{z^=z<<13;z^=z>>>17;z^=z<<5;return (z>>>0)/4294967296};
}
function mapSpace(c,g,paint){
  c.save();c.translate(g.ox,g.oy);c.scale(g.k,1);paint();c.restore();
}
function texture(c,r,base,stone=false){
  const tile=document.createElement('canvas');tile.width=524;tile.height=396;
  const brush=tile.getContext('2d'),pixels=brush.createImageData(524,396),d=pixels.data;
  const mesh=Array.from({length:16*16},()=>r()-.5);
  function rough(x,y,f){
    const u=16*x/524*f,v=16*y/396*f,ix=Math.floor(u),iy=Math.floor(v),a=u-ix,b=v-iy;
    const at=(i,j)=>mesh[(i&15)+(j&15)*16];
    return ((1-a)*at(ix,iy)+a*at(ix+1,iy))*(1-b)+((1-a)*at(ix,iy+1)+a*at(ix+1,iy+1))*b;
  }
  for(let y=0;y<396;y++)for(let x=0;x<524;x++){
    const t=4*(x+y*524),v=rough(x,y,1)*10+rough(x,y,3)*7+rough(x,y,8)*6+(r()-.5)*13;
    for(let a=0;a<3;a++)d[t+a]=base[a]+v;
    d[t+3]=255;
  }
  brush.putImageData(pixels,0,0);
  if(stone){
    for(let y=-4;y<396;){
      const h=10+r()*9;
      for(let x=-r()*60;x<526;){
        const w=21+r()*37;
        const p=new Path2D();p.moveTo(x+2,y);p.lineTo(x+w-1,y);p.lineTo(x+w-2,y+h-2);p.lineTo(x,y+h-1);p.closePath();
        fill(brush,p,r()>.52?'#fff2bd18':'#7056430b');line(brush,p,'#84674823',1.1);
        x+=w;
      }
      y+=h;
    }
  }
  const pattern=c.createPattern(tile,'repeat');pattern.setTransform(new DOMMatrix().scale(.54));return pattern;
}
// Vertical returns, a dark footing, and the broken edge of the coping.
function terrace(c,d,material,h=8){
  const p=new Path2D(d);
  c.save();c.translate(4,h+5);fill(c,p,'#3e332e40');c.translate(-4,-5);fill(c,p,'#765946');
  c.translate(0,-2);fill(c,p,'#a48762');c.translate(0,-h*.42);fill(c,p,'#896d54');c.restore();
  fill(c,p,material);line(c,p,'#eed3a7',1.9);
}
function stairs(c,x,y,width,depth,count=6,a=0){
  c.save();c.translate(x,y);c.rotate(a);
  const dy=depth/count;
  c.fillStyle='#80674e';c.fillRect(-width/2,0,width,depth+1);
  for(let i=0;i<count;i++){
    const w=width+i*.8;
    c.fillStyle=i%2?'#d3b994':'#e4cba6';c.fillRect(-w/2,i*dy,w,dy-.9);
    c.fillStyle='#f6dfb5';c.fillRect(-w/2,(i+1)*dy-2,w,1.15);
    c.fillStyle='#77604e';c.fillRect(-w/2,(i+1)*dy-.9,w,.9);
  }
  c.restore();
}
// Short lengths of limestone parapet, seen from the street.
function wall(c,d,h=9){
  c.save();
  c.translate(3,5);line(c,d,'#4137253c',h+3);
  c.translate(-3,-5);line(c,d,'#806446',h+2);
  c.translate(0,-1);line(c,d,'#b09272',h-1);
  c.translate(0,-h*.33);line(c,d,'#d1b48a',h*.45);
  c.translate(0,-2);line(c,d,'#ffe4b5',1.5);
  c.restore();
}
function lane(c,m,d,w=12){
  c.save();c.lineCap='butt';
  line(c,d,'#8e7357',w+2);line(c,d,'#ecd3ac',w+.9);line(c,d,m.lane,w-1.6);
  c.restore();
}
function curb(c,d){
  line(c,d,'#77644e',3.3);line(c,d,'#edd7b4',2.2);
}
function ground(c,g,m){
  c.fillStyle=m.earth;c.fillRect(0,0,g.w,g.h);
  mapSpace(c,g,()=>{
    const left=-g.ox/g.k-25,right=390-left;
    fill(c,'M'+left+' 194 L33 209 Q96 218 194 291 L184 460 Q212 506 346 445 L'+right+' 384 L'+right+' 707 L'+left+' 693Z',m.moss);
    fill(c,'M93 196L243 71L437 107L450 407L301 441L141 458L113 406L116 264Z',m.base);
    // Two adjoining flights describe the climb from the park to Market Street.
    terrace(c,'M-55 -24L242 -24L206 139L176 155L72 181L-58 204Z',m.courtyard,15);
    terrace(c,'M-60 170L42 155L81 152L189 135L208 91L215 141Q210 156 193 160L73 187L-58 216Z',m.courtyard,11);
    terrace(c,'M243 -58L451 -57L451 178L338 188L312 156L238 131L230 94Z',m.courtyard,8);
    wall(c,'M-57 214 L40 194 L75 187',7);
    wall(c,'M163 168L192 161Q214 156 215 137',6);
    lane(c,m,'M-58 121L42 111L134 93L217 64L240 -61',14);
    lane(c,m,'M224 31L191 146L97 166L-58 192',12);
    lane(c,m,'M247 160L278 128L366 102L452 99',14);
    lane(c,m,'M-54 253L72 216L122 205',13);
    stairs(c,110,169,38,24,7,-.225);
    // Paving around the north fountain.
    terrace(c,'M249 70L290 56L312 87L289 118L259 120L241 104Z',m.pale,4);
    wall(c,'M335 188L370 184',6);
    // A garden court behind the tower. The broad open square is in front.
    fill(c,'M90 233L206 196Q295 162 311 240L316 339L119 353L90 288Z',m.moss);
    lane(c,m,'M-54 333L57 333Q103 296 133 313L159 338L182 379',10);
    lane(c,m,'M146 198L160 240Q164 273 130 315',9);
    lane(c,m,'M318 194Q239 229 186 236L158 239',10);
    fill(c,'M43 386L76 377L121 385L130 402L78 398L45 397Z',m.lane);
    terrace(c,'M139 329Q147 315 163 313L269 302L293 322L309 379L290 406L162 412L135 387Z',m.civic,12);
    terrace(c,'M158 339L266 323L282 342L290 370L270 377L165 379Z',m.pale,9);
    wall(c,'M137 387L164 409L177 410',9);
    wall(c,'M276 405L290 404L306 383',9);
    stairs(c,227,378,60,15,5,-.02);
    stairs(c,226,407,90,22,6,-.038);
    // East-facing shopfronts share the same angled pavement and the same steps.
    terrace(c,'M346 297L441 255L462 399L353 423L341 382L333 321Z',m.courtyard,7);
    curb(c,'M334 308L344 377L356 418L445 396');
    lane(c,m,'M347 266L400 239L459 228',15);
    lane(c,m,'M320 364L383 356L440 335',11);
    lane(c,m,'M329 412L358 409L447 390',10);
    stairs(c,344,354,20,15,4,-.17);
    // Joint front garden. This path continues onto the landing cut in the quay.
    fill(c,'M101 466Q187 447 252 459L272 483L253 536L179 558L122 542Z',m.moss);
    terrace(c,'M153 489L200 458L253 458L263 529L236 542L184 551L157 532Z',m.courtyard,6);
    lane(c,m,'M97 474Q134 479 162 511L184 540L244 528L277 497',10);
    lane(c,m,'M184 575L184 536L212 499',13);
    stairs(c,185,541,24,15,4,-.13);
    wall(c,'M157 534L168 543',6);wall(c,'M209 543L249 535',6);
    lane(c,m,'M71 542Q33 527 -61 499',10);
    // Lower town. A single continuous wall stood here before the two bridges.
    terrace(c,'M-64 659L77 677L106 708L138 755L125 772L-58 810Z',m.courtyard,6);
    terrace(c,'M283 673L449 605L452 686L288 732L274 719Z',m.courtyard,6);
    fill(c,'M158 701L248 674L260 742L207 770L163 745Z',m.courtyard);
    lane(c,m,'M-56 803L133 775L209 769L297 735L455 683',15);
    lane(c,m,'M209 767L215 714',15);
    lane(c,m,'M207 768L204 789L222 891',13);
    wall(c,'M167 727L192 719',14);wall(c,'M234 709L252 703',14);
    wall(c,'M-53 789L38 776L70 770',6);wall(c,'M332 714L417 690',6);
    terrace(c,'M-69 826L138 789L191 846L176 941L-58 945Z',m.courtyard,6);
    terrace(c,'M239 798L390 749L446 829L441 949L262 937Z',m.courtyard,6);
    lane(c,m,'M-53 856Q124 862 212 832L440 792',12);
  });
}
// Continue the market street round the western orchard. The eastern side is a
// different neighbourhood, rising from a riverside path to a temple courtyard.
// These are distances from the two sides of the portrait composition, so the
// larger windows see further into the town without stretching buildings.
function outside(c,g,m){
  if(g.ox<1)return;
  const k=g.k;
  function edge(side,fn){
    c.save();c.translate(side>0?g.w-g.ox:g.ox,g.oy);c.scale(side,1);fn();c.restore();
  }
  edge(-1,()=>{
    const x=56*k;
    fill(c,'M'+(54*k)+' 217L175 167L307 112L448 173L608 240L804 141L1500 88L1500 581L'+(54*k)+' 582Z',m.moss);
    terrace(c,'M'+x+' -120L322 -120L308 74L233 169L113 212L'+x+' 212Z',m.courtyard,13);
    terrace(c,'M344 -100L684 -100L671 151L483 177L354 120L288 83Z',m.base,9);
    lane(c,m,'M'+(58*k)+' 121Q175 138 229 87L284 44L329 -120',14);
    lane(c,m,'M'+(58*k)+' 192L183 159Q217 143 229 87',12);
    lane(c,m,'M'+(49*k)+' 251.5L107 236L239 189Q287 168 313 128L374 31L445 -84',13);
    lane(c,m,'M288 160L395 196Q486 226 560 152L693 18L1012 -60',14);
    wall(c,'M'+(56*k)+' 214L147 201',8);wall(c,'M200 183L235 169L298 91',9);
    stairs(c,165,180,36,37,10,-.285);
    // Sloping walk into the lower picnic garden and around the old spring.
    fill(c,'M40 289Q80 245 149 248Q235 242 278 294Q302 340 260 397Q160 459 90 407Z',m.base);
    lane(c,m,'M'+(47*k)+' 333Q116 333 146 321Q196 301 177 211',10);
    lane(c,m,'M'+(48*k)+' 503L'+(61*k)+' 499Q172 470 153 415Q138 379 146 321',10);
    lane(c,m,'M149 412Q174 460 292 436Q422 411 368 323Q314 262 285 162',11);
    lane(c,m,'M146 321Q216 360 296 343Q369 339 408 368Q520 441 706 366L1340 293',10);
    terrace(c,'M56 290L127 275Q146 289 138 307L111 323L54 321Z',m.civic,5);
    terrace(c,'M168 261L224 245L281 285L286 331L203 335L162 317Z',m.courtyard,6);
    wall(c,'M204 332L249 330',6);
    fill(c,'M251 400L292 397L313 426L249 446L240 435Z',m.lane);
    fill(c,'M'+(52*k)+' 646L644 638L1300 702L1300 1030L'+(52*k)+' 1030Z',m.base);
    terrace(c,'M'+(63*k)+' 652Q173 614 295 677L448 726L432 757L265 743L'+(55*k)+' 783Z',m.courtyard,7);
    lane(c,m,'M'+(52*k)+' 802L252 761Q287 754 374 767Q465 776 562 745L760 719L1098 688',15);
    lane(c,m,'M'+(48*k)+' 856L219 825Q269 811 252 761L194 634',12);
    wall(c,'M'+(58*k)+' 781L140 766',7);
    stairs(c,144,761,31,22,6,-.12);
  });
  edge(1,()=>{
    const x=59*k;
    terrace(c,'M'+x+' -100L432 -100L467 88L244 144L'+x+' 174Z',m.courtyard,9);
    lane(c,m,'M'+(62*k)+' 99L185 94L232 74L278 -62',14);
    wall(c,'M'+x+' 172L141 162',7);
    terrace(c,'M203 106L354 75L437 101L473 160L445 193L274 214L226 194Z',m.civic,10);
    terrace(c,'M202 272L300 250L373 293L379 344L301 362L204 346Z',m.courtyard,11);
    lane(c,m,'M'+(69*k)+' 228L187 203Q212 197 224 216L237 231L391 216L596 165L890 172',15);
    lane(c,m,'M194 203L153 8L87 -64',10);
    stairs(c,283,203,56,24,6,-.11);
    stairs(c,169,146,36,20,5,-.16);
    lane(c,m,'M'+(50*k)+' 335L158 311L193 205',11);
    lane(c,m,'M'+(57*k)+' 390Q152 371 158 311',10);
    lane(c,m,'M153 350L245 370L385 361L462 316L563 300L970 368',13);
    stairs(c,248,343,31,20,6,.14);
    wall(c,'M269 352L301 360L358 347',7);
    fill(c,'M28 439Q89 368 154 371L221 415L364 397L699 326L1500 394L1500 576L24 567Z',m.moss);
    lane(c,m,'M140 355Q206 393 195 446Q189 488 280 495Q336 499 362 407L385 361',10);
    lane(c,m,'M195 446Q181 505 109 511L87 534',10);
    terrace(c,'M201 411L240 400L299 415L305 479L236 473L210 451Z',m.courtyard,6);
    fill(c,'M'+(49*k)+' 600L1200 595L1200 915L'+(49*k)+' 904Z',m.base);
    terrace(c,'M'+x+' 616L294 637L420 569L587 608L539 722L414 712L256 751L'+x+' 687Z',m.courtyard,8);
    lane(c,m,'M'+(48*k)+' 689L'+(65*k)+' 683Q147 677 192 726Q240 779 323 759L535 705L1131 669',15);
    lane(c,m,'M'+(41*k)+' 793.6L'+(50*k)+' 792L98 778Q165 769 192 726L270 633',12);
    lane(c,m,'M179 932Q155 821 98 778',13);
    wall(c,'M261 747L313 737L395 711',6);
    stairs(c,318,732,33,23,6,-.27);
  });
}
function outskirts(c,g,kit){
  if(g.ox<1)return;
  function group(side,items){
    for(const [id,x,y,w,f=0] of items){
      if(x>g.ox+w*.62)continue;
      const key=typeof id==='number'?'NATURE_'+('0'+id).slice(-2):id;
      kit.art(c,key,(side>0?g.w-g.ox:g.ox)+x*side,y+g.oy,w,{flip:!!f});
    }
  }
  group(-1,[
    [2,80,12,85],[2,143,37,75],[4,284,59,73],[1,304,56,46],
    ['HOUSE_06',105,101,60],['HOUSE_04',154,108,61],['HOUSE_08',213,82,66],
    [1,51,99,48],['SHOP_05',66,181,70],['SHOP_07',122,166,63],['PROP_03',92,194,8],
    ['SHOP_03',247,143,62],[8,232,154,43],['PROP_03',214,174,8],
    [2,317,154,81],[1,299,178,47],[7,300,179,43],[2,393,111,82],
    ['HOUSE_07',397,152,78],['HOUSE_03',457,171,76],[4,529,148,91],[2,528,129,78],
    [1,65,264,58],[2,128,269,69],[5,185,260,63],[2,255,273,82],
    ['SHOP_01',212,316,84],['SHOP_06',272,321,64],['PROP_03',174,319,8],
    ['PROP_13',105,311,44],[8,122,318,38],['PROP_01',62,309,28],
    [4,331,276,75],[1,375,288,62],[2,353,312,77],[7,377,323,55],[1,541,226,70],
    [2,53,395,84,1],[1,84,414,59],[6,125,443,50],[7,79,420,54],[2,191,390,88],
    [1,235,415,55],[4,211,439,62],[7,191,424,54],['PROP_01',276,414,32],
    [1,336,478,59],[2,372,461,89],[4,407,470,81],[7,369,478,48],
    [2,504,398,87],[2,544,412,86],[5,610,425,79],[3,482,476,25],
    ['HOUSE_07',82,746,68],['HOUSE_04',141,750,65],['PROP_03',95,769,8],[8,120,762,48],
    ['HOUSE_08',268,728,67],['HOUSE_05',332,744,69],['HOUSE_03',387,747,66],[7,382,757,45],
    [2,101,847,85],[1,77,863,54],[5,188,816,63],[2,246,840,86],[2,476,812,90]
  ]);
  group(1,[
    [2,127,43,89],[2,193,48,72],[3,245,61,20],
    ['HOUSE_08',72,88,62],['HOUSE_01',129,82,65],['HOUSE_05',183,83,60],
    ['SHOP_01',59,167,65],['HOUSE_03',112,154,60],[8,122,167,44],
    [4,239,128,79],[2,339,136,86],[4,404,151,97],[1,388,173,52],
    ['B00',286,189,110],['PROP_03',220,178,8],[8,353,199,46],['PROP_03',361,195,8],
    [1,459,193,64],[2,513,208,84],[4,550,208,80],
    [2,185,271,69,1],[3,154,278,17],['SHOP_06',73,296,61],['HOUSE_04',121,290,60],
    ['SHOP_03',107,368,59],['PROP_03',71,385,8],
    ['HOUSE_05',246,326,69],['HOUSE_06',301,339,67],['HOUSE_04',353,330,66],[8,299,351,41],
    [1,397,298,66],[2,448,316,86],[2,497,332,79],[7,473,342,59],
    [1,72,482,53],[2,88,444,64,1],[5,137,471,83],[1,111,491,52],[7,96,498,50],
    ['HOUSE_07',249,455,68],['HOUSE_03',303,455,65],[8,270,471,65],
    [2,365,458,78],[1,402,468,51],[2,459,434,89],[4,539,423,80],
    [2,79,758,85],[3,114,753,20],[7,115,762,43],['HOUSE_07',219,728,65],
    ['HOUSE_01',282,734,61],['HOUSE_05',338,723,64],['HOUSE_04',391,713,65],
    ['PROP_03',362,722,8],[8,283,737,44],[2,165,864,88],['SHOP_04',264,855,76],[1,361,810,59],[2,412,839,95]
  ]);
}
function streets(c,g,m){
  const widths=[12,15,12,13,10,18,9,18,20];
  for(const e of g.edges){
    const p=new Path2D(e.d),w=widths[e.id];
    c.save();c.translate(1.3,2.25);line(c,p,'#5f4e3c5d',w+3);c.restore();
    line(c,p,'#94795c',w+2);line(c,p,'#d9bf95',w+1);
  }
  for(const e of g.edges){
    const p=new Path2D(e.d),w=widths[e.id];
    line(c,p,e.cross?'#c2ad8e':m.lane,w);
    if(!e.cross){c.save();c.globalAlpha=.52;line(c,p,m.courtyard,w*.67);c.restore()}
  }
}
function quarter(c,g,kit){
  const put=(key,u,v,width,flip=false,footScale=1)=>kit.art(c,key,...g.xy(u,v),width,{flip,footScale});
  const trees=(list)=>{for(const [id,u,v,w] of list)put('NATURE_'+('0'+id).slice(-2),u,v,w)};
  mapSpace(c,g,()=>{
    wall(c,'M-38 196L44 183',5);
    wall(c,'M79 399 Q104 412 127 414',5);
    wall(c,'M184 282Q245 268 278 269',5);
    wall(c,'M348 189L390 183',5);
    wall(c,'M351 474L397 459',5);
  });
  trees([[2,7,40,82],[2,81,24,77],[3,187,79,23],[2,235,39,74],[1,291,41,54],[4,389,49,72]]);
  put('HOUSE_07',28,89,64);put('HOUSE_05',87,96,63);put('HOUSE_01',143,90,69);
  put('HOUSE_06',316,90,56);put('HOUSE_04',369,86,60);
  put('PROP_13',273,101,39);
  put('SHOP_06',1,177,61);put('SHOP_03',57,166,65);put('SHOP_01',112,145,58);
  put('A06',164,162,96,false,.65);
  put('PROP_03',87,180,7);put('NATURE_10',49,188,50);put('NATURE_07',-1,198,56);
  put('SHOP_04',361,170,66);put('PROP_03',324,154,7);
  // Undergrowth behind the civic court is dense at the rear, opening to grass at the west.
  trees([[2,-16,274,86],[4,20,301,62],[1,-5,365,67],[2,-10,441,81],[2,17,491,59],
         [1,-14,508,43],[1,119,306,46],[5,131,325,57],[2,168,281,67],[7,174,284,42],
         [4,262,268,51],[7,264,272,42],[1,274,327,46],[3,155,359,15],[4,112,405,57],
         [1,119,424,45],[7,112,427,42],[8,18,307,45],[7,11,398,51]]);
  put('PROP_01',84,393,29);
  put('PROP_03',30,320,7);
  put('B02',222,377,121,false,.7);
  put('PROP_03',163,389,8);put('PROP_03',281,389,8);
  put('NATURE_10',161,399,37);put('NATURE_08',281,g.s<.5?393:398,37);
  trees([[2,390,244,71],[1,359,241,41],[7,377,244,53],[2,433,331,58]]);
  put('SHOP_05',374,351,65);put('SHOP_07',369,403,58);
  trees([[1,391,456,56],[4,g.s<.5?368:361,482,59],[7,375,480,49],[7,182,505,29],[2,135,549,72],[7,123,553,41]]);
  put('HOUSE_07',200,519,56);put('HOUSE_03',240,527,49);
  put('NATURE_08',231,540,37);put('PROP_14',150,539,36);put('PROP_03',164,548,7);
  put('HOUSE_05',3,762,61);put('HOUSE_01',55,762,60);put('HOUSE_03',109,769,59);
  put('HOUSE_07',316,719,60);put('HOUSE_01',366,702,65);put('HOUSE_06',412,699,54);
  put('NATURE_08',73,768,31);put('PROP_03',31,776,7);put('PROP_03',287,733,7);
  put('A03',208,739,80);
  trees([[2,369,790,80],[1,319,789,55],[2,113,869,64],[5,154,855,74],[2,393,863,86]]);
  put('SHOP_01',19,857,78);put('HOUSE_03',77,860,74);put('HOUSE_08',270,842,69);put('HOUSE_05',327,830,60);
}
let palette;
export async function paintScene(canvas,g,{dpr=1,reducedMotion=true}={}){
  const kit=await materials(),c=canvas.getContext('2d');
  c.save();
  try{
    c.setTransform(dpr,0,0,dpr,0,0);c.lineJoin='round';c.lineCap='round';
    if(palette?.seed!==g.seed){
      const r=dots(g.seed);
      palette={seed:g.seed,base:texture(c,r,[201,181,150]),earth:texture(c,r,[185,168,132]),moss:texture(c,r,[145,160,106]),
        lane:texture(c,r,[194,173,142],true),courtyard:texture(c,r,[201,178,147],true),civic:texture(c,r,[227,207,169],true),pale:texture(c,r,[231,214,181],true)};
    }
    const m=palette;
    ground(c,g,m);
    outside(c,g,m);
    river.paintQuay(c,g,kit);
    streets(c,g,m);
    river.paintBridges(c,g,kit);
    outskirts(c,g,kit);
    quarter(c,g,kit);
  }finally{c.restore()}
  return ()=>{};
}
