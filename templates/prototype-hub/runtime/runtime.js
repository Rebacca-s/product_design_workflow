/* Proto Runtime — Component Registry, Version Resolver, Router, State & Inspection API */
(function (root) {
  const registry = {
    platform: null,
    components: new Map(), // `${id}@${ver}` -> def
    data: new Map(),       // `${id}@${ver}` -> def
    versions: new Map(),   // id -> def
  };

  const listeners = new Set();
  const entityProviders = new Map(); // entityName -> () => { items, stateKey, dateKey }

  const Proto = {
    dataKit: root.ProtoDataKit,

    platform(def) {
      registry.platform = def;
    },

    component(id, ver, def) {
      registry.components.set(`${id}@${ver}`, Object.assign({ id, ver }, def));
    },

    data(id, ver, def) {
      registry.data.set(`${id}@${ver}`, Object.assign({ id, ver }, def));
    },

    version(def) {
      registry.versions.set(def.id, def);
    },

    getPlatform() {
      return registry.platform;
    },

    getVersion(id) {
      return registry.versions.get(id);
    },

    getComponent(id, ver) {
      return registry.components.get(`${id}@${ver}`);
    },

    getData(id, ver) {
      return registry.data.get(`${id}@${ver}`);
    },

    /** Resolve component inheritance (`extends: [baseId, baseVer]`) into a merged object */
    resolveComponent(id, ver, visited = new Set()) {
      const key = `${id}@${ver}`;
      if (visited.has(key)) throw new Error(`Component extends cycle: ${key}`);
      visited.add(key);
      const def = registry.components.get(key);
      if (!def) throw new Error(`Missing component: ${key}`);
      if (!def.extends) return def;
      const [bId, bVer] = def.extends;
      const base = Proto.resolveComponent(bId, bVer, visited);
      const merged = Object.assign({}, base, def);
      // Wrap overridden functions so they receive (base, ...args) if they expect `base`
      for (const k of Object.keys(def)) {
        if (typeof def[k] === 'function' && k !== 'render' && typeof base[k] === 'function') {
          const fn = def[k];
          merged[k] = (...args) => fn(base, ...args);
        }
      }
      if (typeof def.render === 'function' && typeof base.render === 'function') {
        const fn = def.render;
        merged.render = (ctx) => fn(ctx, base);
      }
      merged._base = base;
      return merged;
    },

    /** Resolve version manifest along `base` chain */
    resolveVersion(targetId) {
      const chain = [];
      let cur = targetId;
      const seen = new Set();
      while (cur) {
        if (seen.has(cur)) throw new Error(`Version base cycle at ${cur}`);
        seen.add(cur);
        const v = registry.versions.get(cur);
        if (!v) throw new Error(`Missing version: ${cur}`);
        chain.unshift(v);
        cur = v.base || null;
      }

      const eff = {
        id: targetId,
        chain: chain.map((v) => v.id),
        meta: chain[chain.length - 1],
        use: {},       // compId -> ver
        routes: [],    // [{ path, comp, name, shell }]
        nav: {},       // itemName -> { enabled, route, group, shell, addedIn }
        slots: {},     // 'compId#slot' -> [{ comp, ver }]
        data: {},      // dataId -> ver
        states: [],    // [{ entity, values }]
        paths: [],
        finalResult: null,
        lintAllow: [],
        changedComponents: new Set(),
        changedRoutes: new Set(),
      };

      let prevUse = {};
      let prevRoutes = new Set();

      for (let i = 0; i < chain.length; i++) {
        const v = chain[i];
        const isTarget = i === chain.length - 1;
        if (isTarget) {
          prevUse = Object.assign({}, eff.use);
          prevRoutes = new Set(eff.routes.map((r) => r.path));
        }

        // Components
        if (v.use) {
          for (const [k, ver] of Object.entries(v.use)) eff.use[k] = ver;
        }
        if (Array.isArray(v.remove)) {
          for (const k of v.remove) delete eff.use[k];
        }

        // Routes
        if (v.routes) {
          if (Array.isArray(v.routes.remove)) {
            eff.routes = eff.routes.filter((r) => !v.routes.remove.includes(r.path));
          }
          if (Array.isArray(v.routes.add)) {
            for (const r of v.routes.add) {
              const idx = eff.routes.findIndex((x) => x.path === r.path);
              const entry = Object.assign({ addedIn: v.id }, r);
              if (idx >= 0) eff.routes[idx] = entry;
              else eff.routes.push(entry);
            }
          }
        }

        // Nav overrides
        if (v.nav) {
          if (Array.isArray(v.nav.enable)) {
            for (const item of v.nav.enable) {
              eff.nav[item.name] = Object.assign({ enabled: true, addedIn: v.id }, item);
            }
          }
          if (Array.isArray(v.nav.add)) {
            for (const item of v.nav.add) {
              eff.nav[item.name] = Object.assign({ enabled: true, isNew: true, addedIn: v.id }, item);
            }
          }
          if (Array.isArray(v.nav.disable)) {
            for (const name of v.nav.disable) {
              if (eff.nav[name]) eff.nav[name].enabled = false;
            }
          }
        }

        // Slots
        if (v.slots) {
          for (const [slotKey, items] of Object.entries(v.slots)) {
            eff.slots[slotKey] = (eff.slots[slotKey] || []).concat(items);
          }
        }

        // Data
        if (v.data && v.data.use) {
          for (const [k, ver] of Object.entries(v.data.use)) eff.data[k] = ver;
        }

        // States (merge by entity name)
        if (Array.isArray(v.states)) {
          for (const st of v.states) {
            const idx = eff.states.findIndex((x) => x.entity === st.entity);
            if (idx >= 0) eff.states[idx] = st;
            else eff.states.push(st);
          }
        }

        // Paths, finalResult, lintAllow
        if (Array.isArray(v.paths)) eff.paths = v.paths;
        if (v.finalResult) eff.finalResult = v.finalResult;
        if (Array.isArray(v.lintAllow)) {
          eff.lintAllow = Array.from(new Set(eff.lintAllow.concat(v.lintAllow)));
        }
      }

      // Compute changed components & routes for highlight mode
      for (const [k, ver] of Object.entries(eff.use)) {
        if (prevUse[k] !== ver) eff.changedComponents.add(k);
      }
      for (const r of eff.routes) {
        if (!prevRoutes.has(r.path)) eff.changedRoutes.add(r.path);
      }
      if (eff.meta.slots) {
        for (const items of Object.values(eff.meta.slots)) {
          for (const it of items) eff.changedComponents.add(it.comp);
        }
      }

      return eff;
    },

    registerEntity(entityName, providerFn) {
      entityProviders.set(entityName, providerFn);
    },

    getStats() {
      const entities = {};
      for (const [name, fn] of entityProviders.entries()) {
        const res = fn() || { items: [] };
        const items = res.items || [];
        const stateKey = res.stateKey || 'status';
        const stateMap = res.stateLabels || null;
        const dateKey = res.dateKey || 'updatedAt';
        const states = {};
        let minTs = Infinity;
        let maxTs = -Infinity;
        for (const it of items) {
          const rawSt = it[stateKey];
          const label = stateMap && stateMap[rawSt] ? stateMap[rawSt] : String(rawSt ?? '');
          states[label] = (states[label] || 0) + 1;
          const dv = it[dateKey] || it.createdAt;
          if (dv) {
            const ts = Date.parse(String(dv).replace(' ', 'T'));
            if (!Number.isNaN(ts)) {
              if (ts < minTs) minTs = ts;
              if (ts > maxTs) maxTs = ts;
            }
          }
        }
        const spanDays =
          minTs < Infinity && maxTs > -Infinity ? Math.round((maxTs - minTs) / 86400000) : 0;
        entities[name] = {
          count: items.length,
          states,
          minDate: minTs < Infinity ? new Date(minTs).toISOString().slice(0, 10) : null,
          maxDate: maxTs > -Infinity ? new Date(maxTs).toISOString().slice(0, 10) : null,
          spanDays,
        };
      }
      return { entities };
    },

    getEntityItem(entityName, id) {
      const fn = entityProviders.get(entityName);
      if (!fn) return null;
      const res = fn() || { items: [] };
      const items = res.items || [];
      if (!items.length) return null;
      const item = id === 'latest' ? items[0] : items.find((x) => x.id === id);
      if (!item) return null;
      const stateKey = res.stateKey || 'status';
      const stateMap = res.stateLabels || null;
      const rawSt = item[stateKey];
      return Object.assign({}, item, {
        _state: stateMap && stateMap[rawSt] ? stateMap[rawSt] : String(rawSt ?? ''),
      });
    },

    onStateChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    emitChange() {
      for (const fn of listeners) fn();
    },

    escapeHtml(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[c]));
    },

    clone(x) {
      return JSON.parse(JSON.stringify(x));
    },

    loadScript(src) {
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => resolve(src);
        s.onerror = () => reject(new Error(`Failed to load script: ${src}`));
        document.head.appendChild(s);
      });
    },
  };

  root.Proto = Proto;
})(typeof window !== 'undefined' ? window : globalThis);
