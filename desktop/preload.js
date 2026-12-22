'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nerve', {
  platform: process.platform,
  dictate: () => ipcRenderer.invoke('nerve:dictate'),
  installUpdate: () => ipcRenderer.invoke('nerve:update-install'),
  updateStatus: () => ipcRenderer.invoke('nerve:update-status'),
  todoist: token => ipcRenderer.invoke('nerve:todoist', token),
  openNote: p => ipcRenderer.invoke('nerve:open-note', p),
  pickVault: () => ipcRenderer.invoke('nerve:pick-vault'),
  pickFolder: () => ipcRenderer.invoke('nerve:pick-folder'),
});
