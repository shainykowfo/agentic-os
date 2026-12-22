'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOME = os.homedir();
const CLAUDE_JSON = path.join(HOME, '.claude.json');
const LIVE_JSON = path.join(process.env.NERVE_RUNTIME || path.join(__dirname, '..', '.runtime'), 'agent', 'claude-usage.json');
const WINDOW_ORDER = ['five_hour', 'seven_day'];
const LIMIT_KIND = { session: 'five_hour', weekly_all: 'seven_day' };
const MIN_MS = Date.UTC(2000, 0, 1);
const MAX_MS = Date.UTC(2100, 0, 1);

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function readJson(file) {
  try {
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: e && e.code ? String(e.code) : 'invalid-json' };
  }
}

function percent(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

function validMs(ms) {
  return Number.isFinite(ms) && ms >= MIN_MS && ms <= MAX_MS;
}

function isoTime(value) {
  if (typeof value !== 'string' || !value) return null;
  const ms = Date.parse(value);
  return validMs(ms) ? new Date(ms).toISOString() : null;
}

function unavailable(agent, reason) {
  return { agent, source: 'unavailable', at: null, reason };
}

function claudeQuota() {
  const file = readJson(CLAUDE_JSON);
  if (!file.ok) {
    return unavailable('claude', `usage-cache not read: ${CLAUDE_JSON} (${file.error})`);
  }
  let cache = file.value && file.value.cachedUsageUtilization;
  let SRC = `${CLAUDE_JSON}#cachedUsageUtilization`, kind = 'usage-cache';
  const live = readJson(LIVE_JSON);
  const liveMs = live.ok && isObject(live.value) && typeof live.value.fetchedAtMs === 'number' ? live.value.fetchedAtMs : NaN;
  const cacheMs = isObject(cache) && typeof cache.fetchedAtMs === 'number' ? cache.fetchedAtMs : -Infinity;
  if (validMs(liveMs) && liveMs > cacheMs && isObject(live.value.utilization)) {
    cache = live.value; SRC = `${LIVE_JSON}#oauth-usage`; kind = 'usage-live';
  }
  if (!isObject(cache)) {
    return unavailable('claude', `in ${CLAUDE_JSON} no cachedUsageUtilization: there is no confirmed source of limits`);
  }

  const fetchedMs = typeof cache.fetchedAtMs === 'number' && Number.isFinite(cache.fetchedAtMs)
    ? cache.fetchedAtMs
    : Date.parse(cache.fetched_at || cache.fetchedAt || '');
  if (!validMs(fetchedMs)) {
    return unavailable('claude', 'the usage cache has no valid snapshot time (fetchedAtMs): the value is not confirmed');
  }
  const fetchedAt = new Date(fetchedMs).toISOString();

  const windows = [];
  const seen = new Set();
  const addWindow = (key, source, value) => {
    if (seen.has(key) || !isObject(value)) return;
    const valuePercent = percent(value.utilization);
    if (valuePercent === null) return;
    const resetAt = isoTime(value.resets_at);
    const resetMs = resetAt ? Date.parse(resetAt) : null;
    seen.add(key);
    windows.push({
      window: key,
      percent: valuePercent,
      precise: typeof value.utilization_precise === 'number' && Number.isFinite(value.utilization_precise)
        ? value.utilization_precise
        : null,
      resetsAt: resetAt,
      stale: resetMs === null ? null : fetchedMs >= resetMs,
      at: fetchedAt,
      source,
    });
  };

  if (isObject(cache.utilization)) {
    for (const key of WINDOW_ORDER) {
      if (isObject(cache.utilization[key])) {
        addWindow(key, `${SRC}.utilization.${key}`, cache.utilization[key]);
      }
    }
    for (const key of Object.keys(cache.utilization).sort()) {
      if (WINDOW_ORDER.includes(key) || !/^[a-z0-9_]+$/i.test(key)) continue;
      if (isObject(cache.utilization[key])) {
        addWindow(key, `${SRC}.utilization.${key}`, cache.utilization[key]);
      }
    }
  }

  if (!windows.length && Array.isArray(cache.limits)) {
    for (const limit of cache.limits) {
      if (!isObject(limit)) continue;
      const key = LIMIT_KIND[limit.kind];
      if (!key) continue;
      addWindow(key, `${SRC}.limits.${limit.kind}`, {
        utilization: limit.percent,
        utilization_precise: limit.percent_precise,
        resets_at: limit.resets_at,
      });
    }
  }

  if (!windows.length) {
    return unavailable('claude', 'usage-the cache exists but holds no numeric window values');
  }

  return {
    agent: 'claude',
    source: kind,
    at: fetchedAt,
    sourcePath: SRC,
    windows,
  };
}

function quota(id) {
  const key = String(id == null ? '' : id).trim().toLowerCase();
  if (key === 'claude') return claudeQuota();
  if (!key) return unavailable('', 'empty agent id');
  return unavailable(
    key,
    'no confirmed source of limits: no local cache found; the network and the agent are not used',
  );
}

module.exports = { quota };
