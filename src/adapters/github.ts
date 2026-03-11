import { request } from "@octokit/request";
import { StorageAdapter, StorageFile, GitHubAdapterOptions } from "../types.js";

export class GitHubAdapter implements StorageAdapter {
    private auth: string;
    private baseUrl = "https://api.github.com";

    constructor(private options: GitHubAdapterOptions) {
        if (!options.token) throw new Error("GitHub token zorunlu");
        this.auth = `token ${options.token}`;
    }

    async read(path?: string): Promise<StorageFile> {
        const { owner, repo, path: defaultPath, branch = "main" } = this.options;
        const targetPath = path || defaultPath;
        try {
            const res = await request("GET /repos/{owner}/{repo}/contents/{path}", {
                baseUrl: this.baseUrl,
                headers: { authorization: this.auth },
                owner,
                repo,
                path: targetPath,
                ref: branch,
            });

            if (res.status !== 200) throw new Error("Dosya alınamadı");

            if (Array.isArray(res.data)) {
                throw new Error("Yol bir dizini işaret ediyor, dosya bekleniyordu.");
            }

            const data = res.data as any;
            if (!data.content) {
                throw new Error("Dosya içeriği bulunamadı veya bu bir dosya değil.");
            }

            const { content, sha } = data;
            const decoded = Buffer.from(content, "base64").toString("utf-8");

            return { content: decoded, sha };
        } catch (err: any) {
            if (err.status === 404) {
                return { content: "{}", sha: "" };
            }
            throw err;
        }
    }

    async write(
        content: string,
        options: { path?: string; sha?: string; message: string },
    ): Promise<{ sha: string }> {
        const { owner, repo, path: defaultPath, branch = "main" } = this.options;
        const targetPath = options.path || defaultPath;
        const base64Content = Buffer.from(content).toString("base64");

        const res = await request("PUT /repos/{owner}/{repo}/contents/{path}", {
            baseUrl: this.baseUrl,
            headers: { authorization: this.auth },
            owner,
            repo,
            path: targetPath,
            branch,
            message: options.message,
            content: base64Content,
            sha: options.sha || undefined,
        });

        if (!res.data.content?.sha) {
            throw new Error("GitHub'dan SHA alınamadı");
        }
        return { sha: res.data.content.sha };
    }

    async delete(
        path: string,
        options: { sha: string; message: string },
    ): Promise<void> {
        const { owner, repo, branch = "main" } = this.options;

        await request("DELETE /repos/{owner}/{repo}/contents/{path}", {
            baseUrl: this.baseUrl,
            headers: { authorization: this.auth },
            owner,
            repo,
            path,
            branch,
            message: options.message,
            sha: options.sha,
        });
    }

    async list(
        path: string,
    ): Promise<{ name: string; type: "file" | "dir"; sha: string }[]> {
        const { owner, repo, branch = "main" } = this.options;
        const res = await request("GET /repos/{owner}/{repo}/contents/{path}", {
            baseUrl: this.baseUrl,
            headers: { authorization: this.auth },
            owner,
            repo,
            path,
            ref: branch,
        });

        if (!Array.isArray(res.data)) {
            throw new Error("Yol bir dizin değil.");
        }

        return res.data.map((item: any) => ({
            name: item.name,
            type: item.type as "file" | "dir",
            sha: item.sha,
        }));
    }

    async connect(): Promise<void> {
        await request("GET /user", {
            baseUrl: this.baseUrl,
            headers: { authorization: this.auth },
        });
    }

    async disconnect(): Promise<void> {
        this.auth = "";
    }
}
