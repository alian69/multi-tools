(() => {
  const $ = s => document.querySelector(s),
    content = $("#content"),
    search = $("#search");
  const KEY = "multitools.v1";
  const DEFAULT_STATE = { favorites: [], hidden: [], pinned: [], recent: [], theme: "dark" };
  let state = { ...DEFAULT_STATE };
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
      state = { ...DEFAULT_STATE, ...stored };
    }
  } catch {}
  ["favorites", "hidden", "pinned", "recent"].forEach(key => {
    if (!Array.isArray(state[key])) state[key] = [];
    state[key] = [...new Set(state[key].filter(value => typeof value === "string"))];
  });
  if (state.theme !== "light" && state.theme !== "dark") state.theme = "dark";
  let category = "All", current = null, activeCleanup = null;

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const applyTheme = () => {
    document.documentElement.dataset.theme = state.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = state.theme === "light" ? "#f4f7fc" : "#0b1220";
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

  function card(t) {
    const favorite = state.favorites.includes(t.id);
    return `<article class="tool-card" data-tool="${t.id}" tabindex="0" role="button" aria-label="Open ${esc(t.name)}"><div class="tool-card-top"><span class="emoji" aria-hidden="true">${t.emoji}</span><span class="tool-category">${esc(t.category)}</span></div><button class="star ${favorite ? "active" : ""}" data-star="${t.id}" aria-label="${favorite ? "Remove" : "Add"} ${esc(t.name)} ${favorite ? "from" : "to"} favorites" aria-pressed="${favorite}">${favorite ? "★" : "☆"}</button><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p><span class="card-open">Open tool <span aria-hidden="true">↗</span></span></article>`;
  }

  function section(title, items, subtitle = "") {
    if (!items.length) return "";
    return `<section class="section"><div class="section-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p class="section-subtitle">${esc(subtitle)}</p>` : ""}</div><span class="section-count">${items.length} ${items.length === 1 ? "tool" : "tools"}</span></div><div class="grid">${items.map(card).join("")}</div></section>`;
  }

  function home() {
    clearCleanup();
    current = null;
    document.title = "Multi-tools — Your lightweight digital toolkit";
    $("#hero").classList.remove("hide");
    const about = $("#about");
    if (about) about.classList.remove("hide");
    setNavActive("home");
    const all = TOOLS.filter(t => !state.hidden.includes(t.id));
    const categories = ["All", ...new Set(all.map(t => t.category))];
    const categoryButtons = categories.map(name => {
      const count = name === "All" ? all.length : all.filter(t => t.category === name).length;
      return `<button class="chip ${name === category ? "active" : ""}" data-cat="${esc(name)}" aria-pressed="${name === category}">${esc(name)}<span class="chip-count">${count}</span></button>`;
    }).join("");
    const hasPersonal = state.pinned.length || state.favorites.length || state.recent.length;
    const personal = hasPersonal
      ? `<div class="dashboard-heading"><div><span class="eyebrow">YOUR WORKSPACE</span><h2>Pick up where you left off</h2></div><span class="muted">Saved on this device</span></div>${section("Pinned", all.filter(t => state.pinned.includes(t.id)))}${section("Favorites", all.filter(t => state.favorites.includes(t.id)))}${section("Recently used", all.filter(t => state.recent.includes(t.id)))}`
      : `<div class="welcome-note"><span class="welcome-icon" aria-hidden="true">✦</span><div><strong>Your workspace is ready.</strong><p>Star tools you use often, or pin them here for quick access. Your choices stay in this browser.</p></div></div>`;
    content.innerHTML = `<div class="tool-browser"><div class="browser-heading"><div><span class="eyebrow">THE TOOLKIT</span><h2>Find the right tool</h2><p>Browse by category or open a tool directly from search.</p></div><span class="inventory-pill"><strong>${all.length}</strong> available</span></div><div class="category-row" aria-label="Filter tools by category">${categoryButtons}</div>${personal}${section("Popular tools", all.filter(t => t.popular), "A few useful places to start")}${section(category === "All" ? "Explore every tool" : `${category} tools`, all.filter(t => category === "All" || t.category === category), "Small, focused utilities for everyday tasks")}</div>`;
    bindCards();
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
      home();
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

  function openTool(id, params = {}) {
    clearCleanup();
    let t = TOOLS.find(x => x.id === id);
    if (!t) return;
    current = id;
    state.recent = [id, ...state.recent.filter(x => x !== id)].slice(0, 8);
    save();
    document.title = `${t.name} — Multi-tools`;
    $("#hero").classList.add("hide");
    const about = $("#about");
    if (about) about.classList.add("hide");
    setNavActive("");
    const html = toolHead(t) + `<div class="panel" id="workspace">${renderTool(id, params)}</div><div class="tool-management"><span class="small">Keep your workspace organized</span><div class="row"><button class="btn" id="fav-tool" type="button">${state.favorites.includes(id) ? "★ Remove favorite" : "☆ Add favorite"}</button><button class="btn" id="pin-tool" type="button">${state.pinned.includes(id) ? "Unpin tool" : "Pin tool"}</button><button class="btn subtle-danger" id="hide-tool" type="button">Hide tool</button></div></div><div class="privacy-note"><span aria-hidden="true">◈</span><p><strong>Private by design.</strong> This tool runs in your browser. Your input is not sent to a Multi-tools server.</p></div>`;
    content.innerHTML = `<div class="tool-view">${html}</div>`;
    $("#back").onclick = home;
    $("#fav-tool").onclick = () => toggle("favorites", id);
    $("#pin-tool").onclick = () => toggle("pinned", id);
    $("#hide-tool").onclick = () => { state.hidden = [...state.hidden, id]; save(); home(); };
    wire(id);
  }

  function toggle(k, id) {
    state[k] = state[k].includes(id) ? state[k].filter(x => x !== id) : [...state[k], id];
    save();
    openTool(id);
  }

  function renderTool(id, p) {
    switch (id) {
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
        return textArea("text", "Your note") + `<div class="row"><button class="btn primary" id="save-note">Save locally</button><button class="btn" id="clear-note">Clear</button></div><div class="result" id="out"></div>`;
      case "todo":
        return field("task", "Task") + `<div class="row"><button class="btn primary" id="add">Add task</button></div><div id="out" style="margin-top:12px"></div>`;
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
      try { $("#text").value = localStorage.getItem("mt-note") || ""; } catch {}
      $("#save-note").onclick = () => {
        try { localStorage.setItem("mt-note", $("#text").value); out.textContent = "Saved on this device."; }
        catch { out.textContent = "Unable to save."; }
      };
      $("#clear-note").onclick = () => {
        $("#text").value = "";
        try { localStorage.removeItem("mt-note"); out.textContent = "Cleared."; } catch {}
      };
    }

    if (id === "todo") {
      let tasks = [];
      try { tasks = JSON.parse(localStorage.getItem("mt-tasks") || "[]"); } catch {}
      function draw() {
        out.innerHTML = tasks.length
          ? tasks.map((t, i) => `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><label style="margin:0;color:var(--text);text-decoration:${t.done ? "line-through" : "none"}"><input type="checkbox" data-done="${i}" ${t.done ? "checked" : ""}> ${esc(t.text)}</label><button data-del="${i}" class="btn" style="padding:4px 9px">Remove</button></div>`).join("")
          : `<p class="small">No tasks yet.</p>`;
        out.querySelectorAll("[data-done]").forEach(x => x.onchange = () => { tasks[x.dataset.done].done = x.checked; persist(); });
        out.querySelectorAll("[data-del]").forEach(x => x.onclick = () => { tasks.splice(x.dataset.del, 1); persist(); });
      }
      function persist() { localStorage.setItem("mt-tasks", JSON.stringify(tasks)); draw(); }
      $("#add").onclick = () => {
        let v = $("#task").value.trim();
        if (v) { tasks.push({ text: v, done: false }); $("#task").value = ""; persist(); }
      };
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
  }

  function match(q) {
    q = q.toLowerCase().trim();
    if (!q) return null;
    let candidates = TOOLS.map(t => {
      let words = (t.name + " " + t.desc + " " + t.keywords).toLowerCase(), score = 0;
      if (words.includes(q)) score += 8;
      for (let w of q.split(/\s+/)) if (words.includes(w)) score += 2;
      if (/\d+\s*%/.test(q) && t.id === "percentage") score += 20;
      if (/compress.*image|image.*compress/.test(q) && t.id === "image-compress") score += 20;
      if (/resize.*image|image.*resize/.test(q) && t.id === "image-resize") score += 20;
      if (/convert.*image|image.*convert/.test(q) && t.id === "image-convert") score += 20;
      if (/format.*json|json.*format/.test(q) && t.id === "json") score += 20;
      if (/password/.test(q) && t.id === "password") score += 20;
      if (/qr/.test(q) && t.id === "qr") score += 20;
      if (/uuid/.test(q) && t.id === "uuid") score += 20;
      if (/jwt/.test(q) && t.id === "jwt") score += 20;
      return { t, score };
    }).sort((a, b) => b.score - a.score);
    return candidates[0].score > 0 ? candidates[0].t : null;
  }

  function searchResults(q) {
    let found = match(q);
    let filtered = TOOLS.filter(t => !state.hidden.includes(t.id) && (`${t.name} ${t.desc} ${t.keywords} ${t.category}`).toLowerCase().includes(q.toLowerCase()));
    if (found && found.id === "percentage") {
      let m = q.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of|অফ)?\s*(\d+(?:\.\d+)?)/i);
      if (m) openTool("percentage", { pct: m[1], val: m[2] });
      else openTool(found.id);
    } else if (found && q.length > 2 && filtered.length <= 2) {
      openTool(found.id);
    } else {
      category = "All";
      const about = $("#about");
      if (about) about.classList.add("hide");
      $("#hero").classList.remove("hide");
      setNavActive("home");
      content.innerHTML = `<div class="tool-browser search-browser"><div class="browser-heading"><div><span class="eyebrow">SEARCH RESULTS</span><h2>Tools matching “${esc(q)}”</h2><p>${filtered.length} matching ${filtered.length === 1 ? "tool" : "tools"} in your toolkit.</p></div></div>${section("Matches", filtered) || `<div class="empty"><strong>No matching tools found.</strong><p>Try a shorter keyword, or browse the categories below.</p></div>`}</div>`;
      bindCards();
    }
  }

  search.oninput = () => {
    const q = search.value.trim();
    if (!q) { home(); return; }
    if (!current) searchResults(q);
  };
  $("#clear-search").onclick = () => { search.value = ""; home(); search.focus(); };
  document.querySelectorAll("[data-home]").forEach(button => button.onclick = () => {
    search.value = "";
    category = "All";
    home();
  });
  $("#favorites-nav").onclick = () => {
    clearCleanup();
    current = null;
    document.title = "Favorites — Multi-tools";
    $("#hero").classList.add("hide");
    const about = $("#about");
    if (about) about.classList.add("hide");
    setNavActive("favorites");
    content.innerHTML = `<div class="tool-browser">${section("Your favorites", TOOLS.filter(t => state.favorites.includes(t.id) && !state.hidden.includes(t.id)), "The tools you have starred") || `<div class="empty"><strong>No favorites yet.</strong><p>Open any tool and tap the star to keep it close at hand.</p><button class="btn primary" id="browse-tools">Browse tools</button></div>`}</div>`;
    const browse = $("#browse-tools");
    if (browse) browse.onclick = () => { search.value = ""; home(); };
    bindCards();
  };
  $("#settings-nav").onclick = () => {
    clearCleanup();
    current = null;
    document.title = "Settings — Multi-tools";
    $("#hero").classList.add("hide");
    const about = $("#about");
    if (about) about.classList.add("hide");
    setNavActive("settings");
    const hiddenCount = state.hidden.length;
    content.innerHTML = `<div class="settings-view"><div class="settings-heading"><span class="eyebrow">PREFERENCES</span><h2>Make it yours</h2><p>Simple controls for this browser and this device.</p></div><div class="settings-grid"><section class="panel settings-card"><div class="settings-icon">◐</div><h3>Appearance</h3><p>Choose a theme that feels comfortable to use.</p><div class="row"><button class="btn ${state.theme === "dark" ? "primary" : ""}" id="theme-dark" aria-pressed="${state.theme === "dark"}">Dark</button><button class="btn ${state.theme === "light" ? "primary" : ""}" id="theme-light" aria-pressed="${state.theme === "light"}">Light</button></div></section><section class="panel settings-card"><div class="settings-icon">⌑</div><h3>Hidden tools</h3><p>${hiddenCount ? `${hiddenCount} tool${hiddenCount === 1 ? " is" : "s are"} currently hidden from your dashboard.` : "You have not hidden any tools."}</p><button class="btn" id="showhidden" ${hiddenCount ? "" : "disabled"}>Restore hidden tools</button></section><section class="panel settings-card"><div class="settings-icon">⌫</div><h3>Reset preferences</h3><p>Clear saved favorites, pins, hidden tools and recently used items. Your notes and to-do data are not affected.</p><button class="btn subtle-danger" id="reset">Reset preferences</button></section><section class="panel settings-card"><div class="settings-icon">◈</div><h3>Privacy & storage</h3><p>Preferences, notes and tasks are kept locally in your browser. Multi-tools does not require an account.</p><span class="settings-status"><span class="status-dot"></span> Local-first mode</span></section></div><p class="small settings-footnote">Settings apply only to this browser. Clearing browser storage may remove locally saved data.</p></div>`;
    $("#theme-dark").onclick = () => { state.theme = "dark"; save(); applyTheme(); $("#settings-nav").click(); };
    $("#theme-light").onclick = () => { state.theme = "light"; save(); applyTheme(); $("#settings-nav").click(); };
    $("#reset").onclick = () => { if (confirm("Reset favorites, pins, hidden tools and recent history?")) { state = { ...DEFAULT_STATE }; save(); home(); } };
    $("#showhidden").onclick = () => { state.hidden = []; save(); $("#settings-nav").click(); };
  };

  // Quick keyboard access: / or Ctrl/⌘ + K focuses search; Escape clears it.
  document.addEventListener("keydown", event => {
    const target = event.target;
    const typing = target && (target.matches("input, textarea, select") || target.isContentEditable);
    if ((event.key === "/" && !typing) || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k")) {
      event.preventDefault();
      if (current) home();
      search.focus();
    } else if (event.key === "Escape" && document.activeElement === search) {
      search.value = "";
      home();
      search.blur();
    }
  });
  home();
})();
