import os,json,shutil
from PIL import Image
import numpy as np
SRC='/tmp/seq';DST='/home/user/kafestrekov/img/seq'
V=['coffee','matcha','cream','empty','coffee_saucer','cream_saucer']
yy,xx=np.mgrid[0:640,0:640]
d=np.sqrt(((xx-320)/318.)**2+((yy-345)/292.)**2)
mask=np.clip((1-d)/0.16,0,1);mask=mask*mask*(3-2*mask)
def prep(path):
  a=np.array(Image.open(path)).astype(np.float32)
  al=a[...,3];soft=al<250
  al[soft]=np.floor(np.clip(al[soft]-12,0,None)*1.05*mask[soft]/4)*4;a[...,3]=al
  return a.astype(np.uint8)
jobs=[]
for v in V:
  for i in range(36):
    jobs.append((v,2*i,f'{SRC}/{v}/{i:03d}.png'))
    if os.path.exists(f'{SRC}/h_{v}/{i:03d}.png'): jobs.append((v,2*i+1,f'{SRC}/h_{v}/{i:03d}.png'))
for i in range(16): jobs.append(('drain',i,f'{SRC}/drain/{i:03d}.png'))
arrs={}
box=[640,640,0,0]
for v,i,p in jobs:
  try: a=prep(p)
  except Exception as e: print('skip',p,e); continue
  arrs[(v,i)]=a
  ys,xs=np.where(a[...,3]>4)
  box=[min(box[0],xs.min()),min(box[1],ys.min()),max(box[2],xs.max()+1),max(box[3],ys.max()+1)]
x0,y0,x1,y1=[int(b) for b in box];x0-=x0%2;y0-=y0%2
print('box',x0,y0,x1,y1)
shutil.rmtree(DST,ignore_errors=True)
tot=0;full=all(os.path.exists(f'{SRC}/h_{v}/035.png') for v in V)
for (v,i),a in arrs.items():
  os.makedirs(f'{DST}/{v}',exist_ok=True)
  out=f'{DST}/{v}/{i:03d}.webp'
  Image.fromarray(a).crop((x0,y0,x1,y1)).save(out,'WEBP',quality=72,method=6,alpha_quality=100)
  tot+=os.path.getsize(out)
json.dump({'w':x1-x0,'h':y1-y0,'ax':round(320-x0,1),'ay':round(322.3-y0,1),'unit':169.7,'frames':72,'drain':16},open(f'{DST}/manifest.json','w'))
print('frames',len(arrs),'full72',full,'total KB',tot//1024)
