// Vitest 环境兼容层：只影响测试环境，不参与运行时代码。
//
// 背景：Node 26 默认暴露实验性全局 `localStorage`；未提供 `--localstorage-file` 时它的值是 `undefined`
// 并打印 "ExperimentalWarning: localStorage is not available because --localstorage-file was not provided"。
// Vitest 的 jsdom 环境在把 window 上的全局注入 globalThis 时会跳过已存在的键，
// 于是 jsdom 里可用的 Storage 被 Node 的空实现顶掉，测试里的 `localStorage.clear()` 直接抛
// "TypeError: Cannot read properties of undefined (reading 'clear')"（Node 22 无此全局，不会触发）。
//
// 处理：仅当全局 `localStorage` 不可用时补一个内存版 Storage，语义按 Web Storage 规范实现最常用部分；
// 已经可用时（Node 22 的 jsdom、或显式传了 --localstorage-file）完全不改动。

class MemoryStorage implements Storage {
  #data = new Map<string, string>();

  get length(): number {
    return this.#data.size;
  }

  clear(): void {
    this.#data.clear();
  }

  getItem(key: string): string | null {
    const value = this.#data.get(String(key));
    return value === undefined ? null : value;
  }

  key(index: number): string | null {
    return [...this.#data.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.#data.delete(String(key));
  }

  setItem(key: string, value: string): void {
    this.#data.set(String(key), String(value));
  }
}

function isUsableStorage(candidate: unknown): boolean {
  try {
    return (
      typeof candidate === "object" &&
      candidate !== null &&
      typeof (candidate as Storage).getItem === "function" &&
      typeof (candidate as Storage).setItem === "function"
    );
  } catch {
    // 某些实现（例如 jsdom 的不透明源）在取值时就抛 SecurityError，同样视为不可用。
    return false;
  }
}

function installMemoryStorage(name: "localStorage" | "sessionStorage"): void {
  let current: unknown;
  try {
    current = (globalThis as unknown as Record<string, unknown>)[name];
  } catch {
    current = undefined;
  }
  if (isUsableStorage(current)) return;
  Object.defineProperty(globalThis, name, {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
  });
}

installMemoryStorage("localStorage");
installMemoryStorage("sessionStorage");
