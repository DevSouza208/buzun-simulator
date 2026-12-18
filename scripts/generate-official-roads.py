"""Vectorize the colored road centerlines in the original zone map.
Python/Pillow/numpy/scipy only for offline authoring; JS consumes the graph.
"""
from pathlib import Path
import sys,json
from canal_layout import warp_points
from collections import deque
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import binary_closing, label, distance_transform_edt

img=np.array(Image.open(sys.argv[1]).convert('RGB'),dtype=np.int16)
h,w=img.shape[:2]
r,g,b=img.transpose(2,0,1)
arterial=(b>g+60)&(b>r+65)&(r>18)&(g<130)
local=(r>150)&(r>g+85)&(r>b+85)&(g<115)
mask=binary_closing(arterial|local,structure=np.ones((3,3),bool))
# retain endpoints on the image border
mask|=arterial|local
# Zhang-Suen thinning without an additional image-processing dependency.
a=np.pad(mask,1)
def around(a):
    return [a[:-2,1:-1],a[:-2,2:],a[1:-1,2:],a[2:,2:],a[2:,1:-1],a[2:,:-2],a[1:-1,:-2],a[:-2,:-2]]
while True:
    change=0
    for phase in [0,1]:
        p=around(a)
        total=np.sum(p,axis=0)
        transitions=np.sum([(~p[i])&p[(i+1)%8] for i in range(8)],axis=0)
        c=a[1:-1,1:-1]
        if phase==0: protected=(p[0]&p[2]&p[4])|(p[2]&p[4]&p[6])
        else: protected=(p[0]&p[2]&p[6])|(p[0]&p[4]&p[6])
        delete=c&(total>=2)&(total<=6)&(transitions==1)&~protected
        change+=np.count_nonzero(delete);c[delete]=False
    if not change:break
sk=a[1:-1,1:-1]
pixels=set(map(tuple,np.argwhere(sk)))
def neighbors(p):
    y,x=p
    out=[]
    for dy,dx in [(0,1),(1,0),(0,-1),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)]:
        q=(y+dy,x+dx)
        if q not in pixels:continue
        # Diagonal only if not already connected through an orthogonal pixel.
        if dy and dx and ((y+dy,x) in pixels or (y,x+dx) in pixels):continue
        out.append(q)
    return out
# Remove very short medial-axis spurs (not mapped dead-end streets).
for _ in range(4):
    remove=set()
    for p in pixels:
        ns=neighbors(p)
        if len(ns)!=1:continue
        path=[p];prev=p;cur=ns[0]
        while len(neighbors(cur))==2 and len(path)<5:
            path.append(cur);n=[q for q in neighbors(cur) if q!=prev];prev,cur=cur,n[0]
        if len(path)<5 and len(neighbors(cur))>2:remove.update(path)
    if not remove:break
    pixels-=remove
# Combine adjacent junction pixels to a shared position.
raw=set(p for p in pixels if len(neighbors(p))!=2)
unseen=set(raw); groups=[]
while unseen:
    p=min(unseen);unseen.remove(p);group=[p];q=[p]
    while q:
        v=q.pop()
        for n in neighbors(v):
            if n in unseen: unseen.remove(n);group.append(n);q.append(n)
    groups.append(group)
groups.sort(key=lambda g:min(g))
node_of={p:i for i,g in enumerate(groups) for p in g}
nodes=[(sum(x for y,x in g)/len(g),sum(y for y,x in g)/len(g)) for g in groups]
# Trace maximal non-branching paths.
visited=set()
def link(p,q):return tuple(sorted((p,q)))
edges=[]
for i,group in enumerate(groups):
    for p in group:
        for n in neighbors(p):
            if node_of.get(n)==i or link(p,n) in visited:continue
            path=[p,n];visited.add(link(p,n)); prev,cur=p,n
            while cur not in node_of:
                cand=[q for q in neighbors(cur) if q!=prev]
                if len(cand)!=1:break
                nex=cand[0]
                if link(cur,nex) in visited:break
                visited.add(link(cur,nex));path.append(nex);prev,cur=cur,nex
            if cur in node_of and node_of[cur]!=i:
                edges.append((i,node_of[cur],path))
# Ramer Douglas Peucker with fixed endpoints; smooth corners later in JS.
def simplify(points,eps=1.25):
    pts=np.asarray(points,float)
    if len(pts)<=2:return pts
    diff=pts[-1]-pts[0]
    if np.dot(diff,diff)==0:return pts[[0,-1]]
    t=np.clip((pts-pts[0])@diff/np.dot(diff,diff),0,1)
    d=np.linalg.norm(pts-(pts[0]+t[:,None]*diff),axis=1)
    i=int(np.argmax(d))
    return np.vstack([simplify(pts[:i+1],eps)[:-1],simplify(pts[i:],eps)]) if d[i]>eps else pts[[0,-1]]
# Road hierarchy is based on ink near the edge interior, not junction width.
da=distance_transform_edt(~arterial);dl=distance_transform_edt(~local)
road_data=[]
for i,j,path in edges:
    pts=np.array([nodes[i],*[(x,y) for y,x in path[1:-1]],nodes[j]],float)
    length=np.linalg.norm(np.diff(pts,axis=0),axis=1).sum()
    if length<2:continue
    votes=[da[y,x]<=dl[y,x] for y,x in path]
    kind='avenue' if np.mean(votes)>.55 else 'local'
    points=simplify(pts,1.1)
    road_data.append({'a':i,'b':j,'kind':kind,'points':[[round(float(x),2),round(float(y),2)] for x,y in points]})
# Remove tiny isolated components, then renumber nodes for stable graph.
adj={}
for e in road_data:
    adj.setdefault(e['a'],set()).add(e['b']);adj.setdefault(e['b'],set()).add(e['a'])
seen=set();comps=[]
for v in sorted(adj):
    if v in seen:continue
    todo=[v];seen.add(v);comp=[]
    while todo:
        a=todo.pop();comp.append(a)
        for b in adj[a]:
            if b not in seen:seen.add(b);todo.append(b)
    comps.append(comp)
keep=set(max(comps,key=len))
road_data=[e for e in road_data if e['a'] in keep and e['b'] in keep]
ids={old:i for i,old in enumerate(sorted(keep))}
for e in road_data:
    e['a'],e['b']=ids[e['a']],ids[e['b']]
node_data=[[round(nodes[old][0],2),round(nodes[old][1],2)] for old in sorted(keep)]
# Thick painted crossings sometimes skeletonize as two adjacent T nodes.
# Merge intersection nodes separated by less than 6.5 source pixels,
# without removing genuine dead ends or long connecting roads.
degree=[0]*len(node_data)
for e in road_data:
    degree[e['a']]+=1;degree[e['b']]+=1
parent=list(range(len(node_data)))
def root(i):
    while parent[i]!=i:
        parent[i]=parent[parent[i]];i=parent[i]
    return i
for e in road_data:
    a,b=e['a'],e['b']
    length=np.linalg.norm(np.diff(np.asarray(e['points']),axis=0),axis=1).sum()
    if degree[a]>=3 and degree[b]>=3 and length<6.5:
        parent[root(b)]=root(a)
components={}
for i in range(len(node_data)):components.setdefault(root(i),[]).append(i)
ids={old:new for new,group in enumerate(components.values()) for old in group}
node_data=[[round(float(v),2) for v in np.mean([node_data[i] for i in group],axis=0)] for group in components.values()]
merged=[]
for e in road_data:
    a,b=ids[e['a']],ids[e['b']]
    if a==b:continue
    pts=[node_data[a],*e['points'][1:-1],node_data[b]]
    pts=[p for i,p in enumerate(pts) if not i or np.linalg.norm(np.asarray(p)-pts[i-1])>.1]
    if len(pts)>=2:merged.append({'a':a,'b':b,'kind':e['kind'],'points':pts})
road_data=merged
# Local canal compression also applies to the terrain and zoning rasters.
node_data=warp_points(node_data)
for e in road_data:e["points"]=warp_points(e["points"])
# Preserve arterial continuity when it has been split by intersection ink.
out=Path('src/official-road-data.js')
out.write_text('// Centerlines digitized from the original zoning reference; pixel coordinates.\n'
    'export const ROAD_SOURCE_SIZE = '+json.dumps([w,h])+';\n'
    'export const ROAD_NODES = '+json.dumps(node_data,separators=(',',':'))+';\n'
    'export const ROAD_EDGES = [\n'+',\n'.join(json.dumps(e,separators=(',',':')) for e in road_data)+'\n];\n')
print('nodes',len(node_data),'edges',len(road_data),'components',list(map(len,comps)),'arterials',sum(e['kind']=='avenue' for e in road_data))
preview=Image.new('RGB',(w,h),'#e9ede4');draw=ImageDraw.Draw(preview)
for e in road_data:
    draw.line([tuple(p) for p in e['points']],fill='#3b54bb' if e['kind']=='avenue' else '#c8423f',width=3 if e['kind']=='avenue' else 2)
for x,y in node_data:draw.ellipse((x-2,y-2,x+2,y+2),fill='#28332e')
preview.save('/tmp/buzun-road-graph.png')
