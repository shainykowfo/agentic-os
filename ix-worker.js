'use strict';
const { parentPort } = require('worker_threads');
const ix = require('./ix.js');
const fns = { buildIndex: ix.buildIndex, retrieve: ix.retrieve, contextOf: ix.contextOf, garden: ix.garden, getGarden: ix.getGarden, decide: ix.decide, meta: ix.meta, titles: ix.titles, authorOfPath: ix.authorOfPath, maxMtime: ix.maxMtime };
const t0 = Date.now(), cached = ix.loadCache();
parentPort.on('message', ({ id, fn, arg }) => {
  try { parentPort.postMessage({ id, ok: fns[fn](arg) }); }
  catch (e) { parentPort.postMessage({ id, err: e.message }); }
});
parentPort.postMessage({ id: 0, ok: { cached, ms: Date.now() - t0 } });
