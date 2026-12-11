# Textura hladiny: káva / matcha s mléčným srdcem bez švu (měkké okraje jako skutečná pěna).
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter
S=1024
def heart_mask(scale=1.0, dy=0.0):
  im=Image.new('L',(S*2,S*2),0);d=ImageDraw.Draw(im)
  t=np.linspace(0,2*np.pi,2000)
  x=16*np.sin(t)**3; y=-(13*np.cos(t)-5*np.cos(2*t)-2*np.cos(3*t)-np.cos(4*t))
  k=S*0.0165*scale*2
  pts=[(S+xx*k, S+(yy+1.5+dy)*k) for xx,yy in zip(x,y)]
  d.polygon(pts,fill=255)
  return im.resize((S,S),Image.LANCZOS)
def make(base,crema,foam,out):
  yy,xx=np.mgrid[0:S,0:S];r=np.sqrt((xx-S/2)**2+(yy-S/2)**2)/(S/2)
  # crema: světlejší ke kraji, tmavší ve středu, jemný šum
  rng=np.random.default_rng(3);n=np.array(Image.fromarray((rng.random((S//8,S//8))*255).astype(np.uint8)).resize((S,S),Image.BICUBIC))/255
  t=np.clip((r-0.15)/0.8,0,1)[...,None]
  col=np.array(base)*(1-t)+np.array(crema)*t
  col=col*(0.98+0.04*n[...,None])
  # srdce: měkký okraj + světlé jádro
  m=np.array(heart_mask().filter(ImageFilter.GaussianBlur(4)))/255.
  m2=np.array(heart_mask(0.62,1.2).filter(ImageFilter.GaussianBlur(18)))/255.
  f=np.array(foam)
  col=col*(1-m[...,None])+f*m[...,None]
  col=col*(1-0.25*m2[...,None])+np.minimum(f*1.04,255)*0.25*m2[...,None]
  # okraj mimo šálek tmavý
  col[r>1]=np.array(base)*0.7
  Image.fromarray(np.clip(col,0,255).astype(np.uint8)).save(out)
make((62,34,18),(112,66,38),(242,232,214),'/tmp/blend/latte.png')
make((66,92,36),(110,134,60),(244,241,226),'/tmp/blend/matcha.png')
