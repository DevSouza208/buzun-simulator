"""Local, invertible map projection to narrow the author's canal.
Coordinates are pixels of the original 960 x 656 zoning reference.
Both road banks move; other districts and the island stay in place.
"""
import numpy as np

# Approximate centers of the two EXISTING longitudinal road corridors.
Y=np.array([155,179,192,198,240,280,310,350,380,430,465,490,510,535,555,585])
W=np.array([256,256,257,254,252,256,256,261,261,266,264,265,263,263,264,264])
E=np.array([292,292,292,292,297,297,302,305,304,304,308,313,309,304,302,302])
def warp_x(x,y,inverse=False):
    x=np.asarray(x,dtype=float);y=np.asarray(y,dtype=float)
    w=np.interp(y,Y,W);e=np.interp(y,Y,E)
    t=np.clip((y-165)/35,0,1)*np.clip((582-y)/27,0,1)
    t=t*t*(3-2*t)
    shift=np.maximum(0,e-w-12)*.5*t
    l=w-66;r=e+66
    a=w+shift;b=e-shift
    if inverse:
        return np.where(x<l,x,np.where(x<a,l+(x-l)*(w-l)/(a-l),np.where(x<b,w+(x-a)*(e-w)/(b-a),np.where(x<r,e+(x-b)*(r-e)/(r-b),x))))
    return np.where(x<l,x,np.where(x<w,l+(x-l)*(a-l)/(w-l),np.where(x<e,a+(x-w)*(b-a)/(e-w),np.where(x<r,b+(x-e)*(r-b)/(r-e),x))))

def warp_points(points):
    return [[round(float(warp_x(x,y)),3),y] for x,y in points]
