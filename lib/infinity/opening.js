'use strict';

const {stream} = require('./rng');
const samples = require('./design-samples.json');
const first = require('../../public/assets/whole-map/registry.json')
  .filter(item => item.edition === 1)
  .map(item => item.fixtureId);

if (first.length !== 180 || new Set(first).size !== 180 || first.some(id => !samples[id]?.context)) {
  throw Error('Incomplete INFINITY opening catalogue');
}

// Reuse only the board and mission, never the recorded run, resources or score.
// The regular start() builds the new guest's state and grants opening rewards.
function opening(seed) {
  const artworkId = stream(seed, 1, 'opening:edition-1')(first);
  const c = structuredClone(samples[artworkId].context);
  return {context:{
    ...c, artworkId, artworkStage:c.stage,
    stage:1, act:1, slot:1, length:5, elite:false, finale:false,
    traits:[], extraFatigue:0, payout:1100, recovery:10
  }};
}

module.exports = {opening};
