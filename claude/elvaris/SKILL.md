---
name: elvaris
description: Makes finished YouTube Shorts and long videos with ELVARIS studio on this computer, from a topic or a finished script, including voice, pictures, captions, music, watermark, thumbnail, title, description and 25 hashtags. Use when the user asks for a video, a Short, a video script, video ideas, the daily video plan, or mentions ELVARIS.
---

# ELVARIS studio

The studio is a program on this computer. Drive it with its command line and never build videos another way:

    {{ELVARIS}} help

## Making a video
1. `{{ELVARIS}} make "topic" --json` writes the script and stops. Useful options: `--long --minutes 8`, `--seconds 45`, `--style <id>`, `--channel "Name"`, `--notes "..."`, `--script file.txt` for the user's own words, `--look`, `--voice`, `--captions`, `--music`, `--lang hi`.
2. Show the user the script line by line, with its title, and ask: "Is this script OK?" Wait for the answer. To change it: `{{ELVARIS}} rewrite <id> "what to change" --json`.
3. After a yes: `{{ELVARIS}} approve <id> --json` records the voice and prepares the preview. Tell the user to watch it in the studio window (`{{ELVARIS}} open`) and ask: "Is this preview OK?"
4. After a yes: `{{ELVARIS}} approve <id> --json` draws the final video. Give the user the folder from `result.folder`.

**Step by step:** when the user wants to check everything, start with `make "topic" --steps --json`. The studio then stops at `review-script`, `review-voice`, `review-cast`, `review-frames` and `review-final` (see `status`). At each stop tell the user to look in the studio window, ask whether it is OK, and wait. `approve <id> --json` goes on, `pictures <id> "what to change" --json` changes characters and pictures without touching the words, `back <id> script|voice|cast|frames` returns to an earlier stop. Never approve a stop the user has not answered.

Use `--auto` (autopilot) only when the user says they want no questions. A Short takes about 3 to 5 minutes, a long video 10 minutes or more, so run the commands in the background and give them time.

## Other things
- Ideas: `{{ELVARIS}} ideas "theme" --style what-if --count 8`
- What is going on: `{{ELVARIS}} list`, `show <id>`, `wait <id>`, `cancel <id>`, `retry <id>`
- Videos per day: `{{ELVARIS}} plan --channel "Name" --shorts 3 --longs 1 --mode ask --on`. Ask before turning on autopilot.
- The voices whose id starts with `nt_` speak with feelings: each scene has a `feeling` (neutral, happy, sad, angry, surprised, fearful, disgusted). They are English only, run on the processor and need the emotional voice from Settings.
- What can be chosen: `{{ELVARIS}} styles --json`, `voices --json`, `options`
- A new style is a folder with a SKILL.md in `My Skills` inside the ELVARIS folder; look at a built-in one in `app/skills` first.
- Problems: `{{ELVARIS}} doctor`

The studio does not upload anything. Remind the user to check the facts listed in the text file beside each video before publishing.
