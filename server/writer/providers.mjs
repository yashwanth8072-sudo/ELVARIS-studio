// Who writes the scripts. Claude Code on this computer (uses the person's own plan), the Anthropic API, or any other service
// that speaks the common chat format, such as Ollama running locally.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { DIRS } from '../paths.mjs';

export const PROVIDERS = {
  claude: { name: 'Claude Code', about: 'Uses the Claude plan you are signed in with on this computer. Nothing extra to pay.' },
  api: { name: 'Anthropic API', about: 'Uses an API account and is billed per script.' },
  other: { name: 'Other service', about: 'Any address that speaks the common chat format, for example Ollama on this computer.' },
  none: { name: 'I write my own', about: 'Paste finished scripts; the studio directs the pictures by itself.' },
};
const WIN = process.platform === 'win32';
export class WriterError extends Error { constructor(code, message) { super(message); this.code = code; } }
const err = (code, message) => new WriterError(code, message);

// ── Claude Code ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** an npm ".cmd" launcher only points at the real program; run that directly, so long text survives */
function unwrap(file) { if (!/\.(cmd|ps1)$/i.test(file)) return { cmd: file, pre: [] }; try { const t = fs.readFileSync(file.replace(/\.ps1$/i, '.cmd'), 'utf8'), m = [...t.matchAll(/%(?:~dp0|dp0%)\\?([^"%\r\n]+\.(?:exe|c?m?js))"/gi)].map((x) => path.join(path.dirname(file), x[1])).find((p) => fs.existsSync(p)); if (m) return /\.exe$/i.test(m) ? { cmd: m, pre: [] } : { cmd: process.execPath, pre: [m] }; } catch { /* keep the launcher */ } return { cmd: file, pre: [], shell: true }; }
export function findClaude(custom) {
  const h = os.homedir(), name = WIN ? ['claude.exe', 'claude.cmd'] : ['claude'], dirs = [...(process.env.PATH || '').split(path.delimiter), path.join(h, '.local/bin'), path.join(h, '.claude/local'), path.join(h, '.claude/bin'), ...(WIN ? [path.join(process.env.APPDATA || h, 'npm'), path.join(process.env.LOCALAPPDATA || h, 'Programs/claude'), path.join(process.env.LOCALAPPDATA || h, 'Microsoft/WinGet/Links')] : ['/opt/homebrew/bin', '/usr/local/bin', path.join(h, '.npm-global/bin'), path.join(h, '.volta/bin'), path.join(h, '.bun/bin'), path.join(h, 'bin')])];
  try { for (const v of fs.readdirSync(path.join(h, '.nvm/versions/node')).reverse()) dirs.push(path.join(h, '.nvm/versions/node', v, 'bin')); } catch { /* no nvm */ }
  for (const f of [custom, process.env.ELVARIS_CLAUDE]) if (f && fs.existsSync(f)) return unwrap(f); for (const d of dirs) for (const n of name) { const f = d && path.join(d, n); if (f && fs.existsSync(f)) return unwrap(f); } return null;
}
const cleanEnv = () => { const e = { ...process.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: '64000', DISABLE_AUTOUPDATER: '1' }; delete e.ELECTRON_RUN_AS_NODE; return e; };
export function claudeStatus(custom) { const c = findClaude(custom); if (!c) return { ok: false, code: 'missing', message: 'Claude Code is not installed on this computer yet.' }; const r = spawnSync(c.cmd, [...c.pre, 'auth', 'status'], { encoding: 'utf8', windowsHide: true, timeout: 20000, shell: !!c.shell, env: cleanEnv() }); let s = null; try { s = JSON.parse(r.stdout); } catch { /* older versions print text */ } if (s && s.loggedIn === false) return { ok: false, code: 'signin', message: 'Claude Code is installed but not signed in. Open a terminal, type "claude" and sign in once.' }; if (r.error || (r.status !== 0 && !s)) return { ok: true, unsure: true, message: 'Claude Code is installed.' }; return { ok: true, message: 'Claude Code is signed in and ready.' }; }
const LIMIT = /usage limit|limit reached|hit your .*limit|rate limit|out of (extra )?usage|resets? (at|in)/i, LOGIN = /not logged in|please run \/login|invalid api key|authentication|oauth|credit balance/i;
async function viaClaude({ system, prompt, schema, web, effort, signal, settings, timeout }) {
  const c = findClaude(settings.claudePath); if (!c) throw err('missing', 'Claude Code is not installed on this computer yet.');
  const dir = path.join(DIRS.cache, 'writer'); fs.mkdirSync(dir, { recursive: true }); const sys = path.join(dir, `system-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.txt`); fs.writeFileSync(sys, system);
  const args = [...c.pre, '-p', '--output-format', 'json', '--system-prompt-file', sys, '--no-session-persistence', '--setting-sources', '', '--strict-mcp-config', '--tools', web ? 'WebSearch,WebFetch' : '', ...(web ? ['--allowedTools', 'WebSearch,WebFetch'] : []), ...(effort ? ['--effort', effort] : []), ...(settings.claudeModel ? ['--model', settings.claudeModel] : []), ...(schema && !c.shell ? ['--json-schema', JSON.stringify(schema)] : [])], text = schema && c.shell ? `${prompt}\n\nAnswer with one JSON object that follows this schema and nothing else:\n${JSON.stringify(schema)}` : prompt;
  try {
    const { code, out, bad } = await new Promise((ok, no) => { const p = spawn(c.cmd, args, { cwd: dir, env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, shell: !!c.shell }), O = [], E = []; let ended = false; const end = (f, v) => { if (ended) return; ended = true; clearTimeout(tm); signal?.removeEventListener('abort', stop); f(v); }, stop = () => { p.kill(); end(no, Object.assign(new Error('Stopped'), { cancelled: true })); }, tm = setTimeout(() => { p.kill(); end(no, err('slow', 'The writer took too long to answer.')); }, timeout); if (signal?.aborted) return stop(); signal?.addEventListener('abort', stop); p.stdout.on('data', (d) => O.push(d)); p.stderr.on('data', (d) => E.push(d)); p.on('error', (e) => end(no, err('missing', `Claude Code could not start (${e.code || e.message}).`))); p.on('close', (q) => end(ok, { code: q, out: Buffer.concat(O).toString(), bad: Buffer.concat(E).toString() })); p.stdin.on('error', () => {}); p.stdin.end(text); });
    let r = null; try { r = JSON.parse(out.trim().startsWith('[') ? JSON.stringify(JSON.parse(out).at(-1)) : out); } catch { /* explained below */ } const said = String(r?.result || r?.errors?.join?.(' ') || bad || out || '').trim();
    if (!r || r.is_error || code) { if (LIMIT.test(said)) throw err('limit', `Your Claude plan's usage limit is reached. ${said.slice(0, 160)}`); if (LOGIN.test(said)) throw err('signin', 'Claude Code needs you to sign in again: open a terminal, type "claude" and sign in once.'); throw err('failed', `Claude Code could not finish: ${said.slice(0, 240) || `exit code ${code}`}`); }
    if (r.stop_reason === 'refusal') throw err('refused', 'The writer declined this topic. Try another angle.'); const data = schema ? r.structured_output ?? parseJSON(said) : null; if (schema && !data) throw err('format', 'The writer returned something unreadable.'); return { data, text: said, model: Object.keys(r.modelUsage || {})[0] || 'Claude Code' };
  } finally { fs.rmSync(sys, { force: true }); }
}

// ── Anthropic API ────────────────────────────────────────────────────────────────────────────────────────────────────
export const API_MODELS = [['claude-opus-5-6', 'Claude Opus 5.6 (best writing)'], ['claude-sonnet-5-6', 'Claude Sonnet 5.6 (faster, cheaper)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (cheapest)']];
const RESCUE = /^claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])$/;   // models where a declined request may be retried on another model
async function viaAPI({ system, prompt, schema, web, effort, signal, settings, secrets, timeout }) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk'); const model = settings.apiModel || 'claude-opus-5-6', client = new Anthropic({ ...(secrets.anthropic ? { apiKey: secrets.anthropic } : {}), timeout, maxRetries: 3 }), rescue = RESCUE.test(model);
  const body = { model, max_tokens: 64000, thinking: { type: 'adaptive' }, output_config: { effort: effort || 'medium', ...(schema ? { format: { type: 'json_schema', schema } } : {}) }, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], ...(web ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 8 }] } : {}), ...(rescue ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}) };
  const messages = [{ role: 'user', content: prompt }]; try {
    for (let turn = 0, again = 0; turn < 8; turn++) {
      const m = await (rescue ? client.beta.messages : client.messages).stream({ ...body, messages }, { signal }).finalMessage(), why = m.stop_reason;
      if (why === 'pause_turn') { messages.push({ role: 'assistant', content: m.content }); if (m.container?.id) body.container = m.container.id; continue; }
      if (why === 'refusal') throw err('refused', 'The writer declined this topic. Try another angle.'); if (why === 'max_tokens') throw err('format', 'The answer was too long. Try a shorter video.'); if (why === 'schema_enforcement_failed') { if (again++ < 1) continue; throw err('format', 'The writer returned something unreadable.'); }
      const text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join(''); const data = schema ? parseJSON(text) : null; if (schema && !data) { if (again++ < 1) continue; throw err('format', 'The writer returned something unreadable.'); } return { data, text, model: m.model };
    } throw err('failed', 'The search took too many steps.');
  } catch (e) { if (e instanceof WriterError) throw e; if (signal?.aborted) throw Object.assign(new Error('Stopped'), { cancelled: true }); if (e instanceof Anthropic.AuthenticationError || /api key|credential|authentication/i.test(e.message || '')) throw err('signin', 'The Anthropic API did not accept the sign-in. Add a key in Settings, or run "ant auth login" once.'); if (e instanceof Anthropic.RateLimitError) throw err('limit', 'The Anthropic API limit is reached. Try again in a few minutes.'); if (e instanceof Anthropic.APIConnectionError) throw err('offline', 'No connection to the Anthropic API.'); if (e instanceof Anthropic.APIError) throw err(e.status >= 500 ? 'offline' : 'failed', `The Anthropic API answered: ${String(e.error?.error?.message || e.message).slice(0, 220)}`); throw e; }
}

// ── Any other service ────────────────────────────────────────────────────────────────────────────────────────────────
async function viaOther({ system, prompt, schema, signal, settings, secrets, timeout }) {
  const base = String(settings.otherUrl || '').replace(/\/+$/, ''); if (!base || !settings.otherModel) throw err('missing', 'Add the address and model name of the other service in Settings.');
  const call = async (format) => { const guard = AbortSignal.timeout(timeout), r = await fetch(`${base}/chat/completions`, { method: 'POST', signal: signal ? AbortSignal.any([signal, guard]) : guard, headers: { 'content-type': 'application/json', ...(secrets.other ? { authorization: `Bearer ${secrets.other}` } : {}) }, body: JSON.stringify({ model: settings.otherModel, messages: [{ role: 'system', content: system }, { role: 'user', content: schema ? `${prompt}\n\nAnswer with one JSON object that follows this schema and nothing else:\n${JSON.stringify(schema)}` : prompt }], ...(format ? { response_format: format } : {}) }) }); return { status: r.status, body: await r.text() }; };
  let r; try { r = await call(schema ? { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } } : null); if (r.status === 400 || r.status === 422) r = await call(schema ? { type: 'json_object' } : null); if (r.status === 400 || r.status === 422) r = await call(null); } catch (e) { if (signal?.aborted) throw Object.assign(new Error('Stopped'), { cancelled: true }); throw err('offline', `No answer from ${base}.`); }
  if (r.status === 401 || r.status === 403) throw err('signin', 'The other service did not accept the key.'); if (r.status === 429) throw err('limit', 'The other service is at its limit. Try again later.'); if (r.status >= 300) throw err('failed', `The other service answered ${r.status}: ${r.body.slice(0, 160)}`); let text = ''; try { text = JSON.parse(r.body).choices?.[0]?.message?.content || ''; } catch { /* explained below */ } text = String(text).replace(/<think>[\s\S]*?<\/think>/g, '').trim(); const data = schema ? parseJSON(text) : null; if (schema && !data) throw err('format', 'The other service returned something unreadable. A larger model may help.'); return { data, text, model: settings.otherModel };
}
/** the first complete JSON object in a text, also when it sits in a code block or has a stray comma */
export function parseJSON(text) { const s = String(text || ''), a = s.indexOf('{'); if (a < 0) return null; let depth = 0, str = false, esc = false; for (let i = a; i < s.length; i++) { const c = s[i]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) { const cut = s.slice(a, i + 1); for (const t of [cut, cut.replace(/,\s*([}\]])/g, '$1')]) try { return JSON.parse(t); } catch { /* next */ } return null; } } return null; }

const VIA = { claude: viaClaude, api: viaAPI, other: viaOther };
/** one question to the chosen writer → { data (when a schema is given), text, model } */
export async function ask({ settings = {}, secrets = {}, timeout = 420000, ...q }) { const id = settings.provider || 'claude'; if (id === 'none') throw err('none', 'No script writer is connected. Choose one in Settings, or paste your own script.'); return VIA[id]({ settings, secrets, timeout, ...q }); }
/** can the chosen writer work right now? */
export async function checkWriter(settings = {}, secrets = {}, { live = false } = {}) {
  const id = settings.provider || 'claude'; if (id === 'none') return { ok: true, message: 'You paste your own scripts.' }; if (id === 'claude') { const s = claudeStatus(settings.claudePath); if (!s.ok || !live) return s; }
  if (id === 'other' && (!settings.otherUrl || !settings.otherModel)) return { ok: false, code: 'missing', message: 'Add the address and the model name.' }; if (!live) return { ok: true, message: `${PROVIDERS[id].name} is set up.` };
  try { const r = await ask({ settings, secrets, timeout: 90000, effort: 'low', system: 'You answer with one word.', prompt: 'Reply with the word ready.' }); return { ok: true, message: `Connected (${r.model}).` }; } catch (e) { return { ok: false, code: e.code || 'failed', message: e.message }; }
}
