"""Offline, occlusion-aware bidirectional flow interpolation for disc turntables.

The original Blender renders remain the endpoints. Flow is calculated on
premultiplied luminance, and RGBA is warped in premultiplied form to avoid
dark transparent edges. Requires NumPy, SciPy and Pillow.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from PIL import Image

def rgb_luma(rgba):
    a=rgba[...,3]/255.
    return ((rgba[...,0]*.27+rgba[...,1]*.55+rgba[...,2]*.18)*a+14*(1-a))/255.

def resize_field(f,shape):
    return zoom(f,(shape[0]/f.shape[0],shape[1]/f.shape[1]),order=1,prefilter=False)[:shape[0],:shape[1]]

def optical_flow(a,b):
    # Dense, coarse-to-fine regularized Lucas-Kanade. Lower-resolution
    # correspondence is sufficiently accurate for the small angle steps.
    h,w=a.shape
    pyramid=[]
    for factor in (0.125,0.25,0.5):
        shape=(round(h*factor),round(w*factor))
        pyramid.append((resize_field(gaussian_filter(a,1/factor*.25),shape), resize_field(gaussian_filter(b,1/factor*.25),shape)))
    u=v=None
    for first,second in pyramid:
        shape=first.shape
        yy,xx=np.indices(shape,dtype=np.float32)
        if u is None:
            u=np.zeros(shape,np.float32);v=u.copy()
        else:
            hu,wu=u.shape
            u=resize_field(u,shape)*shape[1]/wu
            v=resize_field(v,shape)*shape[0]/hu
        gy,gx=np.gradient(second)
        for _ in range(5):
            coords=np.array([yy+v,xx+u])
            warped=map_coordinates(second,coords,order=1,mode='nearest',prefilter=False)
            ix=map_coordinates(gx,coords,order=1,mode='nearest',prefilter=False)
            iy=map_coordinates(gy,coords,order=1,mode='nearest',prefilter=False)
            it=first-warped
            weight=1/(1+(it/.085)**2)
            g=lambda z:gaussian_filter(z,2.0)
            xxv=g(weight*ix*ix)+.00012; yyv=g(weight*iy*iy)+.00012; xy=g(weight*ix*iy)
            vx=g(weight*ix*it);vy=g(weight*iy*it);det=xxv*yyv-xy*xy
            du=np.clip((yyv*vx-xy*vy)/det,-3,3);dv=np.clip((xxv*vy-xy*vx)/det,-3,3)
            u=gaussian_filter(u+du,.85);v=gaussian_filter(v+dv,.85)
    return resize_field(u,(h,w))*w/u.shape[1], resize_field(v,(h,w))*h/v.shape[0]

def interpolate(a,b,ts=(1/3,2/3)):
    h,w=a.shape[:2]
    l1,l2=rgb_luma(a),rgb_luma(b)
    fx,fy=optical_flow(l1,l2);bx,by=optical_flow(l2,l1)
    yy,xx=np.indices((h,w),dtype=np.float32)
    def premult(p):
        p=p.astype(np.float32)/255.;p[...,:3]*=p[...,3:4];return p
    a,b=premult(a),premult(b)
    def warp(img,u,v,t):
        # The inverse map is refined twice using the source-space flow.
        x=xx-t*u;y=yy-t*v
        for _ in range(2):
            x=xx-t*map_coordinates(u,[y,x],order=1,mode='nearest',prefilter=False)
            y=yy-t*map_coordinates(v,[y,x],order=1,mode='nearest',prefilter=False)
        return np.stack([map_coordinates(img[...,k],[y,x],order=1,mode='constant',cval=0,prefilter=False) for k in range(4)],axis=-1)
    for t in ts:
        wa=warp(a,fx,fy,t);wb=warp(b,bx,by,1-t)
        out=(1-t)*wa+t*wb
        # Reduce double silhouettes at disocclusion edges by favouring the
        # most visible warped source rather than averaging empty and solid.
        aa,ab=wa[...,3],wb[...,3]
        edge=np.abs(aa-ab)
        keep=np.where((aa>=ab)[...,None],wa,wb)
        blend=np.clip((edge-.22)/.65,0,.60)[...,None]
        out=out*(1-blend)+keep*blend
        out[...,:3]/=np.maximum(out[...,3:4],1e-5)
        yield np.uint8(np.clip(out*255+.5,0,255))

if __name__=='__main__':
    import sys
    p=Image.open(sys.argv[1]).convert('RGBA');w,h=600,450
    a=np.asarray(p.crop((0,0,w,h)));b=np.asarray(p.crop((w,0,2*w,h)))
    result=Image.new('RGBA',(4*w,h))
    for i,f in enumerate([a,*interpolate(a,b),b]):result.paste(Image.fromarray(f),(i*w,0))
    result.save('/tmp/ivd-motion-test.png')
