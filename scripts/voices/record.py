"""Record every spoken line with Kokoro-82M (Apache-2.0), once, offline.

Usage: python record.py lines.json ../../public/voices ../../src/audio/clips.json
lines.json comes from: EXPORT_LINES=lines.json npx vitest run src/audio/exportLines.test.ts
Writes one small mono MP3 per line (named by clip key) and the list of keys.
Re-running only records lines that are new or changed.
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from misaki import espeak

# The packaged espeak fallback cannot find its data on macOS, and we do not
# need it: every word is in the dictionary or spelled out in SAY below.
espeak.EspeakFallback = lambda **_: None
from kokoro import KPipeline

# Indian-accented Kokoro voices; speed shapes each person a little.
CAST = {
    'lakshmi': ('hf_alpha', 1.0),
    'priya': ('hf_beta', 1.06),
    'ramesh': ('hm_omega', 0.95),
    'iqbal': ('hm_psi', 1.0),
    'devi': ('hf_beta', 0.94),
    'mrs rao': ('hf_alpha', 0.9),
    'mohan': ('hm_psi', 1.08),
    'kavya': ('hf_alpha', 1.1),
}

# Words the English dictionary lacks, spelled out in Kokoro's phonemes.
SAY = {'Arre': '/ˈʌɹe/', 'Meera': '/mˈiːɹə/', 'saab': '/sˈɑːb/'}


def speakable(text):
    text = re.sub(r'₹\s?([\d,]+)', lambda m: m.group(1).replace(',', '') + ' rupees', text)
    for word, ph in SAY.items():
        text = re.sub(r'\b%s\b' % word, '[%s](%s)' % (word, ph), text)
    return text


lines_path, out_dir, manifest = sys.argv[1:4]
os.makedirs(out_dir, exist_ok=True)
lines = json.load(open(lines_path))
pipe = KPipeline(lang_code='b', repo_id='hexgrad/Kokoro-82M')
keys = []
for n, line in enumerate(lines):
    target = os.path.join(out_dir, line['key'] + '.mp3')
    keys.append(line['key'])
    if os.path.exists(target):
        continue
    voice, speed = CAST.get(line['who'].lower(), ('hf_alpha', 1.0))
    audio = [np.asarray(a) for _, _, a in pipe(speakable(line['text']), voice=voice, speed=speed)]
    if not audio:
        print('EMPTY', line); continue
    wav = np.concatenate(audio)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
        sf.write(tmp.name, wav, 24000)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp.name, '-ac', '1', '-ar', '24000',
                    '-af', 'afade=t=in:d=0.02,areverse,afade=t=in:d=0.05,areverse',
                    '-b:a', '40k', target], check=True)
    os.unlink(tmp.name)
    print(f'{n + 1}/{len(lines)}', line['who'], line['text'][:50])
json.dump(sorted(keys), open(manifest, 'w'))
print('done', len(keys))
