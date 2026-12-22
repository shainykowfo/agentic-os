'use strict';
const { registry } = require('./registry.js');
const { quota } = require('./quota.js');
const ledger = require('../quota-ledger.js');
const activity = require('../activity.js');

const BUSY_MS = 60 * 1000;
const HAS_LOG = { claude: 1, opencode: 1, freecode: 1, antigravity: 1 };
const NO_LOG_REASON = 'no local session log in a stable format was found';

function agents(opts = {}) {
  const now = opts.now || Date.now();
  try { ledger.record(quota('claude'), opts.ledger); } catch (e) {}
  let items = [];
  try { items = (opts.activity || activity.readActivity({ now })).items || []; } catch (e) {}
  const last = {};
  for (const it of items) if (!last[it.agent] || it.t > last[it.agent]) last[it.agent] = it.t;

  const list = registry().map(a => {
    const lastT = last[a.id] || null;
    let status;
    if (lastT && now - lastT <= BUSY_MS) status = 'busy';
    else if (a.status === 'ready') status = 'ready';
    else if (a.status === 'missing') status = 'offline';
    else status = 'unknown';
    const q = ledger.summary(a.id, opts.ledger);
    const out = {
      id: a.id,
      name: a.name,
      version: a.version || null,
      kind: String(a.kind).toLowerCase() === 'gui+cli' ? 'gui+cli' : 'cli',
      model: null,
      status,
      statusSrc: HAS_LOG[a.id] ? 'LIVE' : 'UNAVAILABLE',
      lastActivityAt: lastT ? new Date(lastT).toISOString() : null,
      quota: { fiveHour: q.fiveHour, sevenDay: q.sevenDay },
    };
    if (!HAS_LOG[a.id]) out.reason = NO_LOG_REASON;
    return out;
  });
  return { at: new Date(now).toISOString(), agents: list };
}

module.exports = { agents };
