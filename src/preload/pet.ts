import { createPetApi } from "./petApi.js";

declare const require: (moduleName: "electron") => typeof import("electron");

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mypetPet", createPetApi(ipcRenderer));
