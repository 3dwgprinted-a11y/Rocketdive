# Rocket Dive • Windows x64 beta

This is an independent fork of [OpenSky 0.9.21](https://github.com/saadkamal/opensky) with local voice output. OpenSky's MIT licence and credits are in LICENSE. This preview is unsigned. It has not been run on a Windows PC. Keep your original installation. Quit other desktop assistants to avoid shortcut conflicts. Use a normal Windows account. Do not turn off Windows protection.

## First run

1. Run RocketDive-Beta-Setup.exe. Open Rocket Dive from the desktop and complete the AI and permission steps. Choose ChatGPT if you want to sign in, or use the original on-device setup. The new model manager is in the main settings after onboarding. The app uses its own preferences and has upstream automatic updates disabled.
2. Open Settings → Voice → Preview voice. Emma (British English) is the default reader. Enable Speak replies to read completed replies aloud. It starts off for privacy. The microphone is a separate switch. Beta 2 pauses microphone and wake-word recognition during spoken replies and for 500 ms after they finish. Headphones are optional but can still reduce room noise. The Windows voice switch selects your system voice instead.
3. Ask a harmless question by typing. With the bar focused, Escape stops speech. A new request also stops playback. In Beta 2 voice interruption is disabled while the reader speaks so that it cannot hear itself. Use Stop, Escape or type a new request to interrupt playback. Very long answers stop after 5,000 characters with Emma. The speech engine runs locally on the CPU in a hidden worker. Playback needs Windows PowerShell and a working audio device.
4. Before using desktop control, choose the strictest confirmation setting in Ask before. Test with a blank Notepad window. Check every proposed action. Screens and prompts can contain sensitive information.

## Beta 2 interface

On Windows, the top-center bar is 30% larger, with text, buttons, wave and sheets scaled together. It stays visible when idle and when you close a reply. Escape or the shortcut still hides it manually. It may briefly move out of the way for screen capture, a review, or a desktop action; the existing safe target checks are unchanged.

## Local AI

Install and start [Ollama for Windows](https://ollama.com/download/windows) separately if you want Gemma or Qwen. Settings → Local models → Get downloads only the chosen model through Ollama. Wait for it to finish, then click Use. Try Qwen3.5 9B first, then Gemma 4 E4B or 12B. Allow at least 10 GB free per model plus space for the app and Windows. Downloads require internet and are subject to each publisher's terms. Only local models with vision support can be selected. Other installed vision models appear after Refresh. Remove unwanted models through Ollama. The selection applies to the next request.

GPU acceleration allows Ollama to choose the GPU and CPU split. Turning it off requests CPU inference. Inference speed, model compatibility and memory consumption on the RTX 2070 remain unverified. Switching requests release of the previous Ollama model. Idle chat requests use a two-minute keep-alive. Other apps sharing Ollama may keep models loaded.

Local AI uses the loopback Ollama endpoint. It rejects models marked as remote. For offline work download everything first, disable Ollama cloud features and disconnect the network. Selecting a local model does not block internet access by other features or desktop actions. Settings → Your AI → Switch restores cloud options. ChatGPT sends context to its provider and depends on account access. No voice API key is needed for Emma.

## Removal

Quit the app from its tray menu, then use Windows Settings → Apps → Installed apps → Rocket Dive Beta. Local preferences and Ollama models are retained. The signed upstream runtime may show the original publisher or icon. The modified package is independent and has no upstream support.

## Build notes

The build downloads and verifies the voice model before bundling it for offline speech. The Windows installer uses the original 0.9.21 Windows x64 Electron runtime and native helpers, with the modified source packed into app.asar. No upload to GitHub is required. See scripts/rocket-package.py for the pinned archive digest. Use a fresh checkout on Linux with Node 24, Python 3, NSIS 3.11 and npm. Run these commands from the project root.

```sh
npm ci --ignore-scripts --no-audit
npm ci --prefix Emma --os=win32 --cpu=x64 --ignore-scripts --no-audit
python3 scripts/rocket-model.py
curl -fL https://github.com/saadkamal/opensky/releases/download/v0.9.21/Opensky-0.9.21-win-x64.zip -o ../win.zip
python3 scripts/rocket-package.py ../win.zip
```

The output is dist/RocketDive-Beta-Setup.exe. Each build needs a fresh staging directory. For a host speech test use a separate checkout with host-native npm dependencies in Emma and run node scripts/rocket-worker.cjs. The model comes from onnx-community/Kokoro-82M-v1.0-ONNX, with licence in Emma/model. The Emma voice is bf_emma from kokoro-js. The upstream README describes upstream features, not a verified test of this fork.
