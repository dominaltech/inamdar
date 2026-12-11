const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,

  // Dual Disk C & D Storage Sync
  saveLocalBackup: ({ backupText, revenueText }) =>
    ipcRenderer.invoke('app:save-local-backup', { backupText, revenueText }),

  readLocalBackup: () =>
    ipcRenderer.invoke('app:read-local-backup'),

  // Direct Thermal Printing
  directPrint: (options) =>
    ipcRenderer.invoke('app:direct-print', options),

  // Printers List & Status
  getPrinters: () =>
    ipcRenderer.invoke('app:get-printers'),

  // Machine-Bound One-Time Activation
  checkActivation: () =>
    ipcRenderer.invoke('app:check-activation'),

  activateApp: (password) =>
    ipcRenderer.invoke('app:activate', { password }),

  // Window Controls & Title
  setTitle: (title) => ipcRenderer.send('window:set-title', title),
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  maximizeWindow: () => ipcRenderer.send('window:maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
});

