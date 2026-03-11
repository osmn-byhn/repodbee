import axios from "axios";
import FormData from "form-data";
import { StorageAdapter, StorageFile, BitbucketAdapterOptions } from "../types.js";

export class BitbucketAdapter implements StorageAdapter {
    private baseUrl = "https://api.bitbucket.org/2.0";

    constructor(private options: BitbucketAdapterOptions) {
        if (!options.token) throw new Error("Bitbucket token (app password) zorunlu");
    }

    private get authHeaders() {
        return {
            Authorization: `Bearer ${this.options.token}`,
        };
    }

    async read(path?: string): Promise<StorageFile> {
        const { workspace, repoSlug, path: defaultPath, branch = "main" } = this.options;
        const targetPath = path || defaultPath;
        const url = `${this.baseUrl}/repositories/${workspace}/${repoSlug}/src/${branch}/${targetPath}`;

        try {
            const res = await axios.get(url, {
                headers: this.authHeaders,
                responseType: "text",
            });

            // Bitbucket direct GET returns raw content
            return { content: res.data, sha: "" };
        } catch (err: any) {
            if (err.response && err.response.status === 404) {
                return { content: "{}", sha: "" };
            }
            throw err;
        }
    }

    async write(
        content: string,
        options: { path?: string; message: string },
    ): Promise<{ sha: string }> {
        const { workspace, repoSlug, path: defaultPath, branch = "main" } = this.options;
        const targetPath = options.path || defaultPath;
        const url = `${this.baseUrl}/repositories/${workspace}/${repoSlug}/src`;

        const form = new FormData();
        form.append("message", options.message);
        form.append("branch", branch);
        form.append(targetPath, content);

        await axios.post(url, form, {
            headers: {
                ...this.authHeaders,
                ...form.getHeaders(),
            },
        });

        return { sha: "" };
    }

    async delete(path: string, options: { message: string }): Promise<void> {
        const {
            workspace,
            repoSlug,
            branch = "main",
        } = this.options;
        const url = `${this.baseUrl}/repositories/${workspace}/${repoSlug}/src`;

        const form = new FormData();
        form.append("message", options.message);
        form.append("branch", branch);
        form.append("files", path); // Deleting files in Bitbucket via src endpoint

        await axios.post(url, form, {
            headers: {
                ...this.authHeaders,
                ...form.getHeaders(),
            },
        });
    }

    async list(
        path: string,
    ): Promise<{ name: string; type: "file" | "dir"; sha: string }[]> {
        const { workspace, repoSlug, branch = "main" } = this.options;
        const url = `${this.baseUrl}/repositories/${workspace}/${repoSlug}/src/${branch}/${path}`;

        const res = await axios.get(url, {
            headers: this.authHeaders,
        });

        return res.data.values.map((item: any) => ({
            name: item.path.split("/").pop(),
            type: (item.type === "commit_directory" || item.type === "directory") ? "dir" : "file",
            sha: "",
        }));
    }

    async connect(): Promise<void> {
        await axios.get(`${this.baseUrl}/user`, {
            headers: this.authHeaders,
        });
    }

    async disconnect(): Promise<void> {
        this.options.token = "";
    }
}
