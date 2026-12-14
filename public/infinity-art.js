// Decorative only. The server supplies all traversable connections and their state.
(() => {
  'use strict';
  const base = '/assets/infinity/';
  const districts = {
    central: '<path d="M3 28H45M8 26V15H16V26M19 26V8H29V26M32 26V12H39V26M23 12H25M23 17H25M23 22H25"/>',
    waterfront: '<path d="M4 22H44M10 25V10M38 25V10M5 17L10 11Q24 30 38 11L43 17M16 17V22M32 17V22M4 29q5 -3 10 0t10 0t10 0t10 0"/>',
    mountain: '<path d="M3 28L17 8L30 28ZM24 19L31 11L45 28H30M12 16L17 18L21 15M28 15L32 18L35 16"/>',
    industrial: '<path d="M5 28V15L15 20V14L25 20V14L33 18L34 8H40L42 28ZM11 24H14M20 24H23M29 24H32"/>',
    canal: '<path d="M5 24H17M11 24V7L31 13H6M31 13V17M21 21H42L38 25H24ZM4 29q5 -3 10 0t10 0t10 0t10 0"/>',
    underground: '<path d="M6 29V20a18 15 0 0 1 36 0V29H36V20a12 10 0 0 0 -24 0V29ZM17 30L21 20M31 30L27 20M18 26H30M20 23H28"/>'
  };
  const artwork = new Map();

  // Reserve each slot immediately. A missing/invalid file leaves the vector layer intact.
  function slot(id, kind, fallback) {
    const key = id + '-' + kind;
    return `<g data-district-art="${key}">${artwork.get(key) || fallback}</g>`;
  }
  function register(id, kind, file) {
    if (typeof file !== 'string' || !/^[\w-]+\.(?:webp|png|jpe?g|avif)$/i.test(file)) return;
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const dimensions = kind === 'badge' ? 'width="48" height="36"' :
        'width="1000" height="600" opacity=".18"';
      const html = `<image href="${base + file}" ${dimensions} preserveAspectRatio="xMidYMid meet"/>`;
      const key = id + '-' + kind;
      artwork.set(key,html);
      for (const el of document.querySelectorAll(`[data-district-art="${key}"]`)) el.innerHTML = html;
    };
    img.src = base + file;
  }
  function badge(id) {
    if (!Object.hasOwn(districts,id)) return '';
    const fallback = `<rect width="48" height="36" rx="7" fill="var(--map)"/>
      <g stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none">${districts[id]}</g>`;
    return `<svg width="48" height="36" viewBox="0 0 48 36" aria-hidden="true" pointer-events="none">${slot(id,'badge',fallback)}</svg>`;
  }

  // Keep the river below the routes. Bridge decks follow actual links, including diagonal ones.
  function river({nodes, edges}, split, horizontal, scale) {
    // Convert server coordinates into the 600-unit frame along the boundary.
    const local = n => horizontal ? {x:n.y,y:n.x/scale} : {x:n.x,y:n.y/scale};
    const decks = edges.map(e => {
      if (e.kind !== 'bridge' || e.lock) return '';
      const a = local(nodes[e.a]), b = local(nodes[e.b]);
      if ((a.x - split) * (b.x - split) >= 0) return '';
      const slope = (b.y - a.y) / (b.x - a.x);
      const y = a.y + (split - a.x) * slope;
      return `<path d="M-54 ${y-54*slope}L54 ${y+54*slope}" stroke="var(--paper)" stroke-width="32" opacity=".8"/>`;
    }).join('');
    return `<path fill="none" stroke="var(--water)" stroke-width="76"
      d="M-12 -10C35 140 -32 190 4 312S-21 459 5 635"/>
      <path d="M-16 56h18m-2 13h13M-23 201h19m-8 13h18M-2 407h18m-8 13h17M-26 555h19m-13 13h20"
        stroke="var(--blue)" stroke-width="4" opacity=".32" stroke-linecap="round"/>${decks}`;
  }
  function ridge(horizontal,scale) {
    const contour = 'M-48 615Q-90 545 -49 442T-50 212T-26 4M47 621Q14 522 58 434T43 193T70 4';
    // Leave the crossings and labels clear. Undo the axis swap for mountain symbols.
    const peaks = (horizontal ? [182,416] : [191,403]).map(y =>
      `<g transform="translate(0 ${y}) ${horizontal?`matrix(0 ${1/scale} 1 0 0 0)`:`scale(1 ${1/scale})`}">
        <path d="M-34 16L-11 -20L12 16ZM3 2L15 -13L35 16H12M-18 -9L-11 -5L-4 -9"
          stroke="var(--reach)" stroke-width="4" fill="none" opacity=".42" stroke-linejoin="round"/>
      </g>`).join('');
    return `<path fill="var(--reach)" opacity=".075" d="M-80 0H92Q50 125 83 239T76 476L63 620H-66Q-112 492 -72 415T-82 194Z"/>
      <g fill="none" stroke="var(--reach)" stroke-width="2" opacity=".23">
        <path d="${contour}"/><path d="${contour}" transform="translate(-13 0)"/><path d="${contour}" transform="translate(13 0)"/>
      </g>${peaks}`;
  }
  function freight() {
    return `<g fill="var(--bus)" opacity=".10">
      <path d="M-72 30h52v138h-52zM-70 197h50v70h-50zM18 146h56v98h-56zM22 377h44v165H22zM-75 462h53v114h-53z"/>
      </g><g fill="none" stroke="var(--muted)" opacity=".21">
      <path d="M-6 0V610M6 0V610" stroke-width="3"/>
      <path d="M0 0V610" stroke-width="24" stroke-dasharray="3 15"/></g>`;
  }
  function docks() {
    return `<g fill="var(--bus)" opacity=".14">
      <path d="M-90 90h28v58h-28zM-90 155h28v58h-28zM64 240h28v88H64zM64 337h28v35H64zM-88 445h26v70h-26z"/>
      </g><path d="M-52 50v200M52 195v210M-52 429v140" fill="none" stroke="var(--muted)" stroke-width="6" opacity=".18"/>`;
  }
  function tunnels() {
    const vaults = [42,228,414].map(y=>
      `<path transform="translate(0 ${y})" d="M-49 104V59a49 49 0 0 1 98 0v45H32V59a32 32 0 0 0 -64 0v45Z"/>`).join('');
    return `<rect x="-77" width="154" height="600" fill="var(--blue)" opacity=".09"/>
      <g fill="var(--blue)" opacity=".24">${vaults}</g>`;
  }
  function parks() {
    return `<g fill="var(--reach)" opacity=".1">
      <path d="M0 38H170Q193 38 174 68L113 138H0ZM1000 460H928Q863 470 821 600H1000Z"/>
      <rect x="190" y="358" width="96" height="66" rx="20" transform="rotate(-15 238 391)"/>
      <rect x="686" y="170" width="124" height="68" rx="18" transform="rotate(12 748 204)"/>
      </g>`;
  }
  function terrain(run) {
    const district = run.mission?.district;
    if (!district || !Object.hasOwn(districts,district.id)) return '';
    const {id} = district;
    const map = run.map ?? {nodes:[],edges:[]};
    const {width=1000,height=600} = map;
    if (![width,height].every(n=>Number.isFinite(n) && n>0)) return '';
    const backdrop = `scale(${width/1000} ${height/600})`;
    const horizontal = district.axis === 'y';
    const split = Number.isFinite(district.split) ? district.split : (horizontal ? height : width)/2;
    const scale = (horizontal ? width : height)/600;
    const transform = horizontal ? `matrix(0 1 ${scale} 0 0 ${split})` : `translate(${split} 0) scale(1 ${scale})`;
    let land;
    switch (id) {
      case 'central': land = parks(); break;
      case 'mountain': land = ridge(horizontal,scale); break;
      case 'industrial': land = freight(); break;
      case 'underground': land = tunnels(); break;
      case 'canal':
      case 'waterfront': land = river(map,split,horizontal,scale) + (id==='canal'?docks():''); break;
    }
    return `<g aria-hidden="true" pointer-events="none">
      <g transform="${backdrop}">${slot(id,'texture','')}</g>
      <g transform="${id==='central'?backdrop:transform}">${land}</g></g>`;
  }

  window.InfinityArt = Object.freeze({terrain,badge});
  fetch(base+'manifest.json').then(r=>r.ok ? r.json() : null).then(manifest=>{
    for (const id of Object.keys(districts)) {
      for (const kind of ['badge','texture']) register(id,kind,manifest?.[id]?.[kind]);
    }
  }).catch(()=>{}); // An older server or an offline session can still show every map.
})();
