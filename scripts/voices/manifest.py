"""Write src/audio/clips.json: every recorded clip key and its length in seconds.

Usage: python3 manifest.py ../../public/voices ../../src/audio/clips.json
The game uses the lengths to type captions out in step with the voice.
"""
import json, os, subprocess, sys

folder, out = sys.argv[1:3]
clips = {}
for name in sorted(os.listdir(folder)):
    if not name.endswith('.mp3'):
        continue
    seconds = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0',
                              os.path.join(folder, name)], capture_output=True, text=True).stdout.strip()
    clips[name[:-4]] = round(float(seconds), 2)
json.dump(clips, open(out, 'w'), indent=0, sort_keys=True)
print(len(clips), 'clips')
