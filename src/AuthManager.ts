import * as vscode from 'vscode';
import * as https from 'https';
import { SECRET_KEY_PAT } from './constants';
import { AuthState } from './types';

export class AuthManager {
  private readonly _onDidChangeAuth = new vscode.EventEmitter<AuthState>();
  readonly onDidChangeAuth = this._onDidChangeAuth.event;

  private _accountInfoCache: { username: string } | null = null;
  private readonly _sessionListener: vscode.Disposable;

  constructor(private readonly context: vscode.ExtensionContext) {
    this._sessionListener = vscode.authentication.onDidChangeSessions((e) => {
      if (e.provider.id === 'github') {
        this._accountInfoCache = null;
        this.checkAndEmitAuthState();
      }
    });
  }

  async isLoggedIn(): Promise<boolean> {
    try {
      const session = await vscode.authentication.getSession('github', ['gist'], {
        createIfNone: false,
      });
      return session !== undefined;
    } catch {
      return false;
    }
  }

  async getToken(): Promise<string> {
    try {
      const session = await vscode.authentication.getSession('github', ['gist'], {
        createIfNone: false,
      });
      if (session) {
        return session.accessToken;
      }
    } catch {
      // Built-in provider unavailable — fall through to PAT
    }

    const pat = await this.context.secrets.get(SECRET_KEY_PAT);
    if (pat) {
      return pat;
    }

    const session = await vscode.authentication.getSession('github', ['gist'], {
      createIfNone: true,
    });
    return session.accessToken;
  }

  async login(): Promise<void> {
    const session = await vscode.authentication.getSession('github', ['gist'], {
      createIfNone: true,
    });
    const info = await this.getAccountInfo();
    this._onDidChangeAuth.fire({ logged: true, username: info.username });
    vscode.window.showInformationMessage(
      `Antigravity Sync: Signed in as ${session.account.label}.`,
    );
  }

  async logout(): Promise<void> {
    await this.context.secrets.delete(SECRET_KEY_PAT);
    this._accountInfoCache = null;
    this._onDidChangeAuth.fire({ logged: false });
    vscode.window.showInformationMessage(
      'Antigravity Sync: Stored PAT cleared. To fully sign out of GitHub, use the Accounts menu.',
    );
  }

  async getAccountInfo(): Promise<{ username: string }> {
    if (this._accountInfoCache) {
      return this._accountInfoCache;
    }

    const token = await this.getToken();
    const info = await this.fetchUser(token);
    this._accountInfoCache = info;
    return info;
  }

  dispose(): void {
    this._sessionListener.dispose();
    this._onDidChangeAuth.dispose();
  }

  private async checkAndEmitAuthState(): Promise<void> {
    const loggedIn = await this.isLoggedIn();
    if (loggedIn) {
      try {
        const info = await this.getAccountInfo();
        this._onDidChangeAuth.fire({ logged: true, username: info.username });
      } catch {
        this._onDidChangeAuth.fire({ logged: false });
      }
    } else {
      this._onDidChangeAuth.fire({ logged: false });
    }
  }

  private fetchUser(token: string): Promise<{ username: string }> {
    return new Promise((resolve, reject) => {
      const req = https.request(
        {
          hostname: 'api.github.com',
          path: '/user',
          method: 'GET',
          headers: {
            Authorization: `token ${token}`,
            'User-Agent': 'antigravity-sync-vscode-extension',
            Accept: 'application/vnd.github+json',
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            if ((res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 300) {
              try {
                const user = JSON.parse(data) as { login: string };
                resolve({ username: user.login });
              } catch {
                reject(new Error('Failed to parse GitHub user response'));
              }
            } else {
              reject(new Error(`Failed to fetch GitHub user: HTTP ${res.statusCode}`));
            }
          });
        },
      );
      req.on('error', (err) => reject(new Error(`Network error fetching user: ${err.message}`)));
      req.end();
    });
  }
}
