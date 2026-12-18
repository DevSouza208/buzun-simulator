"""Offline urban landform and zoning. Roads (v0.0.22 profiles) are anchors.
Usage: python scripts/generate-official-urban.py path/to/zone.webp
The output is a compact 257² control grid, not a world full of meshes.
"""
import base64,json,subprocess,sys
from canal_layout import warp_x
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter,distance_transform_edt,map_coordinates, label,binary_dilation,median_filter
N=257
MAP_SIZE=6000
HALF=MAP_SIZE/2
STEP=MAP_SIZE/(N-1)
palette=np.array([[0,162,232],[127,127,127],[0,0,0],[62,62,76],[187,122,86],[255,255,255],[34,177,76],[180,230,29],[180,238,149],[150,150,180],[113,146,190],[245,106,250],[255,201,14],[63,72,204],[237,28,36]],dtype=np.float32)
im=np.array(Image.open(sys.argv[1]).convert('RGB'),dtype=np.float32)
h,w=im.shape[:2];flat=im.reshape(-1,3)
distances=((flat[:,None,:]-palette[None,:,:])**2).sum(2)
classes=np.argmin(distances,axis=1).reshape(h,w)
confidence=np.min(distances,axis=1).reshape(h,w)
# The drawn road strokes are tens of metres wide in map scale, unlike
# the actual roads. Include their WebP antialiasing fringe; otherwise the
# red/white edge is misread as residential and purple/white as cemetery.
r,g,b=im.transpose(2,0,1)
ink=((r>150)&(r>g+85)&(r>b+85)&(g<115))|((b>g+60)&(b>r+65)&(r>18)&(g<130))
unknown=(classes>=13)|binary_dilation(ink,iterations=3)|(confidence>40**2)
nearest=distance_transform_edt(unknown,return_distances=False,return_indices=True)
classes=classes[tuple(nearest)]
# A small mode pass removes compression flecks without expanding reserved
# regions. Apply mode by class, not a numeric median of arbitrary IDs.
from scipy.ndimage import uniform_filter
scores=np.stack([uniform_filter((classes==k).astype(float),size=5) for k in range(13)])
classes=np.argmax(scores,axis=0)
x=np.linspace(0,w-1,N);z=np.linspace(-HALF,HALF,N)/(MAP_SIZE/(w-1))+(h-1)/2
X,Z=np.meshgrid(x,z)
zone=map_coordinates(classes.astype(float),[Z,warp_x(X,Z,inverse=True)],order=0,mode='nearest').astype(np.uint8)
# The road grades are the authoritative elevations, not re-derived from the image.
script="""
import {createOfficialNetwork} from './src/official-roads.js';
import {officialElevation,officialBiome,MAP_SIZE,HALF_MAP,HEIGHT_SAMPLE_SPACING} from './src/official-map.js';
const n=createOfficialNetwork({infill:process.env.BASE_ONLY!=='1'}),height=[],biome=[];
for(let z=0;z<257;z++)for(let x=0;x<257;x++){height.push(officialElevation(x*HEIGHT_SAMPLE_SPACING-HALF_MAP,z*HEIGHT_SAMPLE_SPACING-HALF_MAP));biome.push(officialBiome(x*HEIGHT_SAMPLE_SPACING-HALF_MAP,z*HEIGHT_SAMPLE_SPACING-HALF_MAP));}
console.log(JSON.stringify({height,biome,points:n.roads.flatMap(r=>r.samples.map(p=>[p.x,p.z,p.y]))}));
"""
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',script]))
raw=np.array(data['height']).reshape(N,N);biome=np.array(data['biome']).reshape(N,N)
zone[biome==0]=0;zone[biome==4]=1
zone[biome==2]=12;zone[biome==3]=2
# Treat landmasses separately, to avoid smoothing an island through the sea.
land=raw>0;components,num=label(land)
sum_y=np.zeros((N,N));count=np.zeros((N,N))
for x,z,y in data['points']:
    i=int(round((x+HALF)/STEP));j=int(round((z+HALF)/STEP))
    if 0<=i<N and 0<=j<N and land[j,i] and biome[j,i]!=4:
        sum_y[j,i]+=y;count[j,i]+=1
# Reduce small-scale natural residuals by 30%, then let the streets
# determine the urban ground; no alteration of the road centerline itself.
natural=(.7*raw+.3*gaussian_filter(raw,2.5))
result=natural.copy()
urban=(zone==3)|(zone==4)|(zone==5)
for component in range(1,num+1):
    mask=components==component
    if not np.any(count[mask]):continue
    c=count*mask;s=sum_y*mask
    dist=distance_transform_edt(c==0)*STEP
    def field(sigma):
        weight=gaussian_filter(c,sigma)
        return gaussian_filter(s,sigma)/np.maximum(1e-9,weight)
    near=field(1.8);far=field(5.5)
    blend=np.clip((dist-32)/140,0,1);blend=blend*blend*(3-2*blend)
    anchor=near*(1-blend)+far*blend
    # Road-guided infill within urban blocks; parklands retain more nature.
    influence=np.exp(-(dist/550)**2)*np.where(urban,.96,.68)
    influence*=np.where(biome==4,0,1)
    # Natural beach/mountain and ocean boundaries remain intact.
    influence*=np.where((biome==2)|(biome==3),.15,1)
    proposed=natural*(1-influence)+anchor*influence
    result[mask]=proposed[mask]
result=np.where(raw<=0,raw,np.maximum(.2,result))
result=np.where(biome==4,raw,result)
# Prevent tall banks at the actual shoreline.
f=np.clip(raw/5,0,1);f=f*f*(3-2*f)
result=raw*(1-f)+result*f
encoded=np.clip(np.rint(result)+20,0,255).astype(np.uint8)
def rle(arr):
    a=arr.ravel();out=bytearray();start=0
    while start<len(a):
        end=start+1
        while end<len(a) and end-start<255 and a[end]==a[start]:end+=1
        out.extend((end-start,int(a[start])));start=end
    return base64.b64encode(out).decode('ascii')
def js_string(s):return '\n  + '.join(repr(s[i:i+120]) for i in range(0,len(s),120))
out=Path('src/official-urban-data.js')
out.write_text('// Generated from original zoning + road centerline elevations.\nexport const URBAN_GRID_SIZE = 257;\nexport const URBAN_HEIGHT_RLE = '+js_string(rle(encoded))+';\nexport const URBAN_ZONE_RLE = '+js_string(rle(zone))+';\n')
print('urban grid',out.stat().st_size,'bytes; zone counts',dict(zip(*np.unique(zone,return_counts=True))))
