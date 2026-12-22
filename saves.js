// The sim reads snapshots synchronously. Only flush() confirms a durable write.
// Keep the portable JSON format independent of the device storage implementation.
window.HR = window.HR || {};
HR.Saves = (() => {
  'use strict';
  const slots = new Map();
  let db, notify;
  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('hardwood-rivals', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('saves');
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Close other game windows and retry.'));
      req.onsuccess = () => resolve(req.result);
    });
  }
  function transaction(mode, work) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('saves', mode);
      let failure;
      const guard = fn => () => {
        try { fn(); } catch (err) { failure = err; tx.abort(); }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(failure || tx.error || new Error('Save interrupted'));
      try { work(tx.objectStore('saves'), tx, guard); }
      catch (err) { tx.abort(); reject(err); }
    });
  }
  async function init(keys, onStatus) {
    notify = onStatus;
    db = await open();
    db.onversionchange = () => db.close();
    const migrated = new Map();
    // Read and migrate both slots atomically. A null record is an explicit reset.
    await transaction('readwrite', (store, tx, guard) => {
      for (const key of keys) {
        const slot = { rev: 0, raw: null, error: null, pending: 0 };
        slots.set(key, slot);
        const rev = store.get(key + ':revision');
        rev.onsuccess = () => { slot.rev = rev.result || 0; };
        const read = store.get(key);
        read.onsuccess = guard(() => {
          if (read.result !== undefined) { slot.raw = read.result; return; }
          const old = localStorage.getItem(key);
          if (!old) return;
          slot.raw = old;
          store.put(old, key);
          migrated.set(key, old);
        });
      }
    });
    // Only reclaim the legacy copy after a committed, byte-identical readback.
    if (migrated.size) await transaction('readonly', store => {
      for (const [key, old] of migrated) {
        const check = store.get(key);
        check.onsuccess = () => {
          try {
            if (check.result === old && localStorage.getItem(key) === old) localStorage.removeItem(key);
          } catch (_) { /* retaining the old copy is safe */ }
        };
      }
    });
  }
  function setItem(key, raw) {
    const slot = slots.get(key);
    slot.raw = raw;
    slot.pending++;
    notify();
    let conflict = false;
    // IndexedDB orders overlapping read/write transactions, including across tabs.
    slot.last = transaction('readwrite', (store, tx, guard) => {
      const rev = store.get(key + ':revision');
      rev.onsuccess = guard(() => {
        if ((rev.result || 0) !== slot.rev) { conflict = true; tx.abort(); return; }
        store.put(raw, key);
        store.put(slot.rev + 1, key + ':revision');
      });
    }).then(() => {
      slot.rev++;
      slot.error = null;
    }, err => {
      console.error('Save failed', key, err);
      slot.error = conflict ? 'Another window saved a newer version.' :
        err.name === 'QuotaExceededError' ? 'Free up device space.' : 'Device storage unavailable.';
    }).then(() => {
      slot.pending--;
      notify();
      return !slot.error;
    });
  }
  async function flush() {
    for (const slot of slots.values()) while (slot.pending) await slot.last;
    return ![...slots.values()].some(s => s.error);
  }
  function retry() {
    for (const [key, slot] of slots) if (slot.error && !slot.pending) setItem(key, slot.raw);
  }
  return { init, flush, retry, setItem, getItem: key => slots.get(key).raw,
    removeItem: key => setItem(key, null), status: () => [...slots.values()].find(s => s.error || s.pending) };
})();
