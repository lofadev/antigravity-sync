import * as vscode from 'vscode';
import { AuthManager } from './AuthManager';
import { GitHubApiClient } from './GitHubApiClient';
import { GistService } from './GistService';
import { GistBrowser } from './GistBrowser';
import { SidebarProvider } from './SidebarProvider';
import { WebviewProvider } from './WebviewProvider';
import { backup, restore } from './SyncManager';
import {
  AUTO_SYNC_DEBOUNCE_MS,
  CONFIG_KEY_AUTO_UPLOAD,
  CONFIG_KEY_GIST_ID,
  STATE_KEY_GIST_ID,
  SIDEBAR_REFRESH_INTERVAL_MS,
  VIEW_ID,
} from './constants';

let autoSyncTimer: ReturnType<typeof setTimeout> | undefined;
let sidebarRefreshInterval: ReturnType<typeof setInterval> | undefined;
let isSyncing = false;

async function withSyncLock<T>(fn: () => Promise<T>): Promise<T> {
  if (isSyncing) {
    vscode.window.showWarningMessage('Antigravity Sync: Sync already in progress.');
    throw new Error('Sync in progress');
  }
  isSyncing = true;
  try {
    return await fn();
  } finally {
    isSyncing = false;
  }
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  // --- Gist ID migration (config -> globalState) ---
  await migrateGistId(context);

  // --- Service construction ---
  const authManager = new AuthManager(context);
  const apiClient = new GitHubApiClient(() => authManager.getToken());
  const gistService = new GistService(apiClient);
  const gistBrowser = new GistBrowser(apiClient);

  // --- Sidebar ---
  const sidebarProvider = new SidebarProvider(context, authManager);
  vscode.window.registerTreeDataProvider(VIEW_ID, sidebarProvider);
  sidebarProvider.initialize();

  // --- Webview ---
  const webviewProvider = new WebviewProvider(
    context,
    authManager,
    gistBrowser,
    gistService,
    () => isSyncing,
    () => sidebarProvider.refresh(),
  );

  // --- Disposables ---
  context.subscriptions.push(sidebarProvider, webviewProvider);

  // --- Commands ---
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity-sync.login', () => authManager.login()),

    vscode.commands.registerCommand('antigravity-sync.logout', () => authManager.logout()),

    vscode.commands.registerCommand('antigravity-sync.upload', async () => {
      try {
        await withSyncLock(() => backup(context, gistService));
        sidebarProvider.refresh();
      } catch (err) {
        if ((err as Error).message !== 'Sync in progress') {
          vscode.window.showErrorMessage(
            `Antigravity Sync: Upload failed — ${(err as Error).message}`,
          );
        }
      }
    }),

    vscode.commands.registerCommand('antigravity-sync.download', async () => {
      try {
        await withSyncLock(() => restore(context, gistService));
        sidebarProvider.refresh();
      } catch (err) {
        if ((err as Error).message !== 'Sync in progress') {
          vscode.window.showErrorMessage(
            `Antigravity Sync: Download failed — ${(err as Error).message}`,
          );
        }
      }
    }),

    vscode.commands.registerCommand('antigravity-sync.openSettings', () => webviewProvider.show()),

    vscode.commands.registerCommand('antigravity-sync.toggleAutoUpload', async () => {
      const config = vscode.workspace.getConfiguration();
      const current = config.get<boolean>(CONFIG_KEY_AUTO_UPLOAD, false);
      await config.update(CONFIG_KEY_AUTO_UPLOAD, !current, vscode.ConfigurationTarget.Global);
      sidebarProvider.refresh();
    }),

    // Auto-upload on config change (filtered)
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!isAutoUploadEnabled()) {
        return;
      }
      if (e.affectsConfiguration('antigravitySync')) {
        return;
      }
      scheduleAutoSync(context, gistService, sidebarProvider);
    }),

    // Cleanup
    authManager,
  );

  // --- Sidebar refresh interval for relative time ---
  sidebarRefreshInterval = setInterval(() => {
    sidebarProvider.refresh();
  }, SIDEBAR_REFRESH_INTERVAL_MS);

  context.subscriptions.push({
    dispose: () => clearInterval(sidebarRefreshInterval),
  });
}

async function migrateGistId(context: vscode.ExtensionContext): Promise<void> {
  const stateId = context.globalState.get<string>(STATE_KEY_GIST_ID, '');
  if (stateId) {
    return;
  }
  const configId = vscode.workspace.getConfiguration().get<string>(CONFIG_KEY_GIST_ID, '');
  if (configId) {
    await context.globalState.update(STATE_KEY_GIST_ID, configId);
  }
}

function isAutoUploadEnabled(): boolean {
  return vscode.workspace.getConfiguration().get<boolean>(CONFIG_KEY_AUTO_UPLOAD, false);
}

function scheduleAutoSync(
  context: vscode.ExtensionContext,
  gistService: GistService,
  sidebarProvider: SidebarProvider,
): void {
  if (autoSyncTimer !== undefined) {
    clearTimeout(autoSyncTimer);
  }
  autoSyncTimer = setTimeout(async () => {
    try {
      await withSyncLock(() => backup(context, gistService));
      sidebarProvider.refresh();
    } catch (err) {
      if ((err as Error).message !== 'Sync in progress') {
        vscode.window.showWarningMessage(
          `Antigravity Sync: Auto-upload failed — ${(err as Error).message}`,
        );
      }
    }
  }, AUTO_SYNC_DEBOUNCE_MS);
}

export function deactivate(): void {
  if (autoSyncTimer !== undefined) {
    clearTimeout(autoSyncTimer);
  }
  if (sidebarRefreshInterval !== undefined) {
    clearInterval(sidebarRefreshInterval);
  }
}
