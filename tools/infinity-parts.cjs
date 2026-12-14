'use strict';
// Fixtures only. Isolate each candidate from the production draw pool.
const {city}=require('../lib/infinity/catalog');
const guideCity={...city,edges:[...city.edges,{id:22,a:1,b:10,walk:7,bus:null,subway:null}]};
function fixture(c,traits) {
  return {...c,traits,city:traits.includes('LOCAL_GUIDE')?guideCity:c.city};
}
module.exports={fixture};
