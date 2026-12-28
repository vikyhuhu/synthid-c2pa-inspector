from PIL import Image, ImageDraw
from PIL.TiffImagePlugin import IFDRational as Q
from pathlib import Path
Path('inputs').mkdir(exist_ok=True)
for i in range(1,101):
    im=Image.new('RGB',(320,192))
    d=ImageDraw.Draw(im)
    for y in range(6):
        for x in range(10):
            d.rectangle((32*x,32*y,32*x+31,32*y+31),fill=((25*x+i*21)%256,(42*y+11*i)%256,((x+y)*16+i*7)%256))
    e=Image.Exif()
    e[271]='Synthetic Test'
    e[272]=f'Test Camera {i:03}'
    e[34665]={36867:f'2000:01:{1+(i-1)%7:02} 12:{(i-1)//60:02}:{(i-1)%60:02}'}
    e[34853]={0:b'\x02\x03\x00\x00',1:'N',2:(Q(0),)*3,3:'E',4:(Q(0),)*3}
    im.save(f'inputs/chart-{i:03}.jpg',quality=93,subsampling=0,exif=e)
