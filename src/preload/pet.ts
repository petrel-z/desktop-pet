import { contextBridge, ipcRenderer } from "electron";
import type { IpcRendererEvent } from "electron";

contextBridge.exposeInMainWorld("mypetPet", {
  onStateChange: (callback: (state: string) => void) => {
    const listener = (_event: IpcRendererEvent, state: string) => callback(state);
    ipcRenderer.on("pet:state", listener);
    return () => ipcRenderer.off("pet:state", listener);
  },
  getAssetPath: () => ipcRenderer.invoke("pet:get-asset-path")
});
