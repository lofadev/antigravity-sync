import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { AuthManager } from './AuthManager';
import { GistBrowser } from './GistBrowser';
import { GistService } from './GistService';
import { GIST_DESCRIPTION, SYNC_METADATA_FILE, STATE_KEY_GIST_ID } from './constants';
import { WebviewMessage, ExtensionMessage, GistFiles } from './types';

export class WebviewProvider {
  private _panel: vscode.WebviewPanel | undefined;
  private readonly _authListener: vscode.Disposable;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly authManager: AuthManager,
    private readonly gistBrowser: GistBrowser,
    private readonly gistService: GistService,
    private readonly isSyncing: () => boolean,
    private readonly onGistChanged: () => void,
  ) {
    this._authListener = this.authManager.onDidChangeAuth((state) => {
      if (!state.logged) {
        this._panel?.dispose();
      }
    });
  }

  show(): void {
    if (this._panel) {
      this._panel.reveal();
      return;
    }

    this._panel = vscode.window.createWebviewPanel(
      'antigravitySyncSettings',
      'Antigravity Sync Settings',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [
          vscode.Uri.file(path.join(this.context.extensionPath, 'dist', 'webview')),
        ],
      },
    );

    this._panel.webview.html = this.getHtml(this._panel.webview);

    this._panel.webview.onDidReceiveMessage(
      (message: WebviewMessage) => this.handleMessage(message),
      undefined,
      this.context.subscriptions,
    );

    this._panel.onDidDispose(() => {
      this._panel = undefined;
    });
  }

  dispose(): void {
    this._panel?.dispose();
    this._authListener.dispose();
  }

  private post(message: ExtensionMessage): void {
    this._panel?.webview.postMessage(message);
  }

  private isValidGistId(id: string): boolean {
    return /^[a-f0-9]{20,32}$/i.test(id);
  }

  private async handleMessage(message: WebviewMessage): Promise<void> {
    switch (message.type) {
      case 'fetchGists':
        await this.handleFetchGists();
        break;
      case 'fetchGistContent':
        await this.handleFetchGistContent(message.gistId);
        break;
      case 'selectGist':
        await this.handleSelectGist(message.gistId);
        break;
      case 'createGist':
        await this.handleCreateGist();
        break;
      case 'cancel':
        this._panel?.dispose();
        break;
    }
  }

  private async handleFetchGists(): Promise<void> {
    try {
      const gists = await this.gistBrowser.listGists();
      const currentGistId = this.context.globalState.get<string>(STATE_KEY_GIST_ID, '');
      this.post({ type: 'gistList', gists, currentGistId });
    } catch (err) {
      this.post({ type: 'error', source: 'fetchGists', message: (err as Error).message });
    }
  }

  private async handleFetchGistContent(gistId: string): Promise<void> {
    if (!this.isValidGistId(gistId)) {
      this.post({ type: 'error', source: 'fetchGistContent', message: 'Invalid Gist ID.' });
      return;
    }
    try {
      const content = await this.gistBrowser.getGistContent(gistId);
      this.post({ type: 'gistContent', content });
    } catch (err) {
      this.post({ type: 'error', source: 'fetchGistContent', message: (err as Error).message });
    }
  }

  private async handleSelectGist(gistId: string): Promise<void> {
    if (!this.isValidGistId(gistId)) {
      this.post({ type: 'error', source: 'selectGist', message: 'Invalid Gist ID.' });
      return;
    }
    if (this.isSyncing()) {
      this.post({ type: 'error', source: 'selectGist', message: 'Sync in progress. Please wait.' });
      return;
    }

    await this.context.globalState.update(STATE_KEY_GIST_ID, gistId);
    this.onGistChanged();
    this._panel?.dispose();
  }

  private async handleCreateGist(): Promise<void> {
    try {
      const files: GistFiles = {
        [SYNC_METADATA_FILE]: {
          content: JSON.stringify({ lastSyncTimestamp: 0, version: '1' }, null, 2),
        },
      };
      const gistId = await this.gistService.createGist(files, GIST_DESCRIPTION);
      await this.context.globalState.update(STATE_KEY_GIST_ID, gistId);
      this.post({ type: 'gistCreated', gistId });
      this.onGistChanged();
    } catch (err) {
      this.post({ type: 'error', source: 'createGist', message: (err as Error).message });
    }
  }

  private getHtml(webview: vscode.Webview): string {
    const distWebview = path.join(this.context.extensionPath, 'dist', 'webview');
    const styleUri = webview.asWebviewUri(vscode.Uri.file(path.join(distWebview, 'style.css')));
    const scriptUri = webview.asWebviewUri(vscode.Uri.file(path.join(distWebview, 'main.js')));
    const nonce = getNonce();

    const htmlPath = path.join(distWebview, 'index.html');
    let html = fs.readFileSync(htmlPath, 'utf-8');

    html = html
      .replace(/\{\{cspSource\}\}/g, webview.cspSource)
      .replace(/\{\{nonce\}\}/g, nonce)
      .replace(/\{\{styleUri\}\}/g, styleUri.toString())
      .replace(/\{\{scriptUri\}\}/g, scriptUri.toString());

    return html;
  }
}

function getNonce(): string {
  return require('crypto').randomBytes(16).toString('hex');
}
