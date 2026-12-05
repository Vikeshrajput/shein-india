const listeners = new Map<string, Set<() => void>>();

export function subscribeToStorage(key: string, callback: () => void) {
  if (typeof window === "undefined") return () => undefined;
  const keyListeners = listeners.get(key) ?? new Set<() => void>();
  keyListeners.add(callback);
  listeners.set(key, keyListeners);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) callback();
  };
  window.addEventListener("storage", handleStorage);

  return () => {
    keyListeners.delete(callback);
    if (keyListeners.size === 0) listeners.delete(key);
    window.removeEventListener("storage", handleStorage);
  };
}

export function readStorageSnapshot(key: string) {
  if (typeof window === "undefined") return undefined;
  return window.localStorage.getItem(key);
}

export function writeStorageSnapshot(key: string, value: string | null) {
  if (value === null) window.localStorage.removeItem(key);
  else window.localStorage.setItem(key, value);
  listeners.get(key)?.forEach((listener) => listener());
}
