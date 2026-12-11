# Převod snímků z Blenderu do WebP: ořez, vyčištění stínu, sloučení pootočených sad.
import os,json,sys
from PIL import Image
import numpy as np
SRC='/tmp/seq';DST='/home/user/kafestrekov/img/seq'
X0,Y0,X1,Y1=46,52,630,548                      # společný ořez všech sad
V=['coffee','matcha','cream','empty','coffee_saucer','cream_saucer']
yy,xx=np.mgrid[0:640,0:640]
d=np.sqrt(((xx-320)/318.)**2+((yy-345)/292.)**2)
mask=np.clip((1-d)/0.16,0,1);mask=mask*mask*(3-2*mask)
def save(src,out):
  im=Image.open(src).convert('RGBA')
  d,f=os.path.split(src);liq=os.path.join(os.path.dirname(d),'L_'+os.path.basename(d),f)
  if os.path.exists(liq): im.alpha_composite(Image.open(liq).convert('RGBA'))   # nová hladina přes původní snímek
  a=np.array(im).astype(np.float32)
  al=a[...,3];soft=al<250
  al[soft]=np.floor(np.clip(al[soft]-12,0,None)*1.05*mask[soft]/4)*4;a[...,3]=al
  Image.fromarray(a.astype(np.uint8)).crop((X0,Y0,X1,Y1)).save(out,'WEBP',quality=72,method=5,alpha_quality=100)
mf=f'{DST}/manifest.json'
M=json.load(open(mf)) if os.path.exists(mf) else {}
n=M.get('n',{})
full=lambda d:os.path.isdir(d) and len(os.listdir(d))>=36
force='-f' in sys.argv
only=[a for a in sys.argv[1:] if a!='-f'] or V+['drain']
for v in only:
  if v.startswith('a_'):
    cnt=len([f for f in os.listdir(f'{SRC}/{v}') if f.endswith('.png')]);sets=[(v,1,0)]
  elif v=='drain':
    sets=[('drain',1,0)];cnt=16
  elif full(f'{SRC}/q2_{v}') and full(f'{SRC}/q7_{v}'):
    sets=[(v,4,0),('q2_'+v,4,1),('h_'+v,4,2),('q7_'+v,4,3)];cnt=144
  else:
    sets=[(v,2,0),('h_'+v,2,1)];cnt=72
  if not force and n.get(v)==cnt and os.path.isdir(f'{DST}/{v}') and len(os.listdir(f'{DST}/{v}'))==cnt: print(v,'ok',cnt);continue
  os.makedirs(f'{DST}/{v}',exist_ok=True)
  for f in os.listdir(f'{DST}/{v}'): os.remove(f'{DST}/{v}/{f}')
  for s,k,o in sets:
    for i in range(cnt if v.startswith('a_') else (cnt//k if v!='drain' else 16)):
      save(f'{SRC}/{s}/{i:03d}.png',f'{DST}/{v}/{k*i+o:03d}.webp')
  n[v]=cnt;print(v,cnt)
M={'arc':{'a0':-60,'step':0.5},'w':X1-X0,'h':Y1-Y0,'ax':round(320-X0,1),'ay':round(322.3-Y0,1),'unit':169.7,'n':n}
json.dump(M,open(mf,'w'))
print(M)
