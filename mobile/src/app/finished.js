// A finished video: into the gallery, straight to another app, and its text for the upload.
import { h } from '../../../ui/lib/dom.js';
import { S, act, draw, post, toast } from '../../../ui/lib/store.js';
import { Btn } from '../../../ui/lib/controls.js';
export function Finished({ id, copyPack }) {
  const run = (how, what) => async () => { S.saving = `${how}${what}`; draw(); const r = await act(() => post(`/api/jobs/${id}/${how}`, { what })); S.saving = ''; if (r?.said) toast(r.said); draw(); }, busy = (how, what) => S.saving === `${how}${what}`;
  return h('div', { class: 'stack' }, h('div', { class: 'two' }, h(Btn, { kind: 'main', icon: 'upload', busy: busy('share', 'video'), onclick: run('share', 'video') }, 'Share'), h(Btn, { icon: 'download', busy: busy('save', 'video'), onclick: run('save', 'video') }, 'Save')), h(Btn, { icon: 'copy', onclick: () => copyPack(id) }, 'Copy title, text and hashtags'), h('div', { class: 'two' }, h(Btn, { icon: 'image', busy: busy('save', 'thumb'), onclick: run('save', 'thumb') }, 'Thumbnail'), h(Btn, { icon: 'script', busy: busy('save', 'srt'), onclick: run('save', 'srt') }, 'Captions')), h('p', { class: 'hint' }, 'Share it to the YouTube app and paste the copied text there. Check the facts before you publish.'));
}
