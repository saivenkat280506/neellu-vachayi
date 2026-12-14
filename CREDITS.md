# Credits

## Voices
The recorded character voices in `public/voices/` were generated offline with **OmniVoice** by k2-fsa
(https://huggingface.co/k2-fsa/OmniVoice). Code: Apache License 2.0. **Model weights: CC-BY-NC 4.0** (non-commercial).
So the clips may be used in a free, non-commercial game. Before any paid or ad-supported release, re-record
with `scripts/voices/record.py` (Kokoro-82M, Apache-2.0) or another commercially licensed voice.
Each character has a designed voice (gender, age, pitch, Indian accent) that is cloned for all of their lines.
Recreate them with `scripts/voices/record_omni.py` (see its header).

An earlier set was made with **Kokoro-82M** by hexgrad (Apache-2.0); `scripts/voices/record.py` still recreates it.

Everything else (3D town, people, chatter blips, sounds) is made in code for this game.
