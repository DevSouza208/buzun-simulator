"""Build numeric terrain data from the author's zone and relief references.
Usage: python3 scripts/generate-official-terrain.py ZONE.webp RELIEF.webp
Requires Pillow, numpy, scipy for this offline build only.
"""
import base64
import sys, json, subprocess
from canal_layout import warp_x
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, binary_closing, binary_opening, binary_fill_holes, label, map_coordinates

SIZE=257
MAP_SIZE=6000
COAST_SIZE=2049
HALF=MAP_SIZE/2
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
# Road ink and compression fringes must not count as dry land.
r,g,b=zone.transpose(2,0,1)
roads=(classes>=13)|(((r>150)&(r>g+85)&(r>b+85)&(g<115))|((b>g+60)&(b>r+65)&(r>18)&(g<130)))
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
# Reconcile the drawn thick road strokes with real metric road widths.
# Explicit waterfront reaches follow the author's canal and southern orla.
# Draw wet and dry bands at fine resolution; bridges crossing the canal
# are deliberately NOT included in these longitudinal bank corridors.
fine_step=MAP_SIZE/(COAST_SIZE-1)
m_per_px=MAP_SIZE/(w-1)
fine_coords=np.meshgrid(np.linspace(0,w-1,COAST_SIZE),np.linspace(-HALF,HALF,COAST_SIZE)/m_per_px+(h-1)/2)
def fine_sample(mask):
    return map_coordinates(mask.astype(np.uint8),[fine_coords[1],warp_x(fine_coords[0],fine_coords[1],inverse=True)],order=0,mode='nearest')
wet=Image.fromarray(fine_sample(water)*255)
sand_f=Image.fromarray(fine_sample(sand)*255)
wetdraw=ImageDraw.Draw(wet);sanddraw=ImageDraw.Draw(sand_f)
edges=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {ROAD_EDGES} from './src/official-road-data.js'; console.log(JSON.stringify(ROAD_EDGES))"]))
# The gap 44->47 at the canal is an unusually short connector in the trace.
west={26,35,66,72,93,106,147,212,234}
east={42,64,81,97,116,135,149,188,202,213,215,243}
beach_roads={230,248,258,259,261,262,263}
def path_points(edge):
    points=np.array(edge['points'],float)
    points[:,0]=points[:,0]*m_per_px-HALF
    points[:,1]=(points[:,1]-(h-1)/2)*m_per_px
    raw=[points[0]]
    for i in range(1,len(points)-1):
        a,b,c=points[i-1:i+2];l=np.linalg.norm(b-a);r=np.linalg.norm(c-b)
        if min(l,r)<.1:continue
        trim=min(30,l*.35,r*.35);ent=b+(a-b)*trim/l;ex=b+(c-b)*trim/r
        raw.append(ent);n=max(2,int(np.ceil(trim/2)))
        for j in range(1,n+1):
            t=j/n;raw.append((1-t)**2*ent+2*t*(1-t)*b+t*t*ex)
    raw.append(points[-1]);dense=[raw[0]]
    for a,b in zip(raw,raw[1:]):
        l=np.linalg.norm(b-a)
        if l<.01:continue
        n=int(np.ceil(l/5))
        dense.extend(a+(b-a)*j/n for j in range(1,n+1))
    return np.array(dense)
def band(points,normals,left,right):
    a=points+normals*left;b=points+normals*right
    points=np.concatenate([a,b[::-1]])
    return [tuple(p) for p in ((points+HALF)/fine_step)]
strips=[]
original_water=np.asarray(wet)>127
def water_at(p):
    v=np.rint((p+HALF)/fine_step).astype(int)
    return 0<=v[0]<COAST_SIZE and 0<=v[1]<COAST_SIZE and original_water[v[1],v[0]]
for idx in sorted(west|east|beach_roads):
    edge=edges[idx];p=path_points(edge)
    tang=np.array([p[min(len(p)-1,i+1)]-p[max(0,i-1)] for i in range(len(p))])
    tang/=np.maximum(np.linalg.norm(tang,axis=1)[:,None],1e-9)
    normal=np.column_stack([-tang[:,1],tang[:,0]])
    # Choose a consistent side for the whole reach (no flipped normals at curves).
    beach=idx in beach_roads
    target=np.array([0,1]) if beach else np.array([1,0]) if idx in west else np.array([-1,0])
    if idx==230:target=np.array([-1,1])
    if np.mean(normal@target)<0:normal=-normal
    outer=12.7 if edge['kind']=='avenue' else 5.6
    shore=outer+(30 if beach else 5)
    strips.append((idx,beach,p,normal,outer,shore))
# The western coastal road also hugs the original black coast outline.
# Limit this adjustment to stretches demonstrably facing nearby ocean.
for idx in [27,142,176,185,174]:
    edge=edges[idx];p=path_points(edge)
    tang=np.array([p[min(len(p)-1,i+1)]-p[max(0,i-1)] for i in range(len(p))])
    tang/=np.maximum(np.linalg.norm(tang,axis=1)[:,None],1e-9)
    ns=np.column_stack([-tang[:,1],tang[:,0]])
    if np.mean(ns[:,0])*(1 if idx==174 else -1)<0:ns=-ns
    hits=[]
    for m,n in zip(p,ns):
        hit=next((d for d in range(15,151,3) if water_at(m+n*d)),None)
        hits.append(hit if hit is not None and abs(n[0])>.25 and not water_at(m) and not water_at(m-n*20) else 0)
    hits=np.array(hits,float)
    valid=hits>0
    # Ease back into the original coast at both ends of each contiguous
    # reach; no rectangular cuts or detached coastal scraps.
    weight=np.minimum(1,distance_transform_edt(valid)/9)
    outer=12.7;beach=idx==174;shore=outer+(30 if beach else 12)
    for k in range(len(p)-1):
        if not valid[k] or not valid[k+1]:continue
        old=hits[k:k+2]
        new=old-weight[k:k+2]*np.maximum(0,old-shore)
        left=p[k:k+2]+ns[k:k+2]*new[:,None]
        right=p[k:k+2]+ns[k:k+2]*(old+10)[:,None]
        poly=np.concatenate([left,right[::-1]])
        wetdraw.polygon([tuple(v) for v in ((poly+HALF)/fine_step)],fill=255)
        if beach:
            poly=np.concatenate([p[k:k+2]+ns[k:k+2]*outer,left[::-1]])
            sanddraw.polygon([tuple(v) for v in ((poly+HALF)/fine_step)],fill=255)
# Fill to the existing water source, never cut across the land toward the other bank.
for idx,beach,p,n,outer,shore in strips:
    wetdraw.polygon(band(p,n,shore,shore+(145 if beach or idx in [27,142,176,185] else 36)),fill=255)
for idx,beach,p,n,outer,shore in strips:
    wetdraw.polygon(band(p,n,-outer-3,shore),fill=0)
    if beach:
        sanddraw.polygon(band(p,n,outer,shore+3),fill=255)
    else:
        sanddraw.polygon(band(p,n,-outer-3,shore),fill=0)
# Remove small offshore slivers introduced by coastline rasterization,
# and smooth segment joins. The actual island and canal are retained.
fine_water=gaussian_filter((np.array(wet)>127).astype(np.float32),1.2)>.5
labels,n=label(~fine_water)
counts=np.bincount(labels.ravel())
fine_water|=(labels>0)&(counts[labels]<300)
fine_sand=(gaussian_filter((np.array(sand_f)>127).astype(np.float32),.9)>.5)&~fine_water
# Continuous, sub-grid shoreline; signed distance measured in metres and
# truncated away from shore. The high bit records the fine sand mask.
distance=(distance_transform_edt(~fine_water)-distance_transform_edt(fine_water))*fine_step
# Shift half a fine cell so the zero contour lies between land and water.
distance-=np.sign(distance)*fine_step*.5
coast=np.clip(np.rint(distance*2)+62,0,124).astype(np.uint8)|(fine_sand.astype(np.uint8)<<7)
# Sample the corrected water/sand for terrain height calibration.
source_x=(np.arange(w)*m_per_px)/fine_step
source_z=((np.arange(h)-(h-1)/2)*m_per_px+HALF)/fine_step
SX,SZ=np.meshgrid(source_x,source_z)
water=map_coordinates(fine_water.astype(np.uint8),[SZ,SX],order=0)>0
orig_y,orig_x=np.meshgrid(np.arange(h),np.arange(w),indexing='ij')
unwarp=[orig_y,warp_x(orig_x,orig_y,inverse=True)]
mountain=map_coordinates(mountain.astype(np.uint8),unwarp,order=0,mode='nearest')>0
rock=map_coordinates(rock.astype(np.uint8),unwarp,order=0,mode='nearest')>0
sand=map_coordinates(fine_sand.astype(np.uint8),[SZ,SX],order=0)>0
# Visual QA: exact coastline and fine beach band.
preview=np.full((*fine_water.shape,3),[127,167,116],dtype=np.uint8)
preview[fine_sand]=[230,207,141];preview[fine_water]=[70,150,192]
im=Image.fromarray(preview);draw=ImageDraw.Draw(im)
for e in edges:
    p=path_points(e);draw.line([tuple(x) for x in ((p+HALF)/fine_step)],fill='#41515c',width=max(2,round((20.4 if e['kind']=='avenue' else 7.2)/fine_step)))
im.resize((1000,1000)).save('/tmp/buzun-coast24.png')
# Read the elevation reference, not its road ink or overlaid water.
rel=np.array(Image.open(sys.argv[2]).convert('RGB').resize((w,h),Image.Resampling.BILINEAR),dtype=np.float32)
relpal=np.array([
    [175,213,226],[179,224,205],[195,226,194],[215,235,193],
    [230,235,172],[250,232,164],[243,215,158],[233,201,151],
    [213,180,135],[195,160,115],[177,138,109],[149,113,97],[43,43,43]
],dtype=np.float32)
# Metres are provisional calibration bands, continuous below.
levels=np.array([2,4,10,18,32,48,64,82,108,135,160,185,220],dtype=float)
rel=np.stack([map_coordinates(rel[:,:,i],unwarp,order=1,mode='nearest') for i in range(3)],axis=2)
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
m_per_px=MAP_SIZE/(w-1)
land=np.minimum(heights,np.maximum(0,signed)*m_per_px*np.where(rock,.32,.18))
land=np.where(sand,np.minimum(land,7),land)
ocean=-np.minimum(18,np.maximum(0,-signed)*m_per_px*.18)
elev=np.where(signed>=0,land,ocean)
# World is square; preserve the drawing's aspect ratio and center vertically.
# Padding to the north extends the external mountainous land, to the south sea.
zs=np.linspace(-HALF,HALF,SIZE)
xs=np.linspace(0,w-1,SIZE)
ys=(zs/(MAP_SIZE/(w-1))+(h-1)/2)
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

# Separate modules keep each upload small. Only a 4 MiB byte lattice is
# decoded; no extra mesh or scene is instantiated for the coast.
encoded_coast=rle(coast)
for stale in Path("src").glob("official-coast-data-[0-9]*.js"):stale.unlink()
parts=[]
for i in range(0,len(encoded_coast),36000):
    name='official-coast-data-'+str(len(parts))
    Path('src/'+name+'.js').write_text('// Generated shoreline data.\nexport default '+js_string(encoded_coast[i:i+36000])+';\n')
    parts.append(name)
Path('src/official-coast-data.js').write_text('\n'.join("import p"+str(i)+" from './"+p+".js';" for i,p in enumerate(parts))+'\nexport const COAST_SIZE = '+str(COAST_SIZE)+';\nexport const COAST_PARTS = ['+','.join('p'+str(i) for i in range(len(parts)))+'];\n')
print('coast bytes',len(encoded_coast),'parts',len(parts))
