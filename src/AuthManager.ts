import * as vscode from 'vscode';
import { SECRET_KEY_PAT } from './constants';

export async function getToken(context: vscode.ExtensionContext): Promise<string> {
  // Primary: VS Code built-in GitHub auth provider
  try {
    const session = await vscode.authentication.getSession('github', ['gist'], { createIfNone: false });
    if (session) {
      return session.accessToken;
    }
  } catch {
    // Built-in provider unavailable — fall through to PAT
  }

  // Fallback: manually stored PAT
  const pat = await context.secrets.get(SECRET_KEY_PAT);
  if (pat) {
    return pat;
  }

  // Neither available — prompt for OAuth
  const session = await vscode.authentication.getSession('github', ['gist'], { createIfNone: true });
  return session.accessToken;
}

export async function login(): Promise<void> {
  const session = await vscode.authentication.getSession('github', ['gist'], { createIfNone: true });
  vscode.window.showInformationMessage(`Antigravity Sync: Signed in as ${session.account.label}.`);
}

export async function logout(context: vscode.ExtensionContext): Promise<void> {
  await context.secrets.delete(SECRET_KEY_PAT);
  vscode.window.showInformationMessage('Antigravity Sync: Stored PAT cleared. To fully sign out of GitHub, use the Accounts menu.');
}
