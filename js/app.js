(() => {
  const $ = s => document.querySelector(s),
    content = $("#content"),
    search = $("#search");
  const KEY = "multitools.v1";
  const DEFAULT_STATE = { favorites: [], hidden: [], pinned: [], recent: [], theme: "dark" };
  let state = { ...DEFAULT_STATE };
  let activeLibraryTab = "";
  const ROUTE_MARKER = "multiToolsRoute";
  let userDatabasePromise = null;
  let restoringRoute = false;
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
      state = { ...DEFAULT_STATE, ...stored };
    }
  } catch {}
  ["favorites", "hidden", "pinned"].forEach(key => {
    if (!Array.isArray(state[key])) state[key] = [];
    state[key] = [...new Set(state[key].filter(value => typeof value === "string"))];
  });
  if (!Array.isArray(state.recent)) state.recent = [];
  state.recent = state.recent.map(entry => typeof entry === "string"
    ? { id: entry, at: 0 }
    : entry && typeof entry.id === "string" ? { id: entry.id, at: Number(entry.at) || 0 } : null
  ).filter(Boolean);
  if (state.theme !== "light" && state.theme !== "dark") state.theme = "dark";
  let category = "All", current = null, activeCleanup = null;

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // IndexedDB keeps notes and tasks in a larger, durable same-device store.
  // localStorage remains a synchronous backup and migrates data from older versions.
  function openUserDatabase() {
    if (!('indexedDB' in window)) return Promise.resolve(null);
    if (!userDatabasePromise) userDatabasePromise = new Promise(resolve => {
      let request;
      try { request = indexedDB.open('multi-tools-user-data', 1); } catch { resolve(null); return; }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('items')) db.createObjectStore('items');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => resolve(null);
    });
    return userDatabasePromise;
  }
  function readDatabaseValue(key) {
    return openUserDatabase().then(db => new Promise(resolve => {
      if (!db) { resolve(undefined); return; }
      try {
        const request = db.transaction('items', 'readonly').objectStore('items').get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(undefined);
      } catch { resolve(undefined); }
    }));
  }
  async function loadUserData(key, legacyKey, fallback) {
    const stored = await readDatabaseValue(key);
    if (stored !== undefined) return stored;
    let legacy = fallback;
    try { const raw = localStorage.getItem(legacyKey); if (raw !== null) legacy = key === 'tasks' ? JSON.parse(raw) : raw; } catch {}
    if (legacy !== fallback) saveUserData(key, legacy, legacyKey);
    return legacy;
  }
  function saveUserData(key, value, legacyKey) {
    try { localStorage.setItem(legacyKey || (key === 'notes' ? 'mt-note' : 'mt-tasks'), key === 'tasks' ? JSON.stringify(value) : String(value)); } catch {}
    return openUserDatabase().then(db => new Promise(resolve => {
      if (!db) { resolve(false); return; }
      try {
        const tx = db.transaction('items', 'readwrite');
        tx.objectStore('items').put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = tx.onabort = () => resolve(false);
      } catch { resolve(false); }
    }));
  }
  function removeUserData(key, legacyKey) {
    try { localStorage.removeItem(legacyKey); } catch {}
    return openUserDatabase().then(db => new Promise(resolve => {
      if (!db) { resolve(false); return; }
      try { const tx = db.transaction('items', 'readwrite'); tx.objectStore('items').delete(key); tx.oncomplete = () => resolve(true); tx.onerror = tx.onabort = () => resolve(false); }
      catch { resolve(false); }
    }));
  }
  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => false);
  }

  function routeState(view, extra = {}) { return { [ROUTE_MARKER]: true, view, ...extra }; }
  function pushRoute(view, extra = {}, replace = false) {
    const next = routeState(view, extra);
    try { history[replace ? 'replaceState' : 'pushState'](next, '', location.pathname + location.search); } catch {}
  }
  function goBackInApp() {
    if (history.state && history.state[ROUTE_MARKER] && history.length > 1) history.back();
    else { pushRoute('home', {}, true); search.value = ''; home(); }
  }
  const applyTheme = () => {
    document.documentElement.dataset.theme = state.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = state.theme === "light" ? "#f2faf5" : "#0c1712";
  };
  const setNavActive = active => {
    document.querySelectorAll(".navbtn").forEach(button => {
      const isActive = button.dataset.nav === active;
      button.classList.toggle("active", isActive);
      button.setAttribute("aria-current", isActive ? "page" : "false");
    });
  };
  applyTheme();

  // Safe recursive-descent math parser (no Function() or eval())
  function safeEvalMath(expr) {
    const tokens = [];
    let i = 0;
    const str = expr.replace(/\s+/g, "");
    if (!str) throw new Error("Enter an expression.");
    if (str.length > 200) throw new Error("Expression too long.");
    while (i < str.length) {
      const ch = str[i];
      if (/[0-9.]/.test(ch)) {
        let num = "";
        let dots = 0;
        while (i < str.length && /[0-9.]/.test(str[i])) {
          if (str[i] === ".") dots++;
          if (dots > 1) throw new Error("Invalid number format.");
          num += str[i++];
        }
        if (num === ".") throw new Error("Invalid decimal point.");
        tokens.push({ type: "num", val: parseFloat(num) });
      } else if ("+-*/%()".includes(ch)) {
        tokens.push({ type: "op", val: ch });
        i++;
      } else {
        throw new Error("Only numbers and + - * / % ( ) are allowed.");
      }
    }
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek() && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }
    function parseTerm() {
      let left = parseUnary();
      while (peek() && (peek().val === "*" || peek().val === "/" || peek().val === "%")) {
        const op = consume().val;
        const right = parseUnary();
        if ((op === "/" || op === "%") && right === 0) throw new Error("Division by zero.");
        left = op === "*" ? left * right : op === "/" ? left / right : left % right;
      }
      return left;
    }
    function parseUnary() {
      if (peek() && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
      return parsePrimary();
    }
    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error("Unexpected end of expression.");
      if (t.type === "num") { consume(); return t.val; }
      if (t.val === "(") {
        consume();
        const val = parseExpr();
        if (!peek() || peek().val !== ")") throw new Error("Missing closing parenthesis.");
        consume();
        return val;
      }
      throw new Error("Unexpected token: " + t.val);
    }
    const result = parseExpr();
    if (pos < tokens.length) throw new Error("Unexpected token: " + tokens[pos].val);
    if (!Number.isFinite(result)) throw new Error("Result out of range.");
    return Number(result.toPrecision(12));
  }

  // Self-contained QR Code Generator (Version 1-6, Error Correction L, Byte mode)
  const QR = (() => {
    const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1; if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    const gfMul = (a, b) => (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
    function rsGenPoly(deg) {
      let poly = [1];
      for (let i = 0; i < deg; i++) {
        const next = new Array(poly.length + 1).fill(0);
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= poly[j];
          next[j + 1] ^= gfMul(poly[j], EXP[i]);
        }
        poly = next;
      }
      return poly;
    }
    function rsEncode(data, ecLen) {
      const gen = rsGenPoly(ecLen);
      const res = new Uint8Array(data.length + ecLen);
      res.set(data);
      for (let i = 0; i < data.length; i++) {
        const coef = res[i];
        if (coef !== 0) {
          for (let j = 0; j < gen.length; j++) res[i + j] ^= gfMul(gen[j], coef);
        }
      }
      return res.slice(data.length);
    }
    // Capacities (Byte mode, EC Level L) for versions 1..10
    const VERSIONS = [
      null,
      { size: 21, total: 26, data: 19, ec: 7, align: [] },
      { size: 25, total: 44, data: 34, ec: 10, align: [6, 18] },
      { size: 29, total: 70, data: 55, ec: 15, align: [6, 22] },
      { size: 33, total: 100, data: 80, ec: 20, align: [6, 26] },
      { size: 37, total: 134, data: 108, ec: 26, align: [6, 30] },
      { size: 41, total: 172, data: 136, ec: 18, blocks: 2, align: [6, 34] },
      { size: 45, total: 196, data: 156, ec: 20, blocks: 2, align: [6, 22, 38] },
      { size: 49, total: 242, data: 194, ec: 24, blocks: 2, align: [6, 24, 42] },
      { size: 53, total: 292, data: 232, ec: 30, blocks: 2, align: [6, 26, 46] },
      { size: 57, total: 346, data: 274, ec: 18, blocks: 4, align: [6, 28, 50] }
    ];
    function encode(text) {
      const bytes = new TextEncoder().encode(text);
      let ver = 1;
      while (ver <= 10 && bytes.length + 2 > VERSIONS[ver].data) ver++;
      if (ver > 10) throw new Error("Text too long for QR (max ~270 bytes).");
      const info = VERSIONS[ver];
      const bits = [];
      const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
      pushBits(0b0100, 4); // Byte mode
      pushBits(bytes.length, ver < 10 ? 8 : 16);
      for (const b of bytes) pushBits(b, 8);
      pushBits(0, Math.min(4, info.data * 8 - bits.length));
      while (bits.length % 8 !== 0) bits.push(0);
      const dataBytes = [];
      for (let i = 0; i < bits.length; i += 8) {
        let byte = 0;
        for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
        dataBytes.push(byte);
      }
      const pads = [0xec, 0x11];
      let pIdx = 0;
      while (dataBytes.length < info.data) dataBytes.push(pads[pIdx++ % 2]);

      const blocks = info.blocks || 1;
      const bSize = Math.floor(info.data / blocks);
      const extra = info.data % blocks;
      const dBlocks = [], eBlocks = [];
      let offset = 0;
      for (let b = 0; b < blocks; b++) {
        const len = bSize + (b >= blocks - extra ? 1 : 0);
        const slice = dataBytes.slice(offset, offset + len);
        offset += len;
        dBlocks.push(slice);
        eBlocks.push(rsEncode(slice, info.ec));
      }
      const codewords = [];
      const maxLen = Math.max(...dBlocks.map(b => b.length));
      for (let i = 0; i < maxLen; i++) for (const b of dBlocks) if (i < b.length) codewords.push(b[i]);
      for (let i = 0; i < info.ec; i++) for (const b of eBlocks) if (i < b.length) codewords.push(b[i]);

      const N = info.size;
      const grid = Array.from({ length: N }, () => new Int8Array(N)); // 0=unset, 1=dark, -1=light
      const func = Array.from({ length: N }, () => new Uint8Array(N));

      const setMod = (r, c, dark, isFunc = true) => {
        if (r < 0 || c < 0 || r >= N || c >= N) return;
        grid[r][c] = dark ? 1 : -1;
        if (isFunc) func[r][c] = 1;
      };
      const addFinder = (r, c) => {
        for (let dr = -1; dr <= 7; dr++) {
          for (let dc = -1; dc <= 7; dc++) {
            const in7 = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const dark = in7 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setMod(r + dr, c + dc, dark);
          }
        }
      };
      addFinder(0, 0); addFinder(0, N - 7); addFinder(N - 7, 0);

      // Alignment patterns
      const pts = info.align;
      for (const r of pts) {
        for (const c of pts) {
          if ((r < 9 && c < 9) || (r < 9 && c > N - 10) || (r > N - 10 && c < 9)) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
              setMod(r + dr, c + dc, dark);
            }
          }
        }
      }
      // Timing patterns
      for (let i = 8; i < N - 8; i++) {
        if (!func[6][i]) setMod(6, i, i % 2 === 0);
        if (!func[i][6]) setMod(i, 6, i % 2 === 0);
      }
      // Reserve format info
      for (let i = 0; i < 9; i++) {
        if (i !== 6) { func[8][i] = 1; func[i][8] = 1; }
      }
      for (let i = 0; i < 8; i++) {
        func[8][N - 1 - i] = 1;
        func[N - 1 - i][8] = 1;
      }
      setMod(N - 8, 8, true);

      // Place data bits (Mask 0: (r + c) % 2 === 0)
      const allBits = [];
      for (const cw of codewords) for (let b = 7; b >= 0; b--) allBits.push((cw >> b) & 1);
      let bitIdx = 0, up = true;
      for (let col = N - 1; col > 0; col -= 2) {
        if (col === 6) col--;
        for (let step = 0; step < N; step++) {
          const r = up ? N - 1 - step : step;
          for (let dc = 0; dc < 2; dc++) {
            const c = col - dc;
            if (!func[r][c]) {
              const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
              const masked = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
              grid[r][c] = masked ? 1 : -1;
            }
          }
        }
        up = !up;
      }
      // Format string for EC Level L (01) + Mask 0 (000) -> 0x77c4
      const fmt = 0x77c4;
      for (let i = 0; i < 15; i++) {
        const bit = ((fmt >> i) & 1) === 1;
        if (i < 6) setMod(8, i, bit);
        else if (i < 8) setMod(8, i + 1, bit);
        else setMod(8, N - 15 + i, bit);

        if (i < 8) setMod(N - 1 - i, 8, bit);
        else if (i < 9) setMod(15 - i, 8, bit);
        else setMod(14 - i, 8, bit);
      }
      return grid;
    }
    return { encode };
  })();

  function clearCleanup() {
    if (typeof activeCleanup === "function") {
      try { activeCleanup(); } catch {}
      activeCleanup = null;
    }
  }

  function card(t, openedAt = null) {
    const favorite = state.favorites.includes(t.id);
    const when = openedAt !== null ? `<span class="card-history-time">${openedAt ? esc(new Date(openedAt).toLocaleString()) : "Previously opened"}</span>` : "";
    return `<article class="tool-card" data-tool="${t.id}" tabindex="0" role="button" aria-label="Open ${esc(t.name)}"><div class="tool-card-top"><span class="emoji" aria-hidden="true">${t.emoji}</span><span class="tool-category">${esc(t.category)}</span></div><button class="star ${favorite ? "active" : ""}" data-star="${t.id}" aria-label="${favorite ? "Remove" : "Add"} ${esc(t.name)} ${favorite ? "from" : "to"} favorites" aria-pressed="${favorite}">${favorite ? "★" : "☆"}</button><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p>${when}<span class="card-open">Open <span aria-hidden="true">↗</span></span></article>`;
  }

  function section(title, items, subtitle = "") {
    if (!items.length) return "";
    return `<section class="section"><div class="section-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p class="section-subtitle">${esc(subtitle)}</p>` : ""}</div><span class="section-count">${items.length}</span></div><div class="grid">${items.map(item => card(item)).join("")}</div></section>`;
  }

  const RANDOM_SUGGESTIONS = [
    "resize a picture to 512 by 512", "make icon-192 and icon-512", "fix my english spelling and grammar", "translate this into Bangla",
    "compress an image without losing too much quality", "calculate 25% of 800", "turn JSON into readable format", "extract email addresses from text",
    "convert binary into readable text", "make a QR code for a website", "check a HEX colour contrast", "find the area of a circle",
    "how many days between two dates", "create a CSS gradient", "convert a Roman numeral", "make a strong passphrase",
    "remove repeated words from this text", "find all links in a paragraph", "change image resolution without cropping", "convert CSV to JSON",
    "calculate my age from birth date", "generate a SHA-256 file checksum", "format some CSS code", "turn text into Morse code",
    "make an app icon with transparent background", "estimate how long text takes to read", "simplify this ratio", "calculate a loan monthly payment",
    "count the words in a paragraph", "convert megabytes into gigabytes", "make a favicon for my website", "organise lines alphabetically",
    "check if a number is prime", "find the GCD and LCM", "add a watermark to a photo", "decode an HTML entity",
    "count working days between dates", "make an image colour palette", "convert a URL query string", "find a MIME type for PDF",
    "calculate the hypotenuse of a triangle", "turn Markdown into HTML", "check if this UUID is valid", "calculate my reading time"
  ];
  function refreshSuggestions() {
    const host = $("#search-suggestions");
    if (!host) return;
    const pool = [...RANDOM_SUGGESTIONS];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    host.innerHTML = `<span class="suggestion-label">Try:</span>${pool.slice(0, 3).map(item => `<button class="suggestion" type="button" data-suggest="${esc(item)}">${esc(item)}</button>`).join("")}`;
  }

  function updateLibraryNav() {
    const counts = { recent: state.recent.filter(entry => !state.hidden.includes(entry.id)).length, favorites: state.favorites.filter(id => !state.hidden.includes(id)).length, pinned: state.pinned.filter(id => !state.hidden.includes(id)).length };
    Object.entries(counts).forEach(([key, value]) => { const el = $(`#${key}-count`); if (el) el.textContent = String(value); });
    document.querySelectorAll('[data-library]').forEach(button => {
      const active = button.dataset.library === activeLibraryTab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function showLibraryTab(tab, record = true) {
    if (!['recent', 'favorites', 'pinned'].includes(tab)) return;
    if (record) pushRoute('library', { tab });
    document.body.classList.remove('bhasabot-mode');
    clearCleanup(); current = null; activeLibraryTab = tab; search.value = '';
    const labels = { recent: 'Recently opened', favorites: 'Favorites', pinned: 'Pinned tools' };
    const allVisible = TOOLS.filter(t => !state.hidden.includes(t.id));
    let cards = ''; let emptyTitle = ''; let emptyDescription = '';
    if (tab === 'recent') {
      const historyItems = state.recent.map(entry => ({ entry, tool: TOOLS.find(t => t.id === entry.id) })).filter(x => x.tool);
      cards = historyItems.map(({ entry, tool }) => card(tool, entry.at)).join('');
      emptyTitle = 'No recently opened tools yet.'; emptyDescription = 'Tools you open will appear here in chronological history.';
      content.innerHTML = `<div class="tool-browser library-list-view"><div class="browser-heading"><div><span class="eyebrow">YOUR ACTIVITY</span><h1 class="library-title">${labels[tab]}</h1></div><span class="inventory-pill"><strong>${historyItems.length}</strong> entries</span></div>${cards ? `<section class="section library-history-section"><div class="grid">${cards}</div></section>` : `<div class="empty"><strong>${emptyTitle}</strong><p>${emptyDescription}</p><button class="btn primary" id="browse-tools">Browse tools</button></div>`}</div>`;
    } else {
      const ids = tab === 'favorites' ? state.favorites : state.pinned;
      const items = ids.map(id => allVisible.find(t => t.id === id)).filter(Boolean);
      cards = items.map(t => card(t)).join('');
      emptyTitle = tab === 'favorites' ? 'No favorite tools yet.' : 'No pinned tools yet.';
      emptyDescription = tab === 'favorites' ? 'Star a tool to keep it in your favorites.' : 'Pin a tool from its workspace to keep it here.';
      content.innerHTML = `<div class="tool-browser library-list-view"><div class="browser-heading"><div><span class="eyebrow">YOUR COLLECTION</span><h1 class="library-title">${labels[tab]}</h1></div><span class="inventory-pill"><strong>${items.length}</strong> tools</span></div>${cards ? `<section class="section"><div class="grid">${cards}</div></section>` : `<div class="empty"><strong>${emptyTitle}</strong><p>${emptyDescription}</p><button class="btn primary" id="browse-tools">Browse tools</button></div>`}</div>`;
    }
    document.title = `${labels[tab]} — Multi-tools`; setNavActive(tab === 'favorites' ? 'favorites' : '');
    const browse = $('#browse-tools'); if (browse) browse.onclick = () => { pushRoute('home'); home(); };
    bindCards(); updateLibraryNav();
  }

  function home() {
    clearCleanup();
    document.body.classList.remove('bhasabot-mode');
    current = null;
    document.title = "Multi-tools — Your everyday toolkit";
    const hero = $("#hero"); if (hero) hero.classList.add("hide");
    const about = $("#about"); if (about) about.classList.add("hide");
    setNavActive("home");
    const all = TOOLS.filter(t => !state.hidden.includes(t.id));
    const categories = ["All", ...new Set(all.map(t => t.category))];
    const categoryButtons = categories.map(name => {
      const count = name === "All" ? all.length : all.filter(t => t.category === name).length;
      return `<button class="chip ${name === category ? "active" : ""}" data-cat="${esc(name)}" aria-pressed="${name === category}">${esc(name)}<span class="chip-count">${count}</span></button>`;
    }).join("");
    activeLibraryTab = "";
    const visible = all.filter(t => category === "All" || t.category === category);
    content.innerHTML = `<div class="tool-browser"><div class="browser-heading"><div><span class="eyebrow">TOOL LIBRARY</span><h1 class="library-title">Browse tools</h1></div><span class="inventory-pill"><strong>${visible.length}</strong> / ${all.length}</span></div><div class="category-row" aria-label="Filter tools by category">${categoryButtons}</div>${section(category === "All" ? "All tools" : `${category} tools`, visible)}</div>`;
    bindCards();
    refreshSuggestions();
    updateLibraryNav();
  }

  function bindCards() {
    content.querySelectorAll("[data-tool]").forEach(el => {
      el.onclick = e => {
        if (e.target.closest("[data-star]")) return;
        openTool(el.dataset.tool);
      };
      el.onkeydown = e => {
        if ((e.key === "Enter" || e.key === " ") && !e.target.closest("[data-star]")) {
          e.preventDefault();
          openTool(el.dataset.tool);
        }
      };
    });
    content.querySelectorAll("[data-star]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      let id = b.dataset.star;
      state.favorites = state.favorites.includes(id) ? state.favorites.filter(x => x !== id) : [...state.favorites, id];
      save();
      if (activeLibraryTab) showLibraryTab(activeLibraryTab, false); else home();
    });
    content.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => {
      category = b.dataset.cat;
      home();
    });
  }

  function toolHead(t) {
    return `<div class="tool-top"><button class="back" id="back" type="button"><span aria-hidden="true">←</span> All tools</button><div class="tool-heading-copy"><span class="eyebrow">${esc(t.category.toUpperCase())} TOOL</span><h2>${t.emoji} ${esc(t.name)}</h2><p>${esc(t.desc)}</p></div></div>`;
  }

  function field(id, label, placeholder = "", type = "text", value = "") {
    return `<label for="${id}">${label}</label><input class="field" id="${id}" type="${type}" placeholder="${esc(placeholder)}" value="${esc(value)}">`;
  }

  function textArea(id, label, placeholder = "") {
    return `<label for="${id}">${label}</label><textarea id="${id}" placeholder="${esc(placeholder)}"></textarea>`;
  }

  function buttons(...items) {
    return `<div class="row">${items.map(x => `<button class="btn" data-action="${x}">${x}</button>`).join("")}</div>`;
  }

  function copyBtn(id = "copy-out") {
    return `<button class="btn" id="${id}" type="button">Copy output</button>`;
  }

  function openTool(id, params = {}, options = {}) {
    clearCleanup();
    let t = TOOLS.find(x => x.id === id);
    if (!t) return;
    if (options.recordHistory !== false) {
      pushRoute('tool', { id, params });
      state.recent.unshift({ id, at: Date.now() });
      save(); updateLibraryNav();
    }
    current = id; activeLibraryTab = '';
    document.body.classList.toggle('bhasabot-mode', id === 'bhasabot');
    document.title = `${t.name} — Multi-tools`;
    const hero = $("#hero"); if (hero) hero.classList.add("hide");
    const about = $("#about"); if (about) about.classList.add("hide");
    setNavActive("");
    const privacyCopy = id === "bhasabot"
      ? "BhasaBot may contact Google Translate, MyMemory and LanguageTool for live translation or grammar checks. Its built-in dictionary and rule-based fallback can work offline."
      : "This tool processes your inputs in this browser. Files and text are not uploaded to a Multi-tools server.";
    const html = id === 'bhasabot'
      ? `<div class="bhasabot-fullscreen-view"><div class="bhasabot-fullscreen-bar"><button class="back" id="back" type="button">← Back</button><strong>BhasaBot</strong><span>Bangla ⇄ English</span></div><iframe class="bhasabot-frame" src="./bhasabot.html" title="BhasaBot Bangla and English translator and grammar fixer" loading="eager" referrerpolicy="no-referrer"></iframe></div>`
      : toolHead(t) + `<div class="panel" id="workspace">${renderTool(id, params)}</div><div class="tool-management"><div class="row"><button class="btn" id="fav-tool" type="button">${state.favorites.includes(id) ? "★ Remove favorite" : "☆ Add favorite"}</button><button class="btn" id="pin-tool" type="button">${state.pinned.includes(id) ? "Unpin tool" : "Pin tool"}</button><button class="btn subtle-danger" id="hide-tool" type="button">Hide</button></div></div><div class="privacy-note"><span aria-hidden="true">◈</span><p>${esc(privacyCopy)}</p></div>`;
    content.innerHTML = id === 'bhasabot' ? html : `<div class="tool-view">${html}</div>`;
    const backButton = $('#back'); if (backButton) backButton.onclick = goBackInApp;
    const favButton = $("#fav-tool"); if (favButton) favButton.onclick = () => toggle("favorites", id);
    const pinButton = $("#pin-tool"); if (pinButton) pinButton.onclick = () => toggle("pinned", id);
    const hideButton = $("#hide-tool"); if (hideButton) hideButton.onclick = () => { state.hidden = [...state.hidden, id]; save(); pushRoute('home', {}, true); search.value = ''; home(); };
    wire(id);
  }

  function toggle(k, id) {
    state[k] = state[k].includes(id) ? state[k].filter(x => x !== id) : [...state[k], id];
    save();
    openTool(id, {}, { recordHistory: false });
  }

  function renderTool(id, p) {
    switch (id) {
      case "scientific-calculator":
        return `<div class="scientific-calculator"><div class="scientific-display"><label for="scientific-expression">Expression</label><input id="scientific-expression" class="field" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="sin(30) + sqrt(16)"><output id="scientific-result" aria-live="polite">0</output><p id="scientific-status" class="small">Degrees mode · Use sin, cos, tan, ln, log, sqrt, ^, ! and π</p></div><div class="scientific-mode-row"><label for="scientific-angle">Angle mode</label><select id="scientific-angle" class="field"><option value="deg">Degrees (DEG)</option><option value="rad">Radians (RAD)</option></select><button class="btn" id="scientific-ans" type="button">Ans</button></div><div class="scientific-keys" aria-label="Scientific calculator keys">${[
          ['2nd','2nd','mode'],['π','pi','key'],['e','e','key'],['C','clear','danger'],['⌫','backspace','danger'],
          ['sin','sin(','key'],['cos','cos(','key'],['tan','tan(','key'],['(','(','key'],[')',' )','key'],
          ['sin⁻¹','asin(','key'],['cos⁻¹','acos(','key'],['tan⁻¹','atan(','key'],['√','sqrt(','key'],['x²','^2','key'],
          ['ln','ln(','key'],['log','log(','key'],['10ˣ','10^(','key'],['xʸ','^','key'],['n!','!','key'],
          ['7','7','num'],['8','8','num'],['9','9','num'],['÷','/','op'],['%','%','op'],
          ['4','4','num'],['5','5','num'],['6','6','num'],['×','*','op'],['−','-','op'],
          ['1','1','num'],['2','2','num'],['3','3','num'],['+','+','op'],['=','=','equals'],
          ['±','negate','op'],['0','0','num'],['.','.','num'],['exp','exp(','key'],['Ans','ans','key']
        ].map(([label,value,kind])=>`<button type="button" class="scientific-key ${kind}" data-sci="${esc(value.trim())}">${label}</button>`).join('')}</div></div>`;
      case "svg-viewer":
        return `<div class="filedrop"><label for="svg-file">Choose SVG file</label><input id="svg-file" type="file" accept=".svg,image/svg+xml"></div><label for="svg-source">SVG markup</label><textarea id="svg-source" spellcheck="false" placeholder="Paste SVG markup here…"></textarea><div class="row"><button class="btn primary" id="svg-render" type="button">Render SVG</button><button class="btn" id="svg-clear" type="button">Clear</button></div><div id="svg-preview" class="viewer-preview svg-preview" aria-label="SVG preview"><span class="small">Your SVG preview will appear here.</span></div><div class="result" id="svg-info"></div>`;
      case "html-viewer":
        return `<div class="filedrop"><label for="html-file">Open an HTML file</label><input id="html-file" type="file" accept=".html,.htm,text/html"></div><label for="html-source">HTML source</label><textarea id="html-source" spellcheck="false" placeholder="Paste HTML code here…"></textarea><div class="row"><button class="btn primary" id="html-preview-btn" type="button">Run safe preview</button><button class="btn" id="html-source-copy" type="button">Copy source</button><button class="btn" id="html-clear" type="button">Clear</button></div><div class="viewer-tabs"><span>Live preview (scripts disabled)</span><span>Sandboxed</span></div><iframe id="html-preview" class="code-preview-frame" title="Sandboxed HTML preview" sandbox=""></iframe><pre class="code-source-view"><code id="html-code-display">HTML source will be shown here.</code></pre><p class="small">Scripts, forms and top-level navigation are disabled in the preview. External resources are blocked.</p>`;
      case "markdown-viewer":
        return `<div class="filedrop"><label for="markdown-file">Open a Markdown file</label><input id="markdown-file" type="file" accept=".md,.markdown,text/markdown,text/plain"></div><label for="markdown-source">Markdown source</label><textarea id="markdown-source" spellcheck="false" placeholder="# Your document\n\nWrite or paste Markdown here…"></textarea><div class="row"><button class="btn primary" id="markdown-render" type="button">Render Markdown</button><button class="btn" id="markdown-copy" type="button">Copy source</button><button class="btn" id="markdown-clear" type="button">Clear</button></div><article id="markdown-preview" class="markdown-preview"><p class="small">Formatted Markdown will appear here.</p></article>`;
      case "json-tree-viewer":
        return `<label for="json-tree-source">JSON data</label><textarea id="json-tree-source" spellcheck="false" placeholder='{"name":"Alian","tools":["calculator","viewer"]}'></textarea><div class="row"><button class="btn primary" id="json-tree-render" type="button">Build JSON tree</button><button class="btn" id="json-tree-clear" type="button">Clear</button></div><div id="json-tree-output" class="json-tree-output"></div>`;
      case "text-inspector":
        return `<label for="text-inspector-source">Text to inspect</label><textarea id="text-inspector-source" placeholder="Paste text here…"></textarea><div id="text-inspector-output" class="result">Enter text to see its details.</div>`;
      case "calculator":
        return `<label>Expression (parentheses and basic operators)</label><input class="field" id="expr" value="${esc(p.expr || "")}" placeholder="e.g. (12+8)*3"><div class="row"><button class="btn primary" id="calc">Calculate</button>${copyBtn()}</div><div class="result" id="out"></div><p class="small">Evaluated safely with a local arithmetic parser. No eval or code execution.</p>`;
      case "percentage":
        return field("pct", "Percentage (%)", "25", "number", p.pct ?? "") + field("val", "Of number", "800", "number", p.val ?? "") + `<div class="row"><button class="btn primary" id="calc">Calculate</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "converter":
        return `<label>Conversion</label><select id="kind" class="field"><option value="km-mi">Kilometres → Miles</option><option value="mi-km">Miles → Kilometres</option><option value="kg-lb">Kilograms → Pounds</option><option value="lb-kg">Pounds → Kilograms</option><option value="cm-in">Centimetres → Inches</option><option value="in-cm">Inches → Centimetres</option><option value="c-f">Celsius → Fahrenheit</option><option value="f-c">Fahrenheit → Celsius</option><option value="l-ml">Litres → Millilitres</option><option value="ml-l">Millilitres → Litres</option><option value="gb-mb">Gigabytes → Megabytes</option><option value="mb-gb">Megabytes → Gigabytes</option></select>${field("num", "Value", "0", "number")}<div class="row"><button class="btn primary" id="calc">Convert</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "words":
        return textArea("text", "Text") + `<div class="row">${copyBtn()}</div><div class="result" id="out">Words: 0 · Characters: 0 · Characters (no spaces): 0 · Lines: 0</div>`;
      case "compare":
        return textArea("a", "Text A") + textArea("b", "Text B") + `<div class="row"><button class="btn primary" id="calc">Compare</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "json":
        return textArea("text", "JSON input") + `<div class="row"><button class="btn primary" data-action="Format">Format</button><button class="btn" data-action="Minify">Minify</button><button class="btn" data-action="Validate">Validate</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "base64":
        return textArea("text", "Text") + `<div class="row"><button class="btn primary" id="encode">Encode</button><button class="btn" id="decode">Decode</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "password":
        return field("len", "Length (4–128)", "20", "number", "20") + `<label><input type="checkbox" id="upper" checked> Include uppercase (A–Z)</label><label><input type="checkbox" id="nums" checked> Include numbers (0–9)</label><label><input type="checkbox" id="symbols" checked> Include symbols (!@#$...)</label><div class="row"><button class="btn primary" id="calc">Generate</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "image-resize":
      case "image-compress":
        return `<div class="filedrop"><input type="file" id="file" accept="image/*"><p class="small">Image processing happens in this browser. Files are not uploaded.</p></div>${id === "image-resize" ? field("w", "Width (px)", "") + field("h", "Height (px)", "") + `<label><input type="checkbox" id="keep-ratio" checked> Lock aspect ratio</label>` : field("quality", "Quality (0.1–1)", "0.75", "number", "0.75")}<div class="row"><button class="btn primary" id="calc">${id === "image-resize" ? "Resize & Download" : "Compress & Download"}</button></div><div id="preview" style="margin-top:12px"></div><div class="result" id="out"></div>`;
      case "case":
        return textArea("text", "Text") + `<div class="row"><button class="btn" id="upper">UPPERCASE</button><button class="btn" id="lower">lowercase</button><button class="btn" id="titlecase">Title Case</button><button class="btn" id="sentencecase">Sentence case</button><button class="btn" id="copy-text">Copy text</button></div>`;
      case "clean":
        return textArea("text", "Text") + `<div class="row"><button class="btn primary" id="calc">Clean text</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "random":
        return field("min", "Minimum", "1", "number", "1") + field("max", "Maximum", "100", "number", "100") + field("count", "How many numbers", "1", "number", "1") + `<div class="row"><button class="btn primary" id="calc">Pick</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "date":
        return field("d1", "Start date", "", "date") + field("d2", "End date", "", "date") + `<div class="row"><button class="btn primary" id="calc">Calculate</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "average":
        return textArea("text", "Numbers (comma, space or line separated)") + `<div class="row"><button class="btn primary" id="calc">Analyze</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "color":
        return field("hex", "HEX color", "#336699", "text", "#336699") + `<label for="picker">Color picker</label><input type="color" id="picker" value="#336699" class="field" style="height:48px;padding:4px"><div class="row">${copyBtn()}</div><div class="result" id="out"></div>`;
      case "url":
        return textArea("text", "Text / URL") + `<div class="row"><button class="btn primary" id="encode">Encode</button><button class="btn" id="decode">Decode</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "timestamp":
        return field("num", "Unix timestamp (seconds)", "") + field("date", "Date/time", "", "datetime-local") + `<div class="row"><button class="btn primary" id="to-date">Timestamp → Date</button><button class="btn" id="to-ts">Date → Timestamp</button><button class="btn" id="now-ts">Current time</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "notes":
        return textArea("text", "Your note", "Your notes auto-save as you type…") + `<div class="row"><button class="btn primary" id="save-note">Save now</button><button class="btn" id="clear-note">Clear note</button></div><div class="result" id="out">Loading your saved note…</div><p class="small">Saved on this device using browser storage. Export a backup before clearing browser data or changing devices.</p>`;
      case "todo":
        return field("task", "New task", "Write a task and press Add") + `<div class="row"><button class="btn primary" id="add">Add task</button></div><div id="out" style="margin-top:12px"></div><p class="small">Tasks auto-save on this device. Export a backup before clearing browser data or changing devices.</p>`;
      case "pomodoro":
        return `<h3 id="clock" style="font-size:2.4rem;margin:10px 0">25:00</h3><div class="row"><button class="btn primary" id="start">Start</button><button class="btn" id="pause">Pause</button><button class="btn" id="reset">Reset</button></div><div class="small" style="margin-top:10px">Simple 25-minute focus timer.</div>`;
      case "lorem":
        return field("n", "Paragraphs (1–20)", "3", "number", "3") + `<div class="row"><button class="btn primary" id="calc">Generate</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "fileinfo":
        return `<div class="filedrop"><input type="file" id="file"><p class="small">Inspect file metadata locally without uploading.</p></div><div class="result" id="out"></div>`;

      // New tools UI
      case "qr":
        return textArea("text", "Text or URL to encode", "https://example.com") + field("qr-size", "Size (px)", "260", "number", "260") + `<div class="row"><button class="btn primary" id="calc">Generate QR</button><button class="btn" id="dl-qr" disabled>Download PNG</button></div><div id="qr-wrap" style="margin-top:14px;text-align:center"></div><div class="result" id="out"></div>`;
      case "hash":
        return textArea("text", "Input text") + `<label for="algo">Algorithm</label><select id="algo" class="field"><option value="SHA-256">SHA-256</option><option value="SHA-384">SHA-384</option><option value="SHA-512">SHA-512</option><option value="SHA-1">SHA-1 (legacy)</option></select><div class="row"><button class="btn primary" id="calc">Generate Hash</button>${copyBtn()}</div><div class="result" id="out"></div><p class="small">Uses native Web Crypto API locally in your browser.</p>`;
      case "uuid":
        return field("count", "How many UUIDs (1–50)", "5", "number", "5") + `<div class="row"><button class="btn primary" id="calc">Generate UUIDs</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "jwt":
        return textArea("text", "Paste JWT token (header.payload.signature)") + `<div class="row"><button class="btn primary" id="calc">Decode Token</button>${copyBtn()}</div><div class="result" id="out"></div><p class="small">Decodes Base64URL header & payload locally. Does not verify signature or transmit tokens.</p>`;
      case "regex":
        return field("pattern", "Regular expression pattern", "\\b[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}\\b") + field("flags", "Flags", "gi", "text", "gi") + textArea("text", "Test string") + `<div class="row"><button class="btn primary" id="calc">Test Regex</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "image-convert":
        return `<div class="filedrop"><input type="file" id="file" accept="image/*"><p class="small">Convert images locally via HTML5 Canvas.</p></div><label for="fmt">Target format</label><select id="fmt" class="field"><option value="image/png">PNG (.png)</option><option value="image/jpeg">JPEG (.jpg)</option><option value="image/webp">WebP (.webp)</option></select>${field("quality", "Quality (for JPEG/WebP, 0.1–1)", "0.9", "number", "0.9")}<div class="row"><button class="btn primary" id="calc">Convert & Download</button></div><div id="preview" style="margin-top:12px"></div><div class="result" id="out"></div>`;
      case "image-filters":
        return `<div class="filedrop"><input type="file" id="file" accept="image/*"><p class="small">Edit image locally in your browser.</p></div><div class="row"><button class="btn" id="rot-l">↺ Rotate -90°</button><button class="btn" id="rot-r">↻ Rotate +90°</button><button class="btn" id="flip-h">⇄ Flip H</button><button class="btn" id="flip-v">⇅ Flip V</button><button class="btn" id="gray">Grayscale</button><button class="btn" id="invert">Invert</button><button class="btn" id="reset-img">Reset</button></div><div style="margin-top:12px;text-align:center"><canvas id="edit-canvas" style="max-width:100%;max-height:340px;border-radius:12px;display:none"></canvas></div><div class="row"><button class="btn primary" id="dl-img" disabled>Download PNG</button></div><div class="result" id="out"></div>`;
      case "slug":
        return field("text", "Title or phrase", "Hello World! 2026 Edition") + `<div class="row"><button class="btn primary" id="calc">Generate Slug</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "dedupe":
        return textArea("text", "Lines of text") + `<label><input type="checkbox" id="trim" checked> Trim whitespace on each line</label><label><input type="checkbox" id="sort"> Sort lines alphabetically</label><label><input type="checkbox" id="ignore-case"> Case-insensitive duplicate check</label><div class="row"><button class="btn primary" id="calc">Remove Duplicates</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "bmi":
        return field("weight", "Weight (kg)", "70", "number") + field("height", "Height (cm)", "175", "number") + `<div class="row"><button class="btn primary" id="calc">Calculate BMI</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "tip":
        return field("bill", "Bill amount", "100", "number") + field("tip", "Tip percentage (%)", "15", "number", "15") + field("people", "Number of people", "2", "number", "2") + `<div class="row"><button class="btn primary" id="calc">Calculate Split</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      case "stopwatch":
        return `<h3 id="clock" style="font-size:2.4rem;margin:10px 0">00:00.0</h3><div class="row"><button class="btn primary" id="start">Start</button><button class="btn" id="lap">Lap</button><button class="btn" id="reset">Reset</button></div><div class="result" id="out">No laps recorded yet.</div>`;
      case "wheel":
        return textArea("text", "Options (one per line)", "Pizza\nBurgers\nSushi\nTacos") + `<div class="row"><button class="btn primary" id="calc">Pick Random Winner</button>${copyBtn()}</div><div class="result" id="out"></div>`;
      default:
        return renderExtraTool(id);
    }
  }

  // Additional local-first tools. BhasaBot is hosted as its own complete page.
  const EXTRA_TEXT_IDS = new Set([
    "text-reverse","reading-time","word-frequency","sort-lines","line-numbers","remove-line-breaks","remove-punctuation",
    "extract-emails","extract-urls","extract-phones","find-replace","text-binary","binary-text","text-morse","morse-text",
    "html-escape","html-unescape","markdown-html","json-csv","csv-json","csv-viewer","duplicate-words","blank-lines",
    "text-hex","hex-text","unicode-inspector","paragraph-counter","sentence-counter","word-wrap","markdown-table",
    "html-format","css-format","sql-format","query-parser","xml-escape","xml-unescape","css-minify"
  ]);
  const EXTRA_FIELDS = {
    "find-replace": [{id:"find",label:"Find",placeholder:"Text to find"},{id:"replace",label:"Replace with",placeholder:"Replacement"}],
    "word-wrap": [{id:"width",label:"Maximum line width",type:"number",value:"80"}],
    "base-converter": [{id:"number",label:"Number",placeholder:"1010"},{id:"from",label:"From base (2–36)",type:"number",value:"2"},{id:"to",label:"To base (2–36)",type:"number",value:"10"}],
    "roman-numerals": [{id:"value",label:"Integer or Roman numeral",placeholder:"2026 or MMXXVI"}],
    "prime-check": [{id:"value",label:"Whole number",type:"number",placeholder:"97"}],
    "factorial": [{id:"value",label:"Non-negative integer (0–1000)",type:"number",placeholder:"20"}],
    "gcd-lcm": [{id:"a",label:"First integer",type:"number",placeholder:"24"},{id:"b",label:"Second integer",type:"number",placeholder:"36"}],
    "ratio": [{id:"a",label:"First value",type:"number",placeholder:"24"},{id:"b",label:"Second value",type:"number",placeholder:"36"}],
    "fraction": [{id:"n1",label:"First numerator",type:"number",placeholder:"1"},{id:"d1",label:"First denominator",type:"number",placeholder:"2"},{id:"op",label:"Operation",type:"select",options:[["+","Add (+)"],["-","Subtract (−)"],["*","Multiply (×)"],["/","Divide (÷)"]]},{id:"n2",label:"Second numerator",type:"number",placeholder:"1"},{id:"d2",label:"Second denominator",type:"number",placeholder:"3"}],
    "compound-interest": [{id:"principal",label:"Starting amount",type:"number",placeholder:"10000"},{id:"rate",label:"Annual rate (%)",type:"number",placeholder:"5"},{id:"years",label:"Years",type:"number",placeholder:"5"},{id:"frequency",label:"Compounds per year",type:"number",value:"12"}],
    "loan-payment": [{id:"principal",label:"Loan amount",type:"number",placeholder:"100000"},{id:"rate",label:"Annual interest rate (%)",type:"number",placeholder:"8"},{id:"years",label:"Term (years)",type:"number",placeholder:"5"}],
    "discount": [{id:"price",label:"Original price",type:"number",placeholder:"1000"},{id:"discount",label:"Discount (%)",type:"number",placeholder:"15"}],
    "sales-tax": [{id:"amount",label:"Amount before tax",type:"number",placeholder:"1000"},{id:"rate",label:"Tax rate (%)",type:"number",placeholder:"7.5"}],
    "unit-price": [{id:"cost",label:"Package price",type:"number",placeholder:"250"},{id:"quantity",label:"Package quantity",type:"number",placeholder:"2.5"},{id:"unit",label:"Unit label",placeholder:"kg, L, item…"}],
    "grade": [{id:"score",label:"Marks earned",type:"number",placeholder:"85"},{id:"max",label:"Maximum marks",type:"number",placeholder:"100"}],
    "pythagorean": [{id:"a",label:"Side A",type:"number",placeholder:"3"},{id:"b",label:"Side B",type:"number",placeholder:"4"}],
    "triangle-area": [{id:"base",label:"Base",type:"number",placeholder:"10"},{id:"height",label:"Height",type:"number",placeholder:"6"}],
    "circle": [{id:"radius",label:"Radius",type:"number",placeholder:"5"}],
    "rectangle": [{id:"width",label:"Width",type:"number",placeholder:"10"},{id:"height",label:"Height",type:"number",placeholder:"5"}],
    "speed": [{id:"value",label:"Value",type:"number",placeholder:"100"},{id:"from",label:"From unit",type:"select",options:[["kmh","Kilometres/hour (km/h)"],["mph","Miles/hour (mph)"],["ms","Metres/second (m/s)"]]},{id:"to",label:"To unit",type:"select",options:[["mph","Miles/hour (mph)"],["kmh","Kilometres/hour (km/h)"],["ms","Metres/second (m/s)"]]}],
    "data-units": [{id:"value",label:"Value",type:"number",placeholder:"1024"},{id:"from",label:"From unit",type:"select",options:[["B","Bytes"],["KB","KB"],["MB","MB"],["GB","GB"],["TB","TB"]]},{id:"to",label:"To unit",type:"select",options:[["KB","KB"],["B","Bytes"],["MB","MB"],["GB","GB"],["TB","TB"]]}],
    "time-duration": [{id:"hours",label:"Hours",type:"number",value:"0"},{id:"minutes",label:"Minutes",type:"number",value:"0"},{id:"seconds",label:"Seconds",type:"number",value:"0"}],
    "age": [{id:"birth",label:"Date of birth",type:"date"}],
    "date-add": [{id:"date",label:"Starting date",type:"date"},{id:"days",label:"Number of days (use a negative number to go back)",type:"number",placeholder:"30"}],
    "workdays": [{id:"start",label:"Start date",type:"date"},{id:"end",label:"End date",type:"date"}],
    "week-number": [{id:"date",label:"Date",type:"date"}],
    "timezone": [{id:"date",label:"Local date and time",type:"datetime-local"},{id:"zone",label:"IANA time zone",placeholder:"Asia/Dhaka",value:"Asia/Dhaka"}],
    "countdown": [{id:"target",label:"Target date and time",type:"datetime-local"}],
    "color-contrast": [{id:"foreground",label:"Text colour",type:"color",value:"#163b2c"},{id:"background",label:"Background colour",type:"color",value:"#ffffff"}],
    "gradient": [{id:"c1",label:"First colour",type:"color",value:"#16a36a"},{id:"c2",label:"Second colour",type:"color",value:"#b5f3d4"},{id:"angle",label:"Angle (degrees)",type:"number",value:"135"}],
    "color-shades": [{id:"hex",label:"Base HEX colour",placeholder:"#16a36a",value:"#16a36a"}],
    "box-shadow": [{id:"x",label:"Horizontal offset (px)",type:"number",value:"0"},{id:"y",label:"Vertical offset (px)",type:"number",value:"8"},{id:"blur",label:"Blur (px)",type:"number",value:"24"},{id:"spread",label:"Spread (px)",type:"number",value:"0"},{id:"opacity",label:"Opacity (0–1)",type:"number",value:"0.18"}],
    "border-radius": [{id:"tl",label:"Top-left (px)",type:"number",value:"12"},{id:"tr",label:"Top-right (px)",type:"number",value:"12"},{id:"br",label:"Bottom-right (px)",type:"number",value:"12"},{id:"bl",label:"Bottom-left (px)",type:"number",value:"12"}],
    "mime-lookup": [{id:"extension",label:"File extension",placeholder:".pdf or pdf"}],
    "file-size": [{id:"value",label:"Size in bytes",type:"number",placeholder:"1048576"}],
    "uuid-validator": [{id:"uuid",label:"UUID",placeholder:"550e8400-e29b-41d4-a716-446655440000"}],
    "password-strength": [{id:"password",label:"Password to check (not saved)",type:"password",placeholder:"Enter a password"}],
    "passphrase": [{id:"count",label:"Number of words (3–8)",type:"number",value:"5"}]
  };

  function extraFieldMarkup(item) {
    const id = `extra-${item.id}`;
    if (item.type === "select") return `<label for="${id}">${esc(item.label)}</label><select class="field" id="${id}">${(item.options || []).map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join("")}</select>`;
    const type = item.type || "text";
    return `<label for="${id}">${esc(item.label)}</label><input class="field" id="${id}" type="${type}" placeholder="${esc(item.placeholder || "")}" value="${esc(item.value || "")}" ${type === "number" ? 'step="any"' : ""}>`;
  }

  function renderExtraTool(id) {
    if (id === "bhasabot") {
      return `<div class="bhasabot-frame-wrap"><iframe class="bhasabot-frame" src="./bhasabot.html" title="BhasaBot Bangla and English translator and grammar fixer" loading="lazy" referrerpolicy="no-referrer"></iframe></div><p class="small">BhasaBot provides offline dictionary and rule-based help, with live translation and grammar checks when its external services are reachable.</p>`;
    }
    const imageTools = new Set(["image-resolution","icon-maker","image-info","image-data-url","favicon-maker","image-watermark","palette-image","image-aspect-ratio"]);
    if (imageTools.has(id)) {
      let options = "";
      if (id === "image-resolution") options = `<div class="field-grid">${extraFieldMarkup({id:"width",label:"Output width (px)",type:"number",value:"512"})}${extraFieldMarkup({id:"height",label:"Output height (px)",type:"number",value:"512"})}</div><label for="extra-fit">Resize method</label><select id="extra-fit" class="field"><option value="contain">Contain (preserve full image, no crop)</option><option value="stretch">Stretch to exact dimensions</option></select><label for="extra-bg">Background colour (used for empty space)</label><input id="extra-bg" class="field" type="color" value="#ffffff">`;
      if (id === "icon-maker") options = `<label for="extra-fit">Fit image inside square</label><select id="extra-fit" class="field"><option value="contain">Contain (no crop)</option><option value="stretch">Stretch to square</option></select><label class="checkline"><input id="extra-transparent" type="checkbox" checked> Transparent background</label><div class="row"><button class="btn" id="download-192" disabled>Download icon-192.png</button><button class="btn" id="download-512" disabled>Download icon-512.png</button></div>`;
      if (id === "image-watermark") options = extraFieldMarkup({id:"watermark",label:"Watermark text",placeholder:"© Your name"}) + `<label for="extra-opacity">Opacity</label><input id="extra-opacity" class="field" type="range" min="0.1" max="1" step="0.05" value="0.55">`;
      if (id === "favicon-maker") options = `<p class="small">Creates exact 32×32 and 48×48 PNG files with the full image contained.</p><div class="row"><button class="btn" id="download-favicon-32" disabled>Download favicon-32.png</button><button class="btn" id="download-favicon-48" disabled>Download favicon-48.png</button></div>`;
      return `<div class="filedrop"><input id="extra-file" type="file" accept="image/*"><p class="small">Choose an image from your device. Processing stays in this browser.</p></div>${options}<div class="row"><button class="btn primary" id="extra-run">${id === "image-resolution" ? "Resize to exact resolution" : id === "icon-maker" ? "Create both icon sizes" : id === "favicon-maker" ? "Create favicons" : id === "image-watermark" ? "Apply watermark" : id === "image-data-url" ? "Encode image" : "Inspect image"}</button></div><div id="extra-preview" class="extra-preview"></div><div class="result" id="out"></div>`;
    }
    if (id === "data-url-image") return `${textArea("extra-text", "Image data URL", "data:image/png;base64,…") }<div class="row"><button class="btn primary" id="extra-run">Decode and download image</button></div><div class="result" id="out"></div>`;
    if (id === "file-hash") return `<div class="filedrop"><input id="extra-file" type="file"><p class="small">The file is read locally and only its SHA-256 digest is displayed.</p></div><div class="row"><button class="btn primary" id="extra-run">Generate SHA-256</button></div><div class="result" id="out"></div>`;
    if (id === "user-agent" || id === "browser-support") return `<p class="small">Inspect browser, operating system, device and screen capabilities available to this page. Nothing is uploaded.</p><div class="row"><button class="btn primary" id="extra-run">${id === "user-agent" ? "Refresh device report" : "Check browser capabilities"}</button></div><div class="result user-agent-result" id="out">Tap refresh to read this device.</div>`;
    if (id === "mime-lookup" || id === "file-size") {
      return `${(EXTRA_FIELDS[id] || []).map(extraFieldMarkup).join("")}<div class="row"><button class="btn primary" id="extra-run">${id === "mime-lookup" ? "Find MIME type" : "Convert size"}</button></div><div class="result" id="out"></div>`;
    }
    const fields = (EXTRA_FIELDS[id] || []).map(extraFieldMarkup).join("");
    const textInput = EXTRA_TEXT_IDS.has(id) || !fields ? textArea("extra-text", id === "query-parser" ? "Full URL or query string" : id === "csv-viewer" ? "Paste CSV data" : "Text", id === "query-parser" ? "https://example.com/?name=Alian&mode=dark" : "Paste or type here…") : "";
    const findNote = id === "find-replace" ? `<label class="checkline"><input id="extra-ignore-case" type="checkbox" checked> Ignore letter case</label>` : "";
    const option = id === "sort-lines" ? `<label for="extra-sort-order">Sort order</label><select class="field" id="extra-sort-order"><option value="asc">A → Z / low → high</option><option value="desc">Z → A / high → low</option></select>` : "";
    return `${textInput}${fields}${findNote}${option}<div class="row"><button class="btn primary" id="extra-run">Run tool</button><button class="btn" id="copy-out" type="button">Copy output</button></div><div class="result" id="out"></div>`;
  }

  const MORSE = {A:".-",B:"-...",C:"-.-.",D:"-..",E:".",F:"..-.",G:"--.",H:"....",I:"..",J:".---",K:"-.-",L:".-..",M:"--",N:"-.",O:"---",P:".--.",Q:"--.-",R:".-.",S:"...",T:"-",U:"..-",V:"...-",W:".--",X:"-..-",Y:"-.--",Z:"--..",0:"-----",1:".----",2:"..---",3:"...--",4:"....-",5:".....",6:"-....",7:"--...",8:"---..",9:"----."};
  const MORSE_REVERSE = Object.fromEntries(Object.entries(MORSE).map(([k,v]) => [v,k]));
  const EXTRA_MIME = {txt:"text/plain",html:"text/html",htm:"text/html",css:"text/css",js:"text/javascript",json:"application/json",pdf:"application/pdf",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",gif:"image/gif",svg:"image/svg+xml",mp3:"audio/mpeg",mp4:"video/mp4",zip:"application/zip",csv:"text/csv",xml:"application/xml",md:"text/markdown",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};

  function parseCSV(input) {
    const rows = []; let row = [], cell = "", quoted = false;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (ch === '"' && quoted && input[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) { row.push(cell); cell = ""; }
      else if ((ch === "\n" || ch === "\r") && !quoted) {
        if (ch === "\r" && input[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += ch;
    }
    row.push(cell); if (row.some(v => v.length) || !rows.length) rows.push(row);
    return rows;
  }
  function csvCell(value) { const s = String(value ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s; }
  function gcd(a,b) { a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b)); while (b) [a,b] = [b,a % b]; return a || 1; }
  function toRoman(num) {
    if (!Number.isInteger(num) || num < 1 || num > 3999999) throw new Error("Enter a whole number from 1 to 3,999,999.");
    const vals = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
    let out = ""; for (const [v,s] of vals) while (num >= v) { out += s; num -= v; } return out;
  }
  function fromRoman(str) {
    const s = str.toUpperCase().trim(); if (!/^[IVXLCDM]+$/.test(s)) throw new Error("Enter a valid Roman numeral or an integer.");
    const map = {I:1,V:5,X:10,L:50,C:100,D:500,M:1000}; let total = 0;
    for (let i = 0; i < s.length; i++) total += map[s[i]] < (map[s[i+1]] || 0) ? -map[s[i]] : map[s[i]];
    if (toRoman(total) !== s) throw new Error("That Roman numeral is not in canonical form."); return total;
  }
  function relativeLuminance(hex) {
    const h = hex.replace("#",""); if (!/^[\da-f]{6}$/i.test(h)) throw new Error("Enter a six-digit HEX colour.");
    const vals = [0,2,4].map(i => parseInt(h.slice(i,i+2),16)/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    return .2126*vals[0]+.7152*vals[1]+.0722*vals[2];
  }
  function colorMix(hex, target, amount) {
    const a = [0,2,4].map(i => parseInt(hex.slice(1+i,3+i),16));
    const b = target === "white" ? [255,255,255] : [0,0,0];
    return "#" + a.map((v,i) => Math.round(v+(b[i]-v)*amount).toString(16).padStart(2,"0")).join("");
  }
  function extraValues() {
    const values = {};
    document.querySelectorAll("#workspace [id^='extra-']").forEach(el => {
      if (el.type === "checkbox") values[el.id.slice(6)] = el.checked;
      else values[el.id.slice(6)] = el.value;
    });
    return values;
  }
  function extraTextOperation(id, text, v) {
    const words = text.trim() ? (text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || []) : [];
    switch(id) {
      case "text-reverse": return `Characters reversed:\n${[...text].reverse().join("")}\n\nWords reversed:\n${words.slice().reverse().join(" ")}`;
      case "reading-time": { const count=words.length, mins=count/200; return `Words: ${count}\nAt 200 words/minute: ${mins<1?Math.max(1,Math.ceil(mins*60))+" seconds":Math.ceil(mins)+" minute(s)"}\nAt 130 words/minute: ${Math.max(1,Math.ceil(count/130))} minute(s)`; }
      case "word-frequency": { const m=new Map(); words.forEach(w=>{const k=w.toLocaleLowerCase();m.set(k,(m.get(k)||0)+1)}); return [...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,100).map(([w,n])=>`${w}: ${n}`).join("\n")||"No words found."; }
      case "sort-lines": { const a=text.split(/\r?\n/); a.sort((x,y)=>x.localeCompare(y,undefined,{numeric:true,sensitivity:"base"})); return (v["sort-order"]||"asc")==="desc"?a.reverse().join("\n"):a.join("\n"); }
      case "line-numbers": return text.split(/\r?\n/).map((line,i)=>`${String(i+1).padStart(3," ")}. ${line}`).join("\n");
      case "remove-line-breaks": return text.replace(/\s*\r?\n\s*/g," ").replace(/[ \t]{2,}/g," ").trim();
      case "remove-punctuation": return text.replace(/[\p{P}\p{S}]/gu," ").replace(/\s{2,}/g," ").trim();
      case "extract-emails": return [...new Set(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)||[])].join("\n")||"No email addresses found.";
      case "extract-urls": return [...new Set(text.match(/https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/gi)||[])].join("\n")||"No URLs found.";
      case "extract-phones": return [...new Set(text.match(/(?:\+?\d[\d ().-]{6,}\d)/g)||[])].map(s=>s.trim()).join("\n")||"No phone-like numbers found.";
      case "find-replace": { if(!v.find) throw new Error("Enter the text to find."); const escaped=v.find.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"); const re=new RegExp(escaped,v["ignore-case"]?"gi":"g"); const count=(text.match(re)||[]).length; return `Replacements: ${count}\n\n${text.replace(re,v.replace??"")}`; }
      case "text-binary": return [...new TextEncoder().encode(text)].map(b=>b.toString(2).padStart(8,"0")).join(" ");
      case "binary-text": { const groups=text.trim().split(/[\s,]+/).filter(Boolean); if(!groups.length) return ""; if(groups.some(x=>!/^[01]{1,8}$/.test(x))) throw new Error("Use binary bytes containing only 0 and 1, separated by spaces."); return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(groups.map(x=>parseInt(x,2)))); }
      case "text-morse": return text.toUpperCase().split("").map(ch=>ch===" "?"/":(MORSE[ch]||"?")).join(" ");
      case "morse-text": return text.trim().split(/\s*\/\s*/).map(part=>part.trim().split(/\s+/).map(code=>MORSE_REVERSE[code]||"?").join("")).join(" ");
      case "html-escape": case "xml-escape": return text.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
      case "html-unescape": case "xml-unescape": { const box=document.createElement("textarea"); box.innerHTML=text; return box.value; }
      case "markdown-html": { let html=esc(text); html=html.replace(/^### (.*)$/gm,"<h3>$1</h3>").replace(/^## (.*)$/gm,"<h2>$1</h2>").replace(/^# (.*)$/gm,"<h1>$1</h1>").replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/`(.+?)`/g,"<code>$1</code>").replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2">$1</a>'); return html.split(/\n{2,}/).map(p=>/^<h[1-3]>/.test(p)?p:`<p>${p.replace(/\n/g,"<br>")}</p>`).join("\n"); }
      case "json-csv": { const a=JSON.parse(text); if(!Array.isArray(a)||!a.length||typeof a[0]!=="object") throw new Error("Input must be a non-empty JSON array of objects."); const headers=[...new Set(a.flatMap(o=>Object.keys(o)))]; return [headers.map(csvCell).join(","),...a.map(o=>headers.map(h=>csvCell(typeof o[h]==="object"&&o[h]!==null?JSON.stringify(o[h]):o[h])).join(","))].join("\n"); }
      case "csv-json": case "csv-viewer": { const rows=parseCSV(text); if(!rows.length||!rows[0].length) throw new Error("Paste CSV data first."); const headers=rows[0].map((h,i)=>h.trim()||`column${i+1}`); const records=rows.slice(1).filter(r=>r.some(c=>c!=="")).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]??""]))); return id==="csv-json"?JSON.stringify(records,null,2):`Rows: ${records.length}\nColumns: ${headers.length}\nHeaders: ${headers.join(" · ")}\n\n${JSON.stringify(records.slice(0,100),null,2)}`; }
      case "duplicate-words": { const seen=new Set(); return text.replace(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu,w=>{const k=w.toLocaleLowerCase();if(seen.has(k))return "";seen.add(k);return w}).replace(/\s{2,}/g," ").trim(); }
      case "blank-lines": return text.split(/\r?\n/).filter(line=>line.trim()).join("\n");
      case "text-hex": return [...new TextEncoder().encode(text)].map(b=>b.toString(16).padStart(2,"0")).join(" ");
      case "hex-text": { const h=text.replace(/0x/gi,"").replace(/[^0-9a-f]/gi,""); if(!h||h.length%2) throw new Error("Enter an even number of hexadecimal digits."); return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(h.match(/.{2}/g).map(b=>parseInt(b,16)))); }
      case "unicode-inspector": return [...text].map((ch,i)=>`[${i}] ${JSON.stringify(ch)}  U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4,"0")}  ${ch.codePointAt(0)}`).join("\n");
      case "paragraph-counter": return `Paragraphs: ${text.trim()?text.trim().split(/\n\s*\n/).filter(p=>p.trim()).length:0}`;
      case "sentence-counter": return `Sentences (approx.): ${(text.match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g)||[]).filter(s=>s.trim()).length}`;
      case "word-wrap": { const width=Math.max(10,Math.min(500,Number(v.width)||80)); return text.split(/\r?\n/).map(line=>{const ws=line.split(/\s+/);let out="",cur="";for(const w of ws){if(!w)continue;if(cur&&cur.length+1+w.length>width){out+=cur+"\n";cur=w}else cur+=(cur?" ":"")+w}return out+cur}).join("\n"); }
      case "markdown-table": { const rows=parseCSV(text.replace(/\t/g,",")); if(!rows.length) throw new Error("Add table rows, using commas or tabs between cells."); const width=Math.max(...rows.map(r=>r.length)); const norm=rows.map(r=>Array.from({length:width},(_,i)=>String(r[i]??"").replace(/\|/g,"\\|").trim())); const make=r=>`| ${r.join(" | ")} |`; return [make(norm[0]),make(Array(width).fill("---")),...norm.slice(1).map(make)].join("\n"); }
      case "html-format": { let s=text.replace(/>\s*</g,">\n<"), depth=0; return s.split(/\r?\n/).map(line=>{const x=line.trim();if(/^<\//.test(x))depth=Math.max(0,depth-1);const out="  ".repeat(depth)+x;if(/^<[^!/][^>]*[^/]?>$/.test(x)&&!/^<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b/i.test(x)&&!/<\/[^>]+>/.test(x))depth++;return out}).join("\n"); }
      case "css-format": { const s=text.replace(/\/\*[\s\S]*?\*\//g,"").replace(/\s*\{\s*/g," {\n  ").replace(/;\s*/g,";\n  ").replace(/\s*}\s*/g,"\n}\n\n").replace(/\n\s*\n\s*\n/g,"\n\n"); return s.trim(); }
      case "sql-format": return text.replace(/\s+/g," ").replace(/\b(SELECT|FROM|WHERE|AND|OR|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|ON|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|INSERT INTO|VALUES|UPDATE|SET|DELETE FROM)\b/gi,"\n$1").trim().replace(/^\n/,"");
      case "query-parser": { let q=text.trim(); if(!q)throw new Error("Paste a URL or query string."); if(q.includes("://")){const u=new URL(q);q=u.search.slice(1)}else q=q.replace(/^\?/ ,"");const params=new URLSearchParams(q);return [...params.entries()].map(([k,val],i)=>`${i+1}. ${k} = ${val}`).join("\n")||"No query parameters found."; }
      case "css-minify": return text.replace(/\/\*[\s\S]*?\*\//g,"").replace(/\s+/g," ").replace(/\s*([{}:;,])\s*/g,"$1").replace(/;}/g,"}").trim();
      default: throw new Error("This tool is not configured yet.");
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function loadLocalImage(file) {
    return new Promise((resolve,reject)=>{ const url=URL.createObjectURL(file), img=new Image(); img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("The selected file could not be read as an image."))};img.src=url; });
  }
  function canvasBlob(canvas,type="image/png",quality) { return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("The browser could not export this image format.")),type,quality)); }
  function drawContained(canvas,img,width,height,fit="contain",background="#ffffff",transparent=false) {
    if(width*height>40000000) throw new Error("The requested output is too large. Keep the output below 40 megapixels.");
    canvas.width=width;canvas.height=height;const ctx=canvas.getContext("2d");
    if(!transparent){ctx.fillStyle=background;ctx.fillRect(0,0,width,height)}
    if(fit==="stretch")ctx.drawImage(img,0,0,width,height);
    else {const scale=Math.min(width/img.width,height/img.height);const w=img.width*scale,h=img.height*scale;ctx.drawImage(img,(width-w)/2,(height-h)/2,w,h)}
    return canvas;
  }
  function wireExtraTool(id) {
    const allIds=new Set(["bhasabot",...EXTRA_TEXT_IDS,...Object.keys(EXTRA_FIELDS),"image-resolution","icon-maker","image-info","image-data-url","data-url-image","favicon-maker","image-watermark","palette-image","image-aspect-ratio","user-agent","browser-support","file-hash"]);
    if(!allIds.has(id)) return false;
    if(id==="bhasabot") return true;
    const out=$("#out"), run=$("#extra-run");
    if(!run||!out)return true;
    const values=extraValues();
    const text=()=>$("#extra-text")?.value||"";
    const fileInput=$("#extra-file");
    let selectedFile=null, selectedImage=null, iconBlobs={}, faviconBlobs={};
    if(fileInput) fileInput.onchange=async()=>{
      selectedFile=fileInput.files?.[0]||null; selectedImage=null; iconBlobs={}; faviconBlobs={};
      const preview=$("#extra-preview"); if(preview)preview.innerHTML="";
      ["#download-192","#download-512","#download-favicon-32","#download-favicon-48"].forEach(selector=>{const button=$(selector);if(button)button.disabled=true;});
      if(!selectedFile)return;
      try {
        if(selectedFile.type.startsWith("image/")){
          selectedImage=await loadLocalImage(selectedFile);
          if(preview&&["image-resolution","icon-maker","image-info","favicon-maker","image-watermark","palette-image","image-aspect-ratio"].includes(id)){
            const img=document.createElement("img");img.src=URL.createObjectURL(selectedFile);img.alt="Selected image preview";img.className="extra-image-preview";preview.appendChild(img);
          }
          if(["image-info","image-aspect-ratio"].includes(id))out.textContent=`${selectedFile.name}\n${selectedImage.width} × ${selectedImage.height} px\n${selectedFile.type || "Unknown image format"}\n${(selectedFile.size/1024).toFixed(1)} KB`;
        }
      } catch(e){out.textContent=e.message}
    };
    if(id==="icon-maker"){
      const d192=$("#download-192"),d512=$("#download-512");
      if(d192)d192.onclick=()=>iconBlobs[192]&&downloadBlob(iconBlobs[192],"icon-192.png");
      if(d512)d512.onclick=()=>iconBlobs[512]&&downloadBlob(iconBlobs[512],"icon-512.png");
    }
    if(id==="favicon-maker"){
      const d32=$("#download-favicon-32"),d48=$("#download-favicon-48");
      if(d32)d32.onclick=()=>faviconBlobs[32]&&downloadBlob(faviconBlobs[32],"favicon-32.png");
      if(d48)d48.onclick=()=>faviconBlobs[48]&&downloadBlob(faviconBlobs[48],"favicon-48.png");
    }
    run.onclick=async()=>{
      const v=extraValues();
      try {
        if(id==="data-url-image"){
          const data=text().trim();if(!data.startsWith("data:image/"))throw new Error("Paste a valid image data URL beginning with data:image/.");
          const blob=await (await fetch(data)).blob();const ext=(blob.type.split("/")[1]||"png").replace("jpeg","jpg");downloadBlob(blob,`decoded-image.${ext}`);out.textContent=`Decoded ${blob.type || "image"} · ${(blob.size/1024).toFixed(1)} KB. Download started.`;return;
        }
        if(id==="file-hash"){
          if(!selectedFile)throw new Error("Choose a file first.");if(!crypto?.subtle)throw new Error("Web Crypto is unavailable. Open the site over HTTPS.");
          const digest=await crypto.subtle.digest("SHA-256",await selectedFile.arrayBuffer());const hex=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");out.textContent=`File: ${selectedFile.name}\nAlgorithm: SHA-256\n\n${hex}`;return;
        }
        if(id==="image-resolution"){
          if(!selectedImage)throw new Error("Choose an image first.");const w=Math.floor(Number(v.width)),h=Math.floor(Number(v.height));if(!w||!h||w>12000||h>12000)throw new Error("Enter valid dimensions from 1 to 12,000 pixels.");
          const canvas=document.createElement("canvas");drawContained(canvas,selectedImage,w,h,v.fit||"contain",v.bg||"#ffffff",false);const blob=await canvasBlob(canvas,"image/png");downloadBlob(blob,`resized-${w}x${h}.png`);out.textContent=`Output created at exactly ${w} × ${h} pixels. The full image is preserved with contain mode; no crop was applied.`;return;
        }
        if(id==="icon-maker"){
          if(!selectedImage)throw new Error("Choose an image first.");
          for(const size of [192,512]){const canvas=document.createElement("canvas");drawContained(canvas,selectedImage,size,size,v.fit||"contain","#ffffff",!!v.transparent);iconBlobs[size]=await canvasBlob(canvas,"image/png");}
          $("#download-192").disabled=false;$("#download-512").disabled=false;out.textContent="Both icon files are ready: icon-192.png (192×192) and icon-512.png (512×512). The image was contained, not cropped. Use the download buttons above.";return;
        }
        if(id==="favicon-maker"){
          if(!selectedImage)throw new Error("Choose an image first.");
          for(const size of [32,48]){const c=document.createElement("canvas");drawContained(c,selectedImage,size,size,"contain","#ffffff",true);faviconBlobs[size]=await canvasBlob(c);}
          $("#download-favicon-32").disabled=false;$("#download-favicon-48").disabled=false;
          out.textContent="Both favicon files are ready: 32×32 and 48×48 PNG. The full artwork was contained without cropping. Use the download buttons above.";return;
        }
        if(["image-info","image-aspect-ratio"].includes(id)){
          if(!selectedImage)throw new Error("Choose an image first.");const w=selectedImage.width,h=selectedImage.height,g=gcd(w,h);out.textContent=`File: ${selectedFile.name}\nDimensions: ${w} × ${h} px\nAspect ratio: ${w/g}:${h/g}\nMegapixels: ${(w*h/1000000).toFixed(2)} MP\nFormat: ${selectedFile.type||"Unknown"}\nFile size: ${(selectedFile.size/1024).toFixed(2)} KB`;return;
        }
        if(id==="image-data-url"){
          if(!selectedFile)throw new Error("Choose an image first.");const reader=new FileReader();reader.onload=()=>{out.textContent=String(reader.result||"")};reader.onerror=()=>{out.textContent="Could not read the image."};reader.readAsDataURL(selectedFile);return;
        }
        if(id==="image-watermark"){
          if(!selectedImage)throw new Error("Choose an image first.");const label=String(v.watermark||"").trim();if(!label)throw new Error("Enter watermark text.");const c=document.createElement("canvas");c.width=selectedImage.width;c.height=selectedImage.height;const ctx=c.getContext("2d");ctx.drawImage(selectedImage,0,0);const fontSize=Math.max(16,Math.round(c.width*.035));ctx.font=`600 ${fontSize}px sans-serif`;ctx.textAlign="right";ctx.textBaseline="bottom";ctx.fillStyle=`rgba(255,255,255,${Math.max(.1,Math.min(1,Number(v.opacity)||.55))})`;ctx.shadowColor="rgba(0,0,0,.65)";ctx.shadowBlur=3;ctx.fillText(label,c.width-fontSize*.7,c.height-fontSize*.65);downloadBlob(await canvasBlob(c),"watermarked-image.png");out.textContent="Watermark applied. Download started.";return;
        }
        if(id==="palette-image"){
          if(!selectedImage)throw new Error("Choose an image first.");const c=document.createElement("canvas");c.width=64;c.height=64;const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(selectedImage,0,0,64,64);const data=ctx.getImageData(0,0,64,64).data,map=new Map();for(let i=0;i<data.length;i+=16){if(data[i+3]<100)continue;const rgb=[data[i],data[i+1],data[i+2]].map(n=>Math.round(n/32)*32);const hex="#"+rgb.map(n=>Math.min(255,n).toString(16).padStart(2,"0")).join("");map.set(hex,(map.get(hex)||0)+1)}out.textContent=[...map].sort((a,b)=>b[1]-a[1]).slice(0,12).map(([hex,n])=>`${hex}  ·  ${n} sampled pixels`).join("\n");return;
        }
        if(id==="user-agent"){
          let hints={};
          try { if(navigator.userAgentData?.getHighEntropyValues) hints=await navigator.userAgentData.getHighEntropyValues(["platformVersion","architecture","model","bitness","fullVersionList","wow64"]); } catch {}
          const ua=navigator.userAgent||"Not exposed";
          const brands=(hints.fullVersionList||navigator.userAgentData?.brands||[]).filter(x=>!String(x.brand).includes("Not A Brand")).map(x=>`${x.brand} ${x.version}`).join(", ");
          const mobile=typeof navigator.userAgentData?.mobile==="boolean"?navigator.userAgentData.mobile:/Android|iPhone|iPod|Mobile|Windows Phone/i.test(ua);
          const tablet=/iPad|Tablet/i.test(ua)||(!mobile&&navigator.maxTouchPoints>1&&Math.min(screen.width,screen.height)>=600);
          const browser=brands||((ua.match(/(Edg|Chrome|CriOS|Firefox|FxiOS|Version|SamsungBrowser)\/([\d.]+)/)||[]).slice(1).join(" "))||"Could not identify";
          const os=navigator.userAgentData?.platform||(/Android/i.test(ua)?"Android":/iPhone|iPad|iPod/i.test(ua)?"iOS":/Windows/i.test(ua)?"Windows":/Mac OS X/i.test(ua)?"macOS":/Linux/i.test(ua)?"Linux":navigator.platform||"Unknown");
          const connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
          const rows=[
            ["Device type",tablet?"Tablet":mobile?"Mobile phone":"Desktop / other"], ["Device model",hints.model||"Not exposed by browser"], ["Operating system",`${os}${hints.platformVersion?" "+hints.platformVersion:""}`],
            ["Browser",browser], ["Browser engine",/AppleWebKit/i.test(ua)?"WebKit / Blink family":/Gecko\//i.test(ua)?"Gecko":"Not identified"], ["Mobile browser hint",navigator.userAgentData?.mobile===undefined?"Not available":String(navigator.userAgentData.mobile)],
            ["Platform",navigator.platform||"Not exposed"], ["Touch points",String(navigator.maxTouchPoints||0)], ["Viewport",`${innerWidth} × ${innerHeight} CSS px`], ["Screen",`${screen.width} × ${screen.height} px`],
            ["Pixel ratio",String(devicePixelRatio||1)], ["Orientation",screen.orientation?.type||"Not exposed"], ["Language",navigator.language||"Unknown"], ["Languages",(navigator.languages||[]).join(", ")||"Unknown"],
            ["Timezone",Intl.DateTimeFormat().resolvedOptions().timeZone||"Unknown"], ["Online",navigator.onLine?"Yes":"No"], ["Connection",connection?[connection.effectiveType||"Unknown",connection.downlink?connection.downlink+" Mbps":null,connection.saveData?"Data saver":""].filter(Boolean).join(" · "):"Not exposed"],
            ["Logical CPU cores",navigator.hardwareConcurrency?String(navigator.hardwareConcurrency):"Not exposed"], ["Device memory",navigator.deviceMemory?`${navigator.deviceMemory} GB approx.`:"Not exposed"], ["Architecture",hints.architecture||"Not exposed"], ["Bitness",hints.bitness||"Not exposed"]
          ];
          out.innerHTML=`<div class="ua-report-grid">${rows.map(([k,v])=>`<div class="ua-report-item"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div><details class="ua-raw"><summary>Full user-agent string</summary><code>${esc(ua)}</code></details><p class="small">Some browsers deliberately hide model, OS version and hardware details. “Not exposed” means the browser did not provide that information.</p>`;return;
        }
        if(id==="browser-support"){
          const checks={"Canvas":"canvas" in document.createElement("canvas"),"Web Crypto":"crypto" in window&&!!crypto.subtle,"Local storage":(()=>{try{localStorage.setItem("__mt_test","1");localStorage.removeItem("__mt_test");return true}catch{return false}})(),"IndexedDB":"indexedDB" in window,"Service workers":"serviceWorker" in navigator,"WebP export":(()=>{try{return document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp")}catch{return false}})(),"Clipboard API":"clipboard" in navigator,"File API":"File" in window,"OffscreenCanvas":"OffscreenCanvas" in window};out.textContent=Object.entries(checks).map(([k,b])=>`${b?"✓":"✕"} ${k}: ${b?"Supported":"Not supported"}`).join("\n");return;
        }
        if(!EXTRA_TEXT_IDS.has(id)) { out.textContent=runExtraCalculation(id,{...v,text:text()}); return; }
        const result=extraTextOperation(id,text(),v);out.textContent=result;
      } catch(e){out.textContent=`Unable to complete: ${e.message||e}`}
    };
    return true;
  }

  function runExtraCalculation(id,v) {
    const n=k=>Number(v[k]); const valid=(...keys)=>{for(const k of keys)if(!Number.isFinite(n(k)))throw new Error(`Enter a valid ${k} value.`)};
    switch(id){
      case "base-converter": { const from=n("from"),to=n("to"),raw=String(v.number||"").trim();valid("from","to");if(from<2||from>36||to<2||to>36||!/^[+-]?[0-9a-z]+$/i.test(raw))throw new Error("Use a number and bases from 2 to 36.");const value=parseInt(raw,from);if(!Number.isFinite(value)||value.toString(from)!==raw.replace(/^\+/ ,"").toLowerCase())throw new Error("The number is not valid in the selected source base.");return `${value.toString(to).toUpperCase()} (base ${to})`; }
      case "roman-numerals": {const s=String(v.value||"").trim();if(/^\d+$/.test(s))return toRoman(Number(s));return `${fromRoman(s)} (decimal)`;}
      case "prime-check": {valid("value");const x=n("value");if(!Number.isSafeInteger(x)||x<2)return `${x} is not a prime number.`;if(x%2===0)return x===2?"2 is prime.":`${x} is not prime (divisible by 2).`;for(let i=3;i<=Math.sqrt(x);i+=2)if(x%i===0)return `${x} is not prime (divisible by ${i}).`;return `${x} is prime.`;}
      case "factorial": {valid("value");const x=n("value");if(!Number.isInteger(x)||x<0||x>1000)throw new Error("Enter a whole number from 0 to 1000.");let r=1n;for(let i=2n;i<=BigInt(x);i++)r*=i;return `${x}! = ${r.toString()}`;}
      case "gcd-lcm": {valid("a","b");const a=Math.trunc(n("a")),b=Math.trunc(n("b"));if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b))throw new Error("Use safe whole numbers.");const g=gcd(a,b);return `GCD: ${g}\nLCM: ${a===0||b===0?0:Math.abs(a/g*b)}`;}
      case "ratio": {valid("a","b");const a=n("a"),b=n("b");if(!Number.isInteger(a)||!Number.isInteger(b)||a===0&&b===0)throw new Error("Enter whole numbers, not both zero.");const g=gcd(a,b);return `Simplified ratio: ${a/g}:${b/g}`;}
      case "fraction": {valid("n1","d1","n2","d2");let a=n("n1"),b=n("d1"),c=n("n2"),d=n("d2");if(!b||!d)throw new Error("Denominators cannot be zero.");let num,den;if(v.op==="+"){num=a*d+c*b;den=b*d}else if(v.op==="-"){num=a*d-c*b;den=b*d}else if(v.op==="*"){num=a*c;den=b*d}else{if(c===0)throw new Error("Cannot divide by a zero fraction.");num=a*d;den=b*c}if(den<0){num=-num;den=-den}const g=gcd(num,den);return `${num/g}/${den/g}  ≈  ${(num/den).toFixed(6)}`;}
      case "compound-interest": {valid("principal","rate","years","frequency");const p=n("principal"),r=n("rate")/100,t=n("years"),m=n("frequency");if(p<0||t<0||m<1||m>365||r<=-1)throw new Error("Check the amount, rate, years and compounding frequency.");const total=p*Math.pow(1+r/m,m*t);return `Final amount: ${total.toFixed(2)}\nInterest earned: ${(total-p).toFixed(2)}\nStarting amount: ${p.toFixed(2)}`;}
      case "loan-payment": {valid("principal","rate","years");const p=n("principal"),r=n("rate")/1200,months=Math.round(n("years")*12);if(p<=0||months<1||r<0)throw new Error("Enter a positive loan and term, with a non-negative rate.");const pay=r===0?p/months:p*r/(1-Math.pow(1+r,-months));return `Estimated monthly payment: ${pay.toFixed(2)}\nTotal of payments: ${(pay*months).toFixed(2)}\nTotal interest: ${(pay*months-p).toFixed(2)}\nPayments: ${months}`;}
      case "discount": {valid("price","discount");const p=n("price"),d=n("discount");if(p<0||d<0||d>100)throw new Error("Discount must be from 0% to 100% and price cannot be negative.");return `Sale price: ${(p*(1-d/100)).toFixed(2)}\nYou save: ${(p*d/100).toFixed(2)}\nDiscount: ${d}%`;}
      case "sales-tax": {valid("amount","rate");const a=n("amount"),r=n("rate");if(a<0||r<0)throw new Error("Values cannot be negative.");return `Tax amount: ${(a*r/100).toFixed(2)}\nTotal including tax: ${(a*(1+r/100)).toFixed(2)}`;}
      case "unit-price": {valid("cost","quantity");if(n("cost")<0||n("quantity")<=0)throw new Error("Enter a non-negative cost and a positive quantity.");return `Unit price: ${(n("cost")/n("quantity")).toFixed(4)} per ${v.unit||"unit"}`;}
      case "grade": {valid("score","max");if(n("max")<=0||n("score")<0||n("score")>n("max"))throw new Error("Earned marks must be between zero and maximum marks.");const p=n("score")/n("max")*100;const grade=p>=80?"A+":p>=70?"A":p>=60?"A-":p>=50?"B":p>=40?"C":p>=33?"D":"F";return `Percentage: ${p.toFixed(2)}%\nGrade (simple scale): ${grade}`;}
      case "pythagorean": {valid("a","b");if(n("a")<=0||n("b")<=0)throw new Error("Side lengths must be positive.");return `Hypotenuse: ${Math.hypot(n("a"),n("b")).toFixed(6)}`;}
      case "triangle-area": {valid("base","height");if(n("base")<=0||n("height")<=0)throw new Error("Base and height must be positive.");return `Triangle area: ${(n("base")*n("height")/2).toFixed(4)} square units`;}
      case "circle": {valid("radius");if(n("radius")<=0)throw new Error("Radius must be positive.");const r=n("radius");return `Diameter: ${(2*r).toFixed(4)}\nCircumference: ${(2*Math.PI*r).toFixed(4)}\nArea: ${(Math.PI*r*r).toFixed(4)}`;}
      case "rectangle": {valid("width","height");if(n("width")<=0||n("height")<=0)throw new Error("Width and height must be positive.");return `Area: ${(n("width")*n("height")).toFixed(4)}\nPerimeter: ${(2*(n("width")+n("height"))).toFixed(4)}\nDiagonal: ${Math.hypot(n("width"),n("height")).toFixed(4)}`;}
      case "speed": {valid("value");const factors={kmh:1,mph:1.609344,ms:3.6};const kph=n("value")*factors[v.from];return `${(kph/factors[v.to]).toFixed(6)} ${v.to==="kmh"?"km/h":v.to==="mph"?"mph":"m/s"}`;}
      case "data-units": {valid("value");const units={B:1,KB:1024,MB:1024**2,GB:1024**3,TB:1024**4};const bytes=n("value")*units[v.from];return `${(bytes/units[v.to]).toFixed(6)} ${v.to}`;}
      case "time-duration": {valid("hours","minutes","seconds");const s=n("hours")*3600+n("minutes")*60+n("seconds");if(s<0)throw new Error("Duration cannot be negative.");return `Total seconds: ${s}\nTotal minutes: ${(s/60).toFixed(2)}\nTotal hours: ${(s/3600).toFixed(3)}\nFormatted: ${Math.floor(s/3600)}h ${Math.floor(s%3600/60)}m ${Math.floor(s%60)}s`;}
      case "age": {if(!v.birth)throw new Error("Select a date of birth.");const b=new Date(v.birth+"T00:00:00"),now=new Date();if(b>now)throw new Error("Date of birth cannot be in the future.");let y=now.getFullYear()-b.getFullYear(),m=now.getMonth()-b.getMonth(),d=now.getDate()-b.getDate();if(d<0){m--;d+=new Date(now.getFullYear(),now.getMonth(),0).getDate()}if(m<0){y--;m+=12}return `Age: ${y} years, ${m} months, ${d} days`;}
      case "date-add": {if(!v.date)throw new Error("Select a date.");valid("days");const d=new Date(v.date+"T12:00:00");d.setDate(d.getDate()+Math.trunc(n("days")));return d.toLocaleDateString(undefined,{weekday:"long",year:"numeric",month:"long",day:"numeric"});}
      case "workdays": {if(!v.start||!v.end)throw new Error("Select both dates.");let d=new Date(v.start+"T12:00:00"),end=new Date(v.end+"T12:00:00");if(d>end)[d,end]=[end,d];const first=d.getTime(),last=end.getTime();let count=0;for(;d<=end;d.setDate(d.getDate()+1)){const day=d.getDay();if(day!==0&&day!==6)count++}return `Weekdays (Monday–Friday): ${count}\nCalendar days, inclusive: ${Math.round((last-first)/86400000)+1}`;}
      case "week-number": {if(!v.date)throw new Error("Select a date.");const d=new Date(v.date+"T12:00:00"),u=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));u.setUTCDate(u.getUTCDate()+4-(u.getUTCDay()||7));const yearStart=new Date(Date.UTC(u.getUTCFullYear(),0,1));const week=Math.ceil((((u-yearStart)/86400000)+1)/7);return `ISO week: ${week}\nISO week-year: ${u.getUTCFullYear()}\nWeekday: ${d.toLocaleDateString(undefined,{weekday:"long"})}`;}
      case "timezone": {if(!v.date||!v.zone)throw new Error("Enter a date/time and IANA time zone.");const d=new Date(v.date);if(isNaN(d))throw new Error("Invalid date and time.");try{return new Intl.DateTimeFormat(undefined,{dateStyle:"full",timeStyle:"long",timeZone:v.zone}).format(d)+`\n\nUTC: ${d.toISOString()}\nTarget zone: ${v.zone}`}catch{throw new Error("That time-zone identifier is not recognized. Try Asia/Dhaka or Europe/London.")}}
      case "countdown": {if(!v.target)throw new Error("Select a target date and time.");const delta=new Date(v.target)-Date.now();if(!Number.isFinite(delta))throw new Error("Invalid target date.");if(delta<0)return `The target time passed ${Math.abs(delta/86400000).toFixed(2)} days ago.`;const days=Math.floor(delta/86400000),hours=Math.floor(delta%86400000/3600000),mins=Math.floor(delta%3600000/60000),secs=Math.floor(delta%60000/1000);return `${days} days · ${hours} hours · ${mins} minutes · ${secs} seconds remaining`;}
      case "uuid-validator": return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.uuid||"")?"Valid UUID format.":"Not a valid UUID v1–v8 format.";
      case "password-strength": {const p=String(v.password||"");if(!p)throw new Error("Enter a password to check. It is not stored.");let score=0;score+=p.length>=8?1:0;score+=p.length>=12?1:0;score+=/[a-z]/.test(p)&&/[A-Z]/.test(p)?1:0;score+=/\d/.test(p)?1:0;score+=/[^A-Za-z0-9]/.test(p)?1:0;score+=new Set(p).size>=p.length*.7?1:0;const level=score<=2?"Weak":score<=4?"Fair":score<=5?"Good":"Strong";return `Estimated strength: ${level}\nLength: ${p.length} characters\nChecks passed: ${score}/6\n\nThis is a local heuristic, not a security audit. Avoid reusing passwords.`;}
      case "passphrase": {const list=["amber","anchor","apple","atlas","bamboo","beacon","birch","breeze","canyon","cedar","circle","cloud","comet","coral","crystal","delta","dawn","ember","fern","field","forest","fox","galaxy","garden","glacier","harbor","hazel","honey","island","jasmine","juniper","kettle","lantern","lemon","maple","meadow","meteor","mint","moon","nebula","ocean","olive","orbit","orchid","pebble","pine","planet","plum","quartz","river","rocket","saffron","sail","silver","spruce","star","stone","summer","thunder","tiger","valley","velvet","violet","willow","wind","winter"];const count=Math.max(3,Math.min(8,Math.floor(Number(v.count)||5)));const a=new Uint32Array(count+1);crypto.getRandomValues(a);return Array.from({length:count},(_,i)=>list[a[i]%list.length]).join("-")+"-"+(1000+a[count]%9000);}
      case "color-contrast": {const a=relativeLuminance(v.foreground),b=relativeLuminance(v.background),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);return `Contrast ratio: ${ratio.toFixed(2)}:1\nWCAG AA normal text: ${ratio>=4.5?"PASS":"FAIL"}\nWCAG AA large text: ${ratio>=3?"PASS":"FAIL"}\nWCAG AAA normal text: ${ratio>=7?"PASS":"FAIL"}`;}
      case "gradient": {const a=v.c1,b=v.c2,angle=Math.max(0,Math.min(360,n("angle")));if(!/^#[0-9a-f]{6}$/i.test(a)||!/^#[0-9a-f]{6}$/i.test(b))throw new Error("Choose two valid HEX colours.");return `background: linear-gradient(${angle}deg, ${a}, ${b});`;}
      case "color-shades": {const h=v.hex;if(!/^#[0-9a-f]{6}$/i.test(h))throw new Error("Enter a six-digit HEX colour.");return [10,20,30,40,50].map(p=>`Lighter ${p}%: ${colorMix(h,"white",p/100)}`).concat([10,20,30,40,50].map(p=>`Darker ${p}%: ${colorMix(h,"black",p/100)}`)).join("\n");}
      case "box-shadow": {const vals=["x","y","blur","spread","opacity"];valid(...vals);if(n("blur")<0||n("opacity")<0||n("opacity")>1)throw new Error("Blur must be non-negative and opacity must be 0–1.");return `box-shadow: ${n("x")}px ${n("y")}px ${n("blur")}px ${n("spread")}px rgba(0, 0, 0, ${n("opacity")});`;}
      case "border-radius": {valid("tl","tr","br","bl");return `border-radius: ${n("tl")}px ${n("tr")}px ${n("br")}px ${n("bl")}px;`;}
      case "mime-lookup": {const ext=String(v.extension||"").trim().replace(/^\./,"").toLowerCase();return EXTRA_MIME[ext]||"Unknown extension. Add a leading dot only if needed; lookup is limited to common types.";}
      case "file-size": {valid("value");const b=n("value");if(b<0)throw new Error("File size cannot be negative.");return `${b.toLocaleString()} bytes\n${(b/1024).toFixed(3)} KB\n${(b/1024**2).toFixed(4)} MB\n${(b/1024**3).toFixed(6)} GB\n${(b/1000**2).toFixed(4)} MB (decimal)`;}
      default: return extraTextOperation(id,v.text||"",v);
    }
  }

  function wire(id) {
    const out = $("#out");
    const copyBtnEl = $("#copy-out");
    if (copyBtnEl) {
      copyBtnEl.onclick = () => {
        if (!out || !out.textContent) return;
        navigator.clipboard?.writeText(out.textContent).then(() => {
          const orig = copyBtnEl.textContent;
          copyBtnEl.textContent = "Copied!";
          setTimeout(() => { copyBtnEl.textContent = orig; }, 1200);
        }).catch(() => {});
      };
    }

    if (id === "calculator") {
      $("#calc").onclick = () => {
        try {
          out.textContent = safeEvalMath($("#expr").value);
        } catch (e) {
          out.textContent = e.message;
        }
      };
    }

    if (id === "percentage") {
      $("#calc").onclick = () => {
        const p = Number($("#pct").value), v = Number($("#val").value);
        if (!Number.isFinite(p) || !Number.isFinite(v)) { out.textContent = "Enter valid numbers."; return; }
        const res = (p * v) / 100;
        out.textContent = `${p}% of ${v} = ${res}\n${v} + ${p}% = ${v + res}\n${v} - ${p}% = ${v - res}`;
      };
    }

    if (id === "converter") {
      $("#calc").onclick = () => {
        let n = Number($("#num").value), k = $("#kind").value;
        if (!Number.isFinite(n)) { out.textContent = "Enter a valid number."; return; }
        let f = {
          "km-mi": x => `${(x * 0.621371).toFixed(4)} miles`,
          "mi-km": x => `${(x * 1.60934).toFixed(4)} km`,
          "kg-lb": x => `${(x * 2.20462).toFixed(4)} lbs`,
          "lb-kg": x => `${(x * 0.453592).toFixed(4)} kg`,
          "cm-in": x => `${(x * 0.393701).toFixed(4)} inches`,
          "in-cm": x => `${(x * 2.54).toFixed(4)} cm`,
          "l-ml": x => `${x * 1000} ml`,
          "ml-l": x => `${x / 1000} L`,
          "gb-mb": x => `${x * 1024} MB`,
          "mb-gb": x => `${(x / 1024).toFixed(4)} GB`,
          "c-f": x => `${((x * 9) / 5 + 32).toFixed(2)} °F`,
          "f-c": x => `${(((x - 32) * 5) / 9).toFixed(2)} °C`
        };
        out.textContent = f[k](n);
      };
    }

    if (id === "words") {
      $("#text").oninput = () => {
        let s = $("#text").value;
        out.textContent = `Words: ${s.trim() ? s.trim().split(/\s+/).length : 0} · Characters: ${s.length} · Characters (no spaces): ${s.replace(/\s/g, "").length} · Lines: ${s ? s.split(/\r?\n/).length : 0}`;
      };
    }

    if (id === "compare") {
      $("#calc").onclick = () => {
        let a = $("#a").value.split(/\r?\n/), b = $("#b").value.split(/\r?\n/), n = Math.max(a.length, b.length), lines = [];
        for (let i = 0; i < n; i++) {
          if (a[i] !== b[i]) lines.push(`Line ${i + 1}:\n- ${a[i] ?? "(missing)"}\n+ ${b[i] ?? "(missing)"}`);
        }
        out.textContent = lines.length ? lines.join("\n\n") : "Texts match exactly.";
      };
    }

    if (id === "json") {
      document.querySelectorAll("[data-action]").forEach(b => b.onclick = () => {
        try {
          let obj = JSON.parse($("#text").value);
          out.textContent = b.dataset.action === "Minify" ? JSON.stringify(obj) : b.dataset.action === "Validate" ? "Valid JSON ✓" : JSON.stringify(obj, null, 2);
        } catch (e) {
          out.textContent = "Invalid JSON: " + e.message;
        }
      });
    }

    if (id === "base64") {
      $("#encode").onclick = () => {
        try {
          const bytes = new TextEncoder().encode($("#text").value);
          let bin = "";
          bytes.forEach(b => bin += String.fromCharCode(b));
          out.textContent = btoa(bin);
        } catch (e) { out.textContent = e.message; }
      };
      $("#decode").onclick = () => {
        try {
          const bin = atob($("#text").value.trim());
          const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
          out.textContent = new TextDecoder().decode(bytes);
        } catch { out.textContent = "Invalid Base64 input."; }
      };
    }

    if (id === "password") {
      $("#calc").onclick = () => {
        let chars = "abcdefghijklmnopqrstuvwxyz";
        if ($("#upper").checked) chars += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        if ($("#nums").checked) chars += "0123456789";
        if ($("#symbols").checked) chars += "!@#$%^&*()-_=+[]{};:,.?";
        let n = Math.max(4, Math.min(128, Number($("#len").value) || 20)), s = "";
        let bytes = new Uint32Array(n);
        crypto.getRandomValues(bytes);
        for (let i = 0; i < n; i++) s += chars[bytes[i] % chars.length];
        out.textContent = s;
      };
    }

    if (id === "image-resize" || id === "image-compress") {
      let image = null;
      $("#file").onchange = e => {
        let f = e.target.files[0];
        if (!f) return;
        image = new Image();
        image.onload = () => {
          $("#preview").innerHTML = `<img style="max-width:100%;max-height:280px;border-radius:10px" src="${image.src}">`;
          if (id === "image-resize") {
            $("#w").value = image.width;
            $("#h").value = image.height;
          }
          out.textContent = `Loaded: ${image.width} × ${image.height} px (${(f.size / 1024).toFixed(1)} KB)`;
        };
        image.src = URL.createObjectURL(f);
      };
      if (id === "image-resize") {
        $("#w").oninput = () => {
          if (image && $("#keep-ratio").checked && $("#w").value) {
            $("#h").value = Math.round((Number($("#w").value) / image.width) * image.height);
          }
        };
        $("#h").oninput = () => {
          if (image && $("#keep-ratio").checked && $("#h").value) {
            $("#w").value = Math.round((Number($("#h").value) / image.height) * image.width);
          }
        };
      }
      $("#calc").onclick = () => {
        if (!image) { out.textContent = "Choose an image first."; return; }
        let c = document.createElement("canvas"), w = image.width, h = image.height;
        if (id === "image-resize") {
          w = Math.max(1, Math.min(8000, Number($("#w").value) || w));
          h = Math.max(1, Math.min(8000, Number($("#h").value) || h));
        }
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(image, 0, 0, w, h);
        let q = id === "image-compress" ? Math.max(0.1, Math.min(1, Number($("#quality").value) || 0.75)) : 0.92;
        c.toBlob(blob => {
          if (!blob) { out.textContent = "Could not process this image."; return; }
          let a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = id === "image-resize" ? `resized-${w}x${h}.jpg` : "compressed-image.jpg";
          a.click();
          out.textContent = `Done! ${w} × ${h} px · ${(blob.size / 1024).toFixed(1)} KB. Download started.`;
        }, "image/jpeg", q);
      };
    }

    if (id === "case") {
      let s = $("#text");
      $("#upper").onclick = () => s.value = s.value.toUpperCase();
      $("#lower").onclick = () => s.value = s.value.toLowerCase();
      $("#titlecase").onclick = () => s.value = s.value.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      $("#sentencecase").onclick = () => s.value = s.value.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, c => c.toUpperCase());
      $("#copy-text").onclick = () => navigator.clipboard?.writeText(s.value).catch(() => {});
    }

    if (id === "clean") {
      $("#calc").onclick = () => out.textContent = $("#text").value.split(/\r?\n/).map(x => x.trim().replace(/ +/g, " ")).filter(Boolean).join("\n");
    }

    if (id === "random") {
      $("#calc").onclick = () => {
        let a = Math.ceil(Number($("#min").value)), b = Math.floor(Number($("#max").value)), cnt = Math.max(1, Math.min(100, Number($("#count").value) || 1));
        if (a > b) { out.textContent = "Minimum must be <= maximum."; return; }
        const nums = [];
        for (let i = 0; i < cnt; i++) nums.push(Math.floor(Math.random() * (b - a + 1)) + a);
        out.textContent = nums.join(", ");
      };
    }

    if (id === "date") {
      $("#calc").onclick = () => {
        if (!$("#d1").value || !$("#d2").value) { out.textContent = "Select both dates."; return; }
        const days = Math.round(Math.abs((new Date($("#d2").value) - new Date($("#d1").value)) / 86400000));
        out.textContent = `${days} days (${(days / 7).toFixed(1)} weeks)`;
      };
    }

    if (id === "average") {
      $("#calc").onclick = () => {
        let a = $("#text").value.split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        if (!a.length) { out.textContent = "Enter valid numbers."; return; }
        const sum = a.reduce((x, y) => x + y, 0);
        const sorted = [...a].sort((x, y) => x - y);
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
        out.textContent = `Count: ${a.length}\nSum: ${sum}\nAverage (Mean): ${(sum / a.length).toFixed(4)}\nMedian: ${median}\nMin: ${sorted[0]}\nMax: ${sorted[sorted.length - 1]}`;
      };
    }

    if (id === "color") {
      let h = $("#hex"), p = $("#picker");
      function update(v) {
        h.value = v;
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          p.value = v;
          let r = parseInt(v.slice(1, 3), 16), g = parseInt(v.slice(3, 5), 16), b = parseInt(v.slice(5, 7), 16);
          out.textContent = `HEX: ${v.toUpperCase()}\nRGB: rgb(${r}, ${g}, ${b})`;
        } else {
          out.textContent = "Enter a valid 6-digit HEX color (e.g. #336699).";
        }
      }
      h.oninput = () => update(h.value.trim());
      p.oninput = () => update(p.value);
      update(h.value);
    }

    if (id === "url") {
      $("#encode").onclick = () => out.textContent = encodeURIComponent($("#text").value);
      $("#decode").onclick = () => {
        try { out.textContent = decodeURIComponent($("#text").value); }
        catch { out.textContent = "Invalid percent-encoded text."; }
      };
    }

    if (id === "timestamp") {
      $("#to-date").onclick = () => {
        const val = Number($("#num").value.trim());
        if (!Number.isFinite(val)) { out.textContent = "Enter a valid Unix timestamp."; return; }
        const ms = Math.abs(val) > 1e11 ? val : val * 1000;
        const d = new Date(ms);
        if (isNaN(d.getTime())) { out.textContent = "Invalid timestamp."; return; }
        out.textContent = `UTC: ${d.toUTCString()}\nISO: ${d.toISOString()}\nLocal: ${d.toLocaleString()}`;
      };
      $("#to-ts").onclick = () => {
        if (!$("#date").value) { out.textContent = "Select a date/time."; return; }
        const ts = Math.floor(new Date($("#date").value).getTime() / 1000);
        out.textContent = `Unix Seconds: ${ts}\nUnix Milliseconds: ${ts * 1000}`;
      };
      $("#now-ts").onclick = () => {
        const now = Math.floor(Date.now() / 1000);
        $("#num").value = now;
        out.textContent = `Current Unix Seconds: ${now}\nUTC: ${new Date().toUTCString()}`;
      };
    }

    if (id === "notes") {
      const noteInput = $("#text"); let noteLoaded = false;
      loadUserData("notes", "mt-note", "").then(value => {
        if (!noteLoaded && noteInput) noteInput.value = typeof value === "string" ? value : "";
        noteLoaded = true; if (out) out.textContent = "Saved locally · automatic saving is on.";
      });
      const persistNote = () => {
        noteLoaded = true; saveUserData("notes", noteInput.value, "mt-note");
        out.textContent = "Saving locally…";
        Promise.resolve().then(() => { if (document.contains(noteInput)) out.textContent = "Auto-saved on this device."; });
      };
      noteInput.oninput = persistNote;
      noteInput.onblur = persistNote;
      $("#save-note").onclick = persistNote;
      $("#clear-note").onclick = () => { noteInput.value = ""; removeUserData("notes", "mt-note").then(() => { if (out) out.textContent = "Note cleared from this device."; }); };
    }

    if (id === "todo") {
      let tasks = []; let touched = false;
      try { const raw = localStorage.getItem("mt-tasks"); if (raw) tasks = JSON.parse(raw); } catch {}
      if (!Array.isArray(tasks)) tasks = [];
      tasks = tasks.filter(t => t && typeof t.text === "string").map(t => ({ text: t.text, done: !!t.done }));
      function draw() {
        out.innerHTML = tasks.length
          ? tasks.map((t, i) => `<div class="task-row"><label class="task-label" style="text-decoration:${t.done ? "line-through" : "none"}"><input type="checkbox" data-done="${i}" ${t.done ? "checked" : ""}> ${esc(t.text)}</label><button data-del="${i}" class="btn task-remove" type="button">Remove</button></div>`).join("")
          : `<p class="small">No tasks yet.</p>`;
        out.querySelectorAll("[data-done]").forEach(x => x.onchange = () => { tasks[Number(x.dataset.done)].done = x.checked; persist(); });
        out.querySelectorAll("[data-del]").forEach(x => x.onclick = () => { tasks.splice(Number(x.dataset.del), 1); persist(); });
      }
      function persist() { touched = true; saveUserData("tasks", tasks, "mt-tasks"); draw(); }
      loadUserData("tasks", "mt-tasks", tasks).then(saved => {
        if (!touched && Array.isArray(saved)) { tasks = saved.filter(t => t && typeof t.text === "string").map(t => ({ text: t.text, done: !!t.done })); draw(); }
      });
      $("#add").onclick = () => {
        let v = $("#task").value.trim();
        if (v) { tasks.push({ text: v, done: false }); $("#task").value = ""; persist(); }
      };
      $("#task").addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); $("#add").click(); } });
      draw();
    }

    if (id === "pomodoro") {
      let secs = 1500, timer = null;
      const draw = () => { $("#clock").textContent = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`; };
      $("#start").onclick = () => {
        if (timer) return;
        timer = setInterval(() => {
          secs--;
          draw();
          if (secs <= 0) { clearInterval(timer); timer = null; alert("Focus session finished!"); }
        }, 1000);
      };
      $("#pause").onclick = () => { clearInterval(timer); timer = null; };
      $("#reset").onclick = () => { clearInterval(timer); timer = null; secs = 1500; draw(); };
      activeCleanup = () => { if (timer) clearInterval(timer); };
    }

    if (id === "lorem") {
      $("#calc").onclick = () => out.textContent = Array.from({ length: Math.max(1, Math.min(20, Number($("#n").value) || 3)) }, () => "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.").join("\n\n");
    }

    if (id === "fileinfo") {
      $("#file").onchange = e => {
        let f = e.target.files[0];
        if (f) out.textContent = `Name: ${f.name}\nType: ${f.type || "Unknown"}\nSize: ${f.size.toLocaleString()} bytes (${(f.size / 1024).toFixed(2)} KB)\nLast modified: ${new Date(f.lastModified).toLocaleString()}`;
      };
    }

    // --- NEW TOOLS WIRING ---
    if (id === "qr") {
      let lastCanvas = null;
      $("#calc").onclick = () => {
        const txt = $("#text").value.trim();
        if (!txt) { out.textContent = "Enter text or a URL first."; return; }
        try {
          const matrix = QR.encode(txt);
          const N = matrix.length;
          const quiet = 4;
          const targetPx = Math.max(120, Math.min(1000, Number($("#qr-size").value) || 260));
          const scale = Math.max(2, Math.floor(targetPx / (N + quiet * 2)));
          const size = (N + quiet * 2) * scale;
          const canvas = document.createElement("canvas");
          canvas.width = size; canvas.height = size;
          canvas.style.borderRadius = "12px";
          canvas.style.background = "#fff";
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, size, size);
          ctx.fillStyle = "#0b1220";
          for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
              if (matrix[r][c] === 1) {
                ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
              }
            }
          }
          const wrap = $("#qr-wrap");
          wrap.innerHTML = "";
          wrap.appendChild(canvas);
          lastCanvas = canvas;
          $("#dl-qr").disabled = false;
          out.textContent = `QR code generated (${N}×${N} modules, ${size}×${size} px).`;
        } catch (e) {
          out.textContent = e.message;
        }
      };
      $("#dl-qr").onclick = () => {
        if (!lastCanvas) return;
        const a = document.createElement("a");
        a.href = lastCanvas.toDataURL("image/png");
        a.download = "qrcode.png";
        a.click();
      };
    }

    if (id === "hash") {
      $("#calc").onclick = async () => {
        try {
          const data = new TextEncoder().encode($("#text").value);
          const algo = $("#algo").value;
          const buf = await crypto.subtle.digest(algo, data);
          const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
          out.textContent = `${algo}:\n${hex}`;
        } catch (e) {
          out.textContent = "Hashing failed: " + e.message;
        }
      };
    }

    if (id === "uuid") {
      const makeUUID = () => {
        if (crypto.randomUUID) return crypto.randomUUID();
        const b = new Uint8Array(16);
        crypto.getRandomValues(b);
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const hex = Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      };
      $("#calc").onclick = () => {
        const cnt = Math.max(1, Math.min(50, Number($("#count").value) || 5));
        out.textContent = Array.from({ length: cnt }, makeUUID).join("\n");
      };
    }

    if (id === "jwt") {
      $("#calc").onclick = () => {
        const token = $("#text").value.trim();
        const parts = token.split(".");
        if (parts.length < 2) { out.textContent = "Invalid JWT format (expected header.payload.signature)."; return; }
        const decodePart = p => {
          const b64 = p.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(p.length / 4) * 4, "=");
          const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
          return JSON.parse(new TextDecoder().decode(bytes));
        };
        try {
          const header = decodePart(parts[0]);
          const payload = decodePart(parts[1]);
          let expNote = "";
          if (payload.exp) {
            const d = new Date(payload.exp * 1000);
            expNote = `\n\nExpires (exp): ${d.toUTCString()} (${Date.now() > d.getTime() ? "EXPIRED" : "Active"})`;
          }
          out.textContent = `HEADER:\n${JSON.stringify(header, null, 2)}\n\nPAYLOAD:\n${JSON.stringify(payload, null, 2)}${expNote}`;
        } catch (e) {
          out.textContent = "Failed to decode JWT: " + e.message;
        }
      };
    }

    if (id === "regex") {
      $("#calc").onclick = () => {
        try {
          const pat = $("#pattern").value;
          const flags = $("#flags").value;
          const str = $("#text").value;
          if (!pat) { out.textContent = "Enter a regex pattern."; return; }
          const re = new RegExp(pat, flags);
          const matches = [];
          if (flags.includes("g")) {
            let m;
            let guard = 0;
            while ((m = re.exec(str)) !== null && guard++ < 500) {
              matches.push(`#${guard} [index ${m.index}]: "${m[0]}"`);
              if (m[0] === "") re.lastIndex++;
            }
          } else {
            const m = re.exec(str);
            if (m) matches.push(`#1 [index ${m.index}]: "${m[0]}"`);
          }
          out.textContent = matches.length ? `Found ${matches.length} match(es):\n\n${matches.join("\n")}` : "No matches found.";
        } catch (e) {
          out.textContent = "Regex error: " + e.message;
        }
      };
    }

    if (id === "image-convert") {
      let image = null, origName = "image";
      $("#file").onchange = e => {
        const f = e.target.files[0];
        if (!f) return;
        origName = f.name.replace(/\.[^.]+$/, "");
        image = new Image();
        image.onload = () => {
          $("#preview").innerHTML = `<img style="max-width:100%;max-height:260px;border-radius:10px" src="${image.src}">`;
          out.textContent = `Loaded: ${f.name} (${image.width}×${image.height} px)`;
        };
        image.src = URL.createObjectURL(f);
      };
      $("#calc").onclick = () => {
        if (!image) { out.textContent = "Choose an image first."; return; }
        const fmt = $("#fmt").value;
        const ext = fmt === "image/png" ? "png" : fmt === "image/webp" ? "webp" : "jpg";
        const q = Math.max(0.1, Math.min(1, Number($("#quality").value) || 0.9));
        const c = document.createElement("canvas");
        c.width = image.width; c.height = image.height;
        const ctx = c.getContext("2d");
        if (fmt === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(image, 0, 0);
        c.toBlob(blob => {
          if (!blob) { out.textContent = "Conversion failed."; return; }
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `${origName}.${ext}`;
          a.click();
          out.textContent = `Converted to ${ext.toUpperCase()} (${(blob.size / 1024).toFixed(1)} KB). Download started.`;
        }, fmt, q);
      };
    }

    if (id === "image-filters") {
      let img = null, rot = 0, flipH = 1, flipV = 1, gray = false, invert = false;
      const canvas = $("#edit-canvas");
      const render = () => {
        if (!img) return;
        const swap = Math.abs(rot) % 180 === 90;
        canvas.width = swap ? img.height : img.width;
        canvas.height = swap ? img.width : img.height;
        const ctx = canvas.getContext("2d");
        ctx.save();
        const filters = [];
        if (gray) filters.push("grayscale(100%)");
        if (invert) filters.push("invert(100%)");
        ctx.filter = filters.length ? filters.join(" ") : "none";
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.scale(flipH, flipV);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
        canvas.style.display = "inline-block";
        $("#dl-img").disabled = false;
        out.textContent = `Size: ${canvas.width}×${canvas.height} px · Rotation: ${rot}°`;
      };
      $("#file").onchange = e => {
        const f = e.target.files[0];
        if (!f) return;
        img = new Image();
        img.onload = () => { rot = 0; flipH = 1; flipV = 1; gray = false; invert = false; render(); };
        img.src = URL.createObjectURL(f);
      };
      $("#rot-l").onclick = () => { rot = (rot - 90) % 360; render(); };
      $("#rot-r").onclick = () => { rot = (rot + 90) % 360; render(); };
      $("#flip-h").onclick = () => { flipH *= -1; render(); };
      $("#flip-v").onclick = () => { flipV *= -1; render(); };
      $("#gray").onclick = () => { gray = !gray; render(); };
      $("#invert").onclick = () => { invert = !invert; render(); };
      $("#reset-img").onclick = () => { rot = 0; flipH = 1; flipV = 1; gray = false; invert = false; render(); };
      $("#dl-img").onclick = () => {
        if (!img) return;
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = "edited-image.png";
        a.click();
      };
    }

    if (id === "slug") {
      $("#calc").onclick = () => {
        const slug = $("#text").value
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");
        out.textContent = slug || "(empty slug)";
      };
    }

    if (id === "dedupe") {
      $("#calc").onclick = () => {
        let lines = $("#text").value.split(/\r?\n/);
        if ($("#trim").checked) lines = lines.map(l => l.trim());
        const seen = new Set();
        const unique = [];
        for (const l of lines) {
          const key = $("#ignore-case").checked ? l.toLowerCase() : l;
          if (!seen.has(key)) { seen.add(key); unique.push(l); }
        }
        if ($("#sort").checked) unique.sort((a, b) => a.localeCompare(b));
        out.textContent = unique.join("\n");
      };
    }

    if (id === "bmi") {
      $("#calc").onclick = () => {
        const w = Number($("#weight").value), hCm = Number($("#height").value);
        if (w <= 0 || hCm <= 0) { out.textContent = "Enter valid weight and height."; return; }
        const hM = hCm / 100;
        const bmi = w / (hM * hM);
        let cat = "Normal weight";
        if (bmi < 18.5) cat = "Underweight";
        else if (bmi >= 25 && bmi < 30) cat = "Overweight";
        else if (bmi >= 30) cat = "Obesity";
        out.textContent = `BMI: ${bmi.toFixed(1)}\nCategory: ${cat}`;
      };
    }

    if (id === "tip") {
      $("#calc").onclick = () => {
        const bill = Number($("#bill").value), tipPct = Number($("#tip").value), people = Math.max(1, Math.floor(Number($("#people").value) || 1));
        if (bill < 0 || tipPct < 0) { out.textContent = "Enter non-negative values."; return; }
        const tipAmt = (bill * tipPct) / 100;
        const total = bill + tipAmt;
        out.textContent = `Tip amount: ${tipAmt.toFixed(2)}\nTotal bill: ${total.toFixed(2)}\nPer person (${people}): ${(total / people).toFixed(2)} (tip: ${(tipAmt / people).toFixed(2)} each)`;
      };
    }

    if (id === "stopwatch") {
      let elapsed = 0, running = false, startTs = 0, raf = null, laps = [];
      const fmt = ms => {
        const totalTenths = Math.floor(ms / 100);
        const mins = Math.floor(totalTenths / 600);
        const secs = Math.floor((totalTenths % 600) / 10);
        const tenths = totalTenths % 10;
        return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
      };
      const tick = () => {
        if (!running) return;
        $("#clock").textContent = fmt(elapsed + (performance.now() - startTs));
        raf = requestAnimationFrame(tick);
      };
      $("#start").onclick = () => {
        if (!running) {
          running = true;
          startTs = performance.now();
          $("#start").textContent = "Pause";
          tick();
        } else {
          running = false;
          elapsed += performance.now() - startTs;
          cancelAnimationFrame(raf);
          $("#start").textContent = "Resume";
        }
      };
      $("#lap").onclick = () => {
        const cur = running ? elapsed + (performance.now() - startTs) : elapsed;
        if (cur <= 0) return;
        laps.unshift(`Lap ${laps.length + 1}: ${fmt(cur)}`);
        out.textContent = laps.join("\n");
      };
      $("#reset").onclick = () => {
        running = false;
        elapsed = 0;
        laps = [];
        cancelAnimationFrame(raf);
        $("#start").textContent = "Start";
        $("#clock").textContent = "00:00.0";
        out.textContent = "No laps recorded yet.";
      };
      activeCleanup = () => { running = false; cancelAnimationFrame(raf); };
    }

    if (id === "wheel") {
      $("#calc").onclick = () => {
        const items = $("#text").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (!items.length) { out.textContent = "Add at least one option."; return; }
        const bytes = new Uint32Array(1);
        crypto.getRandomValues(bytes);
        const pick = items[bytes[0] % items.length];
        out.textContent = `Winner: ${pick}`;
      };
    }
    if (wireAdvancedTool(id)) return;
    wireExtraTool(id);
  }

  function wireAdvancedTool(id) {
    if (id === 'scientific-calculator') {
      const input = $('#scientific-expression'), result = $('#scientific-result'), status = $('#scientific-status'), angle = $('#scientific-angle');
      let ans = 0, second = false;
      const format = n => Number.isInteger(n) ? String(n) : Number(n.toPrecision(12)).toString();
      const insert = value => {
        const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? input.value.length;
        input.setRangeText(value, start, end, 'end'); input.focus();
      };
      const evaluate = () => {
        try { const value = evaluateScientific(input.value, angle.value, ans); ans = value; result.textContent = format(value); status.textContent = `${angle.value.toUpperCase()} mode · Ans = ${format(ans)}`; return value; }
        catch (error) { status.textContent = error.message; return null; }
      };
      document.querySelectorAll('[data-sci]').forEach(button => button.onclick = () => {
        const key = button.dataset.sci;
        if (key === 'clear') { input.value = ''; result.textContent = '0'; status.textContent = `${angle.value.toUpperCase()} mode`; input.focus(); return; }
        if (key === 'backspace') { const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length; if(start!==end)input.setRangeText('',start,end,'end'); else if(start>0)input.setRangeText('',start-1,start,'end');input.focus();return; }
        if (key === 'equals') { evaluate(); return; }
        if (key === 'mode') { second = !second; button.classList.toggle('active',second); document.querySelectorAll('[data-sci]').forEach(b=>{if(b.dataset.sci==='sin(')b.textContent=second?'sin⁻¹':'sin'; if(b.dataset.sci==='cos(')b.textContent=second?'cos⁻¹':'cos'; if(b.dataset.sci==='tan(')b.textContent=second?'tan⁻¹':'tan';}); return; }
        if (key === 'negate') { const a=input.value; input.value=a.startsWith('-')?a.slice(1):a?`-(${a})`: '-'; input.focus(); return; }
        if (key === 'ans') { insert(String(ans)); return; }
        if (second && ['sin(','cos(','tan('].includes(key)) { insert(({ 'sin(': 'asin(', 'cos(': 'acos(', 'tan(': 'atan(' })[key]); return; }
        insert(key);
      });
      $('#scientific-ans').onclick = () => insert(String(ans));
      input.addEventListener('keydown', event => { if(event.key==='Enter'){event.preventDefault();evaluate();} else if(event.key==='Escape'){input.value='';result.textContent='0';status.textContent=`${angle.value.toUpperCase()} mode`;} });
      angle.onchange = () => { status.textContent = `${angle.value.toUpperCase()} mode`; };
      return true;
    }

    if (id === 'svg-viewer') {
      const source=$('#svg-source'), preview=$('#svg-preview'), info=$('#svg-info'); let currentUrl='';
      const render=()=>{
        try {
          const parser=new DOMParser(), doc=parser.parseFromString(source.value,'image/svg+xml');
          if(doc.querySelector('parsererror')) throw new Error('The SVG markup is not valid XML.');
          const root=doc.documentElement; if(!root||root.localName.toLowerCase()!=='svg') throw new Error('The document must have an <svg> root element.');
          root.querySelectorAll('script,foreignObject,iframe,object,embed,audio,video,link').forEach(node=>node.remove());
          [root,...root.querySelectorAll('*')].forEach(node=>{
            [...node.attributes].forEach(attr=>{const name=attr.name.toLowerCase(),value=attr.value.trim(); if(name.startsWith('on'))node.removeAttribute(attr.name); else if(['href','xlink:href'].includes(name)&&value&&!value.startsWith('#')&&!/^data:image\/(png|jpeg|gif|webp);base64,/i.test(value))node.removeAttribute(attr.name); else if((name==='style'||name==='filter'||name==='fill'||name==='stroke')&&/url\s*\(\s*['"]?(?!#)/i.test(value))node.removeAttribute(attr.name);});
          });
          doc.querySelectorAll('style').forEach(style=>{if(/@import|url\s*\(\s*['"]?(?!#)/i.test(style.textContent))style.remove();});
          const serialized=new XMLSerializer().serializeToString(doc), blob=new Blob([serialized],{type:'image/svg+xml'});
          if(currentUrl)URL.revokeObjectURL(currentUrl); currentUrl=URL.createObjectURL(blob);
          preview.innerHTML=''; const img=document.createElement('img');img.src=currentUrl;img.alt='Rendered SVG image';img.className='svg-view-image';preview.appendChild(img);
          const vb=root.getAttribute('viewBox')||'Not specified'; info.textContent=`Valid SVG · viewBox: ${vb} · ${root.querySelectorAll('*').length+1} elements`;
        } catch(error){preview.innerHTML='<span class="small">SVG preview unavailable.</span>';info.textContent=error.message;}
      };
      $('#svg-render').onclick=render; $('#svg-clear').onclick=()=>{source.value='';preview.innerHTML='<span class="small">Your SVG preview will appear here.</span>';info.textContent='';if(currentUrl)URL.revokeObjectURL(currentUrl);};
      $('#svg-file').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{source.value=await file.text();render();}catch{info.textContent='Could not read this SVG file.';}};
      return true;
    }

    if (id === 'html-viewer') {
      const source=$('#html-source'), display=$('#html-code-display'), frame=$('#html-preview');
      const update=()=>{display.textContent=source.value||'HTML source will be shown here.';const policy=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; media-src data: blob:;">`;frame.srcdoc=`<!doctype html>${policy}${source.value}`;};
      $('#html-preview-btn').onclick=update; source.oninput=()=>{display.textContent=source.value;};
      $('#html-source-copy').onclick=()=>navigator.clipboard?.writeText(source.value).catch(()=>{});
      $('#html-clear').onclick=()=>{source.value='';display.textContent='HTML source will be shown here.';frame.srcdoc='';};
      $('#html-file').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{source.value=await file.text();update();}catch{display.textContent='Could not read this HTML file.';}};
      return true;
    }

    if (id === 'markdown-viewer') {
      const source=$('#markdown-source'), preview=$('#markdown-preview');
      const render=()=>{preview.innerHTML=renderMarkdownSafe(source.value);};
      $('#markdown-render').onclick=render; source.oninput=render;
      $('#markdown-copy').onclick=()=>navigator.clipboard?.writeText(source.value).catch(()=>{});
      $('#markdown-clear').onclick=()=>{source.value='';render();};
      $('#markdown-file').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{source.value=await file.text();render();}catch{preview.textContent='Could not read this Markdown file.';}};
      return true;
    }

    if (id === 'json-tree-viewer') {
      const source=$('#json-tree-source'), host=$('#json-tree-output');
      const build=(value,key='root',depth=0)=>{
        const type=value===null?'null':Array.isArray(value)?`Array(${value.length})`:typeof value==='object'?`Object(${Object.keys(value).length})`:typeof value;
        const wrapper=document.createElement('details'); wrapper.className='json-tree-node'; wrapper.open=depth<2;
        const summary=document.createElement('summary'); summary.textContent=`${key}  ·  ${type}`; wrapper.appendChild(summary);
        if(value!==null&&typeof value==='object'&&depth<18){Object.entries(value).slice(0,200).forEach(([childKey,child])=>wrapper.appendChild(build(child,childKey,depth+1)));if(Object.keys(value).length>200){const more=document.createElement('code');more.textContent='… additional entries omitted';wrapper.appendChild(more);}}
        else {const leaf=document.createElement('code');leaf.textContent=depth>=18&&value&&typeof value==='object'?'[Nested depth limit]':JSON.stringify(value);wrapper.appendChild(leaf);}
        return wrapper;
      };
      $('#json-tree-render').onclick=()=>{try{const data=JSON.parse(source.value);host.innerHTML='';host.appendChild(build(data));}catch(error){host.textContent=`Invalid JSON: ${error.message}`;}};
      $('#json-tree-clear').onclick=()=>{source.value='';host.textContent='';};return true;
    }

    if (id === 'text-inspector') {
      const source=$('#text-inspector-source'), host=$('#text-inspector-output');
      const update=()=>{const value=source.value,lines=value?value.split(/\r\n|\r|\n/).length:0,words=(value.match(/[\p{L}\p{N}]+/gu)||[]).length,spaces=(value.match(/\s/g)||[]).length,nonAscii=[...value].filter(ch=>ch.codePointAt(0)>127).length,bytes=new TextEncoder().encode(value).length;const eol=value.includes('\r\n')?'CRLF':value.includes('\r')?'CR':value.includes('\n')?'LF':'None';host.textContent=`Characters: ${[...value].length}\nUTF-16 code units: ${value.length}\nUTF-8 bytes: ${bytes}\nWords: ${words}\nLines: ${lines}\nWhitespace characters: ${spaces}\nNon-ASCII characters: ${nonAscii}\nLine ending: ${eol}`;};
      source.oninput=update;return true;
    }
    return false;
  }

  function evaluateScientific(expression, mode, ans) {
    const source=String(expression||'').trim().replace(/π/g,'pi').replace(/×/g,'*').replace(/÷/g,'/');
    if(!source)throw new Error('Enter a mathematical expression.'); if(source.length>400)throw new Error('Expression is too long.');
    const tokens=[];let i=0;
    while(i<source.length){const ch=source[i];if(/\s/.test(ch)){i++;continue;}
      if(/[0-9.]/.test(ch)){let m=source.slice(i).match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);if(!m)throw new Error('Invalid number.');tokens.push({type:'number',value:Number(m[0])});i+=m[0].length;continue;}
      if(/[a-z]/i.test(ch)){const m=source.slice(i).match(/^[a-z]+/i)[0].toLowerCase();tokens.push({type:'name',value:m});i+=m.length;continue;}
      if('+-*/^%!,()'.includes(ch)){tokens.push({type:'op',value:ch});i++;continue;}throw new Error(`Unsupported character: ${ch}`);
    }
    let pos=0;const peek=()=>tokens[pos],take=()=>tokens[pos++],rad=x=>mode==='deg'?x*Math.PI/180:x,unrad=x=>mode==='deg'?x*180/Math.PI:x;
    const funcs={sin:x=>Math.sin(rad(x)),cos:x=>Math.cos(rad(x)),tan:x=>{const v=Math.tan(rad(x));if(!Number.isFinite(v))throw new Error('Undefined tangent.');return v;},asin:x=>unrad(Math.asin(x)),acos:x=>unrad(Math.acos(x)),atan:x=>unrad(Math.atan(x)),sqrt:x=>Math.sqrt(x),cbrt:x=>Math.cbrt(x),abs:x=>Math.abs(x),ln:x=>Math.log(x),log:x=>Math.log10(x),log10:x=>Math.log10(x),exp:x=>Math.exp(x),floor:x=>Math.floor(x),ceil:x=>Math.ceil(x),round:x=>Math.round(x)};
    function parseExpression(){let v=term();while(peek()&&['+','-'].includes(peek().value)){const op=take().value,r=term();v=op==='+'?v+r:v-r;}return v;}
    function term(){let v=unary();while(peek()){if(['*','/'].includes(peek().value)){const op=take().value,r=unary();if(op==='/'&&r===0)throw new Error('Division by zero.');v=op==='*'?v*r:v/r;}else if(peek().value==='('||(peek().type==='name'&&peek().value!=='') ){v*=unary();}else break;}return v;}
    function unary(){if(peek()&&['+','-'].includes(peek().value)){const op=take().value,v=unary();return op==='-'?-v:v;}return power();}
    function power(){let v=postfix();if(peek()&&peek().value==='^'){take();v=Math.pow(v,unary());}return v;}
    function postfix(){let v=primary();while(peek()&&['!','%'].includes(peek().value)){const op=take().value;if(op==='!'){if(!Number.isInteger(v)||v<0||v>170)throw new Error('Factorial requires a whole number from 0 to 170.');let n=1;for(let k=2;k<=v;k++)n*=k;v=n;}else v/=100;}return v;}
    function primary(){const t=peek();if(!t)throw new Error('Incomplete expression.');if(t.type==='number'){take();return t.value;}if(t.value==='('){take();const v=parseExpression();if(!peek()||take().value!==')')throw new Error('Missing closing parenthesis.');return v;}
      if(t.type==='name'){take();if(t.value==='pi')return Math.PI;if(t.value==='e')return Math.E;if(t.value==='ans')return ans;if(!funcs[t.value])throw new Error(`Unknown function or constant: ${t.value}`);if(!peek()||take().value!=='(')throw new Error(`Use ${t.value}(value).`);const arg=parseExpression();if(!peek()||take().value!==')')throw new Error('Missing closing parenthesis.');return funcs[t.value](arg);}throw new Error(`Unexpected token: ${t.value}`);}
    const value=parseExpression();if(pos<tokens.length)throw new Error(`Unexpected token: ${tokens[pos].value}`);if(!Number.isFinite(value))throw new Error('Result is undefined or outside the supported range.');return Number(value.toPrecision(13));
  }

  function renderMarkdownSafe(source) {
    const lines=String(source||'').replace(/\r\n?/g,'\n').split('\n');let html='',paragraph=[],list=null,code=false,codeLines=[];
    const inline=text=>{let x=esc(text);x=x.replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>').replace(/~~(.+?)~~/g,'<del>$1</del>');x=x.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,(_,label,url)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`);return x;};
    const flushParagraph=()=>{if(paragraph.length){html+=`<p>${paragraph.map(inline).join('<br>')}</p>`;paragraph=[];}};
    const closeList=()=>{if(list){html+=`</${list}>`;list=null;}};
    for(const line of lines){if(/^\s*```/.test(line)){flushParagraph();closeList();if(!code){code=true;codeLines=[];}else{html+=`<pre><code>${esc(codeLines.join('\n'))}</code></pre>`;code=false;}continue;}if(code){codeLines.push(line);continue;}
      const heading=line.match(/^(#{1,6})\s+(.+)$/);if(heading){flushParagraph();closeList();const n=heading[1].length;html+=`<h${n}>${inline(heading[2])}</h${n}>`;continue;}
      const bullet=line.match(/^\s*[-*+]\s+(.+)$/),ordered=line.match(/^\s*\d+[.)]\s+(.+)$/);if(bullet||ordered){flushParagraph();const tag=bullet?'ul':'ol';if(list!==tag){closeList();html+=`<${tag}>`;list=tag;}html+=`<li>${inline((bullet||ordered)[1])}</li>`;continue;}
      if(/^\s*>/.test(line)){flushParagraph();closeList();html+=`<blockquote>${inline(line.replace(/^\s*>\s?/,''))}</blockquote>`;continue;}
      if(/^\s*(---+|\*\*\*|___)\s*$/.test(line)){flushParagraph();closeList();html+='<hr>';continue;}
      if(!line.trim()){flushParagraph();closeList();continue;}paragraph.push(line);
    }
    if(code)html+=`<pre><code>${esc(codeLines.join('\n'))}</code></pre>`;flushParagraph();closeList();return html||'<p class="small">Nothing to preview yet.</p>';
  }

  // Search correction vocabulary is adapted from the supplied BhasaBot local typo rules.
  const BHASABOT_SEARCH_FIXES = {
    teh:"the", hte:"the", adn:"and", nad:"and", taht:"that", wiht:"with", wtih:"with", fo:"of", ot:"to", si:"is", ti:"it",
    waht:"what", whta:"what", hwat:"what", wher:"where", whre:"where", becuase:"because", beacuse:"because", recieve:"receive",
    beleive:"believe", acheive:"achieve", freind:"friend", freinds:"friends", alot:"a lot", definately:"definitely", definatly:"definitely",
    seperate:"separate", occured:"occurred", untill:"until", tommorow:"tomorrow", tomorow:"tomorrow", langauge:"language", languge:"language",
    bengli:"bengali", grammer:"grammar", speling:"spelling", transalte:"translate", trnaslate:"translate", wrod:"word", sentance:"sentence",
    thier:"their", youre:"you're", dont:"don't", doesnt:"doesn't", didnt:"didn't", cant:"can't", wont:"won't", isnt:"isn't",
    enviroment:"environment", goverment:"government", independant:"independent", knowlege:"knowledge", neccessary:"necessary", reccomend:"recommend",
    plz:"please", pls:"please", bcz:"because", u:"you", ur:"your", gud:"good", imge:"image", img:"image", pic:"picture",
    resoluton:"resolution", reslution:"resolution", resoultion:"resolution", chnage:"change", chage:"change", dowload:"download", dwonload:"download",
    calclate:"calculate", caculate:"calculate", translat:"translate", grammerly:"grammar", colur:"colour", clour:"colour", backgroud:"background",
    heigth:"height", widht:"width", heigh:"height", lenght:"length", genrate:"generate", creat:"create", iconn:"icon"
  };
  const BHASABOT_BANGLA_FIXES = {"ভূল":"ভুল","ব্যাকরন":"ব্যাকরণ","সাধারন":"সাধারণ","কারন":"কারণ","পরিস্কার":"পরিষ্কার","কিভাবে":"কীভাবে","পড়াশুনা":"পড়াশোনা","মুহুর্ত":"মুহূর্ত","দূর্ঘটনা":"দুর্ঘটনা"};
  const SEARCH_SYNONYMS = {
    image:["photo","picture","pic","ছবি","ফটো"], resize:["scale","resolution","dimension","size","pixels","সাইজ"], icon:["app icon","pwa","launcher","favicon"],
    translate:["translation","meaning","bengali","bangla","ভাষা","অনুবাদ"], grammar:["spelling","typo","proofread","correct","fix","ভুল","বানান"],
    calculator:["calculate","compute","solve","হিসাব","গণনা"], convert:["converter","change","transform","রূপান্তর"], compress:["shrink","reduce","smaller","কম"],
    extract:["find","collect","pull"], remove:["delete","strip","clean","clear"], format:["beautify","pretty","indent","tidy"],
    date:["calendar","দিন","তারিখ"], password:["passphrase","secret","পাসওয়ার্ড"], text:["words","sentence","paragraph","লেখা"]
  };
  const SEARCH_STOP_WORDS = new Set(["a","an","the","and","or","to","for","of","my","me","i","how","can","do","does","please","want","need","make","show","give","tool","with","on","in","is","this","that","it","একটি","আমার","কীভাবে","করতে","চাই"]);
  const normalizeSearch = raw => {
    let s=String(raw||"").toLocaleLowerCase().normalize("NFKC").replace(/[’‘]/g,"'").replace(/[–—]/g,"-");
    Object.entries(BHASABOT_BANGLA_FIXES).forEach(([bad,good])=>{s=s.split(bad).join(good)});
    return s.replace(/[^\p{L}\p{N}%+.#_-]+/gu," ").replace(/\s+/g," ").trim();
  };
  function searchTokens(text) { return normalizeSearch(text).split(/[\s_-]+/).filter(Boolean); }
  function editDistance(a,b) {
    if(a===b)return 0;if(Math.abs(a.length-b.length)>2)return 3;
    let prev=Array.from({length:b.length+1},(_,i)=>i),cur=[];
    for(let i=1;i<=a.length;i++){cur=[i];for(let j=1;j<=b.length;j++)cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));[prev,cur]=[cur,prev]}
    return prev[b.length];
  }
  function correctSearchTokens(tokens) {
    return tokens.flatMap(token=>{
      const corrected=BHASABOT_SEARCH_FIXES[token];
      const exact=corrected?corrected:token;
      const synonyms=Object.entries(SEARCH_SYNONYMS).filter(([key,values])=>key===exact||values.includes(exact)).map(([key,values])=>[key,...values]).flat();
      return [...new Set([exact,...synonyms])];
    });
  }
  function scoreTool(t, raw) {
    const normalized=normalizeSearch(raw);const qTokens=searchTokens(normalized).filter(x=>!SEARCH_STOP_WORDS.has(x));
    if(!qTokens.length)return 0;
    const data=normalizeSearch(`${t.name} ${t.desc} ${t.keywords} ${t.category} ${t.id.replace(/-/g," ")}`);
    const targetTokens=searchTokens(data);let score=data===normalized?45:data.includes(normalized)?22:0;
    const expanded=correctSearchTokens(qTokens);
    for(const token of qTokens){
      let best=0;
      for(const target of targetTokens){
        if(target===token)best=Math.max(best,7);
        else if(target.startsWith(token)||token.startsWith(target))best=Math.max(best,4);
        else {const d=editDistance(token,target);if(d===1&&token.length>=4)best=Math.max(best,3.8);else if(d===2&&token.length>=7)best=Math.max(best,2.1)}
      }
      if(best===0){for(const alt of expanded){if(alt===token)continue;if(targetTokens.includes(alt))best=Math.max(best,4.8);else if(data.includes(alt))best=Math.max(best,2.7)}}
      score+=best;
    }
    if(/^\d+(?:\.\d+)?\s*%/.test(normalized)&&t.id==="percentage")score+=18;
    if(/192|512|app icon|favicon/.test(normalized)&&["icon-maker","image-resolution","favicon-maker"].includes(t.id))score+=8;
    if(/bangla|bengali|translate|অনুবাদ|ভাষা/.test(normalized)&&t.id==="bhasabot")score+=12;
    if(/grammar|spelling|typo|ভুল|বানান/.test(normalized)&&t.id==="bhasabot")score+=10;
    return score;
  }
  function match(q) {
    return TOOLS.map(t=>({t,score:scoreTool(t,q)})).filter(x=>x.score>0&&!state.hidden.includes(x.t.id)).sort((a,b)=>b.score-a.score||a.t.name.localeCompare(b.t.name));
  }
  let lastSearchMatches=[];
  function searchResults(q, record = true) {
    const query=q.trim();
    if(!query){activeLibraryTab="";pushRoute('home',{},true);home();return}
    document.body.classList.remove('bhasabot-mode');
    clearCleanup();current=null;activeLibraryTab="";
    if(record)pushRoute('search',{query},true);
    const hero=$("#hero");if(hero)hero.classList.add("hide");
    const about=$("#about");if(about)about.classList.add("hide");
    setNavActive("home");
    lastSearchMatches=match(query);
    const found=lastSearchMatches.map(x=>x.t);
    content.innerHTML=`<div class="tool-browser search-browser"><div class="browser-heading"><div><span class="eyebrow">SEARCH RESULTS</span><h2>Matching tools</h2><p class="search-result-caption">${found.length} result${found.length===1?"":"s"} for “${esc(query)}”. Search checks names, descriptions, related tasks and common typing mistakes.</p></div></div>${section("Best matches",found)||`<div class="empty"><strong>No matching tools found.</strong><p>Try describing the task in different words, or search in Bangla or English.</p></div>`}</div>`;
    bindCards();updateLibraryNav();
  }
  search.oninput = () => searchResults(search.value);
  search.onkeydown = event => {
    if(event.key!=="Enter")return;
    const matches=match(search.value);
    if(matches.length){event.preventDefault();const t=matches[0].t;
      if(t.id==="percentage"){const m=search.value.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of|অফ)?\s*(\d+(?:\.\d+)?)/i);openTool(t.id,m?{pct:m[1],val:m[2]}:{});}
      else openTool(t.id);
    }
  };
  $("#clear-search").onclick = () => { search.value="";pushRoute('home',{},true);home();search.focus(); };
  document.addEventListener("click",event=>{
    const suggestion=event.target.closest("[data-suggest]");if(!suggestion)return;
    search.value=suggestion.dataset.suggest;search.dispatchEvent(new Event("input",{bubbles:true}));search.focus();
  });
  document.querySelectorAll("[data-home]").forEach(button=>button.onclick=event=>{event.preventDefault();search.value="";category="All";pushRoute('home');home();});
  document.querySelectorAll('[data-library]').forEach(button=>button.onclick=()=>showLibraryTab(button.dataset.library));
  $("#favorites-nav").onclick = () => showLibraryTab('favorites');

  $("#settings-nav").onclick = () => {
    if (!restoringRoute) pushRoute('settings');
    document.body.classList.remove('bhasabot-mode');
    search.value = "";
    clearCleanup();
    current = null;
    document.title = "Settings — Multi-tools";
    const hero = $("#hero"); if (hero) hero.classList.add("hide");
    const about = $("#about"); if (about) about.classList.add("hide");
    setNavActive("settings");
    const hiddenCount = state.hidden.length;
    content.innerHTML = `<div class="settings-view"><div class="settings-heading"><span class="eyebrow">PREFERENCES</span><h2>Make it yours</h2><p>Simple controls for this browser and this device.</p></div><div class="settings-grid"><section class="panel settings-card"><div class="settings-icon">◐</div><h3>Appearance</h3><p>Choose a background theme. The website accent stays green.</p><div class="row"><button class="btn ${state.theme === "dark" ? "primary" : ""}" id="theme-dark" aria-pressed="${state.theme === "dark"}">Dark</button><button class="btn ${state.theme === "light" ? "primary" : ""}" id="theme-light" aria-pressed="${state.theme === "light"}">Light</button></div></section><section class="panel settings-card"><div class="settings-icon">⌑</div><h3>Hidden tools</h3><p>${hiddenCount ? `${hiddenCount} tool${hiddenCount === 1 ? " is" : "s are"} currently hidden from your dashboard.` : "You have not hidden any tools."}</p><button class="btn" id="showhidden" ${hiddenCount ? "" : "disabled"}>Restore hidden tools</button></section><section class="panel settings-card"><div class="settings-icon">⌫</div><h3>Reset preferences</h3><p>Clear saved favorites, pins, hidden tools and recently used items. Your notes and to-do data are not affected.</p><button class="btn subtle-danger" id="reset">Reset preferences</button></section><section class="panel settings-card"><div class="settings-icon">◈</div><h3>Privacy & storage</h3><p>Preferences, notes and tasks are kept locally in your browser. Multi-tools does not require an account.</p><span class="settings-status"><span class="status-dot"></span> Local-first mode</span></section></div><p class="small settings-footnote">Settings apply only to this browser. Clearing browser storage may remove locally saved data.</p></div>`;
    $("#theme-dark").onclick = () => { state.theme = "dark"; save(); applyTheme(); $("#settings-nav").click(); };
    $("#theme-light").onclick = () => { state.theme = "light"; save(); applyTheme(); $("#settings-nav").click(); };
    $("#reset").onclick = () => { if (confirm("Reset favorites, pins, hidden tools and recent history?")) { state = { ...DEFAULT_STATE }; save(); pushRoute('home',{},true); home(); } };
    $("#showhidden").onclick = () => { state.hidden = []; save(); $("#settings-nav").click(); };
  };

  // Quick keyboard access: / or Ctrl/⌘ + K focuses search; Escape clears it.
  document.addEventListener("keydown", event => {
    const target = event.target;
    const typing = target && (target.matches("input, textarea, select") || target.isContentEditable);
    if ((event.key === "/" && !typing) || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k")) {
      event.preventDefault();
      if (current) { pushRoute('home'); home(); }
      search.focus();
    } else if (event.key === "Escape" && document.activeElement === search) {
      search.value = "";
      pushRoute('home');
      home();
      search.blur();
    }
  });
  // Push app views into browser history. Android's Back button now returns
  // through prior tools/search/list views instead of immediately leaving the app.
  try { if (!history.state || !history.state[ROUTE_MARKER]) history.replaceState(routeState('home'), '', location.pathname + location.search); } catch {}
  window.addEventListener('popstate', event => {
    const route = event.state;
    if (!route || !route[ROUTE_MARKER]) { clearCleanup(); current = null; search.value = ''; home(); return; }
    if (route.view === 'tool' && route.id) openTool(route.id, route.params || {}, { recordHistory: false });
    else if (route.view === 'library') showLibraryTab(route.tab || 'recent', false);
    else if (route.view === 'search') { search.value = route.query || ''; searchResults(search.value, false); }
    else if (route.view === 'settings') { restoringRoute = true; $('#settings-nav').click(); restoringRoute = false; }
    else { search.value = ''; home(); }
  });
  home();
})();
