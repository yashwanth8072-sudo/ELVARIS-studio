// A very small renderer: a view is a function that returns a tree, and only what changed touches the page.
const SVG = 'http://www.w3.org/2000/svg', SKIP = new Set(['key', 'mount', 'update', 'unmount', 'kids']);
export function h(tag, props, ...kids) {
  const list = [], push = (k) => { if (Array.isArray(k)) k.forEach(push); else if (k !== null && k !== undefined && k !== false && k !== true) list.push(typeof k === 'object' ? k : { text: String(k) }); }; push(kids);
  if (typeof tag !== 'function') return { tag, props: props || {}, kids: list, key: props?.key }; const v = tag({ ...(props || {}), kids: list }); if (v?.tag && v.key === undefined) v.key = props?.key; return v;
}
let mounted = [];
function setProp(el, name, v, old, svg) {
  if (SKIP.has(name)) return; if (name.startsWith('on')) { el[name.toLowerCase()] = v || null; return; }
  if (name === 'value') { if (el.tagName === 'SELECT') { el._value = v; return; } if (el.value !== String(v ?? '')) el.value = v ?? ''; return; } if (name === 'checked' || name === 'indeterminate') { el[name] = !!v; return; }
  if (v === old) return; if (name === 'style') { el.style.cssText = v || ''; return; } if (name === 'class') { if (svg) el.setAttribute('class', v || ''); else el.className = v || ''; return; }
  if (v === false || v === null || v === undefined) el.removeAttribute(name); else el.setAttribute(name, v === true ? '' : v);
}
function create(v, svg) {
  if (v.text !== undefined) return (v.el = document.createTextNode(v.text)); svg = svg || v.tag === 'svg'; const el = (v.el = svg ? document.createElementNS(SVG, v.tag) : document.createElement(v.tag));
  if (v.props.type) el.setAttribute('type', v.props.type); for (const k of ['min', 'max', 'step']) if (v.props[k] !== undefined) el.setAttribute(k, v.props[k]); for (const k of v.kids) el.append(create(k, svg)); for (const k in v.props) setProp(el, k, v.props[k], undefined, svg); if (el._value !== undefined) el.value = el._value; if (v.props.mount) mounted.push(v); return el;
}
function drop(v) { if (v.kids) v.kids.forEach(drop); v.props?.unmount?.(v.el); }
const ids = (list) => { const n = {}; return list.map((v) => { if (v.key !== undefined && v.key !== null) return `k:${v.key}`; const t = v.tag || '#'; n[t] = (n[t] || 0) + 1; return `${t}:${n[t]}`; }); };
function patch(old, now, svg) {
  const el = (now.el = old.el); if (now.text !== undefined) { if (old.text !== now.text) el.nodeValue = now.text; return; } svg = svg || now.tag === 'svg'; for (const k in old.props) if (!(k in now.props)) setProp(el, k, k.startsWith('on') ? null : undefined, old.props[k], svg); patchKids(el, old.kids, now.kids, svg); for (const k in now.props) setProp(el, k, now.props[k], old.props[k], svg); if (el._value !== undefined && el.value !== el._value) el.value = el._value; now.props.update?.(el, now.props, old.props);
}
function patchKids(el, old, now, svg) {
  const before = new Map(), a = ids(old), b = ids(now); old.forEach((v, i) => before.set(a[i], v)); let at = el.firstChild;
  now.forEach((v, i) => { const was = before.get(b[i]); if (was && was.tag === v.tag && (was.text === undefined) === (v.text === undefined)) { before.delete(b[i]); patch(was, v, svg); if (v.el === at) at = at.nextSibling; else el.insertBefore(v.el, at); } else el.insertBefore(create(v, svg), at); });
  for (const v of before.values()) { drop(v); v.el.remove(); }
}
const settle = () => { const list = mounted; mounted = []; for (const v of list) v.props.mount(v.el, v.props); };
/** show what `view` returns inside `root`; call the returned function after any change */
export function app(root, view) { let tree = null, due = 0; const now = () => { due = 0; const next = { kids: [].concat(view()).filter(Boolean) }; if (!tree) { root.textContent = ''; for (const v of next.kids) root.append(create(v)); } else patchKids(root, tree.kids, next.kids); tree = next; settle(); }; now(); return () => { if (!due) due = requestAnimationFrame(now); }; }
