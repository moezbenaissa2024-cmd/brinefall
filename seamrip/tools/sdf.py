"""Organic modelling: smooth SDF -> marching cubes -> decimate -> UV -> baked colour/normal/rough, auto skin weights."""
import numpy as np, math, json, sys, os
from numba import njit, prange
from skimage import measure
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..', '..', 'web', 'seamrip', 'assets')

@njit(cache=True,fastmath=True)
def h3(x,y,z):
    n=(x*374761393+y*668265263+z*1274126177)&0x7fffffff
    n=((n^(n>>13))*1103515245)&0x7fffffff
    return ((n^(n>>16))&0xffff)/65535.0
@njit(cache=True,fastmath=True)
def vn(x,y,z):
    ix=math.floor(x);iy=math.floor(y);iz=math.floor(z)
    fx=x-ix;fy=y-iy;fz=z-iz
    fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);fz=fz*fz*(3-2*fz)
    ix=int(ix);iy=int(iy);iz=int(iz)
    a=h3(ix,iy,iz)*(1-fx)+h3(ix+1,iy,iz)*fx
    b=h3(ix,iy+1,iz)*(1-fx)+h3(ix+1,iy+1,iz)*fx
    c=h3(ix,iy,iz+1)*(1-fx)+h3(ix+1,iy,iz+1)*fx
    d=h3(ix,iy+1,iz+1)*(1-fx)+h3(ix+1,iy+1,iz+1)*fx
    return ((a*(1-fy)+b*fy)*(1-fz)+(c*(1-fy)+d*fy)*fz)*2-1
@njit(cache=True,fastmath=True)
def fbm(x,y,z,o):
    s=0.;a=.5
    for i in range(o):
        s+=a*vn(x,y,z);x=x*2.03+7.1;y=y*2.03+3.7;z=z*2.03+1.3;a*=.5
    return s
@njit(cache=True,fastmath=True)
def ridge(x,y,z,o):
    s=0.;a=.5
    for i in range(o):
        s+=a*(1-abs(vn(x,y,z))*2);x=x*2.1+5.1;y=y*2.1+1.7;z=z*2.1+9.3;a*=.5
    return s
@njit(cache=True,fastmath=True)
def cell(x,y,z):
    ix=int(math.floor(x));iy=int(math.floor(y));iz=int(math.floor(z));m=9.
    for i in range(-1,2):
        for j in range(-1,2):
            for k in range(-1,2):
                a=ix+i;b=iy+j;c=iz+k
                dx=a+h3(a,b,c)-x;dy=b+h3(a+31,b,c)-y;dz=c+h3(a,b+57,c)-z
                d=dx*dx+dy*dy+dz*dz
                if d<m:m=d
    return math.sqrt(m)
# prim: 0 type,1-3 a,4-6 b,7 r1,8 r2,9 k,10 op,11 mat,12 bone,13-15 radii,16-24 rot
@njit(cache=True,fastmath=True)
def prim(P,x,y,z):
    if P[0]==0:
        bx=P[4]-P[1];by=P[5]-P[2];bz=P[6]-P[3];px=x-P[1];py=y-P[2];pz=z-P[3]
        l=bx*bx+by*by+bz*bz
        t=(px*bx+py*by+pz*bz)/l if l>0 else 0.
        t=min(1.,max(0.,t))
        return math.sqrt((px-bx*t)**2+(py-by*t)**2+(pz-bz*t)**2)-(P[7]+(P[8]-P[7])*t)
    if P[0]==2: # torus: center a, axis rot col y, radii R=r1, r=r2
        px=x-P[1];py=y-P[2];pz=z-P[3]
        u=P[16]*px+P[19]*py+P[22]*pz;v=P[17]*px+P[20]*py+P[23]*pz;w=P[18]*px+P[21]*py+P[24]*pz
        q=math.sqrt(u*u+w*w)-P[7]
        return math.sqrt(q*q+v*v)-P[8]
    if P[0]==3: # block with rounded edges: half sizes in radii, r1 = rounding
        px=x-P[1];py=y-P[2];pz=z-P[3];r=P[7]
        u=abs(P[16]*px+P[19]*py+P[22]*pz)-P[13]+r;v=abs(P[17]*px+P[20]*py+P[23]*pz)-P[14]+r;w=abs(P[18]*px+P[21]*py+P[24]*pz)-P[15]+r
        return math.sqrt(max(u,0.)**2+max(v,0.)**2+max(w,0.)**2)+min(max(u,max(v,w)),0.)-r
    px=x-P[1];py=y-P[2];pz=z-P[3]
    u=(P[16]*px+P[19]*py+P[22]*pz)/P[13];v=(P[17]*px+P[20]*py+P[23]*pz)/P[14];w=(P[18]*px+P[21]*py+P[24]*pz)/P[15]
    k0=math.sqrt(u*u+v*v+w*w)
    k1=math.sqrt((u/P[13])**2+(v/P[14])**2+(w/P[15])**2)
    if k1<1e-9:return -min(P[13],P[14],P[15])
    return k0*(k0-1)/k1
@njit(cache=True,fastmath=True)
def base(PS,x,y,z,mw):
    d=9.;mw[:]=0
    for i in range(PS.shape[0]):
        P=PS[i];di=prim(P,x,y,z);k=P[9];m=int(P[11])
        if P[10]==0:
            h=min(1.,max(0.,.5+.5*(di-d)/k))
            d=di*(1-h)+d*h-k*h*(1-h)
            if h<1:
                for j in range(mw.shape[0]):mw[j]*=h
                mw[m]+=1-h
        else:
            h=min(1.,max(0.,.5-.5*(d+di)/k))   # subtract
            d=d*(1-h)-di*h+k*h*(1-h)
            if h>0:
                for j in range(mw.shape[0]):mw[j]*=1-h
                mw[m]+=h
    return d
# mats: 0 disp type,1 amp,2 freq,3-5 colA,6-8 colB,9 colfreq,10 rough,11 emis,12 mask, 13 spots
@njit(cache=True,fastmath=True)
def disp(MT,mw,x,y,z):
    s=0.
    for j in range(mw.shape[0]):
        if mw[j]<.004:continue
        M=MT[j];f=M[2];t=M[0]
        if t==0:continue
        if t==1:v=ridge(x*f,y*f,z*f,4)*.8+fbm(x*f*4,y*f*4,z*f*4,2)*.35
        elif t==2: # fur clumps: warped, stretched downwards
            wx=x+.05*vn(x*7,y*7,z*7);wz=z+.05*vn(x*7+9,y*7,z*7)
            v=ridge(wx*f,y*f*.17,wz*f,3)*.9+ridge(wx*f*2.7,y*f*.35,wz*f*2.7,2)*.45+fbm(x*9,y*5,z*9,2)*.8
        elif t==6: # arm fur, strands run along z
            wx=x+.02*vn(x*12,y*12,z*10);wy=y+.02*vn(x*12+9,y*12,z*10)
            v=ridge(wx*f,wy*f,z*f*.12,3)*.7+ridge(wx*f*2.9,wy*f*2.9,z*f*.3,2)*.5
        elif t==3:v=max(0.,.62-cell(x*f,y*f,z*f))*1.6+fbm(x*f*3,y*f*3,z*f*3,2)*.3
        elif t==7: # short plush felt: soft clumps with fine fibres
            wx=x+.004*vn(x*60,y*60,z*60);wy=y+.004*vn(x*60+9,y*60,z*60);v=fbm(x*f*.22,y*f*.22,z*f*.22,2)*.16+ridge(wx*f,wy*f*.7,z*f,3)*.55+vn(x*f*3.1,y*f*3.1,z*f*3.1)*.3
        elif t==4:v=ridge(x*f+fbm(x*6,y*6,z*6,2)*2,y*f*.3,z*f,3)+fbm(x*f*3,y*f*3,z*f*3,2)*.3
        else:v=fbm(x*f,y*f,z*f,4)
        s+=mw[j]*M[1]*v
    return s
@njit(cache=True,fastmath=True)
def full(PS,MT,x,y,z,mw):
    d=base(PS,x,y,z,mw)
    if d<.12:d-=disp(MT,mw,x,y,z)
    return d
@njit(parallel=True,cache=True,fastmath=True)
def grid(PS,MT,o,v,nx,ny,nz):
    G=np.full((nx,ny,nz),1.,np.float32);S=4
    for bi in prange((nx+S-1)//S):
        mw=np.zeros(MT.shape[0])
        for bj in range((ny+S-1)//S):
            for bk in range((nz+S-1)//S):
                c=base(PS,o[0]+(bi*S+2)*v,o[1]+(bj*S+2)*v,o[2]+(bk*S+2)*v,mw)
                if abs(c)>v*S*1.6+.05:
                    G[bi*S:bi*S+S,bj*S:bj*S+S,bk*S:bk*S+S]=c;continue
                for i in range(bi*S,min(nx,bi*S+S)):
                    for j in range(bj*S,min(ny,bj*S+S)):
                        for k in range(bk*S,min(nz,bk*S+S)):
                            G[i,j,k]=full(PS,MT,o[0]+i*v,o[1]+j*v,o[2]+k*v,mw)
    return G
@njit(parallel=True,cache=True,fastmath=True)
def shade(PS,MT,pos,nrm,tanT,tanB,blood,nb,ao_s):
    n=pos.shape[0];col=np.zeros((n,4),np.float32);nm=np.zeros((n,3),np.float32);ro=np.zeros((n,2),np.float32)
    for i in prange(n):
        mw=np.zeros(MT.shape[0]);x,y,z=pos[i,0],pos[i,1],pos[i,2];nx,ny,nz=nrm[i,0],nrm[i,1],nrm[i,2]
        for it in range(3):  # project to surface
            d=full(PS,MT,x,y,z,mw);d=min(.02,max(-.02,d));x-=nx*d*.8;y-=ny*d*.8;z-=nz*d*.8
        e=.0011
        gx=full(PS,MT,x+e,y,z,mw)-full(PS,MT,x-e,y,z,mw);gy=full(PS,MT,x,y+e,z,mw)-full(PS,MT,x,y-e,z,mw);gz=full(PS,MT,x,y,z+e,mw)-full(PS,MT,x,y,z-e,mw)
        l=math.sqrt(gx*gx+gy*gy+gz*gz)+1e-12;gx/=l;gy/=l;gz/=l
        dt=gx*nx+gy*ny+gz*nz
        if dt<.25: gx+=nx*(.3-dt);gy+=ny*(.3-dt);gz+=nz*(.3-dt)
        occ=0.;w=1.
        for s in (.008,.02,.045,.09,.16):
            s*=ao_s;occ+=w*max(0.,(s-base(PS,x+gx*s,y+gy*s,z+gz*s,mw))/s);w*=.72
        ao=max(0.,1-occ*.36);ao=.12+.88*ao
        base(PS,x,y,z,mw);dv=disp(MT,mw,x,y,z)
        r=g=b=rg=em=mk=0.;am=0.
        for j in range(MT.shape[0]):
            if mw[j]<.002:continue
            M=MT[j];f=M[9]
            t=fbm(x*f,y*f,z*f,4)*1.1+.5+(dv/(M[1]+1e-5))*.38
            if M[13]>0:
                t=t*(1-M[13])+M[13]*(1. if cell(x*f*1.6,y*f*1.6,z*f*1.6)<.38 else 0.)
            t=min(1.,max(0.,t))
            r+=mw[j]*(M[3]*(1-t)+M[6]*t);g+=mw[j]*(M[4]*(1-t)+M[7]*t);b+=mw[j]*(M[5]*(1-t)+M[8]*t)
            rg+=mw[j]*(M[10]+(.5-t)*.22);em+=mw[j]*M[11];mk+=mw[j]*M[12]
        bl=0.
        for q in range(nb):
            dd=math.sqrt((x-blood[q,0])**2+(y-blood[q,1])**2+(z-blood[q,2])**2)/blood[q,3]
            bl=max(bl,min(1.,max(0.,(1.05-dd)*1.6+fbm(x*22,y*9,z*22,4)*1.6)))
        bl*=1-min(1.,em);bl*=.9
        r=r*(1-bl)+.19*bl;g=g*(1-bl)+.012*bl;b=b*(1-bl)+.01*bl;rg=rg*(1-bl)+.2*bl;mk*=1-bl
        a=ao*(1-em)+em
        col[i,0]=r*a;col[i,1]=g*a;col[i,2]=b*a;col[i,3]=mk;ro[i,0]=min(1.,max(.05,rg));ro[i,1]=em
        # solve TBN^-1
        tx,ty,tz=tanT[i,0],tanT[i,1],tanT[i,2];bx,by,bz=tanB[i,0],tanB[i,1],tanB[i,2]
        det=tx*(by*nz-bz*ny)-bx*(ty*nz-tz*ny)+nx*(ty*bz-tz*by)
        if abs(det)<1e-9: nm[i,2]=1;continue
        a0=(gx*(by*nz-bz*ny)-bx*(gy*nz-gz*ny)+nx*(gy*bz-gz*by))/det
        a1=(tx*(gy*nz-gz*ny)-gx*(ty*nz-tz*ny)+nx*(ty*gz-tz*gy))/det
        a2=(tx*(by*gz-bz*gy)-bx*(ty*gz-tz*gy)+gx*(ty*bz-tz*by))/det
        l=math.sqrt(a0*a0+a1*a1+a2*a2)+1e-9
        nm[i,0]=a0/l;nm[i,1]=a1/l;nm[i,2]=a2/l
    return col,nm,ro
@njit(cache=True)
def raster(uv,tri,W):
    T=np.full((W,W),-1,np.int32);B=np.zeros((W,W,2),np.float32)
    for t in range(tri.shape[0]):
        a=uv[t*3]*W;b=uv[t*3+1]*W;c=uv[t*3+2]*W
        det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(det)<1e-9:continue
        x0=max(0,int(min(a[0],b[0],c[0])-2));x1=min(W-1,int(max(a[0],b[0],c[0])+2));y0=max(0,int(min(a[1],b[1],c[1])-2));y1=min(W-1,int(max(a[1],b[1],c[1])+2))
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                px=x+.5-a[0];py=y+.5-a[1]
                u=(px*(c[1]-a[1])-(c[0]-a[0])*py)/det;v=((b[0]-a[0])*py-px*(b[1]-a[1]))/det
                ins=u>=-1e-4 and v>=-1e-4 and u+v<=1.0001
                if ins: T[y,x]=t;B[y,x,0]=u;B[y,x,1]=v
                elif T[y,x]<0:
                    uu=min(1.,max(0.,u));vv=min(1.,max(0.,v));s=uu+vv
                    if s>1:uu/=s;vv/=s
                    qx=a[0]+uu*(b[0]-a[0])+vv*(c[0]-a[0])-x-.5;qy=a[1]+uu*(b[1]-a[1])+vv*(c[1]-a[1])-y-.5
                    if qx*qx+qy*qy<5: T[y,x]=t;B[y,x,0]=uu;B[y,x,1]=vv
    return T,B
@njit(parallel=True,cache=True,fastmath=True)
def skin(PS,V,nb,tau):
    n=V.shape[0];W=np.zeros((n,nb),np.float32)
    for i in prange(n):
        m=9.
        for q in range(PS.shape[0]):
            if PS[q,10]==0:m=min(m,prim(PS[q],V[i,0],V[i,1],V[i,2]))
        for q in range(PS.shape[0]):
            if PS[q,10]==0:
                w=math.exp(-(prim(PS[q],V[i,0],V[i,1],V[i,2])-m)/tau);b=int(PS[q,12])
                if w>W[i,b]:W[i,b]=w
    return W
def rotm(e):
    x,y,z=[math.radians(a) for a in e]
    X=np.array([[1,0,0],[0,math.cos(x),-math.sin(x)],[0,math.sin(x),math.cos(x)]])
    Y=np.array([[math.cos(y),0,math.sin(y)],[0,1,0],[-math.sin(y),0,math.cos(y)]])
    Z=np.array([[math.cos(z),-math.sin(z),0],[math.sin(z),math.cos(z),0],[0,0,1]])
    return Y@X@Z
def hexc(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return [((a+.055)/1.055)**2.4 if a>.04045 else a/12.92 for a in c]
class Model:
    def __init__(s,name):s.name=name;s.P=[];s.M=[];s.mi={};s.B=[];s.bi={};s.blood=[]
    def mat(s,n,a,b,disp=5,amp=.004,freq=20,cf=6,rough=.6,emis=0,mask=0,spots=0):
        s.mi[n]=len(s.M);s.M.append([disp,amp,freq,*hexc(a),*hexc(b),cf,rough,emis,mask,spots])
    def bone(s,n,p,parent=None,mir=False):
        s.bi[n]=len(s.B);s.B.append([n,list(map(float,p)),s.bi[parent] if parent else -1])
        if mir:
            r=n[:-1]+'R';pr=parent[:-1]+'R' if parent and parent.endswith('L') and parent[:-1]+'R' in s.bi else parent
            s.bi[r]=len(s.B);s.B.append([r,[-p[0],p[1],p[2]],s.bi[pr] if pr else -1])
    def _add(s,row,mir,bone):
        s.P.append(row)
        if mir:
            q=list(row);q[1]=-q[1];q[4]=-q[4]
            R=np.array(q[16:25]).reshape(3,3);F=np.diag([-1,1,1]);q[16:25]=(F@R@F).ravel().tolist()
            if bone.endswith('L') and bone[:-1]+'R' in s.bi:q[12]=s.bi[bone[:-1]+'R']
            s.P.append(q)
    def cap(s,a,b,r1,r2,mat,bone,k=.03,mir=False,cut=False):
        s._add([0,*a,*b,r1,r2,k,int(cut),s.mi[mat],s.bi[bone],1,1,1,1,0,0,0,1,0,0,0,1],mir,bone)
    def ell(s,c,r,mat,bone,k=.03,rot=(0,0,0),mir=False,cut=False):
        if not hasattr(r,'__len__'):r=(r,r,r)
        s._add([1,*c,0,0,0,0,0,k,int(cut),s.mi[mat],s.bi[bone],*r,*rotm(rot).ravel()],mir,bone)
    def tor(s,c,R,r,mat,bone,k=.01,rot=(0,0,0),mir=False):
        s._add([2,*c,0,0,0,R,r,k,0,s.mi[mat],s.bi[bone],1,1,1,*rotm(rot).ravel()],mir,bone)
    def box(s,c,h,r,mat,bone,k=.01,rot=(0,0,0),mir=False,cut=False):
        s._add([3,*c,0,0,0,r,r,k,int(cut),s.mi[mat],s.bi[bone],*h,*rotm(rot).ravel()],mir,bone)
    def chain(s,pts,rs,mat,bones,k=.03,mir=False,cut=False):
        if isinstance(bones,str):bones=[bones]*(len(pts)-1)
        for i in range(len(pts)-1):s.cap(pts[i],pts[i+1],rs[i],rs[i+1],mat,bones[i],k,mir,cut)
    def build(s,voxel=.008,tris=9000,tex=1024,tau=.03,ao=1.,preview=True,edge=0,wrist=None):
        import bpy
        PS=np.array(s.P,np.float64);MT=np.array(s.M,np.float64)
        lo=np.full(3,9.);hi=-lo
        for p in PS:
            if p[10]:continue
            pts=[p[1:4],p[4:7]] if p[0]==0 else [p[1:4]]
            r=max(p[7],p[8]) if p[0]==0 else (p[7]+p[8] if p[0]==2 else max(p[13:16]))
            for q in pts:lo=np.minimum(lo,q-r);hi=np.maximum(hi,q+r)
        lo-=.06;hi+=.06;n=np.ceil((hi-lo)/voxel).astype(int)
        MG=MT.copy();MG[MT[:,0]==7,1]=0  # felt is texture-only, meshing it would alias into lumps
        G=grid(PS,MG,lo,voxel,*n)
        V,F,_,_=measure.marching_cubes(G,0,spacing=(voxel,)*3);V=V+lo
        F=F[:,::-1] if np.einsum('ij,ij->i',V[F[:,0]],np.cross(V[F[:,1]],V[F[:,2]])).sum()<0 else F
        bpy.ops.wm.read_factory_settings(use_empty=True)
        me=bpy.data.meshes.new('m');me.from_pydata(V.tolist(),[],F.tolist());ob=bpy.data.objects.new('m',me);bpy.context.collection.objects.link(ob)
        bpy.context.view_layer.objects.active=ob;ob.select_set(True)
        # drop floating crumbs
        import bmesh
        bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table();seen=set();kill=[]
        for v in bm.verts:
            if v in seen:continue
            st=[v];seen.add(v);comp=[]
            while st:
                a=st.pop();comp.append(a)
                for e in a.link_edges:
                    o=e.other_vert(a)
                    if o not in seen:seen.add(o);st.append(o)
            if len(comp)<60:kill+=comp
        bmesh.ops.delete(bm,geom=kill,context='VERTS');bm.to_mesh(me);bm.free()
        md=ob.modifiers.new('d','DECIMATE');md.ratio=min(1,tris/len(me.polygons));bpy.ops.object.modifier_apply(modifier='d')
        if edge: # no long thin triangles: they crack open when an arm turns
            import bmesh
            bm=bmesh.new();bm.from_mesh(me)
            for _ in range(5):
                L=[e for e in bm.edges if e.calc_length()>edge]
                if not L:break
                bmesh.ops.subdivide_edges(bm,edges=L,cuts=1);bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
            bmesh.ops.beautify_fill(bm,faces=bm.faces[:],edges=[e for e in bm.edges if len(e.link_faces)==2 and e.calc_face_angle(9)<.12]);bm.to_mesh(me);bm.free();me.update()
        md=ob.modifiers.new('t','TRIANGULATE');bpy.ops.object.modifier_apply(modifier='t')
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.004,area_weight=.3);bpy.ops.object.mode_set(mode='OBJECT')
        me=ob.data;nv=len(me.vertices);nt=len(me.polygons)
        V=np.empty(nv*3);me.vertices.foreach_get('co',V);V=V.reshape(-1,3)
        L=np.empty(nt*3,int);me.loops.foreach_get('vertex_index',L);UV=np.empty(nt*6);me.uv_layers.active.data.foreach_get('uv',UV);UV=UV.reshape(-1,2)
        e=.004;mw=np.zeros(len(MT))
        N=np.array([[base(PS,x+e,y,z,mw)-base(PS,x-e,y,z,mw),base(PS,x,y+e,z,mw)-base(PS,x,y-e,z,mw),base(PS,x,y,z+e,mw)-base(PS,x,y,z-e,mw)] for x,y,z in V])
        N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
        # guard against flipped normals at thin parts
        fn=np.cross(V[L[1::3]]-V[L[0::3]],V[L[2::3]]-V[L[0::3]]);vn_=np.zeros_like(V)
        for c in range(3):np.add.at(vn_,L[c::3],fn)
        vn_/=np.linalg.norm(vn_,axis=1,keepdims=True)+1e-12
        bad=(N*vn_).sum(1)<.35;N[bad]=vn_[bad]
        W=tex;T,B=raster(UV,L.reshape(-1,3),W);ys,xs=np.nonzero(T>=0);t=T[ys,xs];b=B[ys,xs]
        i0,i1,i2=L[t*3],L[t*3+1],L[t*3+2];w0=(1-b.sum(1))[:,None];w1=b[:,:1];w2=b[:,1:]
        pos=V[i0]*w0+V[i1]*w1+V[i2]*w2;nr=N[i0]*w0+N[i1]*w1+N[i2]*w2;nr/=np.linalg.norm(nr,axis=1,keepdims=True)+1e-12
        e1=V[i1]-V[i0];e2=V[i2]-V[i0];u1=UV[t*3+1]-UV[t*3];u2=UV[t*3+2]-UV[t*3]
        det=(u1[:,0]*u2[:,1]-u2[:,0]*u1[:,1])[:,None];det=np.where(np.abs(det)<1e-14,1e-14,det)
        # gradient frame, exactly what the runtime derives from screen-space derivatives
        g11=(e1*e1).sum(1);g12=(e1*e2).sum(1);g22=(e2*e2).sum(1);gd=g11*g22-g12*g12;gd=np.where(np.abs(gd)<1e-20,1e-20,gd)
        grad=lambda f1,f2:e1*((f1*g22-f2*g12)/gd)[:,None]+e2*((f2*g11-f1*g12)/gd)[:,None]
        Tn=grad(u1[:,0],u2[:,0]);Bn=grad(u1[:,1],u2[:,1])
        Tn-=nr*(Tn*nr).sum(1)[:,None];Bn-=nr*(Bn*nr).sum(1)[:,None]
        sc=np.maximum(np.linalg.norm(Tn,axis=1),np.linalg.norm(Bn,axis=1))[:,None]+1e-12;Tn/=sc;Bn/=sc
        bl=np.array(s.blood or [[0,0,0,1]],float)
        col,nm,ro=shade(PS,MT,pos,nr,Tn,Bn,bl,len(s.blood),ao)
        if getattr(s,'paint',None):
            M2=np.array(MT).copy();M2[:,3:9]=1.;occ=shade(PS,M2,pos,nr,Tn,Bn,bl,len(s.blood),ao)[0][:,:3].mean(1);s.paint(pos,nr,col,nm,ro,occ)
        from scipy.ndimage import distance_transform_edt
        near=distance_transform_edt(T<0,return_distances=False,return_indices=True)
        def img(a,fill):  # flood the gaps with the nearest island so mip levels never bleed background
            I=np.zeros((W,W,a.shape[1]),np.float32);I[ys,xs]=a;return I[near[0],near[1]][::-1]
        srgb=lambda c:np.where(c<.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055)
        C=img(np.c_[srgb(np.clip(col[:,:3],0,1)),col[:,3]],(.2,.2,.2,0))
        q=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8)
        Image.fromarray(q(C[...,:3])).save(f'{OUT}/{s.name}_c.webp',quality=88)
        Image.fromarray(q(img(nm*.5+.5,(.5,.5,1)))).save(f'{OUT}/{s.name}_n.webp',quality=90)
        R=img(np.c_[ro[:,1],ro[:,0],col[:,3]],(0,.7,0)) # r emissive, g rough, b tint mask
        Image.fromarray(q(R)).resize((W//2,W//2),Image.BILINEAR).save(f'{OUT}/{s.name}_m.webp',quality=88)
        # unique verts
        key=np.c_[L,np.round(UV*65535).astype(int)];_,ui,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
        VV=V[L[ui]];NN=N[L[ui]];UU=UV[ui]
        nb=len(s.B);sk=skin(PS,VV,nb,tau);
        if wrist: # hand the skin over from the forearm to the hand gradually, so a bent wrist stays one smooth sleeve
            for S_,k in (('L',1),('R',-1)):
                l,h=s.bi['larm'+S_],s.bi['hand'+S_];t=np.clip((VV[:,0]*k-(wrist[0]-wrist[1]*1.3))/(wrist[1]*2),0,1);t=t*t*(3-2*t);on=(VV[:,0]*k>.55)&(VV[:,0]*k<wrist[0]+wrist[1]);a=sk[:,l]+sk[:,h]
                sk[on,l]=(a*(1-t))[on];sk[on,h]=(a*t)[on]
        o=np.argsort(-sk,axis=1)[:,:4]
        if o.shape[1]<4:o=np.pad(o,((0,0),(0,4-o.shape[1])))
        ww=np.take_along_axis(sk,o,1);
        if nb<4:ww[:,nb:]=0
        ww/=ww.sum(1,keepdims=True);ww=np.round(ww*255).astype(int);ww[:,0]+=255-ww.sum(1)
        lo=VV.min(0);hi=VV.max(0)
        buf=b''.join([np.round((VV-lo)/(hi-lo)*65535).astype('<u2').tobytes(),np.round(NN*127).astype(np.int8).tobytes(),np.round(UU*65535).astype('<u2').tobytes(),o.astype(np.uint8).tobytes(),ww.astype(np.uint8).tobytes(),inv.astype('<u2' if len(VV)<65536 else '<u4').tobytes()])
        open(f'{OUT}/{s.name}.bin','wb').write(buf)
        json.dump(dict(name=s.name,nv=len(VV),ni=len(inv),lo=lo.tolist(),hi=hi.tolist(),bones=s.B),open(f'{OUT}/{s.name}.json','w'))
        print(s.name,'verts',len(VV),'tris',nt,'cover',round((T>=0).mean(),2),flush=True)
        if preview:s.preview()
    def preview(s):
        import bpy
        from mathutils import Vector
        d=os.environ.get('PV');
        if not d:return
        sc=bpy.context.scene;ob=[o for o in bpy.data.objects if o.type=='MESH'][0]
        for p in ob.data.polygons:p.use_smooth=True
        m=bpy.data.materials.new('x');m.use_nodes=True;nt=m.node_tree;b=nt.nodes['Principled BSDF']
        def tx(f,cs):
            t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(os.path.abspath(f'{OUT}/{s.name}_{f}.webp'));t.image.colorspace_settings.name=cs;return t
        c=tx('c','sRGB');nt.links.new(c.outputs[0],b.inputs['Base Color'])
        n=tx('n','Non-Color');nn=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(n.outputs[0],nn.inputs[1]);nt.links.new(nn.outputs[0],b.inputs['Normal'])
        r=tx('m','Non-Color');sp=nt.nodes.new('ShaderNodeSeparateColor');nt.links.new(r.outputs[0],sp.inputs[0]);nt.links.new(sp.outputs[1],b.inputs['Roughness'])
        nt.links.new(c.outputs[0],b.inputs['Emission Color']);nt.links.new(sp.outputs[0],b.inputs['Emission Strength'])
        ob.data.materials.append(m)
        bb=np.array([v[:] for v in ob.bound_box]);ce=(bb.min(0)+bb.max(0))/2;R=np.linalg.norm(bb.max(0)-bb.min(0))/2
        def light(p,e,c,sz):
            l=bpy.data.lights.new('l','AREA');l.energy=e*R*R;l.color=c;l.size=sz*R;o=bpy.data.objects.new('l',l);o.location=Vector(ce)+Vector(p)*R;o.rotation_euler=(Vector(ce)-o.location).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o)
        light((1.6,2,2.4),110,(1,.86,.68),1.2);light((-2.4,.6,-1),130,(.35,.75,1),1);light((-1.5,.3,2.5),22,(.6,.8,1),2)
        w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.05,.06,.07,1)
        ca=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',ca);sc.collection.objects.link(co);sc.camera=co;ca.lens=60
        sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=True;sc.render.resolution_x=sc.render.resolution_y=560;sc.view_settings.view_transform='Standard'
        ims=[]
        if os.environ.get('ZM'):
            z=[float(v) for v in os.environ['ZM'].split(',')];ce=np.array(z[:3]);R=z[3]
        for i,a in enumerate([float(v) for v in os.environ.get('AN','25,-50').split(',')]):
            a=math.radians(a);p=Vector(ce)+Vector((math.sin(a),float(os.environ.get('EL','.12')),math.cos(a)))*R*3.6;co.location=p
            f=(Vector(ce)-p).normalized();rt=f.cross(Vector((0,1,0))).normalized();u=rt.cross(f)
            from mathutils import Matrix
            co.matrix_world=Matrix.Translation(p)@Matrix((rt,u,-f)).transposed().to_4x4()
            sc.render.filepath=f'{d}/{s.name}_{i}.png';bpy.ops.render.render(write_still=True);ims.append(Image.open(sc.render.filepath).convert('RGB'))
        o=Image.new('RGB',(1120,560));o.paste(ims[0],(0,0));o.paste(ims[1],(560,0));o.save(f'{d}/{s.name}.jpg')
