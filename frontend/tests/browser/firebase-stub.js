// Firestore giả cho trình duyệt. Dữ liệu được giữ qua reload trong cùng tab.
(() => {
  const key = 'ai4g-test-documents';
  const read = () => JSON.parse(sessionStorage.getItem(key) || '{}');
  const write = data => sessionStorage.setItem(key, JSON.stringify(data));
  const user = { uid: 'teacher', displayName: 'Giáo viên thử nghiệm', getIdToken: async () => 'test-token' };

  function snapshot(path, data = read()) {
    return {
      id: path.split('/').pop(),
      ref: reference(path),
      exists: Object.hasOwn(data, path),
      data: () => data[path],
    };
  }

  function merge(target, value) {
    for (const [field, valueOrDelete] of Object.entries(value)) {
      if (valueOrDelete?.deleteField) delete target[field];
      else target[field] = valueOrDelete;
    }
  }

  function reference(path) {
    return {
      path,
      id: path.split('/').pop(),
      collection: name => collection(path + '/' + name),
      get: async () => snapshot(path),
      update: async value => {
        const data = read();
        merge(data[path], value);
        write(data);
      },
    };
  }

  function collection(path, filters = []) {
    return {
      doc: (id = crypto.randomUUID()) => reference(path + '/' + id),
      where: (field, operator, value) => collection(path, [...filters, [field, value]]),
      limit: () => collection(path, filters),
      get: async () => {
        const docs = Object.entries(read())
          .filter(([name, row]) => name.startsWith(path + '/') && !name.slice(path.length + 1).includes('/')
            && filters.every(([field, value]) => row[field] === value))
          .map(([name]) => snapshot(name));
        return { docs, forEach: fn => docs.forEach(fn) };
      },
    };
  }

  const firestore = () => ({
    collection,
    async runTransaction(fn) {
      const data = read();
      const result = await fn({
        get: async ref => snapshot(ref.path, data),
        set: (ref, value) => { data[ref.path] = value; },
        update: (ref, value) => merge(data[ref.path], value),
        delete: ref => { delete data[ref.path]; },
      });
      write(data);
      return result;
    },
  });
  firestore.FieldValue = { serverTimestamp: () => Date.now(), delete: () => ({ deleteField: true }) };
  window.firebase = { apps: [{}], auth: () => ({ onAuthStateChanged: fn => queueMicrotask(() => fn(user)) }), firestore };
})();
