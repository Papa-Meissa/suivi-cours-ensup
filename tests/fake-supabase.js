// In-memory stand-in for supabase-js, served instead of the CDN script during the tests.
// It covers only the query-builder calls index.html makes. Tables come from window.__SEED,
// and window.__db exposes them so a test can read what the page wrote.
(() => {
  const db = JSON.parse(JSON.stringify(window.__SEED || {}));
  window.__db = db;
  let nextId = 1000;
  const table = t => (db[t] ||= []);

  class Query {
    constructor(t) { this.t = t; this.filters = []; this.op = "select"; this.one = false; this.from = 0; this.to = Infinity; this.sortCol = null; }
    select() { return this; }
    eq(c, v) { this.filters.push(r => r[c] === v); return this; }
    in(c, vs) { this.filters.push(r => vs.includes(r[c])); return this; }
    not(c, op, v) { this.filters.push(r => !(op === "is" && v === null ? r[c] == null : r[c] === v)); return this; }
    order(c) { this.sortCol = c; return this; }
    range(a, b) { this.from = a; this.to = b; return this; }
    single() { this.one = true; return this; }
    delete() { this.op = "delete"; return this; }
    upsert(rows, opts) { this.op = "upsert"; this.rows = [].concat(rows); this.keys = (opts?.onConflict || "id").split(","); return this; }
    run() {
      const rows = table(this.t);
      if (this.op === "upsert") {
        for (const r of this.rows) {
          const old = rows.find(x => this.keys.every(k => x[k] === r[k]));
          if (old) Object.assign(old, r); else rows.push({ id: "id" + nextId++, ...r });
        }
        return { data: null, error: null };
      }
      const hits = rows.filter(r => this.filters.every(f => f(r)));
      if (this.op === "delete") { db[this.t] = rows.filter(r => !hits.includes(r)); return { data: null, error: null }; }
      if (this.sortCol) hits.sort((a, b) => (a[this.sortCol] > b[this.sortCol]) - (a[this.sortCol] < b[this.sortCol]));
      const data = JSON.parse(JSON.stringify(hits.slice(this.from, this.to + 1)));
      if (this.one) return data.length ? { data: data[0], error: null } : { data: null, error: { message: "no rows" } };
      return { data, error: null };
    }
    then(ok, ko) { return Promise.resolve().then(() => this.run()).then(ok, ko); }
  }

  window.supabase = {
    createClient: () => ({
      from: t => new Query(t),
      auth: {
        getSession: async () => ({ data: { session: window.__SESSION || null } }),
        signOut: async () => { window.__SESSION = null; },
      },
    }),
  };
})();
