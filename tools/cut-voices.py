# Ötüken - unit voice lines: cuts one recording per voice into assets/sfx/vo/<voice>_tr_<kind><n>.mp3, checks the words and writes
# src/voice-lines.js (which voice belongs to whom). The recordings are ElevenLabs speech, all lines of a voice in one go with
# an empty line between them. Needs ffmpeg; the check of the words needs faster-whisper (model "small", on this computer).
#   python tools/cut-voices.py --text              prints what to paste for every voice
#   python tools/cut-voices.py <folder> [voice..]  cuts <folder>/<voice>.mp3 (or .wav); a wrong number of lines is not cut
#   python tools/cut-voices.py --list              only writes src/voice-lines.js again from the files that are there
import sys, os, re, json, subprocess, difflib
sys.stdout.reconfigure(encoding='utf8')
VO, OUT = 'assets/sfx/vo', 'src/voice-lines.js'
# voice -> (ElevenLabs voice id, its name there, kind -> lines). food 1 is also said for berries, deer and fish, food 2 only for farms
V = {
  'kuturk': ('gyGAenKnGVBb5nmOiYNE', 'Ilter C', {'select': ['Buyur kağanım.', 'Kılıcım emrinde.', 'Bozkır bizi bekler.'], 'move': ['At sırtına!', 'Yola düşüyorum.'], 'attack': ['Kurt gibi dalın!', 'Vurun yiğitlerim!', 'Geri dönmek yok!']}),
  'kubizans': ('fg8pljYEn5ahwjyOQaro', 'Mustafa Silici', {'select': ['Emret imparatorum.', 'Roma burada.', 'Birlikler hazır.'], 'move': ['Düzeni bozmayın.', 'İlerliyorum.'], 'attack': ['Kalkanlar önde, saldır!', 'Roma için!', 'Hattı yarın!']}),
  'kucin': ('GLHtjkeLJ9Rxcv9JhLmh', 'Muhammer Arabacı', {'select': ['Buyurun imparatorum.', 'Sabır zafer getirir.', 'Planım hazır.'], 'move': ['Sessizce ilerliyoruz.', 'Yol açık.'], 'attack': ['Ejder uyandı!', 'Kuşatın onları!', 'Şimdi, saldırın!']}),
  'kusasani': ('j9K9HnBcmgA6xNWqjlX0', 'Emin', {'select': ['Emret şahım.', 'Aslanlar hazır.', 'Seni dinliyorum.'], 'move': ['Yürüyelim.', 'Güneş bizimle.'], 'attack': ['Ölümsüzler, ileri!', 'Ezin onları!', 'Şahımız için!']}),
  'kuviking': ('J17lijyP1BHYcM7ld0Rg', 'Adam', {'select': ['Söyle kralım.', 'Baltam susadı.', 'Fırtına yaklaşıyor.'], 'move': ['Yürüyün kardeşler.', 'Geliyorum.'], 'attack': ['Valhalla için!', 'Kalkanları kırın!', 'Saldırın kurtlar!']}),
  'ya': ('C6X7MvMd1a1C6vJsixHV', 'Alparslan', {'select': ['Emredin!', 'Hazırız!', 'Buyur komutan.', 'Kalkanım sağlam.'], 'move': ['Emredersiniz!', 'İleri!', 'Yürüyoruz.'], 'attack': ['Hücum!', 'Saldırın!', 'Göğüs göğüse!', 'Dağıtın onları!']}),
  'ok': ('HMmdvh76Ca3qYaSIX1BV', 'Ramazan il', {'select': ['Gözüm hedefte.', 'Yayım gergin.', 'Emriniz?'], 'move': ['Yer değiştiriyoruz.', 'Anlaşıldı.'], 'attack': ['Nişan al, bırak!', 'Oklar havaya!', 'Iskalamam!']}),
  'at': ('Jn8cjfPq9oZq0nSFA5Mw', 'Selman Şahintekin', {'select': ['Atlar hazır!', 'Dizginler elimde.', 'Emret komutan.'], 'move': ['Dört nala!', 'Sürüyoruz!'], 'attack': ['Ezip geçin!', 'Akın var!', 'Kılıç çek, hücum!']}),
  'ks': ('yVUwsMatuFb3q30lAJWw', 'EminEfendi', {'select': ['Makine hazır.', 'Neyi yıkalım?'], 'move': ['Ağır ağır gidiyoruz.', 'Dikkatli çekin!'], 'attack': ['Duvarlar insin!', 'Yıkın gitsin!']}),
  'si': ('KO8T2h975lWZelZQ1YRY', 'Elif', {'select': ['Yaran mı var?', 'Dinliyorum.', 'Umay yanımızda.'], 'move': ['Geliyorum.', 'Yetişiyorum.']}),
  'sa': ('mF7tIc9VLrznhGooGjaT', 'Seyfullah Kartal', {'select': ['Ruhlar uyandı.', 'Davulum konuşuyor.'], 'move': ['Rüzgâr götürür beni.'], 'attack': ['Ateş, yut onları!', 'Gök gürlesin!']}),
  'ge': ('QAABwpMjK3YR9pYW5FDO', 'Recep Sağlık', {'select': ['Kaptan burada.', 'Yelkenler hazır.', 'Rota nedir?'], 'move': ['Yelken açın!', 'Rota belli.'], 'attack': ['Batırın onu!', 'Kürekler, asılın!']}),
  'e1': ('MVaxA9t1uLLG0dIOKt9q', 'Ercan', {'select': ['Evet?', 'Buyur?', 'Ne yapayım?', 'Hazırım.'], 'move': ['Gidiyorum.', 'Tamamdır.', 'Hemen.'], 'wood': ['Odun keserim.', 'Baltam yanımda.'], 'food': ['Yiyecek toplarım.', 'Tarlaya gidiyorum.'], 'stone': ['Taş kırarım.'], 'gold': ['Altına gidiyorum.'], 'build': ['Hemen yaparım.', 'Çekicim hazır.']}),
  'e2': ('V6jwrhELTameIoMZ1qOx', 'Dede Hasan', {'select': ['Söyle evladım.', 'Hı, ne var?', 'Kulağım sende.', 'Buradayım.'], 'move': ['Geliyorum, geliyorum.', 'Yavaş yavaş gideriz.', 'Olur.'], 'wood': ['Odun lazım demek.', 'Keselim bakalım.'], 'food': ['Karnımız doysun.', 'Toprağa bakayım.'], 'stone': ['Taş ağır olur.'], 'gold': ['Altın, ha?'], 'build': ['Sağlam yaparım.', 'Ustası benim.']}),
  'k1': ('9qwBNIvACdPAhDJU7Ig6', 'Gizem', {'select': ['Efendim?', 'Söyle?', 'Ne lazım?', 'Buradayım!'], 'move': ['Yoldayım.', 'Tamam!', 'Koşuyorum.'], 'wood': ['Odun toplarım.', 'Ağaçlara gidiyorum.'], 'food': ['Yemek benden.', 'Ekine bakarım.'], 'stone': ['Taşa gidiyorum.'], 'gold': ['Altın bulurum!'], 'build': ['Kurarım hemen.', 'İşe koyuldum.']}),
  'k2': ('EVZ9Mv5NEajeG0B2GSD5', 'Perihan', {'select': ['Buyur canım.', 'Evet, dinliyorum.', 'Bir şey mi lazım?', 'Hazırım.'], 'move': ['Gideyim.', 'Peki.', 'Oldu bil.'], 'wood': ['Ocağa odun gerek.', 'Odunu ben keserim.'], 'food': ['Sofrayı kurarız.', 'Tarla beni bekler.'], 'stone': ['Taş taşırım.'], 'gold': ['Altın getireyim.'], 'build': ['Güzel olacak.', 'Yapalım.']}),
  'tg': ('ZsYcqahfiS2dy4J6XYC5', 'Ahmet', {'select': ['Emrin olsun.']}),
}
# who speaks with which voice: role -> the new voices | what is used until they are there, and in English. "@0.93" = played lower
CAST = {
  'erkek': ('e1 e2', 'vm1 vm2'), 'kadin': ('k1 k2', 'vf1 vf2'), 'yaya': ('ya', 'sd1'), 'agir': ('ya@0.92', 'sd2@0.95'), 'okcu': ('ok', 'sd3@1.05'),
  'atli': ('at', 'sd1@1.07'), 'kusatma': ('ks', 'sd3@0.94'), 'sifaci': ('si', 'vf2@0.95'), 'saman': ('sa', 'sd2@0.9'), 'gemi': ('ge', 'sh1'), 'yilan': ('yi', 'yi'),
  'kuturk': ('kuturk', 'sd1@0.93'), 'kubizans': ('kubizans', 'sd2'), 'kucin': ('kucin', 'sd3'), 'kusasani': ('kusasani', 'sd2@1.07'), 'kuviking': ('kuviking', 'sd3@0.88'),
}
lines = lambda v: [(k, i + 1, t) for k, L in V[v][2].items() for i, t in enumerate(L)]
def ff(*a): return subprocess.run(['ffmpeg', '-y', '-hide_banner', *a], capture_output=True, text=True, encoding='utf8', errors='replace').stderr
def segments(src, want):
    # the pauses between the lines are longer than those inside one: try shorter and shorter pauses until the count fits
    for db in (-42, -36, -48):
        for d in (0.7, 0.55, 0.45, 0.36, 0.3, 0.25):
            log = ff('-i', src, '-af', f'silencedetect=n={db}dB:d={d}', '-f', 'null', '-')
            m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', log); dur = int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])
            st = [float(x) for x in re.findall(r'silence_start: (-?[\d.]+)', log)]; en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', log)] + [dur]
            seg, a = [], 0.0
            for s, e in zip(st, en):
                if s - a > 0.15: seg.append((a, s))
                a = e
            if dur - a > 0.15: seg.append((a, dur))
            if len(seg) == want: return seg
    return None
norm = lambda s: re.sub(r'[^a-zçğıöşü ]', '', s.replace('I', 'ı').replace('İ', 'i').lower().replace('â', 'a')).strip()
_w = None
def whisper():
    global _w
    if _w is None:
        from faster_whisper import WhisperModel
        _w = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=6, local_files_only=True)
    return _w
def pcm(f):
    import numpy as np
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 's16le', '-ar', '16000', '-ac', '1', '-'], capture_output=True).stdout, '<i2').astype('float32') / 32768
def by_words(src, texts):
    # lines spoken close together: the words are heard with their times and laid over the text; a line ends in the quietest
    # moment between its last word and the first one of the next line
    import numpy as np
    x = pcm(src); heard = [(norm(q.word), q.start, q.end) for s in whisper().transcribe(x, language='tr', beam_size=5, word_timestamps=True, condition_on_previous_text=False, initial_prompt=' '.join(texts))[0] for q in s.words]
    want = [(norm(q), i) for i, t in enumerate(texts) for q in t.split() if norm(q)]
    n, m = len(want), len(heard); sim = lambda i, j: difflib.SequenceMatcher(None, want[i][0], heard[j][0]).ratio()
    D = np.zeros((n + 1, m + 1)); B = {}
    for i in range(n + 1):
        for j in range(m + 1):
            if not i and not j: continue
            c = []
            if i and j: c.append((D[i-1][j-1] + sim(i-1, j-1) - .25, (i-1, j-1)))
            if i: c.append((D[i-1][j] - .2, (i-1, j)))
            if j: c.append((D[i][j-1] - .2, (i, j-1)))
            D[i][j], B[i, j] = max(c)
    at, i, j = {}, n, m
    while (i, j) != (0, 0):
        a, b = B[i, j]
        if a == i - 1 and b == j - 1 and sim(a, b) > .3: at[a] = b
        i, j = a, b
    span = []
    for k in range(len(texts)):
        js = [at[i] for i in range(n) if want[i][1] == k and i in at]
        if not js: return None
        span.append((heard[min(js)][1], heard[max(js)][2]))
    hop = 80; e = np.array([np.sqrt((x[i:i + 320] ** 2).mean()) for i in range(0, len(x) - 320, hop)]); e = np.convolve(e, np.ones(5) / 5, 'same'); loud = e.max() * .03
    cuts = [0.0]
    for (a0, b0), (a1, b1) in zip(span, span[1:]):
        lo, hi = max(a0 + .1, min(b0, a1) - .18), min(b1 - .1, max(b0, a1) + .18); i0, i1 = int(lo * 16000 / hop), max(int(hi * 16000 / hop), int(lo * 16000 / hop) + 2)
        w = e[i0:i1]; q = np.where(w <= max(w.min() * 1.6, loud * .5))[0]; cuts.append((i0 + (q[0] + q[-1]) / 2 if len(q) and q[-1] - q[0] < 80 else i0 + int(w.argmin())) * hop / 16000)
    cuts.append(len(x) / 16000); out = []
    for a, b in zip(cuts, cuts[1:]):
        k = np.where(e[int(a * 16000 / hop):int(b * 16000 / hop)] > loud)[0]
        if not len(k): return None
        out.append((max(a, a + k[0] * hop / 16000 - .03), min(b, a + k[-1] * hop / 16000 + .06)))
    return out
def write_list():
    n = {}
    for f in os.listdir(VO):
        m = re.fullmatch(r'([a-z0-9]+_(?:tr|en)_[a-z]+)(\d+)\.mp3', f)
        if m: n[m[1]] = max(n.get(m[1], 0), int(m[2]))
    has = lambda v, l: all(f'{v.split("@")[0]}_{l}_{k}' in n for k in ('select', 'move'))
    cast = {'tr': {}, 'en': {}}
    for r, (new, old) in CAST.items():
        cast['tr'][r] = [v for v in new.split() if has(v, 'tr')] or old.split(); cast['en'][r] = old.split()
    used = {l: {v.split('@')[0] for L in cast[l].values() for v in L} | {'tg'} for l in cast}
    n = {k: n[k] for k in sorted(n) if k.split('_')[0] in used[k.split('_')[1]]}
    js = ('// Generated by tools/cut-voices.py: who speaks with which voice (role -> voices, "@0.93" = played lower) and the lines in\n'
          '// assets/sfx/vo/ (name -> number of variants)\n'
          'export const VO_CAST = ' + json.dumps(cast, separators=(',', ':')) + ';\nexport const VO_COUNTS = ' + json.dumps(n, separators=(',', ':')) + ';\n')
    tmp = OUT + '.tmp'; open(tmp, 'w', encoding='utf8', newline='\n').write(js); os.replace(tmp, OUT)
    print('voice-lines.js:', len(n), 'sets; still the old voices:', ' '.join(r for r, (new, _) in CAST.items() if not has(new.split()[0], 'tr')) or 'none')
def main(a):
    if a[:1] == ['--text']:
        for v in V: print(f'== {v}  {V[v][1]}  {V[v][0]}\n' + '\n\n'.join(t for _, _, t in lines(v)) + '\n')
        return
    if a[:1] == ['--list']: return write_list()
    folder, only, made = a[0], a[1:], []
    for v in V:
        if only and v not in only: continue
        src = next((p for p in (f'{folder}/{v}.mp3', f'{folder}/{v}.wav') if os.path.exists(p)), None)
        if not src: print('no recording:', v); continue
        L = lines(v); seg = segments(src, len(L)) or by_words(src, [t for _, _, t in L])
        if not seg: print('NOT CUT', v, '- the number of lines does not fit, want', len(L)); continue
        # (Tepegöz: a very deep, coarse giant)
        deep = 'aresample=44100,asetrate=44100*0.72,aresample=44100,atempo=1.12,volume=1.8,asoftclip=type=tanh,bass=g=4:f=120,aecho=0.8:0.5:45:0.25,' if v == 'tg' else ''
        for (k, i, t), (s, e) in zip(L, seg):
            f = f'{VO}/{v}_tr_{k}{i}.mp3'
            ff('-ss', f'{max(0, s - 0.03):.3f}', '-to', f'{e + 0.08:.3f}', '-i', src, '-af', deep + 'loudnorm=I=-18:TP=-2', '-ar', '24000', '-ac', '1', '-b:a', '48k', '-map_metadata', '-1', f); made.append((f, t))
        print('cut', v, len(L))
    write_list()
    if not made: return
    w = whisper()
    bad = 0
    for f, t in made:
        x = pcm(f)
        h = ' '.join(s.text.strip() for s in w.transcribe(x, language='tr', beam_size=5, condition_on_previous_text=False)[0])
        r = difflib.SequenceMatcher(None, norm(t), norm(h)).ratio()
        if r < 0.8: bad += 1; print(f'CHECK {os.path.basename(f)} | {t} | heard: {h} | {r:.2f}')
    print(len(made), 'lines,', bad, 'to check')
if __name__ == '__main__': main(sys.argv[1:] or ['--list'])
