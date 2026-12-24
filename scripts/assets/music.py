"""Encodes the built-in albums and writes public/music/index.json.
   python3 scripts/assets/music.py <download folder> public/music   (needs ffmpeg)"""
import json, os, re, subprocess, sys
src, out = sys.argv[1:3]
ALBUMS = [
    dict(id='cabin:a-good-book', dir='good-book', title='A Good Book', artists=['Purrple Cat'], year=2019, released='2019-08-14',
         about='暖暖的爵士节拍，适合窝在旧图书馆里看书、写字、听雨。', instrumental=True,
         credit=dict(text='Purrple Cat · CC BY 4.0', url='https://purrplecat.bandcamp.com/album/a-good-book'),
         songs=['Bookworm', 'Coffee Jelly', 'Tiny Ballerina', 'I Have Too Many Feelings', 'Summer Crush', 'Another Dimension', 'Wait What', 'Happy', 'Fake Mustache', 'Sad Ending']),
    dict(id='cabin:house-in-the-woods', dir='house', title='House in the Woods', artists=['Purrple Cat'], year=2021, released='2021-10-25',
         about='沿着安静的林间小路走，树后面有一间亮着灯的小屋。', instrumental=True,
         credit=dict(text='Purrple Cat · CC BY 4.0', url='https://archive.org/details/purrplecat-house-in-the-woods'),
         songs=['Silent Wood', 'Stranded', 'Ghost Town', 'Long Day', 'Through the Trees', 'A Place to Hide', 'Discovery', 'Pitter Patter', 'Dark Forest', 'Waiting for the Sun']),
    dict(id='cabin:the-simple-life', dir='vocal', title='The Simple Life', artists=['Josh Woodward'], year=2007,
         about='一首有人声的歌，用来看看歌词是怎么走的。',
         credit=dict(text='Josh Woodward · CC BY 4.0', url='https://www.joshwoodward.com/'), songs=["Don't Close Your Eyes"]),
]
def run(*a): return subprocess.run(a, capture_output=True, text=True)
def loud(files):
    n = len(files); args = ['ffmpeg', '-hide_banner', '-nostats']
    for f in files: args += ['-i', f]
    r = run(*args, '-filter_complex', ''.join(f'[{i}:a]' for i in range(n)) + f'concat=n={n}:v=0:a=1,ebur128=peak=true', '-f', 'null', '-').stderr
    tail = r[r.rfind('Summary:'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', tail)[1]), float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', tail)[1])
index = []
for a in ALBUMS:
    d = os.path.join(src, 'music', a['dir']); slug = a['id'].split(':')[1]; o = os.path.join(out, slug); os.makedirs(o, exist_ok=True)
    files = [os.path.join(d, f'{i+1:02d}.mp3') for i in range(len(a['songs']))]
    ai, _ = loud(files); cover = None
    if os.path.exists(os.path.join(d, 'cover.jpg')):
        run('ffmpeg', '-v', 'error', '-y', '-i', os.path.join(d, 'cover.jpg'), '-vf', 'scale=1000:1000:force_original_aspect_ratio=increase:flags=lanczos,crop=1000:1000', '-q:v', '3', os.path.join(o, 'cover.jpg')); cover = f'./music/{slug}/cover.jpg'
    tracks = []
    for i, (name, f) in enumerate(zip(a['songs'], files)):
        li, pk = loud([f]); dst = os.path.join(o, f'{i+1:02d}.opus')
        run('ffmpeg', '-v', 'error', '-y', '-i', f, '-map', '0:a', '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', '80k', '-vbr', 'constrained', '-metadata', f'title={name}', '-metadata', f"artist={a['artists'][0]}", dst)
        dur = float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst).stdout)
        tracks.append(dict(id=f"{a['id']}/{i+1:02d}", source='cabin', title=name, artists=a['artists'], album=a['title'], albumId=a['id'], cover=cover, duration=round(dur, 3), no=i + 1, disc=1, year=a['year'], gain=round(-18 - li, 2), albumGain=round(-18 - ai, 2), peak=round(10 ** (pk / 20), 4), url=f'./music/{slug}/{i+1:02d}.opus'))
        print(slug, name, round(dur, 1), 's', li, 'LUFS', os.path.getsize(dst))
    index.append({k: v for k, v in dict(id=a['id'], source='cabin', title=a['title'], artists=a['artists'], cover=cover, year=a['year'], released=a.get('released'), about=a['about'], instrumental=a.get('instrumental'), trackCount=len(tracks), credit=a['credit'], tracks=tracks).items() if v is not None})
json.dump(index, open(os.path.join(out, 'index.json'), 'w'), ensure_ascii=False, indent=1)
