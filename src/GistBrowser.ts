import { GitHubApiClient } from './GitHubApiClient';
import { GIST_PER_PAGE, GIST_MAX_PAGES, SYNC_METADATA_FILE } from './constants';
import { GistSummary, GistDetail } from './types';

interface GitHubGist {
  id: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  files: Record<string, { filename: string }>;
}

interface GitHubGistFull {
  id: string;
  description: string | null;
  created_at: string;
  files: Record<string, { filename: string; content: string }>;
}

export class GistBrowser {
  constructor(private readonly apiClient: GitHubApiClient) {}

  async listGists(): Promise<GistSummary[]> {
    const allGists: GistSummary[] = [];

    for (let page = 1; page <= GIST_MAX_PAGES; page++) {
      const gists = await this.apiClient.request<GitHubGist[]>(
        'GET',
        `/gists?per_page=${GIST_PER_PAGE}&page=${page}`,
      );

      for (const gist of gists) {
        allGists.push({
          id: gist.id,
          description: gist.description ?? '',
          fileCount: Object.keys(gist.files).length,
          createdAt: gist.created_at,
          updatedAt: gist.updated_at,
          isAntigravity: this.isAntigravityGist(gist),
        });
      }

      if (gists.length < GIST_PER_PAGE) {
        break;
      }
    }

    return allGists.sort((a, b) => {
      if (a.isAntigravity !== b.isAntigravity) {
        return a.isAntigravity ? -1 : 1;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }

  async getGistContent(gistId: string): Promise<GistDetail> {
    const gist = await this.apiClient.request<GitHubGistFull>('GET', `/gists/${gistId}`);
    return {
      id: gist.id,
      description: gist.description ?? '',
      createdAt: gist.created_at,
      files: gist.files,
    };
  }

  private isAntigravityGist(gist: GitHubGist): boolean {
    if (gist.description && gist.description.includes('Antigravity Sync')) {
      return true;
    }
    return SYNC_METADATA_FILE in gist.files;
  }
}
