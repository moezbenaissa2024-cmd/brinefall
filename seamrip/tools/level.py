"""Builds and light-bakes one map with Blender. Usage: level.py lobby|den|mill|table"""
import bpy,bmesh,math,sys,json,os,random,time
import numpy as np
from mathutils import Matrix,Vector
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','web','seamrip','assets')
Z=sys.argv[1];SPP=int(os.environ.get('SPP','64'));rnd=random.Random(3)
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
MATS={'floor':(.33,.34,.33),'conc':(.27,.27,.26),'wall':(.55,.52,.45),'wains':(.09,.12,.16),'ceil':(.5,.5,.47),'brick':(.5,.52,.5),'metal':(.3,.31,.32),'dark':(.035,.035,.04),'wood':(.25,.13,.06),'felt':(.02,.14,.05),'snow':(.8,.86,.9),'beige':(.5,.46,.37),'red':(.35,.04,.04),'green':(.05,.2,.1),'card':(.33,.21,.11),'cloth':(.2,.18,.22),'yarn':(.4,.03,.04),'eWhite':(.85,.94,1),'eWarm':(1,.72,.4),'eRed':(1,.1,.05),'eGreen':(.2,1,.45),'eBlue':(.3,.55,1),'dirt':(.16,.12,.1),'bark':(.17,.14,.13)}
MN=list(MATS)
if Z=='lobby':MATS.update(wall=(.36,.36,.35),ceil=(.32,.32,.32),cloth=(.2,.21,.22),yarn=(.5,.45,.36)) # here cloth is the grey steel of the desk and the machine, yarn is marble
M={}
for n,c in MATS.items():
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=.8
    if n[0]=='e' and n[1:2].isupper():b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=1.2
    M[n]=m
parts=[];lamps=[];marks={}
def add(V,F,mat,T=None):
    if T is not None:V=[(T@Vector(v))[:] for v in V]
    parts.append((V,F,mat))
def lathe(prof,mat,T=Matrix(),seg=24,arc=6.28318531):
    V=[];F=[];n=len(prof);full=arc>6.28;sg=seg if full else seg+1
    for i in range(sg):
        a=arc*i/seg
        for r,z in prof:V.append((r*math.cos(a),r*math.sin(a),z))
    for i in range(seg):
        j=(i+1)%sg
        for k in range(n-1):
            q=(i*n+k,j*n+k,j*n+k+1,i*n+k+1)
            if prof[k][0]<1e-6:q=(q[0],q[2],q[3])
            elif prof[k+1][0]<1e-6:q=(q[0],q[1],q[2])
            F.append(q)
    add(V,F,mat,T)
def rlathe(prof,mat,T=Matrix(),seg=24,b=.03):
    """lathe with rounded profile corners"""
    P=[]
    for i,(r,z) in enumerate(prof):
        if i in(0,len(prof)-1):P.append((r,z));continue
        p=Vector((r,z));a=Vector(prof[i-1])-p;c=Vector(prof[i+1])-p;bb=min(b,a.length*.45,c.length*.45);a=p+a.normalized()*bb;c=p+c.normalized()*bb
        for t in(0,.5,1):q=a*(1-t)**2+p*2*t*(1-t)+c*t*t;P.append(q[:])
    lathe(P,mat,T,seg)
def tube(pts,r,mat,seg=10,cap=True,closed=False,T=None):
    pts=[Vector(p) for p in pts];n=len(pts);V=[];F=[]
    rr=r if hasattr(r,'__len__') else [r]*n
    d=[(pts[(i+1)%n]-pts[i-1] if closed or 0<i<n-1 else (pts[1]-pts[0] if i==0 else pts[-1]-pts[-2])).normalized() for i in range(n)]
    u=d[0].orthogonal().normalized()
    for i in range(n):
        u=(u-d[i]*u.dot(d[i])).normalized();w=d[i].cross(u)
        for k in range(seg):a=6.28318531*k/seg;V.append((pts[i]+(u*math.cos(a)+w*math.sin(a))*rr[i])[:])
    for i in range(n if closed else n-1):
        j=(i+1)%n
        for k in range(seg):l=(k+1)%seg;F.append((i*seg+k,i*seg+l,j*seg+l,j*seg+k))
    if cap and not closed:F+= [tuple(range(seg))[::-1],tuple(range((n-1)*seg,n*seg))]
    add(V,F,mat,T)
def bend(pts,r=.5,n=6):
    pts=[Vector(p) for p in pts];o=[pts[0]]
    for i in range(1,len(pts)-1):
        a=pts[i-1]-pts[i];c=pts[i+1]-pts[i];q=min(r,a.length*.49,c.length*.49);a=pts[i]+a.normalized()*q;c=pts[i]+c.normalized()*q
        for k in range(n+1):t=k/n;o.append(a*(1-t)**2+pts[i]*2*t*(1-t)+c*t*t)
    return o+[pts[-1]]
_rb={}
def rbox(s,mat,T=Matrix(),b=.05,seg=3):
    k=(tuple(s),b,seg)
    if k not in _rb:
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=s,verts=bm.verts);bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(b,min(s)*.45),segments=seg,profile=.5,affect='EDGES');bm.verts.index_update()
        _rb[k]=([v.co[:] for v in bm.verts],[tuple(v.index for v in f.verts) for f in bm.faces]);bm.free()
    add(*_rb[k],mat,T)
def blob(c,r,mat,sq=(1,1,1),nz=.25,sub=2):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1);o=rnd.random()*50
    from mathutils import noise
    V=[]
    for v in bm.verts:p=v.co*(1+nz*noise.noise(v.co*2.2+Vector((o,0,0))));V.append((c[0]+p.x*r*sq[0],c[1]+p.y*r*sq[1],c[2]+p.z*r*sq[2]))
    bm.verts.index_update();add(V,[tuple(v.index for v in f.verts) for f in bm.faces],mat);bm.free()
Tr=lambda x,y,z,a=0:Matrix.Translation((x,y,z))@Matrix.Rotation(math.radians(a),4,'Z')
Rx=lambda a:Matrix.Rotation(math.radians(a),4,'X');Ry=lambda a:Matrix.Rotation(math.radians(a),4,'Y')
GAIN={'lobby':3.1,'den':1.7,'mill':1.6,'table':1.3,'forest':1.}[Z]
COOL=(.84,.93,1.);NEU=(1.,.965,.91);WARM=(1.,.7,.38);RED=(1.,.1,.05);GREEN=(.25,1.,.5);MOON=(.42,.6,1.)
def lamp(p,c,e,r=.2):
    e*=GAIN;l=bpy.data.lights.new('l','POINT');l.color=c;l.energy=e;l.shadow_soft_size=r;o=bpy.data.objects.new('l',l);o.location=p;S.collection.objects.link(o)
    lamps.append([round(p[0],2),round(p[2],2),round(-p[1],2),*[round(v*e,1) for v in c]])
EM=lambda c:'eWhite' if c in(COOL,MOON,NEU) else 'eWarm' if c==WARM else 'eRed' if c==RED else 'eGreen'
def tl(x,y,z,c=COOL,e=60,a=0,L=1.25,on=True):
    """fluorescent ceiling fitting: one lit, or one dead and hanging by a wire"""
    T=Tr(x,y,z,a)
    if not on:T=T@Matrix.Translation((0,0,-.35))@Ry(17)
    rbox((L+.12,.42,.09),'metal',T@Matrix.Translation((0,0,-.03)),.02,1);rbox((L,.3,.05),EM(c) if on else 'dark',T@Matrix.Translation((0,0,-.085)),.015,1)
    if on:lamp((x,y,z-.42),c,e,.28)
air=[]
def rm(x0,y0,x1,y1,h,wall='wall',wains='wains',ceil='ceil',floor='floor',wh=1.15,z0=0.):
    """an axis-aligned room, cut out of solid ground: skirting, painted lower wall, upper wall"""
    R=[z0,z0+.12,z0+wh,z0+h] if wains else [z0,z0+h];m=['dark',wains,wall] if wains else [wall];P=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)];V=[(*p,z) for z in R for p in P];F=[];MI=[]
    for k in range(len(R)-1):
        for i in range(4):j=(i+1)%4;F.append((k*4+i,k*4+j,k*4+4+j,k*4+4+i));MI.append(MN.index(m[k]))
    n=len(V);F+=[(3,2,1,0),(n-4,n-3,n-2,n-1)];MI+=[MN.index(floor),MN.index(ceil)];air.append((V,F,MI))
def frame(x,y,w,h,ax,d=.36,mat='dark'):
    """door casing; ax 'x' = you walk along x"""
    T=Tr(x,y,0,0 if ax=='y' else 90)
    for s in(-1,1):rbox((.12,d,h),mat,T@Matrix.Translation((s*(w/2+.0),0,h/2)),.02,1)
    rbox((w+.24,d,.14),mat,T@Matrix.Translation((0,0,h)),.02,1)
def door(x0,y0,x1,y1,ax,w=1.9,h=2.5):
    """an opening through the wall between two rooms, with its casing"""
    if ax=='x':rm(x0,y0-w/2,x1,y0+w/2,h,'conc',None);frame((x0+x1)/2,y0,w,h,'x',abs(x1-x0)-.1)
    else:rm(x0-w/2,y0,x0+w/2,y1,h,'conc',None);frame(x0,(y0+y1)/2,w,h,'y',abs(y1-y0)-.1)
def vent(pts):
    for (a,b),(c,d) in zip(pts,pts[1:]):rm(min(a,c)-.55,min(b,d)-.55,max(a,c)+.55,max(b,d)+.55,1.35,'metal',None,'metal','metal')
def pillar(x,y,h,s=.7):
    rbox((s,s,h+.1),'conc',Tr(x,y,h/2),.05,2)
    if Z=='lobby':rbox((s+.07,s+.07,.26),'conc',Tr(x,y,.13),.02,1);return
    for q in((-1,-1),(1,-1),(-1,1),(1,1)):rbox((.09,.09,1.1),'dark',Tr(x+q[0]*s*.485,y+q[1]*s*.485,.55),.015,1)
def box(x,y,z,s,a=0,mat='card'):
    T=Tr(x,y,z+s[2]/2,a);rbox(s,mat,T,.012,1)
    if mat=='card':rbox((s[0]*.16,s[1]+.006,s[2]+.006),'beige',T,.004,1)
def panelight(x,y,z,c=COOL,e=60,a=0,L=1.3):
    """a flat light panel set into the ceiling grid"""
    T=Tr(x,y,z,a);rbox((L+.06,.66,.03),'metal',T@Matrix.Translation((0,0,-.012)),.005,1)
    for q in(-1,1):rbox((L-.04,.17,.03),EM(c),T@Matrix.Translation((0,q*.17,-.02)),.004,1);rbox((L-.02,.03,.05),'dark',T@Matrix.Translation((0,q*.31,-.022)),.004,1)
    rbox((L-.02,.1,.04),'metal',T@Matrix.Translation((0,0,-.02)),.004,1)
    lamp((x,y,z-.42),c,e,.34)
def rack(x,y,a=0,L=2.6,h=2.7,fill=.75,mats=('card','card','card','cloth','red','green'),mt='metal',n=4):
    T=Tr(x,y,0,a)
    for sx in(-1,1):
        for sy in(-1,1):rbox((.07,.07,h),mt,T@Matrix.Translation((sx*L/2,sy*.36,h/2)),.01,1)
    for k in range(n):
        z=.16+k*(h-.3)/(n-1);rbox((L+.05,.82,.05),mt,T@Matrix.Translation((0,0,z)),.01,1);q=-L/2+.32
        while q<L/2-.2:
            s=(rnd.uniform(.34,.62),rnd.uniform(.4,.66),rnd.uniform(.25,.58))
            if rnd.random()<fill:p=T@Vector((q+s[0]/2-.1,rnd.uniform(-.06,.06),z+.03));aa=a+rnd.uniform(-7,7);box(p.x,p.y,p.z,s,aa,rnd.choice(mats));marks.setdefault('boxes',[]).append([round(v,3) for v in(p.x,p.z+s[2]/2,-p.y,*s,math.radians(aa))])
            q+=s[0]+rnd.uniform(.03,.2)
def desk(x,y,a=0,w=1.6,mess=True):
    T=Tr(x,y,0,a);rbox((w,.8,.05),'beige',T@Matrix.Translation((0,0,.74)),.015,2)
    for s,q in((-1,.42),(1,.42)):rbox((q,.72,.7),'metal',T@Matrix.Translation((s*(w/2-q/2-.02),0,.36)),.015,1);[rbox((q-.06,.02,.19),'beige',T@Matrix.Translation((s*(w/2-q/2-.02),-.365,.13+k*.225)),.008,1) for k in range(3)]
    if mess:
        for k in range(3):p=T@Vector((rnd.uniform(-.6,.6),rnd.uniform(-.2,.2),.768));box(p.x,p.y,p.z,(.21,.3,rnd.uniform(.01,.08)),a+rnd.uniform(-40,40),'snow')
def crt(x,y,z,a=0):
    T=Tr(x,y,z,a);rbox((.46,.4,.36),'beige',T@Matrix.Translation((0,.02,.26)),.03,2);rbox((.36,.02,.27),'dark',T@Matrix.Translation((0,-.185,.27)),.01,1);rbox((.3,.3,.07),'beige',T@Matrix.Translation((0,.02,.04)),.02,1);rbox((.46,.17,.03),'beige',T@Matrix.Translation((0,-.36,.02)),.008,1)
def chair(x,y,a=0):
    T=Tr(x,y,0,a);rbox((.46,.46,.09),'dark',T@Matrix.Translation((0,0,.47)),.035,2);rbox((.42,.07,.5),'dark',T@Matrix.Translation((0,.23,.82)),.03,2);lathe([(.028,.08),(.028,.44)],'metal',T,8)
    for k in range(5):t=k*1.2566;tube([(T@Vector((0,0,.12)))[:],(T@Vector((.29*math.cos(t),.29*math.sin(t),.06)))[:]],.022,'dark',6)
def panel(x,y,a,L=2.,h=1.5):T=Tr(x,y,0,a);rbox((L,.07,h),'cloth',T@Matrix.Translation((0,0,h/2+.05)),.02,1);rbox((L+.04,.09,.05),'metal',T@Matrix.Translation((0,0,h+.07)),.01,1)
def rail(p,q,z):
    bar=post='dark' if Z=='lobby' else 'metal'
    p=Vector((*p,z));q=Vector((*q,z));L=(q-p).length;n=max(1,round(L/1.3))
    for h in((.34,.66,.98) if Z=='lobby' else(.45,.98)):tube([(p+Vector((0,0,h)))[:],(q+Vector((0,0,h)))[:]],.032,bar,6)
    for i in range(n+1):c=p.lerp(q,i/n);tube([c[:],(c+Vector((0,0,.98)))[:]],.026,post,6)
def deck(x0,y0,x1,y1,z,t=.22,mat='conc'):rbox((x1-x0,y1-y0,t),mat,Tr((x0+x1)/2,(y0+y1)/2,z-t/2),.02,1)
def stairs(x,y,a,n,w=1.6,z=3.4,run=.3,z0=0.):
    """climbs along local +y from (x,y)"""
    T=Tr(x,y,z0,a);r=z/n
    for i in range(n):rbox((w,run+.02,r+.02),'conc',T@Matrix.Translation((0,run*(i+.5),r*(i+.5))),.01,1)
    V=[(s*w/2,0,0) for s in(-1,1)]+[(s*w/2,run*n,0) for s in(-1,1)]+[(s*w/2,run*n,z-r) for s in(-1,1)];add(V,[(0,2,4),(1,5,3),(0,1,3,2),(0,4,5,1)],'conc',T)
    if Z=='lobby': # solid concrete, with a broad smooth slope down each side
        L=run*n
        for s in(-1,1):
            x0,x1=s*(w/2-.02),s*(w/2+.3);P=[(0,0),(L,0),(L,z+.02),(L-.02,z+.14),(.0,.32)];V=[(x,y,h) for x in(x0,x1) for y,h in P];k=len(P);add(V,[tuple(range(k)),tuple(range(2*k-1,k-1,-1))]+[(i,(i+1)%k,k+(i+1)%k,k+i) for i in range(k)],'conc',T)
        return
    for s in(-1,1):tube([(T@Vector((s*w/2,.1,r+.92)))[:],(T@Vector((s*w/2,run*n,z+.95)))[:]],.026,'metal',6);[tube([(T@Vector((s*w/2,run*(i+.5),r*(i+1))))[:],(T@Vector((s*w/2,run*(i+.5),r*(i+1)+.92)))[:]],.02,'metal',5) for i in range(0,n,3)]
def duct(pts,s=.55,z=0,mat='metal'):
    for (a,b,c),(d,e,f) in zip(pts,pts[1:]):
        L=math.dist((a,b,c),(d,e,f));mid=((a+d)/2,(b+e)/2,(c+f)/2);sz=(abs(a-d)+s,abs(b-e)+s,abs(c-f)+s*.7);rbox(sz,mat,Tr(*mid),.02,1)
        n=int(L//1.6)
        for i in range(1,n+1):
            t=i/(n+1);p=(a+(d-a)*t,b+(e-b)*t,c+(f-c)*t);q=[s+.06,s+.06,s*.7+.06];q[0 if abs(a-d)>.1 else 1 if abs(b-e)>.1 else 2]=.05;rbox(q,mat,Tr(*p),.008,1)
def pipe(pts,r=.07,mat='metal'):tube(bend(pts,.25,4),r,mat,8)
def ribbed(a,b,h=.5,d=.34,mat='metal',step=.18,dep=.055):
    """a long square duct with pressed ribs down its sides, hung level between two points"""
    a=Vector(a);b=Vector(b);L=(b-a).length;t=(b-a)/L;n=Vector((-t.y,t.x,0));k=max(2,int(L/step));V=[];F=[]
    for i in range(k+1):
        p=a+t*(L*i/k);w=d/2-(dep if i//2%2 else 0)
        V+=[(p+n*w+Vector((0,0,h/2)))[:],(p-n*w+Vector((0,0,h/2)))[:],(p-n*w-Vector((0,0,h/2)))[:],(p+n*w-Vector((0,0,h/2)))[:]]
        if i:o=i*4;F+=[(o-4+j,o-4+(j+1)%4,o+(j+1)%4,o+j) for j in range(4)]
    F+=[(3,2,1,0),(k*4,k*4+1,k*4+2,k*4+3)];add(V,F,mat)
    for z in(-1,1):p=(a+b)/2;sz=[abs(b.x-a.x)+d+.05,abs(b.y-a.y)+d+.05,.05];sz[0 if abs(t.x)>.5 else 1]=L;rbox(sz,'dark',Tr(p.x,p.y,p.z+z*h/2),.008,1)
def bundle(a,b,rs,off,up=.0):
    """big round pipes side by side, with flanges, and brackets that carry them all"""
    a=Vector(a);b=Vector(b);L=(b-a).length;t=(b-a)/L;n=Vector((-t.y,t.x,0));m=max(1,round(L/3.2))
    for r,(q,z,mat) in zip(rs,off):
        p0=a+n*q+Vector((0,0,z));p1=b+n*q+Vector((0,0,z));tube([p0[:],p1[:]],r,mat,14)
        for i in range(1,m*2):c=p0.lerp(p1,(i+.12)/(m*2));tube([(c-t*.03)[:],(c+t*.03)[:]],r*1.22,'dark' if mat!='red' else 'red',14)
    q0=min(o[0]-r for r,o in zip(rs,off))-.06;q1=max(o[0]+r for r,o in zip(rs,off))+.06;zb=min(o[1]-r for r,o in zip(rs,off))
    for i in range(m+1):
        c=a.lerp(b,min(.985,max(.015,i/m)))+Vector((0,0,zb-.03));tube([(c+n*q0)[:],(c+n*q1)[:]],.03,'metal',6)
        for q in(q0,q1):tube([(c+n*q)[:],(c+n*q+Vector((0,0,up-zb+.03)))[:]],.014,'metal',5)
def drift(x,y,r,h=.16,z=0):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1);from mathutils import noise;o=rnd.random()*50;V=[]
    for v in bm.verts:p=v.co*(1+.3*noise.noise(v.co*1.7+Vector((o,0,0))));V.append((x+p.x*r,y+p.y*r*.8,z-.03+max(-.02,p.z)*h))
    bm.verts.index_update()
    if Z!='lobby':add(V,[tuple(v.index for v in f.verts) for f in bm.faces],'snow') # the lobby's snow is a thin flat dusting drawn by the floor shader
    bm.free()
def spool(x,y,z,r=.3,h=.7,mat='yarn',tip=None):
    T=Tr(x,y,z,rnd.random()*360) if tip is None else Tr(x,y,z+r,tip)@Ry(90)@Matrix.Translation((0,0,-h/2))
    rlathe([(0,0),(r,0),(r,.08),(r*.5,.12),(r*.5,h-.12),(r,h-.08),(r,h),(0,h)],'wood',T,18,.012);lathe([(r*.5,.12),(r*.82,.15),(r*.82,h-.15),(r*.5,h-.12)],mat,T,18)
def sewer(x,y,a=0):
    """treadle table with an old sewing machine"""
    T=Tr(x,y,0,a);rbox((1.3,.6,.05),'wood',T@Matrix.Translation((0,0,.76)),.015,1)
    for s in(-1,1):
        for q in(-1,1):tube([(T@Vector((s*.52,q*.22,.74)))[:],(T@Vector((s*.44,q*.06,.4)))[:],(T@Vector((s*.54,q*.26,.0)))[:]],.02,'dark',5)
    lathe([(.0,-.02),(.24,-.02),(.24,.02),(0,.02)],'dark',T@Matrix.Translation((.4,.1,.42))@Rx(90),18)
    rbox((.5,.2,.05),'dark',T@Matrix.Translation((.05,0,.81)),.015,1);rbox((.12,.13,.3),'dark',T@Matrix.Translation((.24,0,.96)),.03,2);rbox((.46,.11,.11),'dark',T@Matrix.Translation((.05,0,1.09)),.03,2);rbox((.09,.1,.2),'dark',T@Matrix.Translation((-.14,0,1.0)),.02,2);lathe([(0,-.02),(.08,-.02),(.08,.02),(0,.02)],'metal',T@Matrix.Translation((.33,0,1.05))@Ry(90),14)
    p=T@Vector((-.05,.0,1.14));spool(p.x,p.y,p.z,.04,.09,rnd.choice(['yarn','green','beige']))
def crate(x,y,z=0,s=.9,a=0):
    T=Tr(x,y,z+s/2,a);rbox((s-.05,)*3,'wood',T,.01,1)
    for q in(-1,1):
        for r in(-1,1):rbox((s,.08,.08),'wood',T@Matrix.Translation((0,q*(s/2-.03),r*(s/2-.04))),.01,1);rbox((.08,.08,s),'wood',T@Matrix.Translation((r*(s/2-.04),q*(s/2-.03),0)),.01,1);rbox((.08,s,.08),'wood',T@Matrix.Translation((q*(s/2-.04),0,r*(s/2-.04))),.01,1)
def locker(x,y,a,n=4):
    for i in range(n):T=Tr(x,y,0,a)@Matrix.Translation(((i-(n-1)/2)*.46,0,.95));rbox((.44,.45,1.9),'wains',T,.015,1);[rbox((.24,.02,.02),'dark',T@Matrix.Translation((0,-.225,.7-k*.06)),.004,1) for k in range(3)]
def barrel(x,y,mat='red'):rlathe([(0,0),(.29,0),(.29,.28),(.31,.3),(.29,.33),(.29,.58),(.31,.6),(.29,.63),(.29,.9),(0,.88)],mat,Tr(x,y,0),18,.012)
def counter(x,y,a,L=3.):T=Tr(x,y,0,a);rbox((L,.7,.9),'wains',T@Matrix.Translation((0,0,.45)),.02,1);rbox((L+.12,.84,.06),'wood',T@Matrix.Translation((0,0,.94)),.015,2)
def lift(x,y,name):
    """a shutter doorway in the north wall; the glowing sheet inside it is drawn by the game"""
    rm(x-1.15,y-.2,x+1.15,y+.9,2.7,'metal',None,'metal','dark');frame(x,y+.02,2.3,2.7,'y',.3,'metal');rbox((2.5,.34,.5),'dark',Tr(x,y-.1,3.05),.03,2)
    marks.setdefault('gates',[]).append([round(x,3),round(-(y+.35),3),name])
sp=lambda x,y,z=.2:[x,z,-y]
if Z=='lobby':
    # the mall: a long hall two floors high with the tree in the middle, walkways down both sides, a second walkway next to the right one, and the start room behind a wall of windows
    H=6.6;X0,X1,Y0,Y1=-11.,17.5,-17.,11.;U=3.4;TX,TY=0.,-4.5
    rm(X0,Y0,X1,Y1,H,'wall','wains','dark');[rm(x-1.5,10.9,x+1.5,12.6,2.6,'conc',None,'conc','conc',z0=U) for x in(-4.6,4.6)];rm(TX-4,TY-4.5,TX+4,TY+4.5,3,'conc',None,'dark','conc',z0=H-.2)
    # the start room, left of the tree. PO turns its plan so the front wall faces the hall
    PO=lambda x,y:(y-2.3,TY-x)
    TO=lambda x,y,z,a=0:Tr(*PO(x,y),z,a-90)
    def ro(x0,y0,x1,y1,*a,**k):rm(y0-2.3,TY-x1,y1-2.3,TY-x0,*a,**k)
    ro(-6.8,-20,6.8,-9.4,3.5,'wall',None);ro(-1.5,-9.6,1.5,-8.5,2.7,'conc',None)
    ro(-15.,-17.4,-7.2,-9.4,3.5,'wall',None);ro(-9.6,-9.6,-7.8,-8.5,2.7,'conc',None) # the shop next door, with the skeletons
    for c_,w_ in((0,3.),(-8.7,1.8)):
        for q in(-1,1):rbox((.14,.76,2.7),'metal',TO(c_+q*w_/2,-9.05,1.35),.02,1)
        rbox((w_+.26,.76,.15),'metal',TO(c_,-9.05,2.7),.02,1)
    for x in(-4.3,4.3,-12.4): # two open windows, no glass: climb straight through
        ro(x-1.85,-9.6,x+1.85,-8.5,2.0,'wall',None,'wall','wall',z0=.9)
        for y in(-9.42,-8.68):
            for q in(-1,1):rbox((.17,.09,2.28),'metal',TO(x+q*1.92,y,1.9),.012,1)
            for z in(.845,2.955):rbox((4.01,.09,.17),'metal',TO(x,y,z),.012,1)
        rbox((3.9,.95,.05),'conc',TO(x,-9.05,.885),.01,1)
        # outside, under each window: a worn olive plinth that leans out at the foot, with a pale cap
        A=[(-8.71,0),(-8.28,0),(-8.4,.8),(-8.71,.8)];W=[TO(x+q*2.12,y,z).translation[:] for q in(-1,1) for y,z in A];add(W,[(0,1,2,3),(7,6,5,4)]+[(i+4,(i+1)%4+4,(i+1)%4,i) for i in range(4)],'conc',Matrix.Identity(4));rbox((4.3,.42,.07),'conc',TO(x,-8.53,.83),.012,1)
    for x0,x1,y in((-6.8,-1.62,-9.42),(1.62,6.8,-9.42),(-6.8,6.8,-19.98)):rbox((x1-x0,.05,.13),'dark',TO((x0+x1)/2,y,.065),.008,1);rbox((x1-x0,.05,.07),'metal',TO((x0+x1)/2,y,3.46),.008,1)
    for x0,x1,y in((-15.,-14.3,-9.42),(-14.3,-9.7,-9.42),(-7.7,-7.2,-9.42),(-15.,-7.2,-17.38)):rbox((x1-x0,.05,.13),'dark',TO((x0+x1)/2,y,.065),.008,1);rbox((x1-x0,.05,.07),'metal',TO((x0+x1)/2,y,3.46),.008,1)
    for x in(-14.98,-7.22):rbox((.05,8.,.13),'dark',TO(x,-13.4,.065),.008,1);rbox((.05,8.,.07),'metal',TO(x,-13.4,3.46),.008,1)
    for x in(-13.,-9.2):
        for y in(-11.6,-15.2):panelight(*PO(x,y),3.49,NEU,46,0)
    rack(*PO(-8.7,-16.95),90,2.46,3.2,.42,('card',),'dark',5)
    for x in(-6.78,6.78):rbox((.05,10.6,.13),'dark',TO(x,-14.7,.065),.008,1);rbox((.05,10.6,.07),'metal',TO(x,-14.7,3.46),.008,1)
    T=TO(-6.18,-17.35,0,90);rbox((3.2,1.16,.05),'snow',T@Matrix.Translation((0,0,.74)),.012,2);rbox((3.14,1.1,.05),'metal',T@Matrix.Translation((0,0,.695)),.008,1)
    rbox((.66,1.06,.67),'cloth',T@Matrix.Translation((-1.22,0,.335)),.012,1);rbox((2.5,.03,.3),'metal',T@Matrix.Translation((.3,.5,.52)),.006,1)
    for q in(-.48,.48):rbox((.055,.055,.68),'metal',T@Matrix.Translation((1.5,q,.34)),.008,1)
    for k in range(3):rbox((.61,.02,.195),'cloth',T@Matrix.Translation((-1.22,-.535,.12+k*.215)),.01,1);rbox((.1,.03,.024),'metal',T@Matrix.Translation((-1.22,-.555,.16+k*.215)),.006,1)
    # the black office chair, in front of the desk and facing it
    T=TO(-5.05,-17.2,0,-74);rbox((.52,.5,.09),'dark',T@Matrix.Translation((0,0,.5)),.04,3);rbox((.46,.07,.62),'dark',T@Matrix.Translation((0,.29,.98))@Rx(-7),.03,3);rbox((.09,.03,.42),'dark',T@Matrix.Translation((0,.29,.66)),.01,1);rbox((.09,.2,.03),'dark',T@Matrix.Translation((0,.2,.45)),.01,1);lathe([(.034,.12),(.034,.3),(.022,.3),(.022,.46)],'dark',T,12)
    for q in(-1,1):rbox((.05,.27,.035),'dark',T@Matrix.Translation((q*.3,.02,.72)),.014,2);rbox((.03,.05,.24),'dark',T@Matrix.Translation((q*.3,.1,.6)),.008,1);rbox((.08,.05,.03),'dark',T@Matrix.Translation((q*.27,.1,.49)),.008,1)
    for k in range(5):t=k*1.2566+.3;c,s_=math.cos(t),math.sin(t);tube([(T@Vector((0,0,.14)))[:],(T@Vector((.32*c,.32*s_,.085)))[:]],[.034,.022],'dark',7);tube([(T@Vector((.32*c-.022*s_,.32*s_+.022*c,.034)))[:],(T@Vector((.32*c+.022*s_,.32*s_-.022*c,.034)))[:]],.034,'dark',10)
    lamp((*PO(-6.45,-17.6),1.5),WARM,7,.07)
    for x in(-4,0,4):
        for y in(-12.4,-17.):panelight(*PO(x,y),3.49,NEU,52,0)
    for x in(2.75,.23,-2.29):rack(*PO(x,-19.52),90,2.46,3.2,.42,('card',),'dark',5) # tall steel shelves with cardboard boxes along the back
    for x in(-3.92,-4.54): # two steel filing cabinets beside the desk
        T=TO(x,-19.6,0,180);rbox((.58,.66,1.36),'dark',T@Matrix.Translation((0,0,.68)),.012,2)
        for k in range(4):rbox((.52,.02,.3),'dark',T@Matrix.Translation((0,-.335,.2+k*.325)),.008,1);rbox((.16,.03,.022),'metal',T@Matrix.Translation((0,-.352,.26+k*.325)),.004,1);rbox((.1,.024,.045),'snow',T@Matrix.Translation((0,-.346,.17+k*.325)),.003,1)
    # next door: a snowman in the corner by the window
    sx,sy=PO(-14.0,-10.55);faceX,faceY=PO(-11.8,-13.4);fa=math.atan2(faceY-sy,faceX-sx);D=lambda f,s,z:(sx+math.cos(fa)*f-math.sin(fa)*s,sy+math.sin(fa)*f+math.cos(fa)*s,z)
    for r,z,q in((.66,.42,.86),(.47,1.17,.92),(.33,1.76,.95)):blob((sx,sy,z),r,'snow',(1,1,q),.05,3)
    for f,z in((.46,1.36),(.5,1.14),(.46,.92)):blob(D(f,0,z),.045,'dark',(1,1,1),0,2)
    for s in(-.11,.11):blob(D(.3,s,1.84),.036,'dark',(1,1,1),0,2)
    for k in range(6):a=-.62+k*.25;blob(D(.3,.21*math.sin(a),1.75-.12*math.cos(a)),.02,'dark',(1,1,1),0,1)
    tube([D(.3,0,1.77),D(.44,.01,1.76),D(.6,.03,1.74)],[.045,.03,.006],'eWarm' if False else 'card',8)
    n=28;HT=Tr(sx,sy,1.99)@Rx(5);V=[(r*math.cos(i*6.2832/n)*(1+.06*math.sin(i*6.2832/n*3+j)),r*math.sin(i*6.2832/n)*(1+.05*math.cos(i*6.2832/n*2)),z+(.05*math.cos(i*6.2832/n*2+.6) if j in(1,2) else .03*math.sin(i*6.2832/n*2) if j>3 else 0)) for j,(r,z) in enumerate(((.2,0),(.46,.0),(.46,.025),(.25,.035),(.235,.2),(.17,.29),(.02,.24))) for i in range(n)];add(V,[(j*n+i,j*n+(i+1)%n,j*n+n+(i+1)%n,j*n+n+i) for j in range(6) for i in range(n)],'dark',HT);lathe([(.25,.045),(.246,.1)],'red',HT,20);box(sx,sy-.2,2.05,(.09,.09,.09),20,'red')
    tube([D(.33*math.cos(a),.33*math.sin(a),1.52+.02*math.sin(3*a)) for a in[i*math.pi/8 for i in range(16)]],.075,'red',8,closed=True);tube([D(.36,.1,1.5),D(.47,.13,1.3),D(.5,.14,1.06)],[.075,.07,.06],'red',8)
    for s in(-1,1):
        tube([D(0,s*.42,1.3),D(.06,s*.78,1.5),D(.05,s*1.12,1.78)],[.03,.024,.014],'bark',6)
        for p,q in(((.055,s*.96,1.66),(.16,s*1.2,1.62)),((.055,s*1.02,1.7),(-.02,s*1.06,1.92))):tube([D(*p),D(*q)],[.016,.008],'bark',5)
    # skeletons on fluted marble drums, in front of the stockings
    def skeleton(px,py,turn,k=1.):
        T=Tr(*PO(px,py),0,turn)@Matrix.Scale(k,4);P=lambda x,y,z:(T@Vector((x,y,z)))[:]
        n=56;prof=((0,1.),(.05,1.),(.05,.93),(.5,.93),(.5,1.03),(.56,1.03));V=[(((.4 if j in(0,1,4,5) else .385-(.016 if i%4<2 else 0))*r)*math.cos(i*6.2832/n),((.4 if j in(0,1,4,5) else .385-(.016 if i%4<2 else 0))*r)*math.sin(i*6.2832/n),z) for j,(z,r) in enumerate(prof) for i in range(n)];add(V,[(j*n+i,j*n+(i+1)%n,j*n+n+(i+1)%n,j*n+n+i) for j in range(5) for i in range(n)]+[tuple(5*n+i for i in range(n))],'yarn',T);rbox((.24,.15,.12),'snow',T@Matrix.Translation((.12,-.3,.62))@Rx(-20),.008,1)
        tube([P(0,0,.55),P(0,0,1.0)],.018,'metal',8);tube([P(0,.02,.98),P(0,.045,1.2),P(0,.03,1.42),P(0,0,1.6)],[.034,.03,.028,.024],'beige',8)
        blob(P(0,.01,.99),.12*k,'beige',(1.2,.6,.5),.1,2)
        for i in range(6): # ribs
            z=1.12+i*.062;w=.115+.045*math.sin((i+1.2)/7*3.14);[tube([P(0,.045,z+.02),P(s*w*.85,.05,z+.015),P(s*w,-.03,z-.01),P(s*w*.55,-.115,z-.035),P(s*.012,-.125,z-.03)],.0115,'beige',5) for s in(-1,1)]
        tube([P(0,-.125,1.08),P(0,-.13,1.44)],.017,'beige',6)
        for s in(-1,1):
            tube([P(s*.02,-.1,1.47),P(s*.2,-.02,1.5)],.016,'beige',6);el=(s*.33,-.06,1.24);wr=(s*.52,-.2,1.12);tube([P(s*.2,-.01,1.49),P(*el)],[.02,.017],'beige',6)
            for o in(-.014,.014):tube([P(el[0],el[1],el[2]+o),P(wr[0],wr[1],wr[2]+o)],.0095,'beige',5)
            for f in range(4):a=(f-1.5)*.2;tube([P(*wr),P(wr[0]+s*.075,wr[1]-.05+a*.1,wr[2]-.01+a*.12),P(wr[0]+s*.12,wr[1]-.09+a*.16,wr[2]-.05+a*.18)],[.011,.009,.005],'beige',5)
        blob(P(0,-.02,1.78),.135*k,'beige',(.92,1.05,1.),.03,3);rbox((.13,.12,.07),'beige',T@Matrix.Translation((0,-.075,1.655)),.02,2)
        for s in(-1,1):blob(P(s*.05,-.135,1.785),.036*k,'dark',(1,.6,1),0,2)
        blob(P(0,-.152,1.725),.015*k,'dark',(1,.6,1.3),0,1)
        for i in range(7):rbox((.012,.012,.03),'snow',T@Matrix.Translation(((i-3)*.017,-.136,1.668)),.002,1)
    skeleton(-14.05,-12.55,4);skeleton(-14.05,-14.2,-4,.96);skeleton(-14.05,-15.85,2,1.02)
    # the machine with a monster standing in it: a round steel base with pipes, and a bell over it that comes out of the ceiling
    mx,my=PO(5.3,-14.45);MT=Tr(mx,my,0)
    lathe([(0,0),(.92,0),(.95,.03),(.95,.12),(.86,.15),(.86,.25),(.78,.3),(.76,.36),(.76,.52),(.79,.55),(.86,.57),(.88,.61),(.88,.73),(.85,.77),(0,.77)],'cloth',MT,18);lathe([(0,3.52),(.5,3.52),(.5,3.4),(.76,3.34),(.86,3.27),(.88,3.2),(.88,3.12),(.84,3.09),(.84,3.0),(.88,2.97),(.88,2.88),(.84,2.83),(.76,2.83),(.74,2.87),(0,2.87)],'cloth',MT,18)
    for a in(.9,2.4,3.9,5.4):c,s_=math.cos(a),math.sin(a);tube(bend([(mx+c*.7,my+s_*.7,.44),(mx+c*1.18,my+s_*1.18,.44),(mx+c*1.18,my+s_*1.18,.02)],.12),.08,'cloth',9);lathe([(0,0),(.14,0),(.14,.05),(0,.05)],'cloth',Tr(mx+c*1.18,my+s_*1.18,0),12);lathe([(0,0),(.12,0),(.12,.06),(0,.06)],'cloth',Matrix.Translation((mx+c*.77,my+s_*.77,.44))@Matrix.Rotation(a,4,'Z')@Ry(90),12)
    a=.4;tube([(mx+.5,my,3.4),(mx+.9,my-.3,3.44)],.06,'cloth',8)
    marks['statue']=[mx,.775,-my]
    for px,py,pz,ps,pa in((6.4,-9.95,0,.62,4),(6.42,-9.93,.62,.5,-7),(6.4,-19.6,0,.5,10)):box(*PO(px,py),pz,(ps,ps*.9,ps),pa)
    # floors upstairs, each with a drop ceiling below it and another one over it. The edge of every one is a dark girder with a band of pressed metal under it
    G1,G2=6.5,(13.5,17.5);EN,ES=8.8,-14.
    def gallery(x0,y0,x1,y1):
        deck(x0,y0,x1,y1,U,.2)
        for z in(3.17,6.27):rbox((x1-x0-.1,y1-y0-.1,.05),'ceil',Tr((x0+x1)/2,(y0+y1)/2,z),.005,1)
    gallery(X0,Y0,-G1,Y1);gallery(G1,Y0,11,Y1);gallery(-G1,Y0,G1,ES);gallery(-G1,EN,G1,Y1);gallery(G2[0],Y0,X1,Y1);gallery(11,Y0,G2[0],ES);gallery(11,EN,G2[0],Y1);gallery(11,-6.2,G2[0],-2.8)
    def edge(a,b):
        """girder and ribbed band along one open side, on both floors, and the railing"""
        a=Vector((*a,0));b=Vector((*b,0));L=(b-a).length;m=(a+b)/2;t=(b-a)/L;ax=abs(t.x)>.5
        for z in(U,H-.06):
            for q,h in((z-.03,.06),(z-.4,.06)):rbox((L,.26,h) if ax else (.26,L,h),'dark',Tr(m.x,m.y,q),.008,1)
            ribbed((a.x,a.y,z-.215),(b.x,b.y,z-.215),.31,.13,'dark',step=.09,dep=.04)
        rail((a.x,a.y),(b.x,b.y),U)
    for s in(-1,1):edge((s*G1,ES),(s*G1,EN))
    edge((-G1,ES),(G1,ES))
    for z in(U,):
        for x0,x1 in((-G1,-6.38),(-2.82,2.82),(6.38,G1)):
            if x1-x0>1:edge((x0,EN),(x1,EN))
    for a,b in((-14,-6.2),(-2.8,8.8)):
        for x in(11,13.5):edge((x,a),(x,b))
        for y in(a,b):edge((11,y),(13.5,y))
    # the two ways up, one left and one right
    for x in(-4.6,4.6):
        stairs(x,4.12,0,13,3.5,U,.36);T=Tr(x,11.,U)
        for q in(-1,1):rbox((.14,.4,2.6),'dark',T@Matrix.Translation((q*1.5,0,1.3)),.02,1)
        rbox((3.28,.4,.16),'dark',T@Matrix.Translation((0,0,2.6)),.02,1);tl(x,12.,5.96,RED if x>0 else GREEN,26)
    # rough square pillars: tall ones beside the tree, short ones carrying the floors
    for s in(-1,1):
        for y in(-13.5,-9.1,-.1):pillar(s*6.05,y,H,.72)
        for y in(9.3,):pillar(s*6.95,y,3.2,.6)
    for y in(-13.5,-9.1,-.1,4.4,9.3):pillar(10.6,y,3.2,.6);pillar(13.9,y,3.2,.6)
    for y in(-9.6,3.):pillar(12.25,y,H,.6)
    for x in(-2.4,2.4):pillar(x,9.4,3.2,.6)
    for x in(-3.2,3.2):pillar(x,-14.4,3.2,.6)
    # closed shop windows and pale doors along the walls, both floors
    def shop(x,y,z,a,w=2.4,h=1.7):
        T=Tr(x,y,z,a);rbox((w,.05,h),'snow',T@Matrix.Translation((0,0,.95+h/2)),.004,1)
        for q in(-1,1):rbox((.1,.12,h+.1),'metal',T@Matrix.Translation((q*w/2,0,.95+h/2)),.01,1);rbox((w+.1,.12,.1),'metal',T@Matrix.Translation((0,0,.95+h/2+q*h/2)),.01,1)
    def shut(x,y,z,a,w=1.05,h=2.15):
        T=Tr(x,y,z,a);rbox((w,.06,h),'snow',T@Matrix.Translation((0,0,h/2)),.01,1);rbox((.05,.12,.05),'dark',T@Matrix.Translation((w*.38,-.05,1.02)),.01,1);rbox((w-.3,.075,h*.3),'snow',T@Matrix.Translation((0,0,h*.72)),.01,1);rbox((w-.3,.075,h*.3),'snow',T@Matrix.Translation((0,0,h*.28)),.01,1)
        for q in(-1,1):rbox((.09,.14,h+.08),'metal',T@Matrix.Translation((q*w/2,0,h/2)),.01,1)
        rbox((w+.18,.14,.09),'metal',T@Matrix.Translation((0,0,h+.03)),.01,1)
    for y,k in((-12.6,0),(-9.4,1),(-6.6,0),(-1.8,0),(.9,1),(3.9,0)):(shut if k else shop)(X1-.03,y,0,-90)
    for y,k in((-13.6,0),(-10.6,0),(-8.,1),(-4.2,0),(-.6,0),(2.1,1),(5.2,0)):(shut if k else shop)(X1-.03,y,U,-90)
    for y,k in((-13.,0),(-9.8,0),(-7.2,1),(-4.,0),(-.6,0),(2.,1),(5.,0)):(shut if k else shop)(X0+.03,y,U,90)
    shut(X0+.03,-13.4,0,90)
    for x,k in((-7.6,0),(-4.3,0),(-1.,1),(2.2,0),(5.6,0),(9.,1),(14.6,0)):(shut if k else shop)(x,Y0+.03,0,180);(shop if k else shut)(x,Y0+.03,U,180)
    for x,k in((-8.6,0),(0,1),(8.8,0),(15.2,1)):(shut if k else shop)(x,Y1-.03,U,0)
    for x,k in((-8.6,0),(-1.4,1),(1.4,1),(8.8,0),(15.2,0)):(shut if k else shop)(x,Y1-.03,0,0)
    # dark roof over the tree: deep girders across, long ducts and pipes slung under them
    for y in(-13.2,-9.6,.6,3.6,6.6):rbox((13,.3,.6),'dark',Tr(0,y,H-.3),.02,1);rbox((13,.56,.07),'dark',Tr(0,y,H-.62),.01,1);rbox((2.4,.3,.6),'dark',Tr(12.25,y,H-.3),.02,1)
    for s in(-1,1):
        for x,z,h,w in((4.45,H-.95,.5,.56),(5.92,H-.92,.42,.44)):ribbed((s*x,ES+.1,z),(s*x,EN-.1,z),h,w,'dark')
        bundle((s*5.2,ES+.1,H-.98),(s*5.2,EN-.1,H-.98),(.17,.1,.1),((0,0,'metal'),(.32,.05,'dark'),(-.3,.05,'metal')),.9)
    ribbed((12.25,ES+.1,H-.9),(12.25,EN-.1,H-.9),.46,.6,'dark');bundle((11.6,ES+.1,H-.95),(11.6,EN-.1,H-.95),(.13,),((0,0,'metal'),),.9)
    # the pipes: rows of ribbed ducts and pipes side by side under both floors, all the way down
    for x,d in((-6.95,-1),(6.95,1),(13.95,1)):
        ribbed((x,Y0+.2,2.84),(x,Y1-.2,2.84),.46,.32,'dark');bundle((x+d*.62,Y0+.2,2.98),(x+d*.62,Y1-.2,2.98),(.075,.055),((-.1,0,'dark'),(.12,.02,'metal')),.14);ribbed((x,Y0+.2,5.94),(x,Y1-.2,5.94),.42,.3,'dark');bundle((x+d*.5,Y0+.2,6.1),(x+d*.5,Y1-.2,6.1),(.07,),((0,0,'dark'),),.12)
    for x in(-10.6,10.55,17.05):ribbed((x,Y0+.2,2.9),(x,Y1-.2,2.9),.36,.4)
    for x in(-10.5,17.):
        bundle((x,Y0+.2,5.75),(x,Y1-1.1,5.75),(.12,.07),((0,0,'metal'),(-.02,-.25,'dark')),.45);pipe([(x,Y1-1.2,5.75),(x,Y1-.4,5.75),(x,Y1-.4,U)],.15);pipe([(x,Y1-.4,U-.1),(x,Y1-.4,0)],.15)
    ribbed((-6.2,-14.45,2.84),(6.2,-14.45,2.84),.46,.32,'dark');ribbed((-2.7,9.1,2.84),(2.7,9.1,2.84),.46,.32,'dark')
    for s in(-1,1): # thin pale pipes up the tall pillars
        for y in(-13.5,-9.1,-.1):
            for q,rr in((-.14,.055),(.06,.04)):pipe([(s*5.62,y+q,0),(s*5.62,y+q,H-1.3)],rr)
            for z in(.5,2.2,4.2):rbox((.05,.36,.05),'dark',Tr(s*5.64,y-.04,z),.01,1)
    for y in(2.42,10.25):
        for q,rr in((0,.075),(.22,.055)):pipe([(-10.86,y+q,0),(-10.86,y+q,3.1)],rr)
    for x,y in((17.36,-15.8),(17.36,7.4)): # pairs of pale pipes that climb the wall and turn along it
        for q,rr in((0,.075),(.24,.055)):pipe([(x,y+q,0),(x,y+q,2.5-q),(x,y-1.6 if y>8 else y+1.6,2.5-q)],rr)
    # red and green panels set into every ceiling, cold light high over the tree
    K=(GREEN,RED,GREEN,RED,GREEN,RED,GREEN)
    for x,o in((-8.8,0),(8.9,1),(15.6,0)):
        for i,y in enumerate((-15.4,-11.3,-7.2,-3.1,1.,5.1,9.2)):
            c=K[(i+o)%7];panelight(x,y,3.14,c,64 if c==COOL else 44,90);panelight(x,y,6.24,(d2:=K[(i+o+1)%7]),64 if d2==COOL else 44,90)
    for x,c in((-3.4,RED),(0,GREEN),(3.4,RED)):panelight(x,-15.6,3.14,c,60);panelight(x,-15.6,6.24,c,60)
    for x,c in((-1.6,GREEN),(1.6,RED)):panelight(x,9.9,3.14,c,44)
    panelight(0,9.9,6.24,COOL,60)
    for x,y in((-8.8,-5.1),(-8.8,3.),(8.9,-5.2),(8.9,3.),(15.6,-5.2),(15.6,3.)):lamp((x,y,2.2),COOL,20,.6);lamp((x,y,5.4),COOL,22,.6)
    for x,y in((-2.6,-11.6),(2.6,-11.6),(-2.6,2.2),(2.6,2.2)):tl(x,y,H-.72,COOL,150,L=2.2)
    for y in(-10.4,.6,6.):lamp((12.25,y,5.2),COOL,60,.5)
    lamp((TX,TY,H+2.4),MOON,620,1.6)
    rack(-1.4,-16.35,0,2.6,2.7,.6,('card',),'dark');barrel(7.6,10.2);barrel(8.2,10.45,'green')
    marks.update(spawn=[sp(-18.7,TY)],yaw=-math.pi/2,pc=[PO(-6.31,-17.75)[0],.765,-PO(-6.31,-17.75)[1]],pcr=0.,lampAt=[PO(-6.34,-16.95)[0],.765,-PO(-6.34,-16.95)[1]],boxes=marks.get('boxes',[]),tree=[TX,.02,-TY],hole=[TX,H+.5,-TY,4,4.5],mon=[],wreaths=[],stockings=[]);LS=(3072,3072)
if Z=='den': # what is past the two openings: one big room with a giant tree, wide halls all the way round it, and a big room off each hall: left, right and straight on. The game hangs it at (0, 3.4, -34)
    TR=(-10.5,-12.5,10.5,8.5);HH=4.;DH=3.2;W4=('wall','wains','ceil','floor')
    plan=[(-17.5,-20.,17.5,-15.,HH,*W4,1.3),(-17.5,-20.,-12.5,16.,HH,*W4,1.3),(12.5,-20.,17.5,16.,HH,*W4,1.3),(-17.5,11.,17.5,16.,HH,*W4,1.3),
        (-29.,-9.,-19.2,7.,4.4,*W4,1.3),(19.2,-9.,29.,7.,4.4,*W4,1.3),(-8.5,17.8,8.5,27.6,4.4,*W4,1.3)] # x0,y0,x1,y1,h,wall,wains,ceil,floor,wh; later ones win the colours
    for k in(-1,1):plan.append((k*4.6-1.5,-21.4,k*4.6+1.5,-19.9,2.6,'conc',None,'conc','conc',0));frame(k*4.6,-19.98,3.,2.6,'y',.3)
    gaps=[(-5.,-13.75,4.4,'y',2.7),(5.,-13.75,4.4,'y',2.7),(0,9.75,5.,'y',2.7),(-11.5,-2.,5.,'x',2.2),(11.5,-2.,5.,'x',2.2),(-18.35,-1.,4.4,'x',1.9),(18.35,-1.,4.4,'x',1.9),(0,16.9,4.6,'y',2.)]
    for x,y,w,ax,L in gaps:
        plan.append((x-w/2,y-L/2,x+w/2,y+L/2,DH,'conc','wains','conc','floor',1.3) if ax=='y' else (x-L/2,y-w/2,x+L/2,y+w/2,DH,'conc','wains','conc','floor',1.3));frame(x,y,w,DH,ax,L-.3)
    plan.append((*TR,12.6,'wall','conc','ceil','floor',3.3))
    # the shell: overlapping rooms melted together on their own grid
    xs=sorted({round(v,3) for p in plan for v in(p[0],p[2])});ys=sorted({round(v,3) for p in plan for v in(p[1],p[3])});nx,ny=len(xs)-1,len(ys)-1;G=[[None]*ny for _ in range(nx)]
    import bisect
    for p in plan:
        a0,a1=(bisect.bisect_left(xs,round(v,3)) for v in(p[0],p[2]));b0,b1=(bisect.bisect_left(ys,round(v,3)) for v in(p[1],p[3]))
        for a in range(a0,a1):
            for b in range(b0,b1):
                q=G[a][b]
                if q is None or p[4]>=q[4]:G[a][b]=p
    V=[];F=[];MI=[]
    def quad(P,m):b=len(V);V.extend(P);F.append((b,b+1,b+2,b+3));MI.append(MN.index(m))
    for top in(0,1): # floors and ceilings, merged into the largest rectangles
        key=lambda p:None if p is None else ((p[8],) if not top else (p[7],p[4]));U=[[False]*ny for _ in range(nx)]
        for a in range(nx):
            for b in range(ny):
                k=key(G[a][b])
                if k is None or U[a][b]:continue
                e=b
                while e<ny and not U[a][e] and key(G[a][e])==k:e+=1
                f=a+1
                while f<nx and all(not U[f][c] and key(G[f][c])==k for c in range(b,e)):f+=1
                for c in range(a,f):
                    for d in range(b,e):U[c][d]=True
                z=k[1] if top else 0.;Q=[(xs[a],ys[b],z),(xs[f],ys[b],z),(xs[f],ys[e],z),(xs[a],ys[e],z)];quad(Q[::-1] if top else Q,k[0])
    hz=lambda q:q[4] if q else 0.
    for ax in(0,1): # walls: wherever a taller space meets a lower one, or solid ground
        for a in range(nx+1 if ax==0 else ny+1):
            line=(xs if ax==0 else ys)[a];n=ny if ax==0 else nx;at=lambda c,d:(G[c][d] if ax==0 else G[d][c]) if 0<=c<(nx if ax==0 else ny) else None
            for side in(0,1):
                run=None
                for b in range(n+1):
                    me_=at(a-1+side,b) if b<n else None;ot=at(a-side,b) if b<n else None;k=None
                    if me_ and hz(me_)>hz(ot)+1e-6 and not(ax==1 and abs(line+21.4)<.01):k=(hz(ot),me_[4],me_[5],me_[6],me_[9])
                    if run and k!=run[0]:
                        (z0,z1,wl,wn,wh),b0=run;u0,u1=(ys if ax==0 else xs)[b0],(ys if ax==0 else xs)[b]
                        lv=[(0,.12,'dark'),(.12,wh,wn),(wh,z1,wl)] if wn else [(0,z1,wl)]
                        for l0,l1,m in lv:
                            l0,l1=max(l0,z0),min(l1,z1)
                            if l1-l0<1e-4:continue
                            P=[(line,u0,l0),(line,u1,l0),(line,u1,l1),(line,u0,l1)] if ax==0 else [(u0,line,l0),(u1,line,l0),(u1,line,l1),(u0,line,l1)];quad(P if (side==0)==(ax==1) else P[::-1],m) # facing into the room is fixed below
                        run=None
                    if k and not run:run=(k,b)
    def inside(X,Y,Z_):a=bisect.bisect_right(xs,X)-1;b=bisect.bisect_right(ys,Y)-1;return 0<=a<nx and 0<=b<ny and hz(G[a][b])>Z_
    for k,f in enumerate(F): # every wall looks into the room it belongs to
        P=[Vector(V[i]) for i in f];n=(P[1]-P[0]).cross(P[2]-P[1]).normalized()
        if abs(n.z)<.5:
            c=(P[0]+P[2])/2;e=P[1]-P[0];o=c+n*.02
            if not inside(o.x,o.y,c.z):F[k]=f[::-1]
    shell=(V,F,MI)
    # red and green panels down every hall, with a cold one here and there
    C3=(RED,GREEN,COOL)
    for i,x in enumerate((-15,-9.5,-4.6,0,4.6,9.5,15)):panelight(x,-17.5,HH-.02,(c:=C3[(i+1)%3]),52 if c==COOL else 66)
    for i,x in enumerate((-15,-9,-3,3,9,15)):panelight(x,13.5,HH-.02,(c:=C3[i%3]),52 if c==COOL else 66)
    for s_ in(-1,1):
        for i,y in enumerate((-12.4,-7.,-1.,4.6,9.4)):panelight(s_*15,y,HH-.02,(c:=C3[(i+(s_>0))%3]),52 if c==COOL else 66,90)
        for x,y,c in((-2.6,-4.6,COOL),(2.6,2.6,RED if s_<0 else GREEN),(-2.6,3.4,GREEN),(2.6,-5.2,COOL)):panelight(s_*24.1+x,-1+y*.95,4.38,c,64 if c==COOL else 50)
    for x,y,c in((-4.4,20.4,COOL),(4.4,20.4,RED),(-4.4,24.9,GREEN),(4.4,24.9,COOL)):panelight(x,y,4.38,c,64 if c==COOL else 50)
    # the tree's room: dark plaster below, a pressed-metal ledge, white corrugated sheet with rusty posts above, panels glowing in the roof
    for x0,y0,x1,y1 in((-10.44,-12.5,-10.44,8.5),(10.44,-12.5,10.44,8.5),(-10.5,-12.44,10.5,-12.44),(-10.5,8.44,10.5,8.44)):ribbed((x0,y0,3.55),(x1,y1,3.55),.5,.3,'dark',step=.12,dep=.05)
    for x,y,c in((-6.6,-8.6,RED),(0,-9.4,GREEN),(6.6,-8.6,RED),(-6.8,-2,GREEN),(6.8,-2,GREEN),(-6.6,4.8,RED),(0,6.2,GREEN),(6.6,4.8,RED)):
        T=Tr(x,y,12.57);rbox((1.86,.96,.03),'metal',T,.005,1);rbox((1.76,.86,.03),EM(c),T@Matrix.Translation((0,0,-.012)),.004,1);[rbox((.05,.9,.03),'metal',T@Matrix.Translation((q,0,-.02)),.004,1) for q in(-.45,.45)];lamp((x,y,11.4),c,170,.6)
    lamp((-6.5,-9,7.4),MOON,330,1.);lamp((6.5,5.4,7.4),MOON,330,1.);lamp((6.8,-8.,4.4),COOL,120,.6);lamp((-6.8,4.6,4.4),COOL,120,.6)
    # pipes along the halls, shelves and barrels in the three rooms
    for s_ in(-1,1):
        ribbed((s_*17.05,-19.8,3.55),(s_*17.05,15.8,3.55),.4,.5);bundle((s_*12.95,-14.6,3.62),(s_*12.95,10.6,3.62),(.12,.08),((0,0,'metal'),(.26,.02,'dark')),.3)
        for y in(-7.4,5.4):rack(s_*28.4,y,90,2.6,2.7,.6,('card',),'dark')
        rack(s_*22.,6.4,0,2.6,2.7,.6,('card',),'dark');rack(s_*25.4,6.4,0,2.6,2.7,.6,('card',),'dark');rack(s_*22.4,-8.4,0,2.6,2.7,.6,('card',),'dark');barrel(s_*28.4,-3.6,'red');barrel(s_*28.5,-2.9,'green');crate(s_*20.4,5.9,0,.9,12);crate(s_*20.3,5.8,.9,.7,-9);pillar(s_*24.1,-1.,4.4,.8)
    ribbed((-12.2,15.6,3.55),(12.2,15.6,3.55),.4,.5);ribbed((-12.2,-15.45,3.55),(12.2,-15.45,3.55),.4,.5)
    for x in(-6.6,-3.4,3.4,6.6):rack(x,27.,0,2.6,2.7,.6,('card',),'dark')
    crate(-7.7,18.6,0,.9,7);crate(7.6,18.7,0,.9,-11);crate(7.6,18.7,.9,.7,20);barrel(-7.9,22.6);barrel(7.9,23.4,'green')
    marks.update(spawn=[sp(-5,-17.5)],mon=[sp(0,24),sp(-24,2),sp(24,2),sp(-15,13),sp(15,13)],tree=[0,.0,2.],room=[-10.5,-8.5,10.5,12.5],ext=30);LS=(3072,2048)
if Z=='mill':
    # five big rooms on a cross, four corner rooms, one ring of corridors
    rm(-9,-8,9,8,7.5,'conc','wains','conc');rm(-3,-3,3,3,3,'conc',None,'dark','conc',z0=7.3)
    rm(-11,16,11,28,5,'conc','wains','metal');rm(18,-7,31,9,3.1);rm(-11,-28,11,-16,4.4,'brick','brick','metal',wh=1.6);rm(-31,-9,-18,9,4,'wall','red')
    rm(19,17,29,27,4.2,'conc','conc','metal');rm(-29,17,-19,27,4.2,'brick','brick','ceil',wh=1.6);rm(19,-27,29,-17,3.1);rm(-29,-27,-19,-17,3.4,'brick','green','ceil',wh=1.5)
    for a in((-1.6,7.5,1.6,16.5),(-1.6,-16.5,1.6,-7.5),(8.5,-1.6,18.5,1.6),(-18.5,-1.6,-8.5,1.6),(10.5,20.4,19.5,23.6),(-19.5,20.4,-10.5,23.6),(10.5,-23.6,19.5,-20.4),(-19.5,-23.6,-10.5,-20.4),(22.4,8.5,25.6,17.5),(22.4,-17.5,25.6,-6.5),(-25.6,8.5,-22.4,17.5),(-25.6,-17.5,-22.4,-8.5)):rm(*a,2.9)
    vent([(8.6,6),(13.4,6),(13.4,17)]);vent([(-8.6,-6),(-13.4,-6),(-13.4,-15),(-10.6,-18)][:3]+[(-13.4,-18.5),(-10.6,-18.5)]);vent([(10.6,-18),(16,-18),(16,-5),(18.6,-5)]);vent([(-10.6,18),(-15,18),(-15,6),(-18.6,6)])
    for x,y,ax in((0,7.9,'y'),(0,16.1,'y'),(0,-7.9,'y'),(0,-16.1,'y'),(8.9,0,'x'),(18.1,0,'x'),(-8.9,0,'x'),(-18.1,0,'x'),(10.9,22,'x'),(19.1,22,'x'),(-10.9,22,'x'),(-19.1,22,'x'),(10.9,-22,'x'),(19.1,-22,'x'),(-10.9,-22,'x'),(-19.1,-22,'x'),(24,8.9,'y'),(24,17.1,'y'),(24,-6.9,'y'),(24,-17.1,'y'),(-24,8.9,'y'),(-24,17.1,'y'),(-24,-8.9,'y'),(-24,-17.1,'y')):frame(x,y,3.2,2.9,ax,.3)
    # corridor lights
    for x,y,a,c,on in((0,10.4,90,COOL,1),(0,14,90,COOL,0),(0,-10.4,90,RED,1),(0,-14,90,COOL,1),(11.4,0,0,COOL,1),(15.6,0,0,COOL,0),(-11.4,0,0,GREEN,1),(-15.6,0,0,COOL,1),(13,22,0,COOL,1),(17,22,0,RED,1),(-13,22,0,COOL,0),(-16,22,0,COOL,1),(13,-22,0,COOL,1),(17,-22,0,COOL,0),(-14.6,-22,0,GREEN,1),(24,11,90,COOL,1),(24,14.6,90,COOL,0),(24,-9.4,90,COOL,0),(24,-13,90,RED,1),(-24,12.8,90,COOL,1),(-24,-12.8,90,COOL,1)):tl(x,y,2.86,c,30,a,on=on)
    # atrium: snow through the broken roof, a gallery on three sides
    for x in(-5.6,5.6):
        for y in(-4.8,4.8):pillar(x,y,7.5,.8)
    deck(-9,5.4,9,8,3.4);deck(-9,-8,-6.4,5.4,3.4);deck(6.4,-3.4,9,5.4,3.4);rail((-6.4,5.4),(6.4,5.4),3.4);rail((-6.4,-8),(-6.4,5.4),3.4);rail((6.4,-3.4),(6.4,5.4),3.4);stairs(7.8,-7.3,0,13,1.6,3.4,.3)
    for i in range(16):a=rnd.random()*6.28;d=rnd.random()**.5*4;drift(d*math.cos(a),d*math.sin(a),rnd.uniform(.5,1.5),rnd.uniform(.05,.2))
    lamp((0,0,9.8),MOON,520,1.4);tl(-7.7,-2,3.17,GREEN,26,90);tl(0,6.8,3.17,COOL,30);tl(7.7,2,3.17,RED,26,90);tl(-3,6.7,7.46,COOL,60);tl(5,6.7,7.46,COOL,60);tl(-7.7,0,7.46,COOL,60,90)
    crate(-3.6,-6.4,0,1.);crate(-4.8,-6.7,0,1.,8);crate(-4.2,-6.6,1.,.9,-14);crate(3.8,3.2,0,1.1,30);box(-8.2,7.2,3.4,(1.,.8,.7),9);box(-7.1,7.4,3.4,(.8,.7,.6),-20);duct([(-8.6,-7.6,6.6),(-8.6,7.6,6.6),(8.6,7.6,6.6)],.6);spool(5.4,-6.6,0,.5,1.);spool(3.9,-7.1,0,.38,.8,'green',35)
    # stock room
    for x in(-7.6,-3.4,3.4,7.6):
        for y in(18.9,22,25.1):
            if not(abs(x)<4 and y==22 and x>0):rack(x,y,90 if 0 else 0,3.,rnd.choice([2.7,3.1]))
    box(3.2,22,0,(1.1,1.1,.9),12);box(3.4,22.1,.9,(.8,.8,.7),-10);box(4.6,22.6,0,(.8,.9,.7),33)
    for x,c,on in((-7,COOL,1),(-1,COOL,1),(6,WARM,1)):tl(x,20.4,4.96,c,75);tl(x,24.4,4.96,c,60,on=x!=6)
    duct([(-10.5,27.3,4.5),(10.5,27.3,4.5)],.5);pipe([(-10.8,16.3,0),(-10.8,16.3,4.7),(10.8,16.3,4.7)],.07,'red')
    # offices
    for x in(21.2,27.8):
        for y in(-4.6,-.9,5.6):
            a=90 if x<24 else -90;desk(x-.9*(1 if x<24 else -1),y+.4,a);crt(x-.98*(1 if x<24 else -1),y+.5,.765,a);chair(x+.35*(1 if x<24 else -1),y+.3,a+rnd.uniform(-60,60));panel(x-.3*(1 if x<24 else -1),y+1.55,0,2.4)
    for x,y,on in((21.5,-3.6,1),(28,-3.6,0),(24.6,1.2,1),(21.5,6.4,0),(28,6.4,1)):tl(x,y,3.06,COOL,42,on=on)
    locker(24.2,-6.6,180,3) if 0 else None;box(30.3,8.3,0,(.8,.8,.7),10);box(18.7,8.3,0,(.7,.9,.8),0)
    # sewing hall
    for x in(-7.5,-4.6,4.6,7.5):
        for y in(-25.6,-22.6,-19.4):sewer(x,y,90 if x<0 else -90);rlathe([(0,0),(.17,0),(.17,.02),(.03,.05),(.03,.4),(.17,.43),(.17,.47),(0,.48)],'wood',Tr(x+(.62 if x<0 else -.62),y,0),14,.01)
    for x,y,m in((-10.2,-27.2,'yarn'),(-9.2,-27.4,'green'),(10.2,-27.1,'yarn'),(10.3,-26.1,'beige')):spool(x,y,0,.42,.95,m)
    for x,c in((-6,WARM),(0,COOL),(6,WARM)):tl(x,-19.8,4.36,c,62,on=x!=0);tl(x,-24.8,4.36,c,62)
    for y in(-24.6,-20.2):tube([(-10.9,y,3.7),(10.9,y,3.7)],.035,'metal',6)
    # toy shop
    for y in(-6,-2.9,3.4,6.6):rack(-28.8,y,0,2.6,2.2,.85);rack(-20.9,y,0,2.6,2.2,.85) if abs(y)>3 else None
    counter(-24.6,-6.6,0,3.2);crt(-25.4,-6.6,.97,180);tl(-28,-5,3.96,WARM,48);tl(-21,-4,3.96,RED,48);tl(-28,4.6,3.96,COOL,48);tl(-21,5,3.96,WARM,48,on=False);tl(-24.5,0,3.96,COOL,42)
    # corner rooms: boiler, wash room, security, cold store
    rlathe([(0,.3),(1.2,.3),(1.35,.6),(1.35,2.6),(1.1,3.),(.4,3.2),(.3,3.3),(.3,4.3)],'red',Tr(26.6,24.6,0),28,.08);[rbox((.2,.2,.4),'dark',Tr(26.6+math.cos(k)*1.,24.6+math.sin(k)*1.,.2)) for k in(.8,2.4,3.9,5.5)];pipe([(26.6,23.2,1.4),(26.6,19,1.4),(26.6,19,4.1)],.14);pipe([(25.2,24.6,2.),(21,24.6,2.),(21,24.6,4.1)],.11);barrel(20,18);barrel(20.7,17.8,'green');barrel(20.1,18.8,'red');lamp((26.6,22.7,.8),WARM,40);rbox((.5,.06,.34),'eWarm',Tr(26.6,23.24,.95),.02,1);tl(22,20,4.16,RED,50)
    for i in range(4):y=18.4+i*1.9;panel(-28.2,y,0,1.5,2.);rbox((.4,.55,.42),'snow',Tr(-28.6,y+.95,.22),.08,3)
    for i in range(4):x=-21+0*i;rbox((.5,.62,.16),'snow',Tr(-19.35,18.4+i*1.3,.85),.05,3)
    for y,on in((19.5,1),(24.4,0)):tl(-24,y,4.16,COOL,46,on=on)
    for k in range(2):desk(26.8,-26.2+0*k,180,2.);[crt(26.2+q*.62,-26.3,.765,180) for q in(0,1.1)];chair(26.6,-25.,170);locker(20.6,-26.7,180,5);tl(24,-20,3.06,COOL,40);tl(24,-24.6,3.06,GREEN,34);rack(28.5,-20.4,90,2.6,2.3)
    for x in(-27,-21):tube([(x,-26.9,2.9),(x,-17.1,2.9)],.04,'metal',6)
    rbox((2.2,1.,.9),'metal',Tr(-24,-25.6,.45),.03,1);tl(-24,-19.6,3.36,GREEN,46);tl(-24,-24.6,3.36,COOL,40);barrel(-28.4,-26.4);crate(-20,-26.2,0,1.)
    marks.update(spawn=[sp(0,-4.4),sp(24.6,1.6),sp(-24.6,1.6),sp(0,22),sp(0,-22),sp(-13,.5),sp(12.6,-.5),sp(-24,20),sp(24,-22),sp(20.6,24)],mon=[sp(0,26.6,0),sp(-24,-22,0),sp(23,19,0),sp(0,-26.6,0)],hang=[[x,3.65,-y] for x,y in((-9.4,-24.6),(-6.1,-20.2),(-2.2,-24.6),(1.8,-20.2),(3.2,-24.6),(6.4,-20.2),(9.3,-24.6))]+[[x,2.86,-y] for x,y in((-27,-19),(-27,-22.6),(-21,-20.6),(-21,-24))],hole=[0,7.5,0,3,3],vents=[[8.4,5.5,14,17],[-14,-6.6,-8.4,-5.4],[-14,-19,-12.8,-5.4],[-14,-19.1,-10.4,-17.9],[10.4,-18.6,16.6,-17.4],[15.4,-18.6,16.6,-4.4],[15.4,-5.6,18.6,-4.4],[-15.6,17.4,-10.4,18.6],[-15.6,5.4,-14.4,18.6],[-18.6,5.4,-14.4,6.6],[8.4,5.4,14,6.6]]);LS=(2048,2048)
if Z=='forest': # Be The Monster only: dead trees under a red moon
    from mathutils import noise as NZ
    nz=lambda x,y,f,o=0:NZ.noise(Vector((x*f+o,y*f-o,o*.7)));ss=lambda a,b,v:(lambda t:t*t*(3-2*t))(min(1,max(0,(v-a)/(b-a))))
    EDGE=lambda x,y:30.5+1.8*nz(x/8,y/8,1.,7)
    def ground(x,y):d=math.hypot(x,y);e=EDGE(x,y);return .09*nz(x,y,.22,3)+.03*nz(x,y,.9,5)+ss(e,e+4.5,d)*(6.5+2.6*nz(x,y,.16,9)+1.1*nz(x,y,.6,2))
    G=.75;N=52;gv=[];gf=[]
    for j in range(-N,N+1):
        for i in range(-N,N+1):
            x=i*G+(.18*nz(i*3.1,j*2.7,1,1) if abs(i)<N else 0);y=j*G+(.18*nz(i*2.3,j*3.3,1,4) if abs(j)<N else 0);gv.append((x,y,ground(x,y)))
    W=2*N+1;gf=[(j*W+i,j*W+i+1,j*W+W+i+1,j*W+W+i) for j in range(W-1) for i in range(W-1) if math.hypot((i-N+.5)*G,(j-N+.5)*G)<38.5]
    put=[]
    def free(x,y,r):return all(math.hypot(x-a,y-b)>r+q for a,b,q in put)
    def limb(p,d,L,r,seg,n=4,up=.25,wob=.5):
        """one crooked branch; returns its points"""
        P=[Vector(p)];d=Vector(d).normalized()
        for k in range(n):d=(d+Vector((rnd.uniform(-wob,wob),rnd.uniform(-wob,wob),rnd.uniform(-wob,wob)*.6+up))*.42).normalized();P.append(P[-1]+d*L/n)
        tube([q[:] for q in P],[max(.006,r*(1-.88*(k/n)**.9)) for k in range(n+1)],'bark',seg);return P
    def dead(x,y,h,r):
        z=ground(x,y);a0=rnd.random()*6.28;lx,ly=rnd.uniform(-.09,.09),rnd.uniform(-.09,.09);n=7;P=[];R=[]
        for k in range(n+1):t=k/n;P.append((x+lx*h*t*t+.16*r*4*math.sin(t*5+a0)*t,y+ly*h*t*t+.16*r*4*math.cos(t*4.2+a0)*t,z-.25+t*(h+.25)));R.append(r*((1.55 if k==0 else 1.12 if k==1 else 1)-.86*t**1.15))
        tube(P,R,'bark',10)
        for q in range(rnd.randint(4,6)):a=a0+q*1.2+rnd.uniform(-.3,.3);c,s_=math.cos(a),math.sin(a);L=r*rnd.uniform(3,5);tube([(x+c*r*.4,y+s_*r*.4,z+r*1.5),(x+c*r*1.5,y+s_*r*1.5,z+r*.42),(x+c*L,y+s_*L,ground(x+c*L,y+s_*L)-.06)],[r*.5,r*.36,r*.1],'bark',6)
        for q in range(rnd.randint(6,9)):
            t=rnd.uniform(.3,.94);k=min(n-1,int(t*n));f=t*n-k;p=Vector(P[k]).lerp(Vector(P[k+1]),f);rr=R[k]*(1-f)+R[k+1]*f;a=a0+q*2.4+rnd.uniform(-.5,.5);L=h*(1-t*.6)*rnd.uniform(.22,.42);B=limb(p,(math.cos(a),math.sin(a),rnd.uniform(.05,.7)),L,rr*.62,5)
            for w in range(rnd.randint(1,3)):b=B[rnd.randint(1,3)];a2=a+rnd.uniform(-1.3,1.3);limb(b,(math.cos(a2),math.sin(a2),rnd.uniform(0,.9)),L*rnd.uniform(.3,.55),rr*.24,3,3,.2,.7)
    def rock(x,y,q):
        bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3 if q>.6 else 2,radius=1);o=rnd.random()*50;V=[];sx,sy,sz=q*rnd.uniform(.8,1.3),q*rnd.uniform(.8,1.3),q*rnd.uniform(.55,.95)
        for v in bm.verts:p=v.co*(1+.42*NZ.noise(v.co*1.25+Vector((o,0,0)))+.12*NZ.noise(v.co*3.4+Vector((0,o,0))));V.append((x+p.x*sx,y+p.y*sy,ground(x,y)+q*.12+p.z*sz))
        bm.verts.index_update();add(V,[tuple(v.index for v in f.verts) for f in bm.faces],'conc');bm.free()
    def log(x,y,a,L,r,hollow):
        z=ground(x,y);n=8;V=[];F=[];sg=14;c,s_=math.cos(a),math.sin(a);ri=r*.8 if hollow else .001;rows=[]
        ring=[(k/n,r) for k in range(n+1)]+([(1-k/n,ri) for k in range(n+1)] if hollow else [])
        for t,rad in ring:
            for q in range(sg):b=q/sg*6.2832;w=rad*(1+.07*math.sin(b*3+t*5)+.04*math.sin(b*7));u=(t-.5)*L+(.12*math.sin(b*4) if t in(0,1) else 0);V.append((x+c*u-s_*w*math.cos(b),y+s_*u+c*w*math.cos(b),z+r*.82+w*math.sin(b)))
        m=len(ring);F=[(i*sg+q,i*sg+(q+1)%sg,((i+1)%m)*sg+(q+1)%sg,((i+1)%m)*sg+q) for i in range(m if hollow else m-1) for q in range(sg)]
        if not hollow:F+=[tuple(range(sg))[::-1],tuple(range((m-1)*sg,m*sg))]
        add(V,F,'bark')
        for q in range(3):u=rnd.uniform(-.35,.35)*L;limb((x+c*u,y+s_*u,z+r*1.6),(rnd.uniform(-1,1),rnd.uniform(-1,1),1),r*rnd.uniform(1.5,3),r*.2,5,3)
    LOGS=[(-9,7,.5,5.5,.92,1),(12,-9,2.2,6,.95,1),(3,20,1.1,5,.9,1),(-19,-12,.1,6,.9,1),(18,12,2.7,5,.42,0),(-7,-20,.9,6,.46,0),(22,-2,1.4,5,.4,0),(-22,8,2.,6,.44,0)]
    for q in LOGS:log(*q);put+=[(q[0]+math.cos(q[2])*k*q[3]/2.4,q[1]+math.sin(q[2])*k*q[3]/2.4,1.7) for k in(-1.25,-.6,0,.6,1.25)]
    put.append((0,0,3.2));tries=0;T_=0
    while tries<4000 and T_<84:
        tries+=1;a=rnd.random()*6.28;d=30.2*rnd.random()**.52;x,y=d*math.cos(a),d*math.sin(a)
        if free(x,y,1.15):T_+=1;big=rnd.random()<.24;dead(x,y,rnd.uniform(9,13) if big else rnd.uniform(6,9.5),rnd.uniform(.34,.5) if big else rnd.uniform(.16,.28));put.append((x,y,1.15))
    for _ in range(300):
        a=rnd.random()*6.28;d=30*rnd.random()**.5;x,y=d*math.cos(a),d*math.sin(a);q=rnd.uniform(.25,1.25)
        if free(x,y,q+.7) and sum(1 for p in put if p[2]!=1.15 and p[2]<9)<74:rock(x,y,q);put.append((x,y,q+.5))
    for k in range(26):a=k*.2417;d=33.4+rnd.uniform(-1,1.4);dead(d*math.cos(a),d*math.sin(a),rnd.uniform(8,12),rnd.uniform(.25,.4))
    l=bpy.data.lights.new('moon','SUN');l.color=(1,.2,.13);l.energy=2.6;l.angle=.035;o=bpy.data.objects.new('moon',l);S.collection.objects.link(o);o.rotation_euler=Vector((-.62,.5,.6)).to_track_quat('Z','Y').to_euler()
    for i in range(-4,5):
        for j in range(-4,5):
            if math.hypot(i,j)<4.3:lamps.append([i*8,7.,-j*8,210.,48.,36.])
    marks.update(spawn=[sp(6*math.cos(k),6*math.sin(k)) for k in range(6)]+[sp(18*math.cos(k*.63),18*math.sin(k*.63)) for k in range(10)],mon=[sp(0,0,0)],vents=[]);LS=(2048,3072)
if Z=='table':
    V=[(14*math.cos(k*.19635),14*math.sin(k*.19635),z) for z in(0,8) for k in range(32)];air.append((V,[(i,(i+1)%32,32+(i+1)%32,32+i) for i in range(32)]+[tuple(range(32))[::-1],tuple(range(32,64))],[MN.index('dark')]*32+[MN.index('conc'),MN.index('dark')]))
    R=2.35;rlathe([(0,.0),(1.05,0),(1.05,.08),(.42,.2),(.34,.6),(.9,.74),(R-.05,.76)],'wood',Tr(0,0,0),40,.05);rlathe([(R-.16,.8),(R-.13,.845),(R+.02,.86),(R+.1,.82),(R+.1,.74),(R-.05,.72)],'wood',Tr(0,0,0),72,.02);lathe([(0,.8),(R*.5,.8),(R-.14,.8)],'felt',Tr(0,0,0),72)
    for k in range(10):
        t=k*.62832;T=Tr(2.98*math.cos(t),2.98*math.sin(t),0,math.degrees(t)-90)
        rbox((.56,.54,.06),'wood',T@Matrix.Translation((0,0,.46)),.02,2)
        for sx in(-1,1):
            tube([(T@Vector((sx*.24,-.22,.45)))[:],(T@Vector((sx*.25,-.24,0)))[:]],.026,'wood',7);tube([(T@Vector((sx*.24,.27,0)))[:],(T@Vector((sx*.24,.25,.48)))[:],(T@Vector((sx*.25,.36,1.36)))[:]],.028,'wood',7)
        for z in(.74,.98,1.22):rbox((.5,.03,.13),'wood',T@Matrix.Translation((0,.27+(z-.48)*.125,z)),.012,2)
        marks.setdefault('seats',[]).append([round(2.98*math.cos(t),3),0,round(-2.98*math.sin(t),3)])
    lamp((0,0,3.3),(1.,.93,.82),150,.35);lamp((0,0,6.5),MOON,60,1.)
    marks.update(spawn=[[0,.2,5]],mon=[]);LS=(1024,1024)
# ============ assemble shell
t0=time.time()
if os.environ.get('MAP'):
    im=Image.new('RGB',(960,1040));q=im.load()
    from PIL import ImageDraw;d=ImageDraw.Draw(im);k=10.4
    for a in range(nx):
        for b in range(ny):
            p=G[a][b]
            if p:d.rectangle(((xs[a]+46)*k,1040-(ys[b+1]+24)*k*1.0-60,(xs[a+1]+46)*k,1040-(ys[b]+24)*k-60),fill=(int(60+p[4]*13),int(60+p[4]*13),90))
    for l in lamps:d.ellipse(((l[0]+46)*k-3,1040-(-l[2]+24)*k-63,(l[0]+46)*k+3,1040-(-l[2]+24)*k-57),fill=(255,220,120))
    im.save(os.environ['MAP']);print('plan',len(V),len(F),len(kind),len(parts));sys.exit()
def mk(V,F,MI=None,nm='o'):
    me=bpy.data.meshes.new(nm);me.from_pydata(V,[],F);o=bpy.data.objects.new(nm,me);S.collection.objects.link(o)
    for n in MN:me.materials.append(M[n])
    if MI is not None:me.polygons.foreach_set('material_index',MI)
    return o
sh=[]
if Z=='den':air=[]
for V,F,MI in air:
    o=mk(V,F,MI);bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(o.data);bm.free();sh.append(o)
if Z=='den':sh=[mk(*shell)]
arch=sh[0] if sh else mk(gv,gf,[MN.index('dirt')]*len(gf),'arch')
for o in sh[1:]:
    bpy.context.view_layer.objects.active=arch;m=arch.modifiers.new('b','BOOLEAN');m.operation='UNION';m.object=o;m.solver='EXACT';bpy.ops.object.modifier_apply(modifier='b');bpy.data.objects.remove(o)
if Z not in('den','forest'):arch.data.flip_normals()
cap={'lobby':12.6}.get(Z)
if cap is not None: # the two maps meet here, so neither gets an end wall
    bm=bmesh.new();bm.from_mesh(arch.data);bmesh.ops.delete(bm,geom=[f for f in bm.faces if all(abs(v.co.y-cap)<.01 for v in f.verts)],context='FACES');bm.to_mesh(arch.data);bm.free()
V=[];F=[];MI=[]
for v,f,m in parts:b=len(V);V+=v;F+=[tuple(i+b for i in q) for q in f];MI+=[MN.index(m)]*len(f)
prop=mk(V,F,MI,'prop');bm=bmesh.new();bm.from_mesh(prop.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(prop.data);bm.free()
# recalc_face_normals flips open rings/lathes unpredictably only when open; emissive/kelp rendered double sided at runtime
WC=(.055,.013,.016,1) if Z=='forest' else (.02,.024,.03,1)
W=bpy.data.worlds.new('w');S.world=W;W.use_nodes=True;W.node_tree.nodes['Background'].inputs[0].default_value=WC
S.render.engine='CYCLES';S.cycles.samples=SPP;S.cycles.max_bounces=4;S.cycles.diffuse_bounces=3;S.cycles.use_adaptive_sampling=False;S.cycles.sample_clamp_indirect=4;S.render.threads_mode='FIXED';S.render.threads=int(os.environ.get('TH','4'))
meta=dict(zone=Z,lamps=lamps,marks=marks,mats=MN,groups=[]);blob_=[]
for o,size,tag in((arch,LS[0],'a'),(prop,LS[1],'p')):
    me=o.data;bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    md=o.modifiers.new('t','TRIANGULATE');bpy.ops.object.modifier_apply(modifier='t');me=o.data
    me.shade_smooth();me.set_sharp_from_angle(angle=math.radians(40))
    me.uv_layers.new(name='uv0');me.uv_layers.new(name='uv1');me.uv_layers.active_index=1
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0015 if size>1024 else .003,margin_method='FRACTION',scale_to_bounds=False);bpy.ops.object.mode_set(mode='OBJECT')
    im=bpy.data.images.new('lm'+tag,size,size,float_buffer=True,alpha=False);im.generated_color=(0,0,0,1)
    for m in M.values():
        nd=m.node_tree.nodes.get('BK') or m.node_tree.nodes.new('ShaderNodeTexImage');nd.name='BK';nd.image=im;m.node_tree.nodes.active=nd
    me.uv_layers['uv1'].active_render=True
    keep=os.environ.get('ONLY','')not in('',tag)  # ONLY=p: the walls have not changed, keep their light
    if not keep:bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=6,use_clear=True,target='IMAGE_TEXTURES')
    if not keep:
     px=np.array(im.pixels[:],np.float32).reshape(size,size,4)[::-1,:,:3]
     ok=(px.sum(2)>1e-6).astype(np.float32);from scipy.ndimage import gaussian_filter,median_filter
     for c in range(3):px[...,c]=np.where(ok>0,median_filter(px[...,c],5),px[...,c])
     s=1.2;w=gaussian_filter(ok,s)+1e-5;px=np.stack([gaussian_filter(px[...,c]*ok,s)/w for c in range(3)],-1)
     K=5.;v=np.clip(px/K,0,1);v=np.where(v<.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
     Image.fromarray((v*255+.5).astype(np.uint8)).save(f'{OUT}/{Z}_lm{tag}.webp',quality=93)
    # export
    nt=len(me.polygons);L=np.empty(nt*3,int);me.loops.foreach_get('vertex_index',L);co=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)
    no=np.empty(nt*9,np.float32);me.corner_normals.foreach_get('vector',no);no=no.reshape(-1,3);u1=np.empty(nt*6,np.float32);me.uv_layers['uv1'].data.foreach_get('uv',u1);u1=u1.reshape(-1,2);mi=np.empty(nt,int);me.polygons.foreach_get('material_index',mi)
    P=co[L];fn=np.empty(nt*3);me.polygons.foreach_get('normal',fn);fn=np.repeat(np.abs(fn.reshape(-1,3)),3,0);ax=fn.argmax(1)
    u0=np.where((ax==2)[:,None],P[:,:2],np.where((ax==0)[:,None],P[:,[1,2]],P[:,[0,2]]))
    P3=P[:,[0,2,1]]*[1,1,-1];N3=no[:,[0,2,1]]*[1,1,-1]
    cen=P3.reshape(-1,3,3).mean(1);sec=(np.floor((cen[:,0]+40)/20).astype(int)*8+np.floor((cen[:,2]+40)/20).astype(int)) if Z=='mill' else np.zeros(nt,int)
    for g in np.unique(sec*100+mi):
        f=np.nonzero(sec*100+mi==g)[0];ix=(f[:,None]*3+np.arange(3)).ravel()
        dat=np.concatenate([P3[ix],N3[ix],u0[ix],u1[ix]],1).astype(np.float32);uq,inv=np.unique(np.round(dat,4),axis=0,return_inverse=True);inv=inv.ravel()
        lo,hi=uq[:,:3].min(0),uq[:,:3].max(0);e=np.maximum(hi-lo,1e-4)
        blob_+= [np.round((uq[:,:3]-lo)/e*65535).astype('<u2').tobytes(),np.round(np.clip(uq[:,3:6],-1,1)*127).astype(np.int8).tobytes()]
        ulo=np.floor(uq[:,6:8].min(0));us=float(max(1,np.ceil((uq[:,6:8]-ulo).max())));blob_+=[np.round((uq[:,6:8]-ulo)/us*65535).astype('<u2').tobytes(),np.round(np.clip(uq[:,8:10],0,1)*65535).astype('<u2').tobytes(),inv.astype('<u4').tobytes()]
        meta['groups'].append(dict(m=MN[g%100],l=tag,nv=len(uq),ni=len(inv),lo=lo.round(4).tolist(),e=e.round(5).tolist(),us=us,uo=ulo.tolist()))
    print(Z,tag,'tris',nt,'t',round(time.time()-t0),flush=True)
open(f'{OUT}/{Z}.bin','wb').write(b''.join(blob_));json.dump(meta,open(f'{OUT}/{Z}.json','w'))
