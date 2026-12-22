// The daily plan: each channel can ask for a number of Shorts and long videos a day. The studio finds topics, writes and builds
// them, either all the way (autopilot) or up to the point where the owner says yes.
import * as Store from './store.mjs';
import { getSkill, listSkills } from './skills.mjs';
import { suggestIdeas } from './writer/index.mjs';
import { cleanPlan, cleanOptions } from './options.mjs';
import { OVER, REVIEW } from './studio.mjs';

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
export class Planner {
  constructor(studio) { this.studio = studio; this.message = {}; this.rest = {}; this.finding = new Map(); }
  start() { this.clock = setInterval(() => this.tick(), 20000); this.clock.unref?.(); setTimeout(() => this.tick(), 1500).unref?.(); this.studio.on('done', () => setTimeout(() => this.tick(), 500)); this.studio.on('failed', () => setTimeout(() => this.tick(), 500)); return this; }
  stop() { clearInterval(this.clock); this.closing = true; }

  // ── topic bank ──
  topics(channelId) { return Store.getBank().filter((t) => t.channelId === channelId); }
  add(channelId, list, by = 'you') { const bank = Store.getBank(), made = []; for (const t of [].concat(list)) { const title = String(t.title || t || '').replace(/\s+/g, ' ').trim().slice(0, 300); if (!title || bank.some((b) => b.channelId === channelId && same(b.title, title))) continue; const x = { id: Store.uid('t'), channelId, title, angle: String(t.angle || '').slice(0, 400), hook: String(t.hook || '').slice(0, 300), format: ['short', 'long'].includes(t.format) ? t.format : '', style: t.style && getSkill(t.style) ? t.style : '', state: 'new', by, at: Date.now() }; bank.push(x); made.push(x); } if (made.length) { Store.saveBank(); this.studio.emit('topics', { channelId }); } return made; }
  drop(id) { const b = Store.getBank(), i = b.findIndex((t) => t.id === id); if (i >= 0) { const [t] = b.splice(i, 1); Store.saveBank(); this.studio.emit('topics', { channelId: t.channelId }); } return { ok: i >= 0 }; }
  move(id, first) { const b = Store.getBank(), i = b.findIndex((t) => t.id === id); if (i < 0) return; const [t] = b.splice(i, 1); t.first = !!first; if (first) b.unshift(t); else b.push(t); Store.saveBank(); this.studio.emit('topics', { channelId: t.channelId }); }
  /** styles this channel uses for a format, the least recently used first */
  styles(channel, format) { const all = listSkills().filter((s) => s.formats.includes(format)), pool = all.filter((s) => channel.styles?.includes(s.id)), list = pool.length ? pool : all.filter((s) => ['what-if', 'science-simple', 'true-story', 'history', 'mind-tricks', 'deep-dive'].includes(s.id) && (format === 'long' || s.id !== 'deep-dive')), last = {}; for (const j of this.studio.jobs.values()) if (j.channelId === channel.id) last[j.style] = Math.max(last[j.style] || 0, j.createdAt); return list.sort((a, b) => (last[a.id] || 0) - (last[b.id] || 0) || (Math.random() - 0.5)); }
  /** ask the writer for fresh topics and keep them */
  async find(channelId, { format = 'short', count = 10, style = '', theme = '', keep = true } = {}) {
    const key = `${channelId}|${format}|${style}|${theme}`; if (this.finding.has(key)) return this.finding.get(key); const channel = Store.getChannel(channelId); if (!channel) throw new Error('This channel does not exist.');
    const run = (async () => { const skill = getSkill(style) || this.styles(channel, format)[0], avoid = [...this.studio.usedTitles(channelId), ...this.topics(channelId).map((t) => t.title)], lang = cleanOptions(channel.options).lang, ideas = await suggestIdeas({ format, count, skill, channel, lang, avoid, theme: theme || channel.plan?.themes || '' }, { settings: Store.getSettings(), secrets: Store.getSecrets() }), list = ideas.map((i) => ({ ...i, format, style: skill?.id || '' })); return keep ? this.add(channelId, list, 'studio') : list; })().finally(() => this.finding.delete(key)); this.finding.set(key, run); return run;
  }

  // ── today ──
  made(channelId, day = Store.today()) { return [...this.studio.jobs.values()].filter((j) => j.origin === 'plan' && j.planDay === day && j.channelId === channelId); }
  status(now = new Date()) {
    const day = Store.today(now), clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`; return Store.getChannels().map((c) => { const p = cleanPlan(c.plan), jobs = this.made(c.id, day), count = (f, ok) => jobs.filter((j) => j.format === f && ok(j)).length, live = (j) => !['failed', 'cancelled'].includes(j.status), today = p.days.includes(now.getDay()); return { channelId: c.id, name: c.name, on: p.on, mode: p.mode, today, started: clock >= p.start, start: p.start, target: { short: p.shorts, long: p.longs }, done: { short: count('short', (j) => j.status === 'done'), long: count('long', (j) => j.status === 'done') }, going: { short: count('short', live), long: count('long', live) }, waiting: jobs.filter((j) => REVIEW.includes(j.status)).length, failed: jobs.filter((j) => j.status === 'failed').length, topics: this.topics(c.id).filter((t) => t.state === 'new').length, message: this.message[c.id] || '' }; });
  }
  say(id, text) { if (this.message[id] === text) return; this.message[id] = text; this.studio.emit('plan', {}); }
  async tick(now = new Date()) {
    if (this.closing || this.ticking) return; this.ticking = true; try {
      const s = this.status(now); for (const x of s) {
        if (!x.on || !x.today || !x.started) { if (!x.on) this.say(x.channelId, ''); continue; } if ((this.rest[x.channelId] || 0) > now.getTime()) continue; const c = Store.getChannel(x.channelId), jobs = this.made(c.id, Store.today(now)), busy = jobs.filter((j) => !OVER.includes(j.status) && !REVIEW.includes(j.status)).length;
        // on autopilot one video at a time; when the owner approves, two scripts are written side by side until the day's number waits
        const room = (x.mode === 'auto' ? 1 : 2) - busy; if (room <= 0) continue; const need = [...Array(Math.max(0, x.target.long - x.going.long)).fill('long'), ...Array(Math.max(0, x.target.short - x.going.short)).fill('short')]; if (!need.length) { this.say(c.id, ''); continue; }
        if (x.failed >= 3 + (x.target.short + x.target.long)) { this.say(c.id, 'Too many videos failed today. The plan continues tomorrow, or as soon as you turn it off and on again.'); continue; }
        for (const format of need.slice(0, room)) { try { const t = await this.next(c, format); if (!t) { this.rest[c.id] = now.getTime() + 15 * 60000; this.say(c.id, 'No new topics were found. Add some to the topic bank.'); break; } const style = t.style || this.styles(c, format)[0]?.id, base = cleanOptions(c.options), job = this.studio.create({ channelId: c.id, topic: t.title, style, notes: [t.angle && `Angle: ${t.angle}`, t.hook && `A possible first line: ${t.hook}`].filter(Boolean).join('\n'), options: { format, seconds: format === 'long' ? c.longSeconds || 480 : base.format === 'short' ? base.seconds : 45 }, mode: x.mode, origin: 'plan', planDay: Store.today(now), topicId: t.id }); t.state = 'used'; t.jobId = job.id; Store.saveBank(); this.studio.emit('topics', { channelId: c.id }); this.say(c.id, ''); } catch (e) { this.rest[c.id] = now.getTime() + ({ limit: 30, offline: 5, signin: 10, missing: 10, none: 10 }[e.code] || 10) * 60000; this.say(c.id, e.message); break; } }
      }
    } finally { this.ticking = false; }
  }
  /** wake a resting plan at once, for example after the owner signed in */
  wake() { this.rest = {}; this.message = {}; return this.tick(); }
  async next(channel, format) { const pick = () => this.topics(channel.id).filter((t) => t.state === 'new' && (!t.format || t.format === format)).sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0) || (b.by === 'you') - (a.by === 'you'))[0]; const t = pick(); if (t) return t; this.say(channel.id, 'Looking for new topics'); await this.find(channel.id, { format, count: 10 }); return pick(); }
}
