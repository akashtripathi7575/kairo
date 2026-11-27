// Exposes a small, whitelisted IPC bridge to the renderer.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { EVENT_CHANNELS, INVOKE_CHANNELS, type EventChannel, type InvokeChannel } from '../shared/ipc';

const invokeSet = new Set<string>(INVOKE_CHANNELS);
const eventSet = new Set<string>(EVENT_CHANNELS);

contextBridge.exposeInMainWorld('kairo', {
  invoke(channel: InvokeChannel, ...args: unknown[]) {
    if (!invokeSet.has(channel)) return Promise.reject(new Error(`Blocked channel: ${channel}`));
    return ipcRenderer.invoke(channel, ...args);
  },
  on(channel: EventChannel, cb: (payload: unknown) => void) {
    if (!eventSet.has(channel)) throw new Error(`Blocked channel: ${channel}`);
    const listener = (_e: IpcRendererEvent, payload: unknown) => cb(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  platform: process.platform,
});
