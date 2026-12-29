// The phone app shows the same views as the computer app. Where a sentence or a button only makes sense on a computer, it is
// replaced here while building. The build stops when a passage is not found, so a change in ui/ can never slip by unnoticed.
export const PATCHES = {
  // the voice with feelings needs Python and 6 GB on a PC, so nobody can choose it here
  'server/voice/voices.mjs': [['export const voiceById =', 'for (let i = VOICES.length; i--;) if (VOICES[i].emotion) VOICES.splice(i, 1);\nexport const voiceById =']],
  'server/studio.mjs': [['Saving on your Desktop', 'Saving the video']],
  'ui/lib/dom.js': [["if (v === old) return; if (name === 'style')", "if (v === old) return; if (name === 'src' || name === 'poster') { const w = (el._want ||= {}); w[name] = v; if (typeof v === 'string' && /^\\/(api|assets\\/object|icon)/.test(v)) { window.elvarisLocal(v).then((u) => { if (w[name] === v && u) el.setAttribute(name, u); }, () => {}); return; } } if (name === 'style')"]],
  'ui/lib/store.js': [
    ['export const S = {', "import { localEvents, localFetch } from 'elvaris-local';\nexport const S = {"], ['r = await fetch(path, init);', 'r = await localFetch(path, init);'], ["new EventSource('/api/events')", 'localEvents()'], ['The studio is not answering. Is it still running?', 'The app did not answer. Close it and open it again.'],
  ],
  'ui/lib/player.js': [
    ['env.loadImage(url).catch', "(url.startsWith('/api/') ? window.elvarisLocal(url) : Promise.resolve(url)).then((u) => env.loadImage(u)).catch"],
    ['(shared ||= (async () => { const env = await webEnv(); return { env, lib: makeLibrary(await env.index()) }; })())', '(shared ||= studioEngine())'], ["import { webEnv } from '/engine/env-web.js';", "import { studioEngine } from '/engine/env-web.js';"], ["import { makeLibrary } from '/engine/library.js';\n", ''],
  ],
  'ui/lib/controls.js': [['? { url: path } :', '? { url: await window.elvarisLocal(path) } :'], ["el.parentNode.clientWidth || 360", 'Math.min(el.parentNode.clientWidth || 300, 360)']],
  'ui/views/make.js': [
    ["import { Kind, Options } from './options.js';", "import { Kind, Options } from './options.js';\nimport { AskClaude, noWriter, writerReady } from '../../mobile/src/app/ask-claude.js';"],
    ["if (m.mode === 'auto' && !S.data.voice.ready)", "if (!m.ownOn && !writerReady()) return noWriter(m); if (m.mode === 'auto' && !S.data.voice.ready)"], ['async function ideas() { const m = M();', 'async function ideas() { const m = M(); if (!writerReady()) return noWriter();'],
    ["h(Text, { id: 'own', rows: 8, label: 'Your script',", "AskClaude({ m, changed }), h(Text, { id: 'own', rows: 6, label: 'Your script',"],
    ['No questions. The finished video lands on your Desktop.', 'No questions. The finished video waits under Videos.'], ['An example, silent, with the settings on the left. Your own video gets its own script and pictures.', 'An example with your settings, silent.'],
  ],
  'ui/views/video.js': [
    ["import { copyPack, removeVideo } from './videos.js';", "import { copyPack, removeVideo } from './videos.js';\nimport { Finished } from '../../mobile/src/app/finished.js';"], ["['On your Desktop', ['done']]", "['Ready', ['done']]"], ["['', 'On your Desktop']", "['', 'Ready']"],
    ["h('h2', {}, 'Saved on your computer'), h('p', { class: 'path' }, j.result?.folder),", "h('h2', {}, 'Your video is ready'),"],
    ["h('div', { class: 'line' }, h(Btn, { kind: 'main', icon: 'folder', onclick: () => act(() => post(`/api/jobs/${id}/open`)) }, 'Open the folder'), h(Btn, { icon: 'copy', onclick: () => copyPack(id) }, 'Copy everything'))", 'Finished({ id, copyPack })'], ['The video file was moved or deleted.', 'The video file is not in the app any more.'], ["h(Drop, { small: true, icon: 'image', label: 'Use my own picture or clip', accept: 'image/*,video/*', onFiles: add })", "h(Drop, { small: true, icon: 'image', label: 'My own picture or clip', accept: 'image/*,video/*', onFiles: add })"],
  ],
  'ui/views/videos.js': [
    ['The finished files on your Desktop stay where they are.', 'The video is deleted from the app. A copy you saved to your phone stays.'], ["icon: 'folder', onclick: () => act(() => post(`/api/jobs/${j.id}/open`)) }, 'Open folder')", "icon: 'upload', onclick: () => act(() => post(`/api/jobs/${j.id}/share`)) }, 'Share')"], [", h(Btn, { icon: 'folder', onclick: () => act(() => post('/api/open', { what: 'output' })) }, 'Finished videos')", ''],
    ["name: 'Remove from the list'", "name: 'Remove'"], [' from the list?`', '?`'], ['Give the studio a topic and it writes the first script for you.', 'Your scripts, previews and finished videos appear here.'],
  ],
  'ui/views/stops.js': [['Next the final video is drawn and saved on your Desktop.', 'Next the final video is drawn. Keep the app open for that.'], ['Next the whole video is drawn.', 'Next the whole video is drawn. Keep the app open for that.'], ['A yes saves it on your Desktop with its title, description and hashtags.', 'A yes finishes it. Then you can save it to your gallery or share it.'], ["yes: 'Yes, save it'", "yes: 'Yes, finish it'"]],
  'ui/views/plan.js': [['The plan runs while the studio is open; if you open it later in the day, it catches up.', 'The plan runs while the app is open on your screen; when you open it later in the day, it catches up.'], ['The plan runs while the studio is open.\'', 'The plan runs while the app is open on your screen.\'']],
  'ui/views/channels.js': [['Finished videos stay on your Desktop.', 'Finished videos stay under Videos.']],
  'ui/views/styles.js': [['Choose a file or drop it here', 'Choose a file'], ["h('a', { class: 'btn quiet', href: `/api/skills/${id}/download`, download: `${id}.md` }, Icon({ n: 'download' }), h('span', {}, 'Download'))", "h(Btn, { kind: 'quiet', icon: 'upload', onclick: () => act(() => post(`/api/skills/${id}/share`)) }, 'Share')"]],
  'ui/views/options.js': [['The voices are not on this computer yet. ', 'The voices are not on this phone yet. '], ['The built-in music is made on this computer for each video', 'The built-in music is made on your phone for each video'], ['Larger videos take longer: 4K needs about four times as long as Full HD, 60 pictures twice as long as 30.', 'Larger videos take longer. 720p is the quickest, 60 pictures take twice as long as 30.']],
};
