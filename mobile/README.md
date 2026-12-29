# ELVARIS studio for the phone

The studio as an app of its own: it writes, voices, draws and saves videos on the phone, without a computer. Engine, styles, screens and rules are those of the computer version. They are taken from `engine/`, `server/`, `ui/`, `skills/` and `assets/` while building, so a change there reaches both.

## Put it on a phone

**Android 10 or newer.** Send `ELVARIS-studio-<version>.apk` to the phone, open it there and allow the installation.

**iPhone, iOS 16.4 or newer.** Put the contents of `dist/` on a web space with an https address, open it in Safari, tap the Share button, then *Add to Home Screen*. This way has not been tried on an iPhone yet.

The first start asks for your channel and the script writer, then downloads the voices once (92 MB).

## What is different from the computer version

| | Computer | Phone |
|---|---|---|
| Layout | Bar on top, menu and video library on the left, form and picture side by side | The same bar and menu with signs and short names; your videos are the squares below the menu. Upright, everything stands in one column beside them |
| Script writer | Claude Code, Anthropic API, other service, own script | Anthropic API, other service, own script. For your own script the app prepares a request that you paste into the Claude app |
| Voices | Kokoro, and on a PC with Python also the voice with feelings (NeuTTS-2E) | Kokoro. The voice with feelings needs a PC |
| Finished videos | A folder on the Desktop | Inside the app. *Save* puts them into the gallery, *Share* hands them to YouTube and other apps |
| Size | Up to 4K | From 720p, no 4K |
| While a video is made | The studio may stay in the background | The app has to stay open. If it is closed, it takes up the same step again at the next start |
| Daily plan | Runs while the studio is open | Runs while the app is open on the screen |

## Build it

```
npm install
npm run build      # dist/: plain files for any web address
npm start          # the app at http://localhost:4848
npm test
npm run android    # ELVARIS-studio-<version>.apk
```

`npm run android` needs Java 17 or newer and one of these:

- Ubuntu or Debian: `sudo apt install aapt apksigner zipalign dalvik-exchange android-framework-res`
- the Android SDK, with `ANDROID_HOME` pointing to it (this way has not been used yet)

Raise `version` in `package.json` for every update. `ELVARIS_DIST` and `ELVARIS_BUILD` choose other output folders.

**The signing key.** The first build makes `elvaris.keystore`. Android installs an update only over an app that was signed with the same key, so keep a copy in a safe place. The file is not in git. `ELVARIS_KEY` and `ELVARIS_KEY_PASS` point to another key.

## How it is put together

- `src/shim/` stands in for Node. Files live in the phone's own database.
- `src/local/` does what other programs do on a computer: sound (`dsp.js`, `mix.js`), video (`render.js`), the narrator (`voice-worker.js`), the server's answers (`api.js`), gallery and sharing (`device.js`).
- `src/app/` holds the phone's own screens and layout.
- `tools/patches.mjs` lists the sentences and buttons of `ui/` that read differently on a phone. The build stops when one of them is not found any more.
- `android/` is the shell around it: one window with a web view.

Parts by others and their licences: `THIRD-PARTY.md`.
