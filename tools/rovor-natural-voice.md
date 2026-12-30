# ROVOR natural narration studio

The original Scout voice used Flite only to prove the rig. These adapters produce neural speech from a script and authorize no hosted inference. Both use local pinned model files, built-in voice presets, bounded text length and one CPU thread. No voice cloning or uploaded speaker reference is used. The generated WAV can go straight into `rovor_lipsync.py` for timed Blender and Moho mouth poses; each also produces optional loudness-normalized MP3 and a receipt.

## Kokoro: expressive voice variety

[Official Kokoro ONNX code](https://github.com/thewh1teagle/kokoro-onnx) (MIT wrapper, Apache-2.0 model and voices). Use separate Python environment with `kokoro-onnx==0.7.0` and `soundfile==0.13.1`. The exact [model-files-v1.1 release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1) contains `kokoro-v1.0.int8.onnx` (114,119,327 bytes) and `voices-v1.0.bin` (28,214,398 bytes). Both hashes are checked before starting. No downloads happen inside the script. Select `warm`, `conversational`, `bright`, or `energetic`, with built-in voice provenance only.

`python3 rovor_narration.py dialogue.txt output --assets /private/local/kokoro --voice conversational --mp3`

## KittenTTS: lower-resource default candidate

[Official KittenTTS](https://github.com/KittenML/KittenTTS) and [pinned mini 0.8 model](https://huggingface.co/KittenML/kitten-tts-mini-0.8/tree/c02725660cea441db4c383af69f1f26f5cd00947) are Apache-2.0. The basic English inference code actually needs only numpy, ONNX Runtime, phonemizer, espeakng-loader and soundfile. Use a separate Python environment, without importing the full package: `onnxruntime==1.32.0 numpy==2.6.0 phonemizer==3.6.0 espeakng-loader==0.2.4 soundfile==0.13.1`. The adapter verifies the pinned official wheel, uses only the local model implementation and text preprocessor, and removes a demonstrably unused Misaki import in an isolated temporary copy while retaining the upstream LICENSE. It does not redistribute the wheel or models or load a remote downloader. This narrowly scoped English-only route avoids unnecessary Torch/spaCy imports.

Required assets: official release `kittentts-0.8.0-py3-none-any.whl` in the asset root, with pinned model files `kitten-model/kitten_tts_mini_v0_8.onnx`, `kitten-model/voices.npz`, `kitten-model/config.json`. Exact digests are embedded and checked. Select Jasper, Luna, Bella, Bruno, Rosie, Hugo, Kiki, or Leo.

`python3 rovor_kitten_narration.py dialogue.txt output --assets /private/local/kitten --voice Jasper --mp3`

## Actual single-thread cloud measurements

Synthetic original Scout line, four Kokoro samples of ~3s: 6.7–10.6s synthesis, peak ~343 MiB for the session. Two Kitten samples of 3.5–4.5s: 1.36–1.68s synthesis with lite environment, peak ~291 MiB. Direct bounded Kitten adapter measured 2.923s including model/session initialization and MP3 export, ~255 MiB peak. Its isolated dependency footprint was 165 MiB instead of 5.8 GB when the unnecessary heavyweight stack was present. Tests were performed on isolated cloud CPU, not the actual VPS; measure on the actual idle VPS before calling either production-ready. Do not run concurrently with a provider worker or renderer, and do not add a permanent server or paid fallback. Voice quality is subjective; owner can choose the preferred synthetic narrator. No claim of blanket copyright immunity: respect scripts, voice and model terms and client asset rights.

Successful end-to-end proof: Kokoro conversational original spoken dialogue → Rhubarb 18 mouth cues/19 editable switch frames → original Blender Scout animation, 87 rendered frames and synchronized voice. No Mac or online inference API required.

## Finished narrated portrait campaign

`tools/rovor_campaign_assemble.py campaign.json new-output-folder` combines three owner-authorized local clips, separately generated mono PCM16 narration, original background audio and the actual brand-mark SVG. It verifies every referenced asset SHA-256 and requires local FFmpeg, ffprobe and Inkscape. The brief has fixed ROVOR brand/site, exact relative references and three scenes with headline, caption, accent and speech/video references. It creates editable SVG scene layouts, SRT captions, a combined narration WAV, MP4 and manifest without publishing. Actual cloud proof: 267 frames, 1080×1920, 24 FPS, 11.125 seconds, original brand/product/Scout clips and original audio, three neural narration lines, complete decoded media. Keep this stage off the small VPS until separately authorized and resourced; the existing VPS narration candidate produces lightweight speech and cue files only.

## Actual VPS compatibility proof (Dec 30 UTC)

The existing Debian Linux x86_64 server uses CPython 3.11.2. Its exact compatible wheel lock is `rovor-voice-wheel-manifest.json` (15 official PyPI wheels; 57,466,014 bytes compressed) with NumPy 2.4.6, ONNX Runtime 1.32.0 and other exact dependency wheels. `prepare_rovor_voice_runtime.py NEW_DIRECTORY` prepares only the pinned local data and extracted importable packages, fails closed on size/digest/unsafe archive errors and publishes a new directory atomically; it does not install global dependencies, execute the voice model, alter system services, or run on unsupported platforms. The disposable preparation predecessor actually completed on the existing VPS (162,004,726 bytes of isolated Python package files; exact four model assets verified). The final fresh-directory preparer is syntax-checked and rejects the Mac platform; its download/extraction core is the same verified preparation logic.

Actual VPS isolated original-speech proof succeeded as an unprivileged network-disabled transient process, with STOP open and all queues idle. At 35% of one CPU, MemoryMax=450 MiB, a 4.5167-second PCM16 speech clip generated in 23.678 seconds including initialization, peak process RSS 267,652 KiB (~261 MiB); exact file SHA-256 `b9610629a4cf285889346c6455c3bc8420618891cca8db453973046abf3e5d55` and 216,844 bytes. The entire disposable runtime was removed after result retrieval; production containers remained running. No production install or workforce speech lane has been made. Before deployment, use the existing trusted creative execution broker, bounded inputs, idle admission, a resource cap, no network and existing STOP. Do not make speech a competing scheduler or permanent open service. Owner approval is required for the persistent runtime or a new production worker capability.
