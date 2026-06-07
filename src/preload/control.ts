import { createControlApi } from "./controlApi.js";

declare const require: (moduleName: "electron") => typeof import("electron");

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mypet", createControlApi(ipcRenderer));
