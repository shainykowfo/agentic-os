'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nerve', {
  pickVault: () => ipcRenderer.invoke('nerve:pick-vault'),
  pickFolder: () => ipcRenderer.invoke('nerve:pick-folder'),
});
