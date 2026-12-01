let connection: Promise<IDBDatabase> | undefined;

export async function accessDeviceStorage(key: string, write?: {value: unknown}): Promise<unknown> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("snapi-plugin-data", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("values");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => { connection = undefined; throw error; });

  const database = await connection;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("values", write ? "readwrite" : "readonly");
    const store = transaction.objectStore("values");
    const request = write ? store.put(write.value, key) : store.get(key);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? Error("Локальная запись прервана"));
  });
}
