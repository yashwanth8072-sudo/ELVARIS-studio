# ELVARIS studio

Writes, voices, draws and packages YouTube Shorts and long videos on your own computer. It asks you whether the script is OK, or runs on autopilot.

## Install

You need Windows 10/11, macOS 12 or newer, or Linux, about 3 GB of free disk space and the internet for the first setup. No administrator password is needed.

| System | What to do |
|---|---|
| Windows | Unpack the zip, then double-click **Install on Windows.bat**. If Windows shows "Windows protected your PC", choose *More info*, then *Run anyway*. |
| Mac | Unpack the zip, open **Terminal**, type `bash `, drag the file **install.sh** into the window and press Enter. |
| Ubuntu / Linux | Unpack the zip, open **Terminal** in the new folder and run `bash install.sh`. If the Desktop icon does not start, right-click it and choose *Allow Launching*. |

Everything goes into the folder `ELVARIS` in your home folder, and an **ELVARIS studio** icon appears on your Desktop. Run the installer again to update or repair; your channels, styles and videos stay.

### The script writer
Scripts are written by Claude. The studio uses **Claude Code** with the Claude plan you are signed in with. If it is missing, the studio shows the two steps to install it and sign in. In Settings you can choose something else:

- **Anthropic API**: billed per script. Sign in with
  `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`
  or save a key in Settings. The standard model, Claude Opus 5.6, needs 30-day data retention on your API account. If it declines a request, another Claude model answers instead.
- **Other service**: any address with the common chat format, for example Ollama on your computer. It cannot look up facts.
- **I write my own**: paste finished scripts; no AI is used.

Voices, pictures, music, captions and the video itself are made on your computer and cost nothing.

## Home
The studio opens on Home: what needs your yes, tips to get started, the styles as covers, the topics you saved, today's plan per channel and the videos of the last 14 days. The bar on top starts a video from any page, your videos are listed on the left, and the bar at the bottom shows the video being made. Choose **Bright** or **Dark** under *Settings, Colours*.

## Make a video
1. **New video**: write the topic, choose Short or long, the length and a style. The picture on the right shows your settings live.
2. **Is this script OK?** Read it, change any line or picture, or ask for changes in your own words.
3. **Is this preview OK?** Watch it with the real voice and sound.
4. The finished video is saved on your Desktop in `ELVARIS Videos / channel / date title`, with the thumbnail, a captions file (.srt) and a text file with the title, description, 25 hashtags, tags, facts and sources.

**How much it asks** is your choice, for each video and for each channel's daily plan:
- **Step by step** stops five times: script, voice, characters and pictures, frames, finished video. You can change things at every stop, go back to an earlier one, and only a yes at the end saves the video on your Desktop.
- **Ask me first** stops twice, at the script and the preview.
- **Autopilot** asks nothing.

## What you can set
- Length: Shorts 12 seconds to 3 minutes, long videos 90 seconds to 25 minutes
- 14 looks, 15 caption styles, 30 kinds of pictures, transitions, camera, overlays and colour grades
- 7 watermark styles per channel, with name or logo, position, movement and strength
- Voices in English, Hindi, Spanish, French, Italian and Portuguese; 11 kinds of music or your own; your own pictures and clips
- Shorts and long videos per day for each channel, with weekdays, start time and a topic list

## The emotional voice
An optional narrator, NeuTTS-2E, who sounds happy, sad, angry, surprised, fearful, disgusted or neutral. Every line of the script has a feeling. The writer chooses it, and you can change it under each line.

1. Open **Settings, Emotional voice**. Sign in to Hugging Face (free) and accept the terms on the two pages linked there.
2. Make a token with "Read" access, paste it and choose **Set up**. The token is used for this download only and is not saved.
3. Choose Paul, Steven, Emily or Sophie as the voice of a video. Press play next to a name to hear it.

It runs on the processor and never uses a graphics card. It needs Linux or Windows on an Intel or AMD processor and 6 GB of free disk space, and it speaks English only. Its sound carries an inaudible mark from the maker that says it was made by a computer. The other voices work as before and stay the standard. To remove it, delete `ELVARIS/models/emotion`.

## Styles are skills
Every script the studio writes opens with a spoken hook in the first 5 seconds, such as "Why would…", "Did you know…", "This is how…" or "What will you…". The form changes from video to video. Scripts you paste in are never changed, and a channel rule or a note for the writer can ask for another opening.

18 styles are built in. Add your own under **Styles**: describe it, paste a script to learn from, bring a `SKILL.md` or zip, or write one page of instructions. They live in `ELVARIS/My Skills`.

## Daily plan
The plan works while the studio is open. Turn on *Start quietly with the computer* in Settings if it should run by itself. If the computer was off, it catches up the same day.

YouTube does not pay channels it judges to be mass-produced or repetitive. A few videos with your own angle are safer than many similar ones. Check the facts in the text file before you publish. The studio never uploads anything itself.

## Command line
Windows: `%USERPROFILE%\ELVARIS\elvaris.cmd help`. Mac and Linux: `~/ELVARIS/elvaris help`. `setup --emotion` sets up the emotional voice.

    elvaris make "What if the Moon disappeared" --style what-if --auto
    elvaris plan --channel "My Channel" --shorts 3 --mode ask --on
    elvaris doctor --video

## When something does not work
Run `elvaris doctor`; it checks every part and says what is missing. The log is in `ELVARIS/data/studio.log`. To remove the studio, turn off *Start quietly with the computer*, stop the studio, then delete the `ELVARIS` folder and the Desktop icon.
