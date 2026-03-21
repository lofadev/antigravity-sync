import * as https from 'https';

export class GitHubApiClient {
  constructor(private readonly tokenProvider: () => Promise<string>) {}

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    return this.requestWithRetry<T>(method, path, body, 3);
  }

  private async requestWithRetry<T>(
    method: string,
    path: string,
    body: unknown,
    attemptsLeft: number,
  ): Promise<T> {
    const token = await this.tokenProvider();
    const headers: Record<string, string> = {
      Authorization: `token ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'antigravity-sync-vscode-extension',
      Accept: 'application/vnd.github+json',
    };

    return new Promise((resolve, reject) => {
      const payload = body ? JSON.stringify(body) : undefined;
      const options: https.RequestOptions = {
        hostname: 'api.github.com',
        path,
        method,
        headers: {
          ...headers,
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          const status = res.statusCode ?? 0;

          if (status === 401) {
            return reject(new Error('GitHub authentication failed (401). Check your token or login again.'));
          }
          if (status === 403) {
            return reject(new Error('GitHub API rate limit exceeded (403). Please try again later.'));
          }
          if (status === 404) {
            return reject(new Error('Gist not found (404). It may have been deleted. Run Upload to create a new one.'));
          }
          if (status >= 200 && status < 300) {
            try {
              resolve(JSON.parse(data) as T);
            } catch {
              resolve(data as unknown as T);
            }
            return;
          }

          if (status >= 500 && attemptsLeft > 1) {
            const delay = (4 - attemptsLeft) * 1000;
            setTimeout(() => {
              this.requestWithRetry<T>(method, path, body, attemptsLeft - 1).then(resolve, reject);
            }, delay);
            return;
          }

          reject(new Error(`GitHub API error: HTTP ${status}\n${data}`));
        });
      });

      req.on('error', (err) => {
        if (attemptsLeft > 1) {
          const delay = (4 - attemptsLeft) * 1000;
          setTimeout(() => {
            this.requestWithRetry<T>(method, path, body, attemptsLeft - 1).then(resolve, reject);
          }, delay);
        } else {
          reject(new Error(`Network error: ${err.message}`));
        }
      });

      if (payload) {
        req.write(payload);
      }
      req.end();
    });
  }
}
