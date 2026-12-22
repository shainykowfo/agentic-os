'use strict';
const { spawn } = require('child_process');
const PS = [
  "Add-Type -Namespace Nv -Name K -MemberDefinition '[DllImport(\"user32.dll\")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, System.UIntPtr dwExtraInfo);'",
  '$k=[Nv.K]',
  '$k::keybd_event(0x5B,0,0,[UIntPtr]::Zero)',
  'Start-Sleep -Milliseconds 40',
  '$k::keybd_event(0x48,0,0,[UIntPtr]::Zero)',
  'Start-Sleep -Milliseconds 80',
  '$k::keybd_event(0x48,0,2,[UIntPtr]::Zero)',
  'Start-Sleep -Milliseconds 30',
  '$k::keybd_event(0x5B,0,2,[UIntPtr]::Zero)',
].join('; ');
function winh(timeout) {
  return new Promise((ok, bad) => {
    let err = '', done = false;
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', PS], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    const to = setTimeout(() => { if (!done) { done = true; try { p.kill(); } catch (e) {} bad(new Error('Win+H: no answer')); } }, timeout || 4000);
    p.stderr.on('data', d => { err += d; });
    p.on('error', e => { if (done) return; done = true; clearTimeout(to); bad(e); });
    p.on('close', c => { if (done) return; done = true; clearTimeout(to); c === 0 ? ok() : bad(new Error(err.trim().slice(0, 200) || ('PowerShell ' + c))); });
  });
}
module.exports = { winh, PS };
