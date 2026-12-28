"""Usage: python verify.py archive.zip > results.csv (requires Pillow and inputs/)."""
from pathlib import Path
from PIL import Image
from io import BytesIO
import csv, hashlib, sys, zipfile

def sha(data):
    return hashlib.sha256(data).hexdigest()

def verify(archive):
    expected = [f'chart-{i:03}-clean.jpg' for i in range(1,101)]
    rows = []
    with zipfile.ZipFile(archive) as z:
        assert sorted(z.namelist()) == expected, 'Missing, extra or duplicate entries'
        assert z.testzip() is None, 'ZIP CRC failure'
        for i, name in enumerate(expected, 1):
            source = name.replace('-clean.jpg','.jpg')
            before = (Path('inputs')/source).read_bytes()
            after = z.read(name)
            a,b = Image.open(BytesIO(before)),Image.open(BytesIO(after))
            assert a.size == b.size == (320,192) and a.format == b.format == 'JPEG', name
            meta = a.getexif()
            gps = meta.get_ifd(34853)
            stamp = f'2000:01:{1+(i-1)%7:02} 12:{(i-1)//60:02}:{(i-1)%60:02}'
            assert gps[1]=='N' and gps[3]=='E' and gps[2]==gps[4]==(0,0,0), name
            assert meta[271]=='Synthetic Test' and meta[272]==f'Test Camera {i:03}', name
            assert meta.get_ifd(34665)[36867]==stamp, name
            assert not b.getexif() and not b.getexif().get_ifd(34853), name
            assert all(v not in after for v in (b'Exif\0\0', b'Synthetic Test', b'Test Camera', stamp.encode())), name
            p,q = [im.convert('RGB').tobytes() for im in (a,b)]
            assert p == q, name
            rows.append(dict(source=source,output=name,sourceSHA256=sha(before),outputSHA256=sha(after),
                             sourceRGBSHA256=sha(p),outputRGBSHA256=sha(q),
                             gps='removed',dateTimeOriginal='removed',make='removed',model='removed',outputExifTags=len(b.getexif())))
    assert len({r['sourceRGBSHA256'] for r in rows}) == 100
    return rows

if __name__ == '__main__':
    if not __debug__:
        sys.exit('Run with Python assertions enabled')
    rows = verify(sys.argv[1])
    writer=csv.DictWriter(sys.stdout, fieldnames=rows[0].keys(),lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
