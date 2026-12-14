"""Record every spoken line with OmniVoice (k2-fsa), once, offline.

Each character first gets a designed voice (gender, age, pitch, Indian
accent). That reference is then cloned for every one of their lines, so a
character sounds the same in every line. Numbers and rupee amounts are spelled
out the Indian way before speaking.

Usage:
  EXPORT_LINES=lines.json npx vitest run src/audio/exportLines.test.ts
  python record_omni.py lines.json ../../public/voices ../../src/audio/clips.json [--force] [--only KEY,KEY]

Model weights: CC-BY-NC 4.0 (non-commercial). Code: Apache-2.0.
"""
import json, os, re, subprocess, sys, tempfile

import numpy as np
import soundfile as sf
import torch
from omnivoice import OmniVoice

# (voice design, speed, gender). Every reference and every line is checked:
# women must measure 165-330 Hz, men 85-165 Hz, and speech must be clearly
# voiced, or it is generated again with another seed.
CAST = {
    'lakshmi': ('female, middle-aged, moderate pitch, indian accent', 1.0, 'f'),
    'priya': ('female, young adult, moderate pitch, indian accent', 1.04, 'f'),
    'ramesh': ('male, middle-aged, moderate pitch, indian accent', 0.97, 'm'),
    'iqbal': ('male, middle-aged, moderate pitch, indian accent', 1.0, 'm'),
    'devi': ('female, young adult, moderate pitch, indian accent', 1.0, 'f'),
    'mrs rao': ('female, middle-aged, moderate pitch, indian accent', 0.93, 'f'),
    'mohan': ('male, young adult, moderate pitch, indian accent', 1.04, 'm'),
    'kavya': ('female, young adult, high pitch, indian accent', 1.05, 'f'),
}
RANGE = {'f': (165, 330), 'm': (85, 165)}
SR_CHECK = 16000


def yin(frame, fmin=60, fmax=500, th=0.2):
    w = len(frame) // 2
    tmax, tmin = SR_CHECK // fmin, SR_CHECK // fmax
    d = np.array([np.sum((frame[:w] - frame[t:t + w]) ** 2) for t in range(tmax + 1)])
    cm = np.ones_like(d)
    run = 0.0
    for t in range(1, len(d)):
        run += d[t]
        cm[t] = d[t] * t / run if run > 0 else 1
    for t in range(tmin, tmax):
        if cm[t] < th:
            while t + 1 < tmax and cm[t + 1] < cm[t]:
                t += 1
            return SR_CHECK / t
    return None


def measure(audio, rate):
    """Median pitch (Hz) and the share of loud frames that are clearly voiced."""
    x = np.asarray(audio, dtype=np.float32)
    if rate != SR_CHECK:
        x = np.interp(np.arange(0, len(x), rate / SR_CHECK), np.arange(len(x)), x).astype(np.float32)
    x = x / (np.max(np.abs(x)) + 1e-9)
    loud, pitches = 0, []
    for i in range(0, len(x) - 1024, 640):
        frame = x[i:i + 1024]
        if np.sqrt(np.mean(frame ** 2)) < 0.05:
            continue
        loud += 1
        p = yin(frame - frame.mean())
        if p:
            pitches.append(p)
    if not pitches:
        return 0.0, 0.0
    return float(np.median(pitches)), len(pitches) / max(loud, 1)


def acceptable(audio, rate, gender, near=None):
    f0, voiced = measure(audio, rate)
    lo, hi = RANGE[gender]
    ok = lo <= f0 <= hi and voiced >= 0.45 and (near is None or abs(f0 - near) / near < 0.25)
    return ok, f0, voiced
REFERENCE = 'Good morning! Come, sit for a minute. Tell me what you are working on these days.'

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split()


def words(n):
    """A whole number in words, Indian style (thousand, lakh, crore)."""
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ('' if n % 10 == 0 else ' ' + ONES[n % 10])
    if n < 1000:
        return ONES[n // 100] + ' hundred' + ('' if n % 100 == 0 else ' and ' + words(n % 100))
    for size, name in ((10**7, 'crore'), (10**5, 'lakh'), (1000, 'thousand')):
        if n >= size:
            return words(n // size) + ' ' + name + ('' if n % size == 0 else ' ' + words(n % size))
    return str(n)


def speakable(text):
    text = text.replace('’', "'").replace('‘', "'")
    text = re.sub(r'₹\s?([\d,]+)', lambda m: words(int(m.group(1).replace(',', ''))) + ' rupees', text)
    text = re.sub(r'(\d+)\s?%', lambda m: words(int(m.group(1))) + ' percent', text)
    text = re.sub(r'\b(\d{1,2}):(\d{2})\b', lambda m: words(int(m.group(1))) + ('' if m.group(2) == '00' else ' ' + words(int(m.group(2)))), text)
    text = re.sub(r'\d[\d,]*', lambda m: words(int(m.group(0).replace(',', ''))), text)
    return text


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    only = None
    if '--only' in sys.argv:
        only = set(sys.argv[sys.argv.index('--only') + 1].split(','))
        args = [a for a in args if a != sys.argv[sys.argv.index('--only') + 1]]
    lines_path, out_dir, manifest = args[:3]
    os.makedirs(out_dir, exist_ok=True)
    lines = json.load(open(lines_path))
    device = 'mps' if torch.backends.mps.is_available() else 'cpu'
    model = OmniVoice.from_pretrained('k2-fsa/OmniVoice', device_map=device, dtype=torch.float32)
    rate = model.sampling_rate

    prompts = {}
    pitch_of = {}
    def prompt_for(who):
        key = who.lower()
        if key not in prompts:
            instruct, _, gender = CAST.get(key, ('female, young adult, moderate pitch, indian accent', 1.0, 'f'))
            best = None
            for attempt in range(12):
                torch.manual_seed(sum(map(ord, key)) * 7919 + attempt * 101)
                ref = model.generate(text=REFERENCE, language='en', instruct=instruct)[0]
                ok, f0, voiced = acceptable(ref, rate, gender)
                print(f'  ref {key} try {attempt}: {f0:.0f} Hz, voiced {voiced:.2f}', 'OK' if ok else 'rejected', flush=True)
                if ok:
                    best = (ref, f0)
                    break
            if best is None:
                raise SystemExit(f'no acceptable reference voice for {key}')
            ref, ref_f0 = best
            pitch_of[key] = ref_f0
            ref_path = os.path.join(tempfile.gettempdir(), f'ref-{key.replace(" ", "_")}.wav')
            sf.write(ref_path, ref, rate)
            prompts[key] = model.create_voice_clone_prompt(ref_audio=ref_path, ref_text=REFERENCE)
        return prompts[key]

    keys = []
    for n, line in enumerate(lines):
        target = os.path.join(out_dir, line['key'] + '.mp3')
        keys.append(line['key'])
        if only is not None and line['key'] not in only:
            continue
        if os.path.exists(target) and not force and only is None:
            continue
        who = line['who'].lower()
        _, speed, gender = CAST.get(who, (None, 1.0, 'f'))
        prompt = prompt_for(who)
        audio, report = None, ''
        for attempt in range(5):
            torch.manual_seed(1234 + n + attempt * 977)
            take = model.generate(text=speakable(line['text']), language='en', voice_clone_prompt=prompt, speed=speed)[0]
            ok, f0, voiced = acceptable(take, rate, gender, pitch_of[who])
            report = f'{f0:.0f} Hz voiced {voiced:.2f} try {attempt}'
            if ok:
                audio = take
                break
            audio = audio if audio is not None else take
        if not ok:
            report += ' (BEST EFFORT)'
        with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
            sf.write(tmp.name, np.asarray(audio), rate)
        # Even loudness across the cast, gentle fades, small mono MP3.
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp.name, '-ac', '1', '-ar', '24000',
                        '-af', 'loudnorm=I=-17:TP=-1.5:LRA=7,afade=t=in:d=0.02',
                        '-b:a', '48k', target], check=True)
        os.unlink(tmp.name)
        print(f'{n + 1}/{len(lines)}', line['who'], report, '|', speakable(line['text'])[:60], flush=True)
    json.dump(sorted(keys), open(manifest, 'w'))
    print('done', len(keys))


if __name__ == '__main__':
    main()
