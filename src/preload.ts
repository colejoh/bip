import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  setInterval: (minutes: number) => ipcRenderer.send('set-interval', minutes),
  openLog: () => ipcRenderer.send('open-log'),
  testNotification: () => ipcRenderer.send('test-notification'),
  getStatus: () => ipcRenderer.invoke('get-status') as Promise<{ nextFireAt: string; intervalMinutes: number }>,
  getEntries: () => ipcRenderer.invoke('get-entries') as Promise<{ timestamp: string; text: string }[]>,
  onNewEntry: (callback: (entry: { timestamp: string; text: string }) => void) => {
    ipcRenderer.on('new-entry', (_event, entry) => callback(entry));
  },
});
