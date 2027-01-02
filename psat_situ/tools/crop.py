# 기출 PDF → 문항별 이미지(webp). PyMuPDF와 Pillow가 필요하다.
#   python3 -I tools/crop.py <pdf 폴더> img 760 2026        2026년 전 문항
#   python3 -I tools/crop.py <pdf 폴더> img 760 2026 7 8 9  2026년 7~9번만
# PDF 파일 이름은 연도로 시작해야 한다. 글자가 흐려지지 않게 회색 6단계로 줄여 무손실로 저장한다.
import fitz,sys,glob,re,os
from PIL import Image,ImageOps
src,out,width=sys.argv[1],sys.argv[2],int(sys.argv[3]); os.makedirs(out,exist_ok=True)
index={}
only=sys.argv[4:5]; nums={int(x) for x in sys.argv[5:]}
for f in sorted(glob.glob(src+'/*.pdf')):
    if only and os.path.basename(f)[:4] not in only: continue
    y=os.path.basename(f)[:4]; d=fitz.open(f); W,H=d[0].rect.width,d[0].rect.height
    old=W<600; lefts=(14,303) if old else (17,371)
    foots={}
    want=1; starts=[]  # (n,page,col,y0)
    ends={} # (page,col)->list of y stops
    for pi,p in enumerate(d):
        for c in (0,1):
            L=[]
            for b in p.get_text('dict')['blocks']:
                for l in b.get('lines',[]):
                    t=''.join(s['text'] for s in l['spans']); L.append((l['bbox'],t))
            L.sort(key=lambda z:z[0][1])
            for bb,t in L:
                if bb[1]>H*0.9 and re.search(r'상황판단|국가공무원|책\s*형|쪽\s*$',t): foots[pi]=min(foots.get(pi,H),bb[1])
            for bb,t in L:
                if not -6<=bb[0]-lefts[c]<=(19 if old else 9): continue
                m=re.match(r'^\s*(?:문\s*)?(\d+)\s*\.',t)
                if m and int(m[1])==want: starts.append((want,pi,c,bb[1])); want+=1
                elif re.match(r'^\s*[\[［]\s*\d+\s*[～~∼]',t): ends.setdefault((pi,c),[]).append(bb[1])
    if want!=41: print(y,'found',want-1)
    for i,(n,pi,c,y0) in enumerate(starts):
        if nums and n not in nums: continue
        nxt=[s[3] for s in starts if s[1]==pi and s[2]==c and s[3]>y0]+[e for e in ends.get((pi,c),[]) if e>y0]
        y1=min(nxt)-3 if nxt else H-8
        mid=W/2
        x0,x1=(lefts[0]-4,mid-3) if c==0 else (lefts[1]-4,W-(lefts[0]-4))
        r=fitz.Rect(x0,y0-3,x1,y1); z=width/(x1-x0)*2
        px=d[pi].get_pixmap(matrix=fitz.Matrix(z,z),clip=r,colorspace=fitz.csGRAY)
        im=Image.frombytes('L',(px.width,px.height),px.samples)
        box=ImageOps.invert(im).point(lambda v:255 if v>60 else 0).getbbox()
        im=im.crop((0,0,im.width,min(im.height,box[3]+16)))
        im=im.resize((width,round(im.height*width/im.width)),Image.LANCZOS)
        im=im.point(lambda v: round(v/255*5)*255//5)
        im.save(f'{out}/{y}-{n:02d}.webp',lossless=True,quality=100,method=6); index[f'{y}-{n:02d}']=im.size
print(*(f'{k} {w} {h}' for k,(w,h) in index.items()),sep='\n')
