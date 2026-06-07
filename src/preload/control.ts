import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("mypet", {
  getStatus: () => ipcRenderer.invoke("control:get-status"),
  togglePet: () => ipcRenderer.invoke("control:toggle-pet"),
  healthCheck: () => ipcRenderer.invoke("control:health-check"),
  openLogs: () => ipcRenderer.invoke("control:open-logs")
});
