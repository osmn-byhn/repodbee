import axios from "axios";
import { StorageAdapter, StorageFile, GitLabAdapterOptions } from "../types.js";

export class GitLabAdapter implements StorageAdapter {
    private baseUrl: string;

    constructor(private options: GitLabAdapterOptions) {
        if (!options.token) throw new Error("GitLab private token zorunlu");
        this.baseUrl = (options.baseUrl || "https://gitlab.com").replace(/\/$/, "") + "/api/v4";
    }

    async read(path?: string): Promise<StorageFile> {
        const { projectId, path: defaultPath, branch = "main" } = this.options;
        const targetPath = path || defaultPath;
        const encodedPath = encodeURIComponent(targetPath);
        const url = `${this.baseUrl}/projects/${projectId}/repository/files/${encodedPath}`;

        try {
            const res = await axios.get(url, {
                headers: {
                    "PRIVATE-TOKEN": this.options.token,
                },
                params: {
                    ref: branch,
                },
            });

            const { content, last_commit_id } = res.data;
            const decoded = Buffer.from(content, "base64").toString("utf-8");

            return { content: decoded, sha: last_commit_id };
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
        const { projectId, path: defaultPath, branch = "main" } = this.options;
        const targetPath = options.path || defaultPath;
        const encodedPath = encodeURIComponent(targetPath);
        const url = `${this.baseUrl}/projects/${projectId}/repository/files/${encodedPath}`;

        const res = await axios.put(
            url,
            {
                branch,
                content,
                commit_message: options.message,
                last_commit_id: options.sha || undefined,
            },
            {
                headers: {
                    "PRIVATE-TOKEN": this.options.token,
                },
            },
        );

        return { sha: res.data.commit_id };
    }

    async delete(
        path: string,
        options: { sha: string; message: string },
    ): Promise<void> {
        const { projectId, branch = "main" } = this.options;
        const encodedPath = encodeURIComponent(path);
        const url = `${this.baseUrl}/projects/${projectId}/repository/files/${encodedPath}`;

        await axios.delete(url, {
            data: {
                branch,
                commit_message: options.message,
                last_commit_id: options.sha,
            },
            headers: {
                "PRIVATE-TOKEN": this.options.token,
            },
        });
    }

    async list(
        path: string,
    ): Promise<{ name: string; type: "file" | "dir"; sha: string }[]> {
        const { projectId, branch = "main" } = this.options;
        const url = `${this.baseUrl}/projects/${projectId}/repository/tree`;

        const res = await axios.get(url, {
            params: {
                path,
                ref: branch,
            },
            headers: {
                "PRIVATE-TOKEN": this.options.token,
            },
        });

        return res.data.map((item: any) => ({
            name: item.name,
            type: item.type === "tree" ? "dir" : "file",
            sha: item.id,
        }));
    }

    async connect(): Promise<void> {
        await axios.get(`${this.baseUrl}/user`, {
            headers: {
                "PRIVATE-TOKEN": this.options.token,
            },
        });
    }

    async disconnect(): Promise<void> {
        this.options.token = "";
    }
}
