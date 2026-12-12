const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mouldtrack', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  serverStart: () => ipcRenderer.invoke('server:start'),
  serverStop: () => ipcRenderer.invoke('server:stop'),
  serverStatus: () => ipcRenderer.invoke('server:status'),
  exportPdf: () => ipcRenderer.invoke('export:pdf'),
  printCurrent: () => ipcRenderer.invoke('print:current'),
  version: () => ipcRenderer.invoke('app:version')
});
