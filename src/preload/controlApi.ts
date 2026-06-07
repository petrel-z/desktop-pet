type IpcInvoker = {
  invoke(channel: string): Promise<unknown>;
};

export function createControlApi(ipcRenderer: IpcInvoker) {
  return {
    getStatus: () => ipcRenderer.invoke("control:get-status"),
    togglePet: () => ipcRenderer.invoke("control:toggle-pet"),
    healthCheck: () => ipcRenderer.invoke("control:health-check"),
    openLogs: () => ipcRenderer.invoke("control:open-logs")
  };
}
