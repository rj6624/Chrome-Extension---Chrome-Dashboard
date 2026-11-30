"""Generate the original bookmark mark as PNG using the Python standard library."""
import struct, zlib, pathlib, math
def chunk(kind,data):return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data))
def color(x,y):
    if math.hypot(max(15-x,0,x-113),max(15-y,0,y-113))>15:return (0,0,0,0)
    if 37<x<91 and 25<y<102 and y<83+abs(x-64)*.72:return (213,233,192,255)
    return (52,91,70,255)
out=pathlib.Path(__file__).resolve().parents[1]/"apps/extension/icons"
out.mkdir(parents=True,exist_ok=True)
for size in (16,32,48,128):
    raw=bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            samples=[color((x+(a+.5)/4)*128/size,(y+(b+.5)/4)*128/size) for a in range(4) for b in range(4)]
            raw.extend(round(sum(v[n] for v in samples)/16) for n in range(4))
    (out/f"icon-{size}.png").write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",size,size,8,6,0,0,0))+chunk(b"IDAT",zlib.compress(raw,9))+chunk(b"IEND",b""))

