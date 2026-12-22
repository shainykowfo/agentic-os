'use strict';
function speechText(src, max, words) {
  max = Number(max) > 0 ? Math.floor(Number(max)) : 600;
  const w = Object.assign({ code: 'code in chat', rest: 'The rest is in the chat' }, words || {});
  let s = String(src == null ? '' : src).replace(/\r\n/g, '\n');
  s = s.replace(/```[\s\S]*?```/g, ' ' + w.code + ' ');
  s = s.replace(/~~~[\s\S]*?~~~/g, ' ' + w.code + ' ');
  s = s.replace(/`[^`\n]+`/g, ' ' + w.code + ' ');
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  s = s.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  s = s.replace(/\*\*|__|~~|==/g, '');
  s = s.replace(/^\s*[-*+]\s+/gm, '');
  s = s.replace(/^\s*>\s?/gm, '');
  s = s.replace(/\|/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length > max) {
    s = s.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s.,;:!?—–-]+$/, '') + '. ' + w.rest;
  }
  return s;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { speechText };
if (typeof window !== 'undefined') window.__nerveSpeechText = speechText;
