import { BrowserWindow } from 'electron'

/** Sends a message to every window (main window and research window). */
export function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, payload)
}
