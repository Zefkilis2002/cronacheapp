// Archivio locale di bozze e progetti. IndexedDB accetta i Blob, quindi le foto
// restano alla qualità originale senza passare da localStorage. Nessun servizio
// remoto: nessun costo e nessun dato lascia il dispositivo.
const DB_NAME = 'cronacheapp';
// v2: archivio «media» per i video, salvati a parte rispetto ai progetti.
const DB_VERSION = 2;
const OPEN_TIMEOUT = 4000;
export const PROJECTS_EVENT = 'cronacheapp:projects';

let dbPromise = null;

export const isStoreAvailable = () => typeof window !== 'undefined' && Boolean(window.indexedDB);

function open() {
  if (!isStoreAvailable()) return Promise.reject(new Error('Salvataggio locale non disponibile in questo browser.'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      let expired = false;
      // Un'altra scheda può tenere bloccato il database: senza un limite il
      // salvataggio resterebbe in attesa per sempre, senza alcun avviso.
      const timer = setTimeout(() => {
        expired = true;
        reject(new Error('Il salvataggio locale non risponde. Chiudi le altre schede di CronacheApp e ricarica.'));
      }, OPEN_TIMEOUT);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts', { keyPath: 'editor' });
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        if (expired) { db.close(); return; }
        // Un'altra scheda vuole aggiornare o cancellare il database: si lascia
        // libero e si riapre al prossimo accesso.
        db.onversionchange = () => { db.close(); dbPromise = null; };
        db.onclose = () => { dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => { clearTimeout(timer); reject(request.error); };
    }).catch(error => { dbPromise = null; throw error; });
  }
  return dbPromise;
}

async function run(store, mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

const announce = () => window.dispatchEvent(new Event(PROJECTS_EVENT));
const byRecent = (a, b) => b.updatedAt - a.updatedAt;

export const getDraft = editor => run('drafts', 'readonly', store => store.get(editor));
export const putDraft = draft => run('drafts', 'readwrite', store => store.put(draft));
export const deleteDraft = editor => run('drafts', 'readwrite', store => store.delete(editor)).then(announce);
export const listDrafts = () => run('drafts', 'readonly', store => store.getAll()).then(items => items.sort(byRecent));

export const getProject = id => run('projects', 'readonly', store => store.get(id));
export const putProject = project => run('projects', 'readwrite', store => store.put(project)).then(announce);
export const deleteProject = id => run('projects', 'readwrite', store => store.delete(id)).then(announce);
export const listProjects = () => run('projects', 'readonly', store => store.getAll()).then(items => items.sort(byRecent));

export const newId = () => (window.crypto?.randomUUID?.() || `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

export async function duplicateProject(id) {
  const project = await getProject(id);
  if (!project) return null;
  const copy = { ...project, id: newId(), name: `${project.name} (copia)`, updatedAt: Date.now(), favorite: false };
  await putProject(copy);
  return copy;
}

// Video: il Blob resta qui, i progetti tengono solo `mediaId`. Così la bozza
// salvata ogni pochi istanti non riscrive centinaia di MB.
export const putMedia = record => run('media', 'readwrite', store => store.put(record));
export const getMedia = id => run('media', 'readonly', store => store.get(id));
export const deleteMedia = id => run('media', 'readwrite', store => store.delete(id));
export const listMediaIds = () => run('media', 'readonly', store => store.getAllKeys());
