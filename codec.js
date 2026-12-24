// Serviceheft codec v2: arithmetic coding with an adaptive byte-level PPM text model,
// delta-coded dates and km, reuse of earlier "type"/"by" values, and a base-81 link alphabet.
// Lossless for any text (UTF-8). FROZEN: changing the prior, PRIME or field order breaks
// existing cards. Make a new version marker instead.
(function (G) {
  'use strict';
  // ---------- 32-bit arithmetic coder (Witten/Neal/Cleary) ----------
  const TOP = 2 ** 32, HALF = 2 ** 31, Q1 = 2 ** 30, Q3 = 3 * Q1;
  function Enc() {
    let lo = 0, hi = TOP - 1, pend = 0; const bits = [];
    const out = b => { bits.push(b); for (; pend; pend--) bits.push(1 - b); };
    return {
      code(cl, ch, tot) {
        const r = hi - lo + 1;
        hi = lo + Math.floor(r * ch / tot) - 1; lo = lo + Math.floor(r * cl / tot);
        for (;;) {
          if (hi < HALF) out(0);
          else if (lo >= HALF) { out(1); lo -= HALF; hi -= HALF; }
          else if (lo >= Q1 && hi < Q3) { pend++; lo -= Q1; hi -= Q1; }
          else break;
          lo *= 2; hi = hi * 2 + 1;
        }
      },
      finish() { pend++; out(lo < Q1 ? 0 : 1); while (bits.length && !bits[bits.length - 1]) bits.pop(); return bits; }
    };
  }
  function Dec(bits) {
    let lo = 0, hi = TOP - 1, v = 0, i = 0;
    const nb = () => (i < bits.length ? bits[i++] : (i++, 0)); // trailing zeros were stripped
    for (let k = 0; k < 32; k++) v = v * 2 + nb();
    return {
      target(tot) { return Math.floor(((v - lo + 1) * tot - 1) / (hi - lo + 1)); },
      code(cl, ch, tot) {
        const r = hi - lo + 1;
        hi = lo + Math.floor(r * ch / tot) - 1; lo = lo + Math.floor(r * cl / tot);
        for (;;) {
          if (hi < HALF) {}
          else if (lo >= HALF) { lo -= HALF; hi -= HALF; v -= HALF; }
          else if (lo >= Q1 && hi < Q3) { lo -= Q1; hi -= Q1; v -= Q1; }
          else break;
          lo *= 2; hi = hi * 2 + 1; v = v * 2 + nb();
        }
      },
      over() { return i > bits.length + 64; }
    };
  }

  // ---------- Models ----------
  // Adaptive frequency table over n symbols.
  function Freq(n, init) {
    const f = init ? init.slice() : new Array(n).fill(1);
    return {
      enc(E, s) { let c = 0; for (let k = 0; k < s; k++) c += f[k]; const t = f.reduce((a, b) => a + b, 0); E.code(c, c + f[s], t); f[s] += 2; },
      dec(D) { const t = f.reduce((a, b) => a + b, 0), x = D.target(t); let c = 0, s = 0; while (c + f[s] <= x) c += f[s++]; D.code(c, c + f[s], t); f[s] += 2; return s; }
    };
  }
  // Unsigned integer: bit length adaptively, then the bits below the top bit uniformly.
  function Num() {
    const L = Freq(33);
    return {
      enc(E, n) { const l = n ? Math.floor(Math.log2(n)) + 1 : 0; L.enc(E, l); for (let k = l - 2; k >= 0; k--) { const b = Math.floor(n / 2 ** k) % 2; E.code(b, b + 1, 2); } },
      dec(D) { const l = L.dec(D); if (!l) return 0; let n = 1; for (let k = l - 2; k >= 0; k--) { const b = D.target(2); D.code(b, b + 1, 2); n = n * 2 + b; } return n; }
    };
  }
  const zz = n => (n >= 0 ? 2 * n : -2 * n - 1), unzz = z => (z % 2 ? -(z + 1) / 2 : z / 2);

  // Order -1 prior over 256 bytes + END(256): rough letter frequencies of German/English text, no domain words.
  const END = 256, P = {ORD: 1, INC: 1, ORD0: 16, CAP: 1, DIG: 120, PUN: 120, ENDW: 1200, OTH: 6, BIGW: 60}, mkPrior = () => {
    const w = new Array(257).fill(1), set = (s, v) => { for (const c of s) w[c.charCodeAt(0)] = v; };
    for (let c = 33; c < 127; c++) w[c] = P.OTH;
    const f = {' ':170,e:110,n:60,i:55,t:55,a:55,r:50,s:50,o:45,h:35,d:35,l:32,u:25,c:25,m:22,g:20,f:15,p:13,w:13,b:13,k:10,y:8,v:8,z:7,j:2,x:2,q:1};
    for (const k in f) { w[k.charCodeAt(0)] = f[k] * 20; if (k !== ' ') w[k.toUpperCase().charCodeAt(0)] = f[k] * P.CAP; }
    set('0123456789', P.DIG); set('.,-', P.PUN); set('/+:()', 40);
    w[0xC3] = 200; [0xA4, 0xB6, 0xBC, 0x9F].forEach(b => (w[b] = 100)); [0x84, 0x96, 0x9C, 0xA9, 0xA8, 0xA0, 0xA7].forEach(b => (w[b] = 20));
    w[END] = P.ENDW;
    return w;
  };
  let PRIOR = mkPrior();
  // Generic next-byte table per previous byte (per mille), built from the 30,000 most common German and
  // English words (wordfreq by Robyn Speer, data CC BY-SA 4.0). General language only, no vehicle terms.
  const BIG = (() => {
    const m = new Map();
    '32:97.79,116.79,100.65,105.61,115.59,119.49,109.36,98.36,111.34,101.33,104.32,102.29,68.28,99.24,103.24,110.24,112.22,117.20,108.18,114.16,83.16,65.16,73.14,118.14,69.13,87.12,107.12,77.10,121.10,122.9,66.8,106.8,85.8,71.8,78.7,72.7,84.6,70.6,86.6,75.5,90.5,76.4,195.4,79.3,80.3|39:115.400,116.291,109.93,114.84,118.57,108.43,100.28|46:115.320,98.153,97.100,109.71,99.65,101.53,103.51,100.49,118.31,104.31,107.15,106.15,111.11,114.7,116.6,195.5,121.5,110.4,108.4|48:32.712,48.287|49:32.959,115.27,97.4,120.3|50:32.956,110.22,120.4,100.4|51:32.940,100.22,114.21|52:32.948,116.26,107.7,103.5,120.4,97.4|53:32.959,116.22,107.3|54:32.963,116.24,112.4,97.4|55:32.966,116.26,112.4|56:32.965,116.26,112.4,97.3|57:32.963,116.27,97.5,112.5|65:117.301,110.210,108.162,98.99,32.47,114.46,109.45,115.17,116.14,99.11,107.10,112.8,102.7,100.7,103.6|66:101.545,105.140,97.72,114.66,117.50,108.42,111.31,195.17,121.16,32.8,122.6|67:111.327,104.211,97.202,108.64,114.41,101.30,117.28,32.28,105.24,100.18,109.8,115.7|68:101.405,105.273,97.222,117.43,111.29,114.17,195.3,32.3|69:105.441,114.204,115.136,110.66,117.26,116.24,120.17,108.12,104.11,118.11,98.11,109.8,99.7,32.5,97.5,100.4,103.4|70:195.292,114.193,111.130,97.124,105.96,101.78,108.39,117.34,32.4,99.3|71:101.565,114.118,97.83,117.64,105.57,108.52,111.39,195.11,32.3|72:97.494,101.175,105.147,111.78,195.69,117.18,32.6,116.4|73:110.343,115.192,99.162,109.125,104.85,32.28,116.28,114.10,100.7,102.6,39.5,105.3|74:97.392,101.351,117.139,111.73,195.32,32.7|75:97.220,111.199,101.147,195.131,108.92,114.64,105.63,117.48,110.22,109.4,32.4|76:101.314,97.242,105.223,111.93,195.75,117.32,32.10|77:105.338,97.250,101.196,195.64,111.63,117.59,121.13,32.8|78:105.336,97.194,111.166,101.140,117.122,195.26,32.7,114.4|79:102.277,100.174,110.125,114.88,98.83,104.66,117.38,112.37,107.23,116.18,108.14,118.13,115.13,32.10,119.7,99.5,109.3|80:114.284,97.194,111.150,101.120,108.91,117.47,104.28,105.27,102.24,115.11,32.8,195.4,99.3|81:117.950,32.30,109.7,97.5,114.3|82:101.500,97.120,105.120,111.100,117.94,195.35,32.15,104.8|83:105.238,101.162,111.157,99.140,116.133,112.55,97.48,117.20,104.15,32.8,121.6,195.6|84:104.434,111.182,114.98,101.89,97.77,105.40,117.26,195.21,119.10,121.9,32.6,118.4|85:110.828,109.93,115.24,112.13,104.12,114.10,32.8|86:111.509,101.328,105.125,97.18,195.7,32.6|87:105.305,101.286,97.191,111.90,195.49,117.42,104.31|89:111.800,101.153,97.17,32.17,117.4,105.3|90:117.698,101.109,119.105,105.36,97.22,195.11,111.7,32.5,46.4|97:110.182,116.105,115.105,108.97,114.95,32.69,117.57,99.47,98.36,109.35,100.27,103.26,121.20,105.20,118.17,104.15,107.12,112.12,102.12,119.4|98:101.449,97.74,117.70,105.65,108.65,111.64,114.49,32.49,121.37,115.25,116.23,195.6,103.4,98.4|99:104.559,111.88,101.71,97.70,107.51,116.44,105.27,32.20,108.19,114.18,117.16,99.8,121.4|100:32.377,101.285,105.123,97.83,111.35,117.28,114.16,115.14,121.6,108.6,100.5,110.5,116.4|101:32.266,114.174,110.161,105.71,115.67,100.34,108.34,116.26,109.24,97.24,99.15,104.14,101.13,103.11,117.9,118.8,98.8,102.7,119.7,120.6,112.5,121.5,111.4,107.4|102:32.290,111.134,101.104,105.77,114.76,97.73,195.58,102.56,116.55,117.31,108.22,103.6,115.4,110.3|103:101.326,32.289,97.53,114.53,104.47,105.45,111.42,117.31,116.30,108.29,115.21,110.13,103.5,121.4|104:101.316,32.189,97.129,105.83,116.80,111.57,114.53,108.21,110.18,195.12,117.10,109.10,115.7,119.5,121.4|105:110.246,101.135,116.106,99.104,115.97,108.38,32.36,114.35,103.35,111.35,109.29,100.21,118.15,97.14,102.13,107.9,98.8,104.7,112.5,122.4,39.4|106:117.268,97.266,101.263,111.153,195.20,32.14,105.9|107:101.260,32.216,97.82,105.81,116.70,111.65,108.48,115.39,195.32,110.30,117.27,114.25,121.5,102.3|108:101.171,32.158,108.139,105.132,97.84,111.52,116.47,115.44,121.42,100.40,117.21,195.11,102.9,98.9,103.6,107.6,99.5,109.5,110.5,112.4,118.3|109:32.252,101.220,97.141,105.113,111.60,109.55,112.36,117.29,121.21,98.18,115.15,195.13,116.12,108.3|110:32.379,100.139,101.94,103.85,116.64,115.35,105.34,110.31,111.28,97.27,99.15,107.12,117.10,122.7,102.7,39.7,121.6,108.5|111:110.175,32.133,114.129,117.98,102.68,109.60,108.49,116.44,119.34,115.31,99.28,111.24,112.23,100.22,118.16,98.13,107.10,104.10,103.10,105.8,97.5,101.4,121.3|112:101.163,114.150,97.116,111.106,108.100,32.91,105.65,112.54,117.36,116.33,104.25,115.19,102.16,195.8,121.5,109.4,100.4|113:117.953,32.31,105.4,97.3|114:32.331,101.171,97.61,105.61,111.54,116.48,115.44,100.37,110.22,117.21,121.16,107.16,103.15,108.14,109.13,99.12,114.11,195.11,98.9,102.8,104.6,122.6,119.5,118.4|115:32.365,116.157,101.113,115.70,105.64,99.58,111.50,97.25,104.23,112.20,117.20,108.6,109.4,107.4,121.4,119.3|116:32.326,104.177,101.152,105.75,111.66,97.40,114.30,115.28,116.23,117.19,122.13,108.11,121.10,119.8,195.6,39.6|117:110.201,114.123,115.122,32.100,116.99,99.58,102.50,108.45,109.45,101.31,103.26,112.25,97.15,98.15,100.14,105.11,39.4,104.4,107.3,121.3|118:101.558,111.194,105.161,97.52,32.21,195.4|119:101.227,105.216,97.190,104.97,111.97,32.88,195.22,110.21,117.16,115.11,114.7|120:32.243,112.186,116.175,105.114,97.78,99.66,101.66,117.24,121.11,104.10,111.5,120.4,102.3|121:32.639,111.172,101.54,115.44,105.17,116.10,112.9,109.9,39.7,108.7,97.6,98.5,99.4,110.4,114.4|122:117.329,101.226,32.113,116.92,105.90,119.53,97.27,111.16,195.16,108.13,122.5,100.5,121.4,98.3|132:104.221,110.204,108.142,117.138,114.137,162.48,103.32,32.30,115.20,109.12,112.9,116.5,113.3|150:102.418,115.290,107.64,160.35,108.30,114.27,118.24,186.24,136.18,32.16,145.15,122.9,170.8,112.6,182.6,98.4,104.3|156:98.990,32.4|164:110.179,116.152,104.131,114.126,99.75,108.69,115.66,117.65,103.39,100.29,102.26,109.24,105.9,98.4|182:110.300,114.169,115.137,103.84,104.59,99.56,102.54,108.53,116.43,100.13,112.7,109.7,32.6,107.4|188:114.437,98.142,104.93,110.88,99.86,115.57,116.27,103.24,108.21,100.13,102.7,109.5|194:176.753,169.152,174.88,166.8|195:188.449,164.319,182.191,156.28,132.6,150.5'.split('|').forEach(r => { const [p, l] = r.split(':'), a = new Array(257).fill(0);
      l.split(',').forEach(x => { const [n, c] = x.split('.'); a[+n] = +c; }); m.set(+p, a); });
    return m;
  })();
  // Byte PPM (orders P.ORD..1 with exclusion, then adaptive order 0) shared by all text fields of a card.
  function Text() {
    const ctx = new Map(), ord0 = PRIOR.slice();
    let h = [];
    const base = () => { const b = BIG.get(h.length ? h[h.length - 1] : 32); return b ? ord0.map((v, k) => v + b[k] * P.BIGW) : ord0; };
    const keys = () => { const k = []; for (let o = Math.min(P.ORD, h.length); o >= 1; o--) k.push(o + ':' + h.slice(-o).join(',')); return k; };
    function upd(s) {
      for (const k of keys()) { let c = ctx.get(k); if (!c) ctx.set(k, c = new Map()); c.set(s, (c.get(s) || 0) + P.INC); }
      ord0[s] += P.ORD0; h.push(s); if (s === END) h = [];
    }
    function encSym(E, s) {
      const ex = new Set();
      for (const k of keys()) {
        const c = ctx.get(k); if (!c) continue;
        const l = []; for (const [x, n] of c) if (!ex.has(x)) l.push([x, n]);
        if (!l.length) continue;
        l.push([-1, l.length]);
        const t = l.reduce((a, b) => a + b[1], 0); let cum = 0;
        for (const [x, n] of l) { if (x === s || x === -1) { E.code(cum, cum + n, t); if (x === s) return upd(s); break; } cum += n; }
        for (const [x] of l) ex.add(x);
      }
      const w = base(); let t = 0, cum = 0; for (let k = 0; k <= END; k++) if (!ex.has(k)) { if (k < s) cum += w[k]; t += w[k]; }
      E.code(cum, cum + w[s], t); upd(s);
    }
    function decSym(D) {
      const ex = new Set();
      for (const k of keys()) {
        const c = ctx.get(k); if (!c) continue;
        const l = []; for (const [x, n] of c) if (!ex.has(x)) l.push([x, n]);
        if (!l.length) continue;
        l.push([-1, l.length]);
        const t = l.reduce((a, b) => a + b[1], 0), v = D.target(t); let cum = 0;
        for (const [x, n] of l) { if (v < cum + n) { D.code(cum, cum + n, t); if (x !== -1) { upd(x); return x; } break; } cum += n; }
        for (const [x] of l) ex.add(x);
      }
      const w = base(); let t = 0; for (let k = 0; k <= END; k++) if (!ex.has(k)) t += w[k];
      const v = D.target(t); let cum = 0, s = 0;
      for (;; s++) { if (ex.has(s)) continue; if (v < cum + w[s]) break; cum += w[s]; }
      D.code(cum, cum + w[s], t); upd(s); return s;
    }
    const te = new TextEncoder(), td = new TextDecoder();
    return {
      enc(E, str) { for (const b of te.encode(str || '')) encSym(E, b); encSym(E, END); },
      dec(D) { const b = []; for (let s; (s = decSym(D)) !== END;) { b.push(s); if (b.length > 4096 || D.over()) throw new Error('kaputt'); } return td.decode(new Uint8Array(b)); }
    };
  }
  // A value that often repeats (type, workshop): index of an earlier distinct value, or 0 + new text.
  function Pick(T) {
    const seen = [], F = Freq(64);
    return {
      enc(E, s) { const i = seen.indexOf(s); const k = i < 0 || i > 62 ? 0 : i + 1; F.enc(E, k); if (!k) { T.enc(E, s); seen.unshift(s); } else { seen.splice(i, 1); seen.unshift(s); } },
      dec(D) { const k = F.dec(D); let s; if (!k) s = T.dec(D); else { s = seen[k - 1]; if (s === undefined) throw new Error('kaputt'); seen.splice(k - 1, 1); } seen.unshift(s); return s; }
    };
  }

  // ---------- Card ----------
  const D0 = Date.UTC(2000, 0, 1), DAY = 864e5;
  const toDay = s => Math.round((Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) - D0) / DAY);
  const fromDay = n => new Date(D0 + n * DAY).toISOString().slice(0, 10);
  const DEF = [15000, 12, 24];
  function models() { const T = Text(); return {T, N: Num(), dd: Num(), dk: Num(), flag: Freq(2), ty: Pick(T), by: Pick(T), no: Pick(T)}; }
  const order = es => es.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.km - b.km));

  function encodeBits(s) {
    const E = Enc(), M = models(), es = order(s.entries);
    M.T.enc(E, s.name); M.T.enc(E, s.fin); M.N.enc(E, s.ez ? toDay(s.ez) + 1 : 0);
    const iv = [s.oilKm, s.oilMo, s.huMo], def = iv.every((v, i) => v === DEF[i]);
    M.flag.enc(E, def ? 1 : 0); if (!def) iv.forEach(v => M.N.enc(E, v));
    M.N.enc(E, es.length);
    let pd = 0, pk = 0;
    es.forEach((e, i) => {
      const d = toDay(e.date);
      if (i) { M.dd.enc(E, d - pd); M.dk.enc(E, zz(e.km - pk)); } else { M.N.enc(E, d); M.N.enc(E, e.km); }
      pd = d; pk = e.km;
      M.ty.enc(E, e.type); M.by.enc(E, e.by); M.no.enc(E, e.note);
    });
    return E.finish();
  }
  function decodeBits(bits) {
    const D = Dec(bits), M = models(), s = {name: M.T.dec(D), fin: M.T.dec(D)}, ez = M.N.dec(D);
    s.ez = ez ? fromDay(ez - 1) : '';
    [s.oilKm, s.oilMo, s.huMo] = M.flag.dec(D) ? DEF : [M.N.dec(D), M.N.dec(D), M.N.dec(D)];
    const n = M.N.dec(D); if (n > 2000) throw new Error('kaputt');
    s.entries = []; let pd = 0, pk = 0;
    for (let i = 0; i < n; i++) {
      const d = i ? pd + M.dd.dec(D) : M.N.dec(D), k = i ? pk + unzz(M.dk.dec(D)) : M.N.dec(D);
      pd = d; pk = k;
      s.entries.push({date: fromDay(d), km: k, type: M.ty.dec(D), by: M.by.dec(D), note: M.no.dec(D)});
    }
    return s;
  }

  // ---------- Link alphabet: characters a URL fragment keeps as they are (RFC 3986), minus '*' (marker) ----------
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~!$&'()+,;=:@/?", B = BigInt(A.length);
  function toText(bits) {
    let n = 1n; for (const b of bits) n = n * 2n + BigInt(b); // leading 1 keeps leading zeros
    let o = ''; while (n > 0n) { o = A[Number(n % B)] + o; n /= B; }
    return o;
  }
  function fromText(t) {
    let n = 0n; for (const c of t) { const v = A.indexOf(c); if (v < 0) throw new Error('Zeichen ' + c); n = n * B + BigInt(v); }
    const bits = []; while (n > 1n) { bits.unshift(Number(n & 1n)); n >>= 1n; }
    return bits;
  }
  G.SHC = {
    MARK: '*',
    encode: s => '*' + toText(encodeBits(s)),
    decode: h => decodeBits(fromText(h.slice(1))),
    is: h => h[0] === '*',
    ALPHABET: A,
    P, retune: () => (PRIOR = mkPrior())
  };
})(typeof window !== 'undefined' ? window : globalThis);
