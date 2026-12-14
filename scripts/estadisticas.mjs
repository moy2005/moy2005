// Dibuja las estadísticas del perfil (SVG animado) con datos reales de GitHub.
// Uso: node scripts/estadisticas.mjs   (en GitHub Actions corre cada semana)
import fs from 'node:fs';

const USUARIO = 'moy2005';
// Estos dos no salen de GitHub: cámbialos a mano cuando publiques algo nuevo.
const SITIOS_EN_LINEA = 3;
const APPS_ANDROID = 1;
// Repositorios con los que se calculan los lenguajes.
const DESTACADOS = [
  'moy2005/frontend_Tiozihuatl', 'moy2005/backend_Tiozihuatl', 'YenniferM098/tiozihuatl-mobile',
  'moy2005/PauloFraireFront', 'moy2005/PauloFraireBack', 'moy2005/PSO-ENFOCADO-EN-AJUSTE-DE-PARAMETROS',
];

const AQUI = new URL('.', import.meta.url);
const SALIDA = new URL('../assets/estadisticas/', AQUI);
const G = JSON.parse(fs.readFileSync(new URL('glifos.json', AQUI), 'utf8'));
const TOKEN = process.env.GITHUB_TOKEN;

// ---------- datos ----------
async function pedir(url, opciones = {}) {
  const r = await fetch(url, { ...opciones, headers: { 'User-Agent': 'estadisticas-perfil', ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }), ...opciones.headers } });
  if (!r.ok) throw new Error(`${r.status} en ${url}`);
  return r;
}
async function contribuciones() {
  if (TOKEN) {
    const query = `{user(login:"${USUARIO}"){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
    const j = await (await pedir('https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query }) })).json();
    if (!j.data?.user) throw new Error('GraphQL: ' + JSON.stringify(j.errors));
    return j.data.user.contributionsCollection.contributionCalendar.weeks.flatMap((s) => s.contributionDays.map((d) => [d.date, d.contributionCount]));
  }
  const h = await (await fetch(`https://github.com/users/${USUARIO}/contributions`)).text();
  const fecha = new Map([...h.matchAll(/data-date="([\d-]+)" id="([^"]+)"/g)].map((m) => [m[2], m[1]]));
  return [...h.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>(\d+|No) contribution/g)].filter((m) => fecha.has(m[1])).map((m) => [fecha.get(m[1]), +m[2] || 0]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
async function lenguajes() {
  const suma = {};
  for (const repo of DESTACADOS) {
    const l = await (await pedir(`https://api.github.com/repos/${repo}/languages`)).json();
    // Un cuaderno de Jupyter guarda también sus resultados: aquí el código cuenta como Python.
    for (const [n, b] of Object.entries(l)) { const k = n === 'Jupyter Notebook' ? 'Python' : n === 'SCSS' ? 'CSS' : n; suma[k] = (suma[k] ?? 0) + b; }
  }
  const total = Object.values(suma).reduce((a, b) => a + b, 0);
  return Object.entries(suma).map(([n, b]) => [n, (b / total) * 100]).sort((a, b) => b[1] - a[1]).filter((l) => l[1] >= 1).slice(0, 5);
}

// ---------- dibujo ----------
const n1 = (v) => +v.toFixed(1);
let usados, semilla;
const azar = () => (semilla = (semilla * 1664525 + 1013904223) >>> 0) / 4294967296;
const ancho = (t, tam, f = 'b') => [...t].reduce((s, c) => s + (G[f][c]?.[0] ?? 300), 0) * tam / 1000;
/** Texto como trazos, para no depender de fuentes instaladas. */
function texto(t, x, y, tam, color, { f = 'b', ancla = 0, extra = '' } = {}) {
  let cx = 0, s = '';
  for (const c of t) { const g = G[f][c] ?? G[f][' ']; if (g[1]) { const id = f + c.codePointAt(0); usados.set(id, g[1]); s += `<use href="#${id}" x="${cx}"/>`; } cx += g[0]; }
  return `<g transform="translate(${n1(x - ancla * ancho(t, tam, f))} ${n1(y)}) scale(${tam / 1000})" fill="${color}" ${extra}>${s}</g>`;
}
function lienzo(w, h, titulo, css, cuerpo) {
  let est = '';
  for (let i = 0; i < (w * h) / 4600; i++) est += `<circle cx="${n1(azar() * w)}" cy="${n1(azar() * h)}" r="${(0.5 + azar() * 0.9).toFixed(1)}" opacity="${(0.12 + azar() * 0.4).toFixed(2)}"/>`;
  const defs = [...usados].map(([i, d]) => `<path id="${i}" d="${d}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${titulo}</title><defs><linearGradient id="cielo"><stop stop-color="#121922"/><stop offset=".5" stop-color="#1b2735"/><stop offset="1" stop-color="#121922"/></linearGradient>${defs}</defs><style>${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style><rect width="${w}" height="${h}" fill="url(#cielo)"/><g fill="#e1eeff">${est}</g><rect x="${n1(w * 23 / 1200)}" width="${w === 1200 ? 2 : 1.4}" height="${h}" fill="#5d7896"/>${cuerpo}</svg>`;
}
/** Número extruido: capas desplazadas y la cara al frente. */
function numero3d(t, x, y, tam, lado) {
  const N = 11, p = tam * 0.012; let s = '';
  for (let i = N; i > 0; i--) s += texto(t, x + i * p, y + i * p * 0.72, tam, i === N ? '#0a1a30' : lado, { f: 'n', ancla: 0.5 });
  return s + texto(t, x, y, tam, '#f4f8fd', { f: 'n', ancla: 0.5 });
}
function numeros(datos, movil) {
  usados = new Map(); semilla = 21;
  const w = movil ? 600 : 1200, h = movil ? 560 : 300, col = movil ? 2 : 4, cel = (w - (movil ? 30 : 60)) / col, tam = movil ? 112 : 118;
  const cuerpo = datos.map(([v, a, b, c], i) => { const x = (movil ? 24 : 42) + cel * (i % col + 0.5), y = movil ? 140 + 262 * Math.floor(i / 2) : 150;
    return `<g class="f" style="animation-delay:${-i * 1.3}s">${numero3d(String(v), x, y, tam, c)}</g>${texto(a, x, y + 62, movil ? 30 : 27, '#ffffff', { ancla: 0.5 })}${texto(b, x, y + (movil ? 98 : 95), movil ? 27 : 24, '#b4c8db', { ancla: 0.5 })}`; }).join('');
  return lienzo(w, h, datos.map((d) => `${d[0]} ${d[1]} ${d[2]}`).join(', '), '.f{animation:f 5.2s ease-in-out infinite}@keyframes f{50%{transform:translateY(-9px)}}', cuerpo);
}
const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
/** Nodo, el robot tejedor, en versión dibujada. */
function nodo(x, y, e) {
  const pata = (a, b, c, d, k) => `<g class="p${k}"><path d="M${a} ${b}L${c} ${b - 17}L${d} 22" fill="none" stroke="#f6ead6" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${c}" cy="${b - 17}" r="3.4" fill="#ff8420"/><circle cx="${d}" cy="22" r="2.8" fill="#ff8420"/></g>`;
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${e})">${pata(-14, 4, -27, -35, 1)}${pata(-12, 5, -21, -24, 2)}${pata(14, 4, 27, 35, 2)}${pata(12, 5, 21, 24, 1)}<path d="M-7-14L-12-27M7-14L12-27" stroke="#232a35" stroke-width="2"/><circle cx="-12" cy="-28" r="2.6" fill="#ff8420"/><circle cx="12" cy="-28" r="2.6" fill="#7dffe0"/><ellipse rx="22" ry="17" fill="#ff8420"/><path d="M-21 5A22 17 0 0 0 21 5Z" fill="#f6ead6"/><rect x="-16" y="-9" width="32" height="17" rx="8" fill="#05080d"/><g class="o" fill="#7dffe0"><rect x="-8.5" y="-5" width="4.4" height="9" rx="2.2"/><rect x="4.1" y="-5" width="4.4" height="9" rx="2.2"/></g></g>`;
}
const mezcla = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
/** Una hilera de la ciudad: cada día es un edificio. */
function barrio(semanas, x0, y0, S, D, alto, max, mejor, tl) {
  const P = (s, d) => [x0 + s * S[0] + d * D[0], y0 + s * S[1] + d * D[1]], pt = (p, z = 0) => `${n1(p[0])} ${n1(p[1] - z)}`;
  let s = '', marca = '', meses = '', previo = '';
  semanas.forEach((sem, i) => {
    let g = '', brillo = '';
    for (const [fecha, v] of sem) {
      const d = (new Date(fecha + 'T12:00:00Z').getUTCDay()), a = 0.84, A = P(i, d), B = P(i + a, d), C = P(i + a, d + a), E = P(i, d + a);
      if (!v) { g += `<path d="M${pt(A)}L${pt(B)}L${pt(C)}L${pt(E)}Z" fill="#22344a"/>`; continue; }
      const k = Math.sqrt(v / max), z = 7 + k * alto, top = k < 0.62 ? mezcla('#3d7fc0', '#8fd0ff', k / 0.62) : mezcla('#ffb45c', '#ff8420', (k - 0.62) / 0.38);
      g += `<path d="M${pt(E)}L${pt(C)}L${pt(C, z)}L${pt(E, z)}Z" fill="${mezcla(top, '#0b1624', 0.42)}"/><path d="M${pt(C)}L${pt(B)}L${pt(B, z)}L${pt(C, z)}Z" fill="${mezcla(top, '#0b1624', 0.66)}"/><path d="M${pt(A, z)}L${pt(B, z)}L${pt(C, z)}L${pt(E, z)}Z" fill="${top}"/>`;
      if (z > 34) for (const u of [0.3, 0.7]) { const q = [E[0] + (C[0] - E[0]) * u, E[1] + (C[1] - E[1]) * u]; g += `<path class="v${(i + d) % 3}" d="M${pt(q, 6)}L${pt(q, z - 7)}" stroke="#ffe2a6" stroke-width="${n1(S[0] * 0.15)}" stroke-dasharray="3.5 5.5"/>`; }
      brillo += `<path d="M${pt(A, z)}L${pt(B, z)}L${pt(C, z)}L${pt(E, z)}Z"/>`;
      if (fecha === mejor[0]) { const m = P(i + a / 2, d + a / 2), y = m[1] - z, t = `${+fecha.slice(8)} ${MES[+fecha.slice(5, 7) - 1].toLowerCase()}: ${v}`; marca = `<path d="M${n1(m[0])} ${n1(y - 4)}V${n1(y - 30)}" stroke="#7dffe0" stroke-width="2"/><circle cx="${n1(m[0])}" cy="${n1(y - 4)}" r="4" fill="#7dffe0"/>${texto(t, m[0], y - 39, tl * 1.1, '#7dffe0', { ancla: 0.5 })}`; }
    }
    s += g + (brillo ? `<g class="w" style="animation-delay:${n1(i * 0.09 - 8)}s">${brillo}</g>` : '');
    const mes = sem.find((d) => +d[0].slice(8) <= 7)?.[0].slice(5, 7);
    if (mes && mes !== previo && i < semanas.length - 1) { const p = P(i, 7.9); meses += texto(MES[+mes - 1], p[0], p[1] + tl * 0.95, tl, '#b4c8db'); previo = mes; }
  });
  return s + meses + marca;
}
function ciudad(dias, movil) {
  usados = new Map(); semilla = 33;
  const sem = []; for (const d of dias) { if (!sem.length || new Date(d[0] + 'T12:00:00Z').getUTCDay() === 0) sem.push([]); sem.at(-1).push(d); }
  const mejor = dias.reduce((a, b) => (b[1] > a[1] ? b : a)), max = Math.max(1, mejor[1]);
  const ventanas = '.v0{animation:v 5s steps(1) infinite}.v1{animation:v 7s steps(1) -3s infinite}@keyframes v{0%,100%{opacity:1}45%{opacity:.35}60%{opacity:.9}}.w{fill:#fff;opacity:0;animation:w 8s linear infinite}@keyframes w{0%{opacity:0}4%{opacity:.75}12%,100%{opacity:0}}.p1{animation:p .5s ease-in-out infinite}.p2{animation:p .5s ease-in-out -.25s infinite}@keyframes p{50%{transform:translate(3px,-5px)}}.o{animation:o 4.6s infinite;transform-origin:0 0}@keyframes o{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}';
  const tit = 'Mi último año, día por día', sub = 'Cada edificio es un día; entre más alto, más contribuciones';
  if (!movil) {
    const S = [18.7, 2.5], D = [-9.4, 9.2], x = 146, y = 300, a = [x + 8.6 * D[0], y + 8.6 * D[1]], L = 54;
    return lienzo(1200, 610, `${tit}. Mejor día: ${mejor[0]}, con ${mejor[1]} contribuciones`, ventanas + `.n{animation:n 26s linear infinite alternate}@keyframes n{0%{transform:translate(0,0)}100%{transform:translate(${n1(L * S[0] - 30)}px,${n1(L * S[1])}px)}}`,
      texto(tit, 64, 62, 38, '#ffffff') + texto(sub, 64, 100, 24, '#b4c8db') + barrio(sem, x, y, S, D, 165, max, mejor, 22) + `<g class="n">${nodo(a[0] + 20, a[1] + 66, 0.92)}</g>`);
  }
  const m = Math.ceil(sem.length / 2), S = [18.6, 1.9], D = [-7.2, 9.4], f = (i) => barrio(i ? sem.slice(m) : sem.slice(0, m), 86, i ? 690 : 330, S, D, 150, max, mejor, 25);
  return lienzo(600, 925, `${tit}. Mejor día: ${mejor[0]}, con ${mejor[1]} contribuciones`, ventanas + '.n{animation:n 18s linear infinite alternate}@keyframes n{100%{transform:translate(480px,49px)}}',
    texto(tit, 40, 48, 37, '#ffffff') + texto('Cada edificio es un día; entre más', 40, 90, 27, '#b4c8db') + texto('alto, más contribuciones', 40, 124, 27, '#b4c8db') + f(0) + f(1) + `<g class="n">${nodo(62, 840, 0.95)}</g>`);
}
const COLOR = { TypeScript: '#3b8de0', JavaScript: '#f2d43d', Python: '#4fa36b', HTML: '#ef6538', CSS: '#9a6bf0', Java: '#e0863a', PHP: '#7a86c9' };
function barras(datos, movil) {
  usados = new Map(); semilla = 44;
  const w = movil ? 600 : 1200, x = movil ? 40 : 290, paso = movil ? 104 : 72, y0 = movil ? 122 : 124, L = movil ? 400 : 690, H = movil ? 30 : 34, q = 13, max = datos[0][1], h = y0 + datos.length * paso + 24;
  const c = datos.map(([n, v], i) => { const k = COLOR[n] ?? '#6cc0ff', y = y0 + i * paso, yb = movil ? y + 20 : y, b = Math.max(16, (v / max) * L), o = mezcla(k, '#0b1624', 0.45), cl = mezcla(k, '#ffffff', 0.35);
    return `${movil ? texto(n, x, y - 6, 29, '#ffffff') : texto(n, 64, yb + 27, 29, '#ffffff')}<path d="M${x} ${yb}l${q}-${q}h${n1(L)}l-${q} ${q}z" fill="#24364b"/><rect x="${x}" y="${yb}" width="${L}" height="${H}" fill="#1c2b3d"/><path d="M${x + L} ${yb}l${q}-${q}v${H}l-${q} ${q}z" fill="#152231"/><path d="M${x} ${yb}l${q}-${q}h${n1(b)}l-${q} ${q}z" fill="${cl}"/><path d="M${n1(x + b)} ${yb}l${q}-${q}v${H}l-${q} ${q}z" fill="${o}"/><rect x="${x}" y="${yb}" width="${n1(b)}" height="${H}" fill="${k}"/><clipPath id="c${i}"><rect x="${x}" y="${yb}" width="${n1(b)}" height="${H}"/></clipPath><g clip-path="url(#c${i})"><path class="s" style="animation-delay:${n1(i * 0.22)}s" d="M${x - 90} ${yb + H}l30-${H}h44l-30 ${H}z" fill="#fff" opacity=".38"/></g>${texto(`${v.toFixed(0)}%`, x + L + 34, yb + 27, 30, cl)}`; }).join('');
  return lienzo(w, h, 'Lenguajes: ' + datos.map(([n, v]) => `${n} ${v.toFixed(0)}%`).join(', '), `.s{animation:s 5s ease-in-out infinite}@keyframes s{55%,100%{transform:translateX(${L + 130}px)}}`,
    texto('Lenguajes de mis proyectos', movil ? 40 : 64, movil ? 46 : 52, 38, '#ffffff') + c);
}

const [dias, len, yo] = await Promise.all([contribuciones(), lenguajes(), pedir(`https://api.github.com/users/${USUARIO}`).then((r) => r.json())]);
if (dias.length < 300) throw new Error(`Calendario incompleto: ${dias.length} días`);
const total = dias.reduce((s, d) => s + d[1], 0);
const cifras = [[SITIOS_EN_LINEA, 'sitios web', 'en línea', '#2f7fd6'], [APPS_ANDROID, 'app Android', 'versión 1.0.0', '#1f9e86'], [total, 'contribuciones', 'en el último año', '#e06a12'], [yo.public_repos, 'repositorios', 'públicos', '#8a4fe0']];
fs.mkdirSync(SALIDA, { recursive: true });
for (const [n, f, d] of [['numeros', numeros, cifras], ['ciudad', ciudad, dias], ['lenguajes', barras, len]]) for (const m of [false, true]) fs.writeFileSync(new URL(`${n}${m ? '-movil' : ''}.svg`, SALIDA), f(d, m));
console.log({ total, repos: yo.public_repos, lenguajes: len.map(([n, v]) => `${n} ${v.toFixed(1)}%`) });
