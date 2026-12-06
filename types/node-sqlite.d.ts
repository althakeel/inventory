// Minimal typings for Node's built-in SQLite module (node:sqlite), available in
// Node 22.5+. The installed @types/node (v20) does not include it yet.
declare module "node:sqlite" {
  export interface StatementSync {
    run(...params: unknown[]): unknown;
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
  }

  export class DatabaseSync {
    constructor(path: string, options?: { open?: boolean; readOnly?: boolean });
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
