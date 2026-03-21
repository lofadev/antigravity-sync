import { GitHubApiClient } from './GitHubApiClient';
import { GistData, GistFiles } from './types';

export class GistService {
  constructor(private readonly apiClient: GitHubApiClient) {}

  async getGist(gistId: string): Promise<GistData> {
    return this.apiClient.request<GistData>('GET', `/gists/${gistId}`);
  }

  async createGist(files: GistFiles, description: string): Promise<string> {
    const body = { description, public: false, files };
    const result = await this.apiClient.request<GistData>('POST', '/gists', body);
    return result.id;
  }

  async updateGist(gistId: string, files: GistFiles): Promise<void> {
    await this.apiClient.request<GistData>('PATCH', `/gists/${gistId}`, { files });
  }
}
