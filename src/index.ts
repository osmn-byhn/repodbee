import { GitHubAdapter } from "./adapters/github.js";
import { GitLabAdapter } from "./adapters/gitlab.js";
import { BitbucketAdapter } from "./adapters/bitbucket.js";
import { GiteeAdapter } from "./adapters/gitee.js";
import { CodebergAdapter } from "./adapters/codeberg.js";
import type {
  JsonDb,
  JsonDbOptions,
  GitHubAdapterOptions,
  Schema,
  Repodbee,
  RepodbeeOptions,
} from "./types.js";

const DEFAULT_COMMIT_MSG = (action: string) => `chore: ${action} via repodbee`;

export function createJsonDb<T = any>(opts: JsonDbOptions<T>): JsonDb<T> {
  const { adapter, path, schema, commitMessage = DEFAULT_COMMIT_MSG } = opts;

  function validate(data: any) {
    if (!schema) return;

    for (const key in schema) {
      const config = schema[key];
      const value = data[key];

      if (config.required && (value === undefined || value === null)) {
        throw new Error(`Alan zorunlu: ${key}`);
      }

      if (value !== undefined && value !== null) {
        const actualType = Array.isArray(value) ? "array" : typeof value;
        if (config.type === "date") {
          if (isNaN(Date.parse(value))) {
            throw new Error(`Geçersiz tarih formatı: ${key}`);
          }
        } else if (actualType !== config.type) {
          throw new Error(
            `Tip hatası: ${key} alanı '${config.type}' bekliyor, ancak '${actualType}' geldi`,
          );
        }
      }
    }
  }

  function applyDefaults(data: any): T {
    if (!schema) return data;
    const result = { ...data };

    for (const key in schema) {
      const config = schema[key];
      if (
        (result[key] === undefined || result[key] === null) &&
        config.default !== undefined
      ) {
        result[key] =
          typeof config.default === "function"
            ? config.default()
            : config.default;
      }
    }

    return result as T;
  }

  async function read(): Promise<T> {
    const { content } = await adapter.read(path);
    try {
      const decoded =
        content === "{}" ? applyDefaults({}) : JSON.parse(content);
      return decoded as T;
    } catch {
      throw new Error("JSON parse hatası – dosya bozulmuş olabilir");
    }
  }

  async function write(data: T, customMsg?: string): Promise<{ sha: string }> {
    validate(data);
    const finalData = applyDefaults(data);
    const content = JSON.stringify(finalData, null, 2);

    const { sha: currentSha } = await adapter.read(path);
    const msg = customMsg || commitMessage("update");

    return adapter.write(content, {
      path,
      sha: currentSha || undefined,
      message: msg,
    });
  }

  async function update(
    updater: (current: T) => T | Promise<T>,
    message?: string,
  ): Promise<{ sha: string }> {
    const current = await read();
    const next = await updater(current);
    return write(next, message);
  }

  return { read, write, update };
}

export function createRepodbee(opts: RepodbeeOptions): Repodbee {
  const { adapter, commitMessage } = opts;

  return {
    collection<T = any>(path: string, schema?: Schema): JsonDb<T> {
      return createJsonDb<T>({ adapter, path, schema, commitMessage });
    },
  };
}

/**
 * Backward compatible wrapper for GitHub.
 */
export function createGhJsonDb<T = any>(
  opts: GitHubAdapterOptions & { schema?: Schema },
): JsonDb<T> {
  const { schema, ...ghOpts } = opts;
  const adapter = new GitHubAdapter(ghOpts);
  return createJsonDb<T>({ adapter, schema });
}

export * from "./types.js";
export {
  GitHubAdapter,
  GitLabAdapter,
  BitbucketAdapter,
  GiteeAdapter,
  CodebergAdapter,
};
