let database

function openStorage() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('acs-offline', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('catalog')
      request.result.createObjectStore('photos')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close()
        database = undefined
      }
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Хранилище занято другой вкладкой.'))
  }).catch((error) => {
    database = undefined
    throw error
  })
  return database
}

async function read(store, key) {
  const db = await openStorage()
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function save(store, key, value) {
  const db = await openStorage()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite')
    transaction.oncomplete = resolve
    transaction.onabort = () => reject(transaction.error)
    transaction.objectStore(store).put(value, key)
  })
}

export function readCachedCatalog() {
  return read('catalog', 'latest').catch(() => null)
}

export function saveCachedCatalog(catalog) {
  return save('catalog', 'latest', catalog).catch(() => {})
}

export function readCachedPhoto(path) {
  return read('photos', path).catch(() => null)
}

export function saveCachedPhoto(path, photo) {
  return save('photos', path, photo).catch(() => {})
}
