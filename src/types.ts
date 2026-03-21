export type GistFiles = Record<string, { content: string }>;

export interface GistData {
  id: string;
  description: string;
  created_at?: string;
  updated_at?: string;
  files: Record<string, { filename: string; content: string }>;
}

export interface GistSummary {
  id: string;
  description: string;
  fileCount: number;
  createdAt: string;
  updatedAt: string;
  isAntigravity: boolean;
}

export interface GistDetail {
  id: string;
  description: string;
  createdAt: string;
  files: Record<string, { filename: string; content: string }>;
}

export interface AuthState {
  logged: boolean;
  username?: string;
}

// Messages from Webview to Extension
export type WebviewMessage =
  | { type: 'fetchGists' }
  | { type: 'fetchGistContent'; gistId: string }
  | { type: 'selectGist'; gistId: string }
  | { type: 'createGist' }
  | { type: 'cancel' };

// Messages from Extension to Webview
export type ExtensionMessage =
  | { type: 'gistList'; gists: GistSummary[]; currentGistId: string }
  | { type: 'gistContent'; content: GistDetail }
  | { type: 'gistCreated'; gistId: string }
  | { type: 'error'; source: 'fetchGists' | 'fetchGistContent' | 'createGist' | 'selectGist'; message: string };
