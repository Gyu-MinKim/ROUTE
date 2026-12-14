// Small, non-interactive landscapes for the available districts only. The cards
// keep their names, risks and fallback badges even if the atlas is unavailable.
const city = '/assets/city/';
let catalog;
function object(data,key,x,base,width) {
  const sprite=data.assets[key];
  if (!sprite) return '';
  const sheet=data.atlases?.[sprite.atlas];
  const file=sheet || sprite;
  const frame=sheet?sprite.frame:sprite.bounds;
  if (!/^[A-Z0-9_]+\.(?:png|webp)$/.test(file.file) || !frame?.every(Number.isFinite) ||
      !Number.isFinite(file.width) || !Number.isFinite(file.height)) return '';
  const height=width*frame[3]/frame[2];
  return `<svg x="${x-width/2}" y="${base-height}" width="${width}" height="${height}" viewBox="${frame.join(' ')}" overflow="hidden">
    <image href="${city+file.file}" width="${file.width}" height="${file.height}"/>
  </svg>`;
}
function view(id,data) {
  const draw=(...items)=>items.map(args=>object(data,...args)).join('');
  const path=(color,d)=>`<path fill="${color}" d="${d}"/>`;
  const line=(color,d,width=1.5)=>`<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" d="${d}"/>`;
  const sun=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff4c2"/>`;
  const swell=line('#dff5e5','M10 62h19m5 0h6m58 6h22m38 3h25M46 79h21m10 0h5M6 74h9m119 4h11');
  const birds=line('#58717a','M15 16q4 -1 6 2q2 -3 6 -2m5 -4q3 -1 5 2q2 -3 5 -2',1.25);
  const hills=path('#91b9ad','M0 44Q25 15 54 30T113 34Q161 9 200 27V65H0Z');
  const water=path('#70b8c1','M0 45H200V88H0Z')+path('#9bd4cf','M0 49Q56 61 125 52T200 54V65Q88 73 0 55Z');
  const colors={
    central:['#acd4df','#fff2bd'],waterfront:['#85cbdc','#e2f1ed'],industrial:['#e7a16d','#ffe1a9'],
    mountain:['#9ccaba','#f4edc3'],canal:['#badcce','#fff1c2'],underground:['#29374c','#778597']
  };
  if (!Object.hasOwn(colors,id)) return '';
  const [sky,haze]=colors[id],gradient='horizon-'+id;
  let art;
  switch (id) {
    case 'waterfront':
      art=sun(110,22,14)+birds+hills+water+swell+
        path('#709c84','M0 39Q36 31 62 56L54 60H0Z')+
        draw(['B05',149,61,61],['B11',50,61,44],['NATURE_04',14,61,23],
          ['WATER_04',28,73,43],['WATER_05',101,76,45],['WATERFRONT_03',178,81,20]);
      break;
    case 'industrial':
      art=sun(145,24,18)+path('#b68169','M0 48V21L23 34V22L47 33V42H71V25L99 36V60H0Z')+
        path('#795b56','M151 50L154 13H161L163 50M169 50L171 7H178L181 50')+
        line('#f6d0a7','M154 20h7m10 -6h7m-24 12h7m10 -6h7',3)+
        path('#c19e77','M0 45H200V88H0Z')+path('#84b7be','M0 41L40 48L49 61L0 67Z')+
        line('#836a5d','M-5 64L203 81M-5 69L203 86',2)+
        draw(['B04',138,60,88],['A11',55,70,78],['INDUSTRIAL_03',166,75,48],['INDUSTRIAL_01',91,80,43]);
      break;
    case 'mountain':
      art=sun(48,24,14)+path('#85a998','M0 45L49 15L76 42L119 9L153 32L180 20L200 33V88H0Z')+
        path('#608f75','M0 51L41 34L78 53L128 6L184 50L200 42V88H0Z')+
        path('#f3ead8','M105 28L128 6L151 24L136 19L130 24L123 18Z')+
        path('#a8c278','M0 58Q60 42 100 57T200 44V88H0Z')+
        line('#f6dca6','M111 50Q60 64 115 71Q129 74 107 87',8)+
        draw(['NATURE_04',17,69,41],['B00',57,75,77],['B01',158,65,47],
          ['NATURE_04',189,77,46],['NATURE_07',140,83,37],['MOUNTAIN_02',87,86,37]);
      break;
    case 'canal':
      art=sun(107,20,13)+birds+hills+water+swell+
        path('#918d71','M0 39L71 43L62 53L0 48ZM129 44L200 38V51L131 53Z')+
        draw(['HOUSE_01',29,45,40],['HOUSE_05',62,44,30],['NATURE_02',5,48,28],
          ['B03',102,58,82],['CANAL_03',163,59,39],['CANAL_01',142,62,9],['CANAL_02',185,62,9],
          ['WATER_01',15,78,48],['CANAL_05',75,79,70],['CANAL_04',186,86,23]);
      break;
    case 'underground':
      art=path('#445067','M0 0H200V12H0Z')+
        path('#242d3e','M10 62V38A30 26 0 0 1 70 38V62ZM84 62V38A43 29 0 0 1 170 38V62Z')+
        line('#8d9393','M8 62V38A32 28 0 0 1 72 38V62M81 62V38A46 32 0 0 1 173 38V62',5)+
        path('#4b5060','M0 59H200V88H0Z')+
        line('#c9b08f','M0 64L200 82M0 69L200 87',2)+
        draw(['UNDERGROUND_03',40,28,27],['UNDERGROUND_02',77,65,13],
          ['C01',138,61,92],['UNDERGROUND_02',181,72,15],['C09',41,74,74],['UNDERGROUND_03',136,23,47]);
      break;
    case 'central':
      art=sun(34,21,12)+hills+path('#afc988','M0 49H200V88H0Z')+
        line('#f6dfa9','M105 50L131 88',21)+
        draw(['C06',39,59,44],['A02',147,60,67],['NATURE_05',179,74,50],
          ['B02',85,73,47],['NATURE_04',18,77,40],['NATURE_07',124,81,34]);
  }
  return `<svg class="district-scene" viewBox="0 0 200 86" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs><linearGradient id="${gradient}" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".7" stop-color="${haze}"/></linearGradient></defs>
    <rect width="200" height="86" fill="url(#${gradient})"/>${art}
  </svg>`;
}

export async function paintCards(group) {
  try {
    catalog??=fetch(city+'manifest.json',{signal:AbortSignal.timeout(5000)}).then(r=>{
      if(!r.ok) throw Error('manifest');
      return r.json();
    });
    const data=await catalog;
    if (!group.isConnected || data.schemaVersion!==1) return;
    for (const button of group.querySelectorAll('button[data-district]')) {
      const svg=view(button.dataset.district,data);
      if (svg) button.querySelector('.district-picture').innerHTML=svg;
    }
  } catch {
    catalog=null;
  }
}
