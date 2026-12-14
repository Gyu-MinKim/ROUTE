'use strict';
const { hash } = require('./catalog');
// Keep the original random stream for archived missions and reward draws.
const streamVersion = 1;
// SHA256 of UTF-8 JSON tuple + block index. Rejection sampling of uint32 BE words.
function stream(seed, stage, purpose, attempt=0) {
  let block = 0, offset = 32, bytes;
  return list => {
    if (!list.length) throw Error('empty pool');
    let n;
    do {
      if (offset === 32) {
        bytes = Buffer.from(hash([seed,streamVersion,stage,purpose,attempt,block++]),'hex');
        offset = 0;
      }
      n = bytes.readUInt32BE(offset);
      offset += 4;
    } while (n >= 2**32 - 2**32 % list.length);
    return list[n % list.length];
  };
}
module.exports = {stream};
