export function createOutboxPersistence<T>(storage: {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}, key: string) {
  let writes: Promise<void> = Promise.resolve();
  return {
    async read(): Promise<T[]> {
      // Wait for any in-flight write in this process before reading.
      await writes;
      const raw = await storage.getItem(key);
      return raw ? JSON.parse(raw) as T[] : [];
    },
    save(records: T[]): Promise<void> {
      const snapshot = JSON.stringify(records);
      writes = writes.catch(() => undefined).then(() => storage.setItem(key, snapshot));
      return writes;
    },
  };
}
