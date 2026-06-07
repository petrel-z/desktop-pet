type IpcRendererEvent = import("electron").IpcRendererEvent;

type IpcStateRenderer = {
  invoke(channel: string): Promise<unknown>;
  on(channel: string, listener: (event: IpcRendererEvent, state: string) => void): void;
  off(channel: string, listener: (event: IpcRendererEvent, state: string) => void): void;
};

export function createPetApi(ipcRenderer: IpcStateRenderer) {
  return {
    onStateChange: (callback: (state: string) => void) => {
      const listener = (_event: IpcRendererEvent, state: string) => callback(state);
      ipcRenderer.on("pet:state", listener);
      return () => ipcRenderer.off("pet:state", listener);
    },
    getAssetPath: () => ipcRenderer.invoke("pet:get-asset-path")
  };
}
