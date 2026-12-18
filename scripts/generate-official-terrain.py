"""Build numeric terrain data from the author's zone and relief references.
Usage: python3 scripts/generate-official-terrain.py ZONE.webp RELIEF.webp
Requires Pillow, numpy, scipy for this offline build only.
"""
import base64
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, binary_closing, binary_opening, binary_fill_holes, label, map_coordinates

SIZE=257
# Original zoning palette: water, external, natural boundary, industry,
# residential, urban, park, grass, skate, special, cemetery, amusement, beach, roads.
palette=np.array([
    [0,162,232],[127,127,127],[0,0,0],[62,62,76],[187,122,86],
    [255,255,255],[34,177,76],[180,230,29],[180,238,149],
    [150,150,180],[113,146,190],[245,106,250],[255,201,14],
    [63,72,204],[237,28,36]
],dtype=np.float32)
zone=np.array(Image.open(sys.argv[1]).convert('RGB'),dtype=np.float32)
h,w=zone.shape[:2]
# Nearest known color tolerates WebP antialiasing. Remove road ink first.
def classify(rgb,pal):
    flat=rgb.reshape(-1,3)
    return np.concatenate([np.argmin(((piece[:,None,:]-pal[None,:,:])**2).sum(axis=2),axis=1)
        for piece in np.array_split(flat,max(1,len(flat)//25000))]).reshape(rgb.shape[:2])
classes=classify(zone,palette)
roads=classes>=13
nearest=distance_transform_edt(roads,return_distances=False,return_indices=True)
classes=classes[tuple(nearest)]
water=classes==0
# Undo narrow interruptions where drawn bridges cross the canal.
# A 20-pixel north/south closing reconnects only the original canal area.
closed=binary_closing(water,structure=np.ones((21,1),dtype=bool))
xx=np.arange(w)[None,:]/w
yy=np.arange(h)[:,None]/h
water |= closed & (xx>.265)&(xx<.345)&(yy>.23)&(yy<.87)
# Gray compression fringes along roads must not become mountains.
raw_external=classes==1
external=binary_closing(binary_opening(raw_external,structure=np.ones((5,5))),structure=np.ones((19,19)),border_value=1)
labels,_=label(external)
# Only substantial components touching the top or right boundary.
keys,counts=np.unique(labels,return_counts=True)
large=keys[(counts>1500)&(keys!=0)]
external=np.isin(labels,large)&~water
external=binary_fill_holes(external)&~water
natural=classes==2
dist_external=distance_transform_edt(~external)
dist_water=distance_transform_edt(~water)
mountain=external | (natural & (dist_external < dist_water+7))
# Original outline takes precedence over the stylized coastline.
rock=natural & ~mountain
sand=classes==12
# Read the elevation reference, not its road ink or overlaid water.
rel=np.array(Image.open(sys.argv[2]).convert('RGB').resize((w,h),Image.Resampling.BILINEAR),dtype=np.float32)
relpal=np.array([
    [175,213,226],[179,224,205],[195,226,194],[215,235,193],
    [230,235,172],[250,232,164],[243,215,158],[233,201,151],
    [213,180,135],[195,160,115],[177,138,109],[149,113,97],[43,43,43]
],dtype=np.float32)
# Metres are provisional calibration bands, continuous below.
levels=np.array([2,4,10,18,32,48,64,82,108,135,160,185,220],dtype=float)
r,g,b=rel.transpose(2,0,1)
# White lane ink, blue-gray avenues, and actual water are not elevation.
ink=((r>218)&(g>218)&(b>218)) | ((b>r+5)&(b>g-3)) | water
# The first palette entry is a near-shore transition, not ocean.
ink &= ~((g>r+22)&(g>b+4))
rl=classify(rel,relpal)
heights=levels[rl]
idx=distance_transform_edt(ink,return_distances=False,return_indices=True)
heights=heights[tuple(idx)]
# Smooth the removed road ink and the altitude bands, not the coastline.
heights=gaussian_filter(heights,3.0)
# Transition into the inaccessible mountains smoothly rather than
# imposing a sudden cliff at their administrative boundary.
weight=gaussian_filter(mountain.astype(float),12)
heights=heights*(1-weight)+225*weight
heights=gaussian_filter(heights,2.5)
heights=np.clip(heights,2,230)
# Signed distance gives a continuous shoreline: sand/soil slopes and a
# slightly steeper rocky coast. All hydrology comes from the original map.
signed=distance_transform_edt(~water)-distance_transform_edt(water)
signed=gaussian_filter(signed,0.9)
m_per_px=8000/(w-1)
land=np.minimum(heights,np.maximum(0,signed)*m_per_px*np.where(rock,.32,.18))
land=np.where(sand,np.minimum(land,7),land)
ocean=-np.minimum(18,np.maximum(0,-signed)*m_per_px*.18)
elev=np.where(signed>=0,land,ocean)
# World is square; preserve the drawing's aspect ratio and center vertically.
# Padding to the north extends the external mountainous land, to the south sea.
zs=np.linspace(-4000,4000,SIZE)
xs=np.linspace(0,w-1,SIZE)
ys=(zs/(8000/(w-1))+(h-1)/2)
X,Y=np.meshgrid(xs,ys)
coords=np.array([Y,X])
height_grid=map_coordinates(elev,coords,order=1,mode='nearest')
def sample(mask):
    return map_coordinates(mask.astype(np.float32),coords,order=0,mode='nearest')>.5
water_grid=height_grid<0
mount_grid=sample(mountain)
rock_grid=sample(rock)
sand_grid=sample(sand)
# biome codes: 0 sea, 1 soil, 2 beach, 3 rock, 4 inaccessible mountains.
biome=np.ones((SIZE,SIZE),dtype=np.uint8)
biome[sand_grid]=2
biome[rock_grid]=3
biome[mount_grid]=4
biome[water_grid]=0
# 8-bit altitude in metres, encoded with offset +20, range -20..234.
encoded=np.clip(np.rint(height_grid)+20,0,255).astype(np.uint8)
def rle(values):
    out=bytearray()
    a=values.ravel()
    start=0
    while start<len(a):
        end=start+1
        while end<len(a) and end-start<255 and a[end]==a[start]:
            end+=1
        out.extend((end-start,int(a[start])))
        start=end
    return base64.b64encode(out).decode('ascii')
height_text=rle(encoded)
biome_text=rle(biome)
out=Path('src/official-terrain-data.js')
# Chunk long strings for a readable source file and connector limits.
def js_string(s):
    return '\n  + '.join(repr(s[i:i+120]) for i in range(0,len(s),120))
out.write_text('// Generated numeric data; source images remain the design references.\n'
    'export const GRID_SIZE = '+str(SIZE)+';\n'
    'export const HEIGHT_RLE = '+js_string(height_text)+';\n'
    'export const BIOME_RLE = '+js_string(biome_text)+';\n')
print(f'{out}: {out.stat().st_size} bytes, grid {SIZE}², min/max {height_grid.min():.1f}/{height_grid.max():.1f} m')
# QA-only preview: rendering numeric terrain, not an input image.
colors=np.array([[70,150,192],[130,166,120],[221,200,145],[118,124,110],[100,104,100]],dtype=float)
preview=colors[biome]
shade=np.clip((height_grid+20)/250,0,1)
preview=preview*(.99-.30*shade[:,:,None])+25*shade[:,:,None]
Image.fromarray(preview.astype(np.uint8)).save('/tmp/buzun-terrain-preview.png')
