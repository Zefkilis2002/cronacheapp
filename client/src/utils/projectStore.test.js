const fakeIndexedDB = () => {
  const requests = [];
  window.indexedDB = {
    open: () => {
      const request = {};
      requests.push(request);
      return request;
    },
  };
  return requests;
};

const fakeDatabase = () => ({
  close: jest.fn(),
  transaction: () => {
    const transaction = { objectStore: () => ({ getAll: () => ({ result: [] }) }) };
    setTimeout(() => transaction.oncomplete(), 0);
    return transaction;
  },
});

afterEach(() => {
  delete window.indexedDB;
  jest.useRealTimers();
  jest.resetModules();
});

test('un database che non risponde produce un errore invece di restare in attesa', async () => {
  jest.useFakeTimers();
  const requests = fakeIndexedDB();
  const store = require('./projectStore');

  const pending = store.listDrafts();
  jest.advanceTimersByTime(4000);

  await expect(pending).rejects.toThrow('Il salvataggio locale non risponde');

  // Se la risposta arriva in ritardo la connessione viene chiusa.
  const late = fakeDatabase();
  requests[0].result = late;
  requests[0].onsuccess();
  expect(late.close).toHaveBeenCalled();
});

test('la connessione viene rilasciata quando un’altra scheda cambia il database', async () => {
  const requests = fakeIndexedDB();
  const store = require('./projectStore');
  const database = fakeDatabase();

  const first = store.listDrafts();
  requests[0].result = database;
  requests[0].onsuccess();
  await expect(first).resolves.toEqual([]);

  database.onversionchange();
  expect(database.close).toHaveBeenCalled();

  const second = store.listDrafts();
  expect(requests).toHaveLength(2);
  requests[1].result = fakeDatabase();
  requests[1].onsuccess();
  await expect(second).resolves.toEqual([]);
});
