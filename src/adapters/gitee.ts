import axios from "axios";
import { StorageAdapter, StorageFile, GiteeAdapterOptions } from "../types.js";

export class GiteeAdapter implements StorageAdapter {
    private baseUrl = "https://gitee.com/api/v5";

    constructor(private options: GiteeAdapterOptions) {
        if (!options.token) throw new Error("Gitee access token zorunlu");
    }

    async read(path?: string): Promise<StorageFile> {
        const { owner, repo, path: defaultPath, branch = "master" } = this.options;
        const targetPath = path || defaultPath;
        const url = `${this.baseUrl}/repos/${owner}/${repo}/contents/${targetPath}`;

        try {
            const res = await axios.get(url, {
                params: {
                    access_token: this.options.token,
                    ref: branch,
                },
            });

            const { content, sha } = res.data;
            const decoded = Buffer.from(content, "base64").toString("utf-8");

            return { content: decoded, sha };
        } catch (err: any) {
            if (err.response && err.response.status === 404) {
                return { content: "{}", sha: "" };
            }
            throw err;
        }
    }

    async write(
        content: string,
        options: { path?: string; sha?: string; message: string },
    ): Promise<{ sha: string }> {
        const { owner, repo, path: defaultPath, branch = "master" } = this.options;
        const targetPath = options.path || defaultPath;
        const url = `${this.baseUrl}/repos/${owner}/${repo}/contents/${targetPath}`;

        const base64Content = Buffer.from(content).toString("base64");

        const res = await axios.put(url, {
            access_token: this.options.token,
            content: base64Content,
            message: options.message,
            sha: options.sha || undefined,
            branch,
        });

        return { sha: res.data.content.sha };
    }

    async delete(
        path: string,
        options: { sha: string; message: string },
    ): Promise<void> {
        const { owner, repo, branch = "master" } = this.options;
        const url = `${this.baseUrl}/repos/${owner}/${repo}/contents/${path}`;

        await axios.delete(url, {
            params: {
                access_token: this.options.token,
                sha: options.sha,
                message: options.message,
                branch,
            },
        });
    }

    async list(
        path: string,
    ): Promise<{ name: string; type: "file" | "dir"; sha: string }[]> {
        const { owner, repo, branch = "master" } = this.options;
        const url = `${this.baseUrl}/repos/${owner}/${repo}/contents/${path}`;

        const res = await axios.get(url, {
            params: {
                access_token: this.options.token,
                ref: branch,
            },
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
        await axios.get(`${this.baseUrl}/user`, {
            params: {
                access_token: this.options.token,
            },
        });
    }

    async disconnect(): Promise<void> {
        this.options.token = "";
    }
}
