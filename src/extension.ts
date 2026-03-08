import * as vscode from 'vscode';
import { getToken, login, logout } from './AuthManager';
import { GistService } from './GistService';
import { backup, restore } from './SyncManager';
import { AUTO_SYNC_DEBOUNCE_MS, CONFIG_KEY_AUTO_UPLOAD } from './constants';

let autoSyncTimer: ReturnType<typeof setTimeout> | undefined;

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity-sync.login', () => login()),

    vscode.commands.registerCommand('antigravity-sync.logout', () => logout(context)),

    vscode.commands.registerCommand('antigravity-sync.upload', async () => {
      try {
        const token = await getToken(context);
        await backup(context, new GistService(token));
      } catch (err) {
        vscode.window.showErrorMessage(`Antigravity Sync: Upload failed — ${(err as Error).message}`);
      }
    }),

    vscode.commands.registerCommand('antigravity-sync.download', async () => {
      try {
        const token = await getToken(context);
        await restore(context, new GistService(token));
      } catch (err) {
        vscode.window.showErrorMessage(`Antigravity Sync: Download failed — ${(err as Error).message}`);
      }
    }),

    vscode.workspace.onDidChangeConfiguration(() => {
      if (!isAutoUploadEnabled()) {
        return;
      }
      scheduleAutoSync(context);
    }),
  );
}

function isAutoUploadEnabled(): boolean {
  return vscode.workspace.getConfiguration().get<boolean>(CONFIG_KEY_AUTO_UPLOAD, false);
}

function scheduleAutoSync(context: vscode.ExtensionContext): void {
  if (autoSyncTimer !== undefined) {
    clearTimeout(autoSyncTimer);
  }
  autoSyncTimer = setTimeout(async () => {
    try {
      const token = await getToken(context);
      await backup(context, new GistService(token));
    } catch (err) {
      vscode.window.showWarningMessage(`Antigravity Sync: Auto-upload failed — ${(err as Error).message}`);
    }
  }, AUTO_SYNC_DEBOUNCE_MS);
}

export function deactivate(): void {
  if (autoSyncTimer !== undefined) {
    clearTimeout(autoSyncTimer);
  }
}
