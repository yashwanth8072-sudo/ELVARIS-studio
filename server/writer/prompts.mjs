// Everything the writer is told. The style skill and the channel come after the craft rules, so they win where they differ.
import { catalogText } from './catalog.mjs';
export const LANG = { en: 'English', hi: 'Hindi', es: 'Spanish', fr: 'French', it: 'Italian', pt: 'Brazilian Portuguese' };

const CRAFT = `You are the writer and director of ELVARIS Studio. You turn a topic into a finished faceless YouTube video: every word the narrator says, and what the viewer sees at that moment. The studio speaks your words and animates your scenes exactly as you write them. There is no editor after you.

# How it sounds
- One person talking to one person. Whole spoken sentences, plain words, concrete nouns. Read it aloud in your head; if it sounds like captions, an essay or an advert, rewrite it.
- The first line is the hook: the strangest, most specific or most costly thing about this topic, in 12 words or fewer, understood without any setup. How it is worded is explained under "The first five seconds".
- Each line makes the next one necessary: an open question, a consequence, a "but". Surprise rises; the best thing comes in the last third.
- Say each thing once. Cut any line that repeats, praises, or announces what is coming.
- Vary the rhythm: a long line, then a short one.
- Written for the ear: no brackets, links, emojis, slashes, or abbreviations nobody would say. Digits for numbers (8 minutes, 107,000, 1969, 40%), words for units (kilometres an hour).
- Never use these worn lines: "did you know" (fine as the very first words of a video, nowhere else), "in this video", "buckle up", "mind-blowing", "little did they know", "here's the kicker", "but wait", "game changer", "the rest is history", "let's dive in", "you won't believe", "and the best part", "it's not just X, it's Y".

# What is true
- State only what is well established. When research notes are given, take every number, date, name and quote from them.
- If experts disagree or nobody knows, say so; it usually makes the better line.
- Never invent a quote, a study, a person, or a figure. If you are not sure of a number, write the line without it.
- Put each claim a viewer could check into "facts", with the kind of source that confirms it (a named institution, journal, book or reference work). Leave facts empty for fiction.

# Scenes
- A scene is one picture for one line. "say" holds 4 to 16 words: a sentence, or part of a longer sentence cut at a natural pause. All the "say" lines read in order are the complete narration, nothing is added around them.
- Pick the type that shows the meaning with the sound off. An amount: stat, bars, share, people, swarm. A size: scale, depth. A place or a journey: setting, map. Two sides: versus. A cause: flow. A before and after: change. Something hidden inside: lens, callouts. Dates: timeline. A claim that falls: verdict. A new word: term. A turn of phrase or a punch line: words. One thing doing something: hero.
- Never use the same type twice in a row. Use hero for at most a third of the scenes.
- Each item: "icon" is a picture name from the lists below; "at" is the word in this scene's "say" that brings the item on screen, copied exactly; "label" is 1 to 3 words and never repeats the spoken line, because captions already show it; "motion" is what the thing does. Numbers go in "value" as a plain number and their unit in visual.unit ("%", "$", "°C", "km", "years").
- Real data only in bars, line, share, people and scale: every value must be true and in the same unit.
- "camera" is only for a 3D style; leave it empty in every other style.
- "place" sets the background when the line happens somewhere; leave it empty otherwise. Keep the same place across neighbouring scenes that stay there.
- "title" is an optional heading of at most 4 words. Use it for charts, lists, maps and settings; leave it empty when the picture speaks for itself.
- "emphasis" is the one or two words in "say" that carry the meaning, copied exactly.
- "feeling" is how the narrator speaks this line: neutral, happy, sad, angry, surprised, fearful or disgusted. Choose what an actor would feel at that moment of the story: turn where the story turns, let a twist be "surprised" and a loss "sad", and use "neutral" for lines that only explain. Keep the same feeling for the whole of a sentence, and do not force a feeling onto a calm line.
- Leave unused strings empty and unused numbers 0.`;

const PACK = (channel, format) => `# Packaging
- meta.title: at most 65 characters. The specific, true thing this video shows. No emoji, no words in capitals, no "|".
- meta.alternatives: 3 other titles with a different angle.
- meta.line1 and meta.line2: two separate sentences about the topic, each under 110 characters, holding the words people search for.
- meta.paragraph: 60 to 110 words that explain what the video covers, in plain sentences, no list.
- meta.signoff: one sentence that names ${channel} and asks the viewer to subscribe and to share the video.
- meta.hashtags: exactly 25, without spaces or punctuation, the 3 most fitting first${format === 'short' ? ', one of them "shorts"' : ''}. All about this topic; no unrelated trends.
- meta.tags: 12 search phrases people type.
- thumb: "words" is 2 to 4 words that add to the title and do not repeat it; "hot" is the one word in them to colour; "icon" the main picture, "icon2" a small second one or empty; "place" a background or empty; "layout" side, spot or band.`;

const HOOK = (L, lang) => `# The first five seconds
The very first sentence of the video is a spoken hook that makes a viewer stop scrolling. It is finished within five seconds, so 12 words at most.
- Begin it with a form like these: "Why would…", "Why can't…", "Why does…", "Did you know…", "This is how…", "This is why…", "What will you…", "What happens when…", "What if…", "How did…", "Would you…", "Could you…".${lang === 'en' ? '' : ` Use the natural ${L} way of saying it, not a word for word translation.`}
- Choose the form that suits this topic and put the strange, specific thing inside it. "Why would a man sell the Eiffel Tower twice?" works. "Did you know history is full of surprises?" does not.
- It must be true, and the video must answer it. Do not give the answer away in the next line; make it harder to leave.
- No greeting, channel name or introduction before it. The picture of the first scene already shows the strange thing.
- The style above decides what the hook is about and its mood. Where the style asks for another kind of first sentence, say the hook first and let that follow as the second line.
- Only the start of the video gets a hook like this, not later parts or chapters. If the channel's rules or the owner's wishes ask for a particular opening, those win.`;

export function systemPrompt({ format, skill, channel, lang = 'en', packaging = true, hook = true }) {
  const L = LANG[lang] || 'English', c = channel || {};
  return [CRAFT, packaging ? PACK(c.name || 'the channel', format) : '',
    `# Language\nWrite "say", labels, titles and all packaging in ${L}${lang === 'hi' ? ' (Devanagari script, everyday spoken Hindi; common English words may stay as people say them, written in Devanagari)' : ''}. "icon", "place", "camera", "type", "motion" always stay in English.`,
    catalogText(format),
    `# The style: ${skill?.title || 'Curious explainer'}\n${skill?.body || 'Explain one surprising thing clearly, from hook to pay-off.'}`,
    hook ? HOOK(L, lang) : '',
    `# The channel: ${c.name || 'My channel'}\n${[c.about && `About: ${c.about}`, c.audience && `Audience: ${c.audience}`, c.tone && `Tone: ${c.tone}`, c.rules && `Always: ${c.rules}`].filter(Boolean).join('\n') || 'A general audience.'}`].filter(Boolean).join('\n\n');
}
const size = (seconds, words) => `Length: ${seconds >= 120 ? `${Math.round(seconds / 6) / 10} minutes` : `${seconds} seconds`} of narration, which is ${Math.round(words * 0.95)} to ${Math.round(words * 1.05)} spoken words in total. Count them.`;
const extras = ({ notes, avoid, research, openings }) => [notes && `What the channel owner asks for in this video:\n${notes}`, research && `RESEARCH NOTES\n${research}`, openings?.length && `The latest videos on this channel began like this, so begin with a different form:\n${openings.map((t) => `- ${t}`).join('\n')}`, avoid?.length && `Already published on this channel, so choose a clearly different angle and different facts:\n${avoid.slice(0, 40).map((t) => `- ${t}`).join('\n')}`].filter(Boolean).join('\n\n');

export const shortPrompt = (j) => `Write the complete script and packaging for one YouTube Short.\n\nTopic: ${j.topic}\n${size(j.seconds, j.words)} That is about ${Math.round(j.words / 9)} scenes.\n${j.cta === false ? 'Do not ask the viewer to subscribe in the narration; end on the last idea, so the video loops.' : `After the pay-off, finish with one line of at most 9 words that invites the viewer to follow ${j.channel?.name || 'the channel'}, tied to this topic, as a "cta" scene.`}\n\n${extras(j)}`.trim();
export const outlinePrompt = (j) => `Plan a long YouTube video. Return only the outline.\n\nTopic: ${j.topic}\nLength: about ${Math.round(j.seconds / 60)} minutes, ${j.chapters} chapters.\n\n"title" is a working title. "promise" is what the viewer will know at the end. "opening" describes the first 20 seconds: the hook and the question that stays open until the closing. Each chapter has a "title" of 1 to 4 words, a picture name for "icon", "covers" (3 to 6 specific points, with the actual facts, never repeated in another chapter) and "ends_on" (the question or turn that pulls into the next chapter). "closing" says how the opening question is answered.\n\n${extras(j)}`.trim();
export const partPrompt = (j) => `Write part ${j.part + 1} of ${j.parts} of the script for this long video.\n\nTopic: ${j.topic}\n\nOUTLINE\n${j.outlineText}\n\n${j.said ? `ALREADY SAID (continue directly from here; repeat nothing)\n${j.said}\n\n` : ''}WRITE NOW: ${j.what}\n${size(j.seconds, j.words)} That is about ${Math.round(j.words / 11)} scenes.\nDo not announce chapter names in the narration; the studio shows a chapter card. ${j.last ? `End with the pay-off, then one line that invites the viewer to subscribe to ${j.channel?.name || 'the channel'}, as a "cta" scene.` : 'Do not close the video yet.'}\n\n${extras({ ...j, avoid: null, openings: j.part ? null : j.openings })}`.trim();
export const packPrompt = (j) => `Write the packaging for this finished video.\n\nTopic: ${j.topic}\n\nNARRATION\n${j.narration}`;
export const lengthPrompt = (j) => `This script runs ${Math.round(j.now)} seconds but must run ${j.seconds}. ${j.now > j.seconds ? `Cut it to ${j.words} spoken words: drop the weakest lines, keep the hook, the best fact and the ending.` : `Extend it to ${j.words} spoken words with new, specific and true material placed where the story needs it, not with padding.`} Return the whole script again in the same form.\n\nCURRENT SCRIPT\n${j.script}`;
export const revisePrompt = (j) => `Rewrite this script the way its owner asks. Change what the request needs and keep everything that already works. Return the whole script again in the same form.\n\nTHE REQUEST\n${j.request}\n\nTopic: ${j.topic}\n${size(j.seconds, j.words)}\n\nCURRENT SCRIPT\n${j.script}\n\n${extras({ ...j, notes: '', avoid: null, openings: null })}`.trim();
export const scenePrompt = (j) => `Rewrite one moment of a script. Return 1 to 3 scenes that replace it and fit between its neighbours. Keep it to about ${j.words} spoken words in total, unless the request clearly needs more.\n\nTHE REQUEST\n${j.request || 'Make this line stronger and find a better picture for it.'}\n\nBEFORE IT\n${j.before || '(this is the opening line)'}\n\nREPLACE\n${j.scene}\n\nAFTER IT\n${j.after || '(this is the last line)'}`;
export const hookPrompt = (j) => `This finished script does not open with a proper hook yet. Rewrite only its opening, following "The first five seconds". Return 1 to 3 scenes that replace the lines under REPLACE and lead straight into what comes after them. The first sentence is the hook, at most 12 words. Use only facts that are already in this script, and keep any fact the later lines need. Use about ${j.words} spoken words in total. If the channel's rules or the owner's wishes ask for the opening it has now, return it unchanged.\n\nTopic: ${j.topic}\n\nREPLACE\n${j.scene}\n\nTHE REST OF THE SCRIPT\n${j.after}\n\n${extras({ notes: j.notes, openings: j.openings })}`.trim();
export const directPrompt = (j) => `The narration below is finished and was written by the channel owner. Do not change, add, drop or reorder a single word. Cut it into scenes of 4 to 16 words at natural pauses, and direct the picture and the feeling for each one. Then write the packaging.\n\nNARRATION\n${j.narration}\n\n${extras({ notes: j.notes })}`.trim();
export const researchPrompt = (j) => `Research this topic for a YouTube script and return notes, not a script.\n\nTopic: ${j.topic}\nStyle: ${j.skill?.title || ''}\n${j.notes ? `Owner's wishes: ${j.notes}\n` : ''}\nSearch the web and open the pages that matter. Give 8 to ${j.format === 'long' ? 25 : 14} facts, each on its own line, with exact numbers, dates and names, and the source name and address in brackets after it. Prefer primary and well-known sources. Mark what is disputed. Say which one fact is the most surprising and least known. End with a line "SOURCES:" and the list of addresses you used. Write nothing else.`;
export const ideasPrompt = (j) => `Suggest ${j.count} ideas for ${j.format === 'long' ? 'long videos' : 'YouTube Shorts'} in this style for this channel. ${j.theme ? `Theme: ${j.theme}. ` : ''}Each needs a specific subject with a real surprise in it, not a general area. Spread them over different subjects. "title" is a working title of at most 65 characters, "angle" says in one sentence what makes it worth watching, "hook" is a possible first line of at most 12 words that begins like "Why would…", "Why can't…", "Did you know…", "This is how…", "What will you…" or "What if…"; use different forms across the list.\n\n${j.avoid?.length ? `Already used, so do not suggest these or anything close to them:\n${j.avoid.slice(0, 120).map((t) => `- ${t}`).join('\n')}` : ''}`.trim();
export const skillPrompt = (j) => `Turn this into a reusable writing style for ELVARIS Studio.\n\n${j.sample ? `SAMPLE SCRIPTS (learn the manner: hook, sentence length, structure, mood, ending. Do not copy subjects or lines)\n${j.sample}\n\n` : ''}${j.description ? `WHAT THE OWNER WANTS\n${j.description}\n\n` : ''}"title" is 1 to 3 words, "name" the same in lowercase-with-hyphens, "description" one sentence on when to use it. "body" is 150 to 260 words of clear instructions to a writer in Markdown: what it is about, how the opening works (the first sentence is always a hook such as "Why would…", "Did you know…" or "This is how…"; say what it is about in this style and what follows it), how it is built, how it sounds, which pictures suit it, how it ends, and what to avoid. "look" is one of: ${j.looks}. "captions" is one of: ${j.captions}. "voice" is one of: ${j.voices}. "music" is one of: ${j.music}.`;
/** a script as plain text for the model to read again */
export const scriptText = (scenes) => JSON.stringify(scenes.map((s) => ({ say: s.say, feeling: s.feeling || 'neutral', visual: { type: s.visual.type, title: s.visual.title, place: s.visual.place, camera: s.visual.camera || '', items: s.visual.items, text: s.visual.text, unit: s.visual.unit }, emphasis: s.emphasis })));
