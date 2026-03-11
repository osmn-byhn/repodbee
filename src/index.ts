import { GitHubAdapter } from "./adapters/github.js";
import { GitLabAdapter } from "./adapters/gitlab.js";
import { BitbucketAdapter } from "./adapters/bitbucket.js";
import { GiteeAdapter } from "./adapters/gitee.js";
import { CodebergAdapter } from "./adapters/codeberg.js";
import { validate, applyDefaults, CollectionManager } from "./core/collection.js";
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
  const {
    adapter,
    path = "db.json",
    schema,
    commitMessage = DEFAULT_COMMIT_MSG,
    directoryMode = false,
    indexes = [],
  } = opts;

  const indexPath = directoryMode ? `${path}/_index.json` : path;

  async function read(): Promise<T> {
    if (directoryMode) {
      const files = await adapter.list(path);
      const dataFiles = files.filter(
        (f) =>
          f.type === "file" && f.name.endsWith(".json") && f.name !== "_index.json",
      );

      const items = await Promise.all(
        dataFiles.map(async (f) => {
          const { content } = await adapter.read(`${path}/${f.name}`);
          return JSON.parse(content);
        }),
      );
      return items as any;
    }

    const { content } = await adapter.read(path);
    try {
      if (content === "{}" || content === "") {
        return applyDefaults({}, schema) as T;
      }
      return JSON.parse(content);
    } catch {
      throw new Error("JSON parse hatası – dosya bozulmuş olabilir");
    }
  }

  async function write(data: T, customMsg?: string): Promise<{ sha: string }> {
    if (directoryMode) {
      throw new Error(
        "Directory mode'da tüm koleksiyonu tek seferde yazamazsınız. create veya updateById kullanın.",
      );
    }

    validate(data, schema);
    const finalData = applyDefaults(data, schema);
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

  async function getIndex(): Promise<any[]> {
    if (!directoryMode) return [];
    try {
      const { content } = await adapter.read(indexPath);
      return JSON.parse(content);
    } catch {
      return [];
    }
  }

  async function updateIndex(
    item: any,
    action: "add" | "update" | "delete",
  ): Promise<void> {
    if (!directoryMode || indexes.length === 0) return;

    const indexData = await getIndex();
    const indexEntry = { _id: item._id };
    indexes.forEach((field) => {
      (indexEntry as any)[field] = item[field];
    });

    let nextIndex;
    if (action === "add") {
      nextIndex = [...indexData, indexEntry];
    } else if (action === "update") {
      nextIndex = indexData.map((i) => (i._id === item._id ? indexEntry : i));
    } else {
      nextIndex = indexData.filter((i) => i._id !== item._id);
    }

    const { sha } = await adapter.read(indexPath);
    await adapter.write(JSON.stringify(nextIndex, null, 2), {
      path: indexPath,
      sha: sha || undefined,
      message: commitMessage("index update"),
    });
  }

  async function create(data: any, customMsg?: string): Promise<any> {
    const finalItem = CollectionManager.createItem(data, schema) as any;

    if (directoryMode) {
      const itemPath = `${path}/${finalItem._id}.json`;
      await adapter.write(JSON.stringify(finalItem, null, 2), {
        path: itemPath,
        message: customMsg || commitMessage("create"),
      });
      await updateIndex(finalItem, "add");
      return finalItem;
    }

    const current = await read();
    const collection = Array.isArray(current) ? current : [];
    (collection as any).push(finalItem);
    await write(collection as T, customMsg || commitMessage("create"));

    return finalItem;
  }

  async function updateById(
    id: string,
    data: Partial<T>,
    customMsg?: string,
  ): Promise<any> {
    if (directoryMode) {
      const itemPath = `${path}/${id}.json`;
      const { content, sha } = await adapter.read(itemPath);
      const currentItem = JSON.parse(content);

      const updatedItem = CollectionManager.updateItem(
        id,
        currentItem,
        data,
        schema,
      );

      await adapter.write(JSON.stringify(updatedItem, null, 2), {
        path: itemPath,
        sha,
        message: customMsg || commitMessage("update"),
      });
      await updateIndex(updatedItem, "update");
      return updatedItem;
    }

    const current = await read();
    if (!Array.isArray(current)) {
      throw new Error("Veritabanı bir koleksiyon (array) değil.");
    }

    const index = current.findIndex((item: any) => item._id === id);
    if (index === -1) {
      throw new Error(`Belge bulunamadı: ${id}`);
    }

    const updatedItem = CollectionManager.updateItem(
      id,
      current[index],
      data,
      schema,
    );

    current[index] = updatedItem;
    await write(current as T, customMsg || commitMessage("update"));

    return updatedItem;
  }

  async function deleteById(
    id: string,
    customMsg?: string,
  ): Promise<{ success: boolean }> {
    if (directoryMode) {
      const itemPath = `${path}/${id}.json`;
      const { sha } = await adapter.read(itemPath);
      await adapter.delete(itemPath, {
        sha: sha!,
        message: customMsg || commitMessage("delete"),
      });
      await updateIndex({ _id: id }, "delete");
      return { success: true };
    }

    const current = await read();
    if (!Array.isArray(current)) {
      throw new Error("Veritabanı bir koleksiyon (array) değil.");
    }

    const initialLength = current.length;
    const filtered = current.filter((item: any) => item._id !== id);

    if (filtered.length === initialLength) {
      throw new Error(`Belge bulunamadı: ${id}`);
    }

    await write(filtered as T, customMsg || commitMessage("delete"));
    return { success: true };
  }

  async function getById(id: string): Promise<T | null> {
    if (directoryMode) {
      try {
        const { content } = await adapter.read(`${path}/${id}.json`);
        return JSON.parse(content);
      } catch {
        return null;
      }
    }
    const current = await read();
    if (Array.isArray(current)) {
      return current.find((item: any) => item._id === id) || null;
    }
    return null;
  }

  async function get(query: any): Promise<T[]> {
    if (directoryMode && indexes.length > 0) {
      const indexData = await getIndex();
      const filteredIds = indexData
        .filter((i) => CollectionManager.matches(i, query))
        .map((i) => i._id);

      const items = await Promise.all(
        filteredIds.map(async (id) => {
          const { content } = await adapter.read(`${path}/${id}.json`);
          return JSON.parse(content);
        }),
      );
      return items as any;
    }

    const current = await read();
    if (Array.isArray(current)) {
      return current.filter((item: any) => CollectionManager.matches(item, query));
    }
    return [];
  }

  async function connect(): Promise<void> {
    await adapter.connect();
  }

  async function disconnect(): Promise<void> {
    await adapter.disconnect();
  }

  return {
    read,
    write,
    update,
    create,
    updateById,
    deleteById,
    getById,
    get,
    connect,
    disconnect,
  };
}

export function createRepodbee(opts: RepodbeeOptions): Repodbee {
  const { adapter, commitMessage } = opts;

  return {
    collection<T = any>(path: string, schema?: Schema): JsonDb<T> {
      return createJsonDb<T>({ adapter, path, schema, commitMessage });
    },
    async connect(): Promise<void> {
      await adapter.connect();
    },
    async disconnect(): Promise<void> {
      await adapter.disconnect();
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
