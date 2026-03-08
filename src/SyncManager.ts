import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';
import { GistService, GistFiles } from './GistService';
import { checkConflict } from './ConflictResolver';
import { GIST_DESCRIPTION, SYNC_METADATA_FILE, CONFIG_KEY_GIST_ID } from './constants';

const STATE_KEY_GIST_ID = 'antigravitySync.gistId';
const STATE_KEY_LAST_SYNC = 'antigravitySync.lastSyncTimestamp';

interface SyncMetadata {
  lastSyncTimestamp: number;
  version: string;
}

export function getUserConfigDir(): string {
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'Antigravity', 'User');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'User');
  }
  return path.join(os.homedir(), '.config', 'Antigravity', 'User');
}

async function readFileSafe(filePath: string): Promise<string> {
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch {
    return '{}';
  }
}

function getGistId(context: vscode.ExtensionContext): string {
  // Prefer globalState (set programmatically) over user-facing config
  const stateId = context.globalState.get<string>(STATE_KEY_GIST_ID, '');
  if (stateId) {
    return stateId;
  }
  return vscode.workspace.getConfiguration().get<string>(CONFIG_KEY_GIST_ID, '');
}

export async function backup(context: vscode.ExtensionContext, gistService: GistService): Promise<void> {
  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: 'Antigravity Sync: Uploading…', cancellable: false },
    async (progress) => {
      const configDir = getUserConfigDir();

      progress.report({ message: 'Reading local settings…' });
      const [settingsContent, keybindingsContent] = await Promise.all([
        readFileSafe(path.join(configDir, 'settings.json')),
        readFileSafe(path.join(configDir, 'keybindings.json')),
      ]);

      progress.report({ message: 'Collecting extensions…' });
      const extensions = vscode.extensions.all
        .filter((e) => !e.packageJSON.isBuiltin)
        .map((e) => e.id);

      const timestamp = Date.now();
      const metadata: SyncMetadata = { lastSyncTimestamp: timestamp, version: '1' };

      const files: GistFiles = {
        'settings.json': { content: settingsContent },
        'keybindings.json': { content: keybindingsContent },
        'extensions.json': { content: JSON.stringify({ extensions }, null, 2) },
        [SYNC_METADATA_FILE]: { content: JSON.stringify(metadata, null, 2) },
      };

      progress.report({ message: 'Syncing to GitHub Gist…' });
      let gistId = getGistId(context);
      if (gistId) {
        await gistService.updateGist(gistId, files);
      } else {
        gistId = await gistService.createGist(files, GIST_DESCRIPTION);
        await context.globalState.update(STATE_KEY_GIST_ID, gistId);
      }

      await context.globalState.update(STATE_KEY_LAST_SYNC, timestamp);
      vscode.window.showInformationMessage(`Antigravity Sync: Upload complete. Gist ID: ${gistId}`);
    },
  );
}

export async function restore(context: vscode.ExtensionContext, gistService: GistService): Promise<void> {
  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: 'Antigravity Sync: Downloading…', cancellable: false },
    async (progress) => {
      const gistId = getGistId(context);
      if (!gistId) {
        vscode.window.showErrorMessage(
          'Antigravity Sync: No Gist ID configured. Run Upload first to create a backup.',
        );
        return;
      }

      progress.report({ message: 'Fetching Gist…' });
      const gist = await gistService.getGist(gistId);

      const metadataFile = gist.files[SYNC_METADATA_FILE];
      if (!metadataFile) {
        vscode.window.showErrorMessage('Antigravity Sync: Gist is missing sync metadata. It may be corrupted.');
        return;
      }

      const cloudMetadata: SyncMetadata = JSON.parse(metadataFile.content);
      const localTimestamp = context.globalState.get<number>(STATE_KEY_LAST_SYNC, 0);

      progress.report({ message: 'Checking for conflicts…' });
      const resolution = await checkConflict(localTimestamp, cloudMetadata.lastSyncTimestamp);

      if (resolution === 'cancel') {
        return;
      }
      if (resolution === 'overwrite-cloud') {
        await backup(context, gistService);
        return;
      }

      // overwrite-local: write files and install extensions
      const configDir = getUserConfigDir();

      progress.report({ message: 'Writing settings…' });
      const writes: Promise<void>[] = [];

      if (gist.files['settings.json']) {
        writes.push(fs.writeFile(path.join(configDir, 'settings.json'), gist.files['settings.json'].content, 'utf-8'));
      }
      if (gist.files['keybindings.json']) {
        writes.push(
          fs.writeFile(path.join(configDir, 'keybindings.json'), gist.files['keybindings.json'].content, 'utf-8'),
        );
      }
      await Promise.all(writes);

      if (gist.files['extensions.json']) {
        progress.report({ message: 'Installing missing extensions…' });
        const { extensions } = JSON.parse(gist.files['extensions.json'].content) as { extensions: string[] };
        const installedIds = new Set(vscode.extensions.all.map((e) => e.id.toLowerCase()));
        for (const extId of extensions) {
          if (!installedIds.has(extId.toLowerCase())) {
            await vscode.commands.executeCommand('workbench.extensions.installExtension', extId);
          }
        }
      }

      await context.globalState.update(STATE_KEY_LAST_SYNC, cloudMetadata.lastSyncTimestamp);
      vscode.window.showInformationMessage('Antigravity Sync: Download complete. Restart may be required.');
    },
  );
}
