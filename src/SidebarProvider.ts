import * as vscode from 'vscode';
import { AuthManager } from './AuthManager';
import { CONFIG_KEY_AUTO_UPLOAD, STATE_KEY_GIST_ID, STATE_KEY_LAST_SYNC } from './constants';

type ItemContext =
  | 'login'
  | 'sectionAccount'
  | 'sectionSyncStatus'
  | 'sectionActions'
  | 'sectionSettings'
  | 'username'
  | 'logout'
  | 'gistId'
  | 'lastSync'
  | 'upload'
  | 'download'
  | 'changeGist'
  | 'autoUpload';

class SyncTreeItem extends vscode.TreeItem {
  constructor(
    label: string,
    public readonly itemContext: ItemContext,
    collapsibleState: vscode.TreeItemCollapsibleState = vscode.TreeItemCollapsibleState.None,
  ) {
    super(label, collapsibleState);
    this.contextValue = itemContext;
  }
}

export class SidebarProvider implements vscode.TreeDataProvider<SyncTreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<SyncTreeItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
  private readonly _authListener: vscode.Disposable;

  private _isLoggedIn = false;
  private _username = '';

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly authManager: AuthManager,
  ) {
    this._authListener = this.authManager.onDidChangeAuth(async (state) => {
      this._isLoggedIn = state.logged;
      this._username = state.username ?? '';
      this.refresh();
    });
  }

  dispose(): void {
    this._authListener.dispose();
    this._onDidChangeTreeData.dispose();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  async initialize(): Promise<void> {
    this._isLoggedIn = await this.authManager.isLoggedIn();
    if (this._isLoggedIn) {
      try {
        const info = await this.authManager.getAccountInfo();
        this._username = info.username;
      } catch {
        this._username = '';
      }
    }
    this.refresh();
  }

  getTreeItem(element: SyncTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: SyncTreeItem): Promise<SyncTreeItem[]> {
    if (!this._isLoggedIn) {
      if (!element) {
        const loginItem = new SyncTreeItem('Login with GitHub', 'login');
        loginItem.command = {
          command: 'antigravity-sync.login',
          title: 'Login',
        };
        loginItem.iconPath = new vscode.ThemeIcon('lock');
        return [loginItem];
      }
      return [];
    }

    if (!element) {
      return [
        new SyncTreeItem('Account', 'sectionAccount', vscode.TreeItemCollapsibleState.Expanded),
        new SyncTreeItem('Sync Status', 'sectionSyncStatus', vscode.TreeItemCollapsibleState.Expanded),
        new SyncTreeItem('Actions', 'sectionActions', vscode.TreeItemCollapsibleState.Expanded),
        new SyncTreeItem('Settings', 'sectionSettings', vscode.TreeItemCollapsibleState.Expanded),
      ];
    }

    switch (element.itemContext) {
      case 'sectionAccount':
        return this.getAccountChildren();
      case 'sectionSyncStatus':
        return this.getSyncStatusChildren();
      case 'sectionActions':
        return this.getActionsChildren();
      case 'sectionSettings':
        return this.getSettingsChildren();
      default:
        return [];
    }
  }

  private getAccountChildren(): SyncTreeItem[] {
    const usernameItem = new SyncTreeItem(this._username || 'Unknown', 'username');
    usernameItem.iconPath = new vscode.ThemeIcon('account');

    const logoutItem = new SyncTreeItem('Logout', 'logout');
    logoutItem.command = {
      command: 'antigravity-sync.logout',
      title: 'Logout',
    };
    logoutItem.iconPath = new vscode.ThemeIcon('sign-out');

    return [usernameItem, logoutItem];
  }

  private getSyncStatusChildren(): SyncTreeItem[] {
    const gistId = this.context.globalState.get<string>(STATE_KEY_GIST_ID, '');
    const lastSync = this.context.globalState.get<number>(STATE_KEY_LAST_SYNC, 0);

    const gistLabel = gistId ? `Gist: ${gistId.substring(0, 8)}...` : 'No Gist selected';
    const gistItem = new SyncTreeItem(gistLabel, 'gistId');
    gistItem.iconPath = new vscode.ThemeIcon('gist');
    if (gistId) {
      gistItem.tooltip = `Full Gist ID: ${gistId}`;
    }

    const syncLabel = lastSync ? `Last sync: ${this.relativeTime(lastSync)}` : 'Never synced';
    const syncItem = new SyncTreeItem(syncLabel, 'lastSync');
    syncItem.iconPath = new vscode.ThemeIcon('history');
    if (lastSync) {
      syncItem.tooltip = `Last synced: ${new Date(lastSync).toLocaleString()}`;
    }

    return [gistItem, syncItem];
  }

  private getActionsChildren(): SyncTreeItem[] {
    const uploadItem = new SyncTreeItem('Upload Settings', 'upload');
    uploadItem.command = {
      command: 'antigravity-sync.upload',
      title: 'Upload',
    };
    uploadItem.iconPath = new vscode.ThemeIcon('cloud-upload');

    const downloadItem = new SyncTreeItem('Download Settings', 'download');
    downloadItem.command = {
      command: 'antigravity-sync.download',
      title: 'Download',
    };
    downloadItem.iconPath = new vscode.ThemeIcon('cloud-download');

    const changeGistItem = new SyncTreeItem('Change Gist...', 'changeGist');
    changeGistItem.command = {
      command: 'antigravity-sync.openSettings',
      title: 'Change Gist',
    };
    changeGistItem.iconPath = new vscode.ThemeIcon('gear');

    return [uploadItem, downloadItem, changeGistItem];
  }

  private getSettingsChildren(): SyncTreeItem[] {
    const autoUpload = vscode.workspace
      .getConfiguration()
      .get<boolean>(CONFIG_KEY_AUTO_UPLOAD, false);

    const autoUploadItem = new SyncTreeItem(
      `Auto Upload: ${autoUpload ? 'ON' : 'OFF'}`,
      'autoUpload',
    );
    autoUploadItem.command = {
      command: 'antigravity-sync.toggleAutoUpload',
      title: 'Toggle Auto Upload',
    };
    autoUploadItem.iconPath = new vscode.ThemeIcon(autoUpload ? 'check' : 'circle-slash');

    return [autoUploadItem];
  }

  private relativeTime(timestamp: number): string {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) {
      return 'just now';
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return `${minutes} min${minutes > 1 ? 's' : ''} ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    }
    const days = Math.floor(hours / 24);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  }
}
