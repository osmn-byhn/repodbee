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
}
