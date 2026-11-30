// حفظ التسجيلات داخل متصفح المستخدم فقط (IndexedDB). لا يُرسل شيء لأي خادم.

const DB_NAME = 'sayit'
const STORE = 'recordings'

function openDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('no-indexeddb'))
      return
    }
    const req = window.indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function run(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        const req = fn(tx.objectStore(STORE))
        tx.oncomplete = () => {
          db.close()
          resolve(req ? req.result : undefined)
        }
        tx.onerror = () => {
          db.close()
          reject(tx.error)
        }
      })
  )
}

export const putBlob = (id, blob) => run('readwrite', (s) => s.put(blob, id))
export const getBlob = (id) => run('readonly', (s) => s.get(id))
export const delBlob = (id) => run('readwrite', (s) => s.delete(id))
export const clearBlobs = () => run('readwrite', (s) => s.clear())
