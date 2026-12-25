# python tools/karsilama-film/bol.py <dir of the fragmented mp4s> : cuts the welcome films into parts of about 4 MB at fragment borders
# (assets/ui/karsilama/parca/<name>-<n>.mp4) and writes what the player needs to know about them to src/ui/film-parca.js
import glob, json, os, struct, subprocess, sys
D = sys.argv[1]; OUT = 'assets/ui/karsilama/parca'; os.makedirs(OUT, exist_ok=True); FILMS = {}
def boxes(b, a=0, z=None):
    z = len(b) if z is None else z
    while a < z: n, t = struct.unpack('>I4s', b[a:a + 8]); n = n or z - a; yield t.decode('latin1'), a, a + n; a += n
for name in sys.argv[2:] or ['net72', 'net60', 'hafif60', 'h264-60']:
    b = open(os.path.join(D, name + '.mp4'), 'rb').read(); B = list(boxes(b)); i = b.find(b'av1C'); j = b.find(b'avcC')
    if i > 0: p, l = b[i + 5] >> 5, b[i + 5] & 31; q = b[i + 6]; codec = 'av01.%d.%02d%s.%02d' % (p, l, 'H' if q >> 7 else 'M', 10 if q >> 6 & 1 else 8)
    else: codec = 'avc1.%02X%02X%02X' % tuple(b[j + 5:j + 8])
    fr = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets,r_frame_rate,width,height', '-of', 'json', os.path.join(D, name + '.mp4')]))['streams'][0]
    cut = [0]; last = 0
    for t, a, z in B:
        if t == 'moof' and a - cut[-1] > 4e6 and len(b) - a > 1e6: cut.append(a)
        if t == 'mfra': last = a
    cut.append(last or len(b)); [os.remove(f) for f in glob.glob(f'{OUT}/{name}-[0-9]*.mp4') if f.replace('\\', '/').split('/')[-1].rsplit('-', 1)[0] == name]
    for n, (a, z) in enumerate(zip(cut, cut[1:])): open(f'{OUT}/{name}-{n}.mp4', 'wb').write(b[a:z])
    fps = int(fr['r_frame_rate'].split('/')[0]) // int(fr['r_frame_rate'].split('/')[1]); FILMS[name] = dict(codec=codec, fps=fps, w=fr['width'], h=fr['height'], len=round(int(fr['nb_read_packets']) / fps, 6), parts=[z - a for a, z in zip(cut, cut[1:])]); print(name, FILMS[name])
open('src/ui/film-parca.js', 'w', encoding='utf8', newline='\n').write('// Ötüken - the parts of the welcome films (written by tools/karsilama-film/bol.py): codec, pictures a second, size, length in seconds, bytes of every part\nexport const FILMS = {\n' + ''.join(f"  '{k}': {{ codec: '{v['codec']}', fps: {v['fps']}, w: {v['w']}, h: {v['h']}, len: {v['len']}, parts: {v['parts']} }},\n" for k, v in FILMS.items()) + '};\n')
