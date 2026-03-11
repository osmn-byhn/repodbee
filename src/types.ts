export type SchemaFieldType =
  | "string"
  | "number"
  | "boolean"
  | "object"
  | "array"
  | "date";

export interface SchemaField {
  type: SchemaFieldType;
  required?: boolean;
  default?: any;
}

export interface Schema {
  [key: string]: SchemaField;
}

export interface StorageFile {
  content: string;
  sha?: string;
}

export interface StorageAdapter {
  read(path?: string): Promise<StorageFile>;
  write(
    content: string,
    options: { path?: string; sha?: string; message: string },
  ): Promise<{ sha: string }>;
  delete(path: string, options: { sha: string; message: string }): Promise<void>;
  list(path: string): Promise<{ name: string; type: "file" | "dir"; sha: string }[]>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}

export interface JsonDb<T = any> {
  read(): Promise<T>;
  write(data: T, message?: string): Promise<{ sha: string }>;
  update(
    updater: (current: T) => T | Promise<T>,
    message?: string,
  ): Promise<{ sha: string }>;
  create(data: any, message?: string): Promise<any>;
  updateById(id: string, data: Partial<T>, message?: string): Promise<any>;
  deleteById(id: string, message?: string): Promise<{ success: boolean }>;
  getById(id: string): Promise<T | null>;
  get(query: any): Promise<T[]>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}

export interface JsonDbOptions<T = any> {
  adapter: StorageAdapter;
  path?: string;
  schema?: Schema;
  commitMessage?: (action: string) => string;
  directoryMode?: boolean;
  indexes?: string[];
}

export interface RepodbeeOptions {
  adapter: StorageAdapter;
  commitMessage?: (action: string) => string;
}

export interface Repodbee {
  collection<T = any>(path: string, schema?: Schema): JsonDb<T>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}

// GitHub specific options
export interface GitHubAdapterOptions {
  owner: string;
  repo: string;
  path: string;
  token: string;
  branch?: string;
}

// Bitbucket specific options
export interface BitbucketAdapterOptions {
  workspace: string;
  repoSlug: string;
  path: string;
  token: string; // App password or OAuth token
  branch?: string;
}

// Gitee specific options
export interface GiteeAdapterOptions {
  owner: string;
  repo: string;
  path: string;
  token: string; // Personal Access Token
  branch?: string;
}

// Codeberg/Gitea specific options
export interface CodebergAdapterOptions {
  owner: string;
  repo: string;
  path: string;
  token: string; // Personal Access Token
  branch?: string;
}

// GitLab specific options
export interface GitLabAdapterOptions {
  projectId: string | number;
  path: string;
  token: string; // Private Token or Personal Access Token
  branch?: string;
  baseUrl?: string; // For self-hosted GitLab instances
}
