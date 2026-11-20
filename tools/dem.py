import gzip, numpy as np, math, sys
from PIL import Image
D='/home/claude/data/'
def load(n):
    a=np.frombuffer(gzip.open(D+n).read(),dtype='>i2').reshape(3601,3601).astype(np.float32)
    return a
w17=load('N32W017.hgt.gz')  # lon -17..-16, lat 32..33 ; row0 = north (33)
w18=load('N32W018.hgt.gz')  # lon -18..-17
full=np.concatenate([w18[:,:-1],w17],axis=1)  # lon -18..-16, 7201 cols
full[full<-1000]=0
lonMin,lonMax,latMin,latMax=-17.30,-16.62,32.60,32.90
c0=int(round((lonMin+18)*3600)); c1=int(round((lonMax+18)*3600))
r0=int(round((33-latMax)*3600)); r1=int(round((33-latMin)*3600))
crop=full[r0:r1+1,c0:c1+1]
print('crop',crop.shape,crop.min(),crop.max())
W,H=1024,536
im=Image.fromarray(crop,mode='F').resize((W,H),Image.BOX)
h=np.array(im)
land=h>0.5
try:
    from scipy import ndimage
    dist=ndimage.distance_transform_edt(~land)
    h=ndimage.gaussian_filter(h,0.6)*land + h*(~land)
except Exception as e:
    print('no scipy',e); sys.exit(1)
kmW=(lonMax-lonMin)*111.32*math.cos(math.radians(32.75)); kmH=(latMax-latMin)*110.9
px=kmW*1000/(W-1)
sea=-np.minimum(dist*px*0.06,140)
h=np.where(land,np.maximum(h,0.6),sea)
print('kmW,kmH,px',kmW,kmH,px,'max',h.max(),'land frac',land.mean())
v=np.clip(np.round((h+200)*20),0,65535).astype(np.uint16)
rgb=np.zeros((H,W,3),np.uint8); rgb[...,0]=v>>8; rgb[...,1]=v&255
Image.fromarray(rgb).save('/home/claude/secsim/madeira_height.png',optimize=True)
# preview
p=(np.clip(h,0,1862)/1862*255).astype(np.uint8)
Image.fromarray(p).save('/home/claude/tools/preview.png')
