import bpy,bmesh,math,sys,json,os,random,time
import numpy as np
from mathutils import Matrix,Vector
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','web','assets')
Z=sys.argv[1];SPP=int(os.environ.get('SPP','64'));rnd=random.Random(3)
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
MATS={'floor':(.3,.31,.29),'tile':(.05,.17,.16),'wall':(.5,.46,.35),'steel':(.22,.24,.24),'metal':(.3,.3,.3),'teal':(.05,.2,.2),'ochre':(.5,.26,.05),'red':(.35,.05,.03),'rust':(.28,.12,.05),'brass':(.5,.32,.1),'dark':(.03,.03,.035),'cloth':(.22,.13,.09),'coral':(.4,.1,.12),'kelp':(.04,.12,.05),'wood':(.22,.11,.04),'felt':(.02,.13,.11),'snow':(.8,.86,.9),'beige':(.5,.45,.35),'eAmber':(1,.55,.18),'eCyan':(.2,.8,1),'eGreen':(.3,1,.5),'eRed':(1,.12,.06),'eWhite':(1,.95,.8)}
MN=list(MATS)
M={}
for n,c in MATS.items():
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=.8
    if n[0]=='e' and n[1].isupper():b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=1.2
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
def lamp(p,c,e,r=.12,vis=True):
    e*={'facility':2.7,'arena':1.9,'hub':1.7,'table':1.6}[Z]
    l=bpy.data.lights.new('l','POINT');l.color=c;l.energy=e;l.shadow_soft_size=r;o=bpy.data.objects.new('l',l);o.location=p;S.collection.objects.link(o)
    lamps.append([round(p[0],2),round(p[2],2),round(-p[1],2),*[round(v*e,1) for v in c]])
AMB=(1,.62,.28);CY=(.25,.75,1);GR=(.35,1,.55);RD=(1,.13,.07);WH=(1,.9,.72)
# ---- room shell: union of air volumes
air=[]
def ringpts(kind,a,b,rc,ins,n):
    if kind=='c':return [((a-ins)*math.cos(6.28318531*i/n),(a-ins)*math.sin(6.28318531*i/n)) for i in range(n)]
    w,d=a/2-ins,b/2-ins;r=max(rc-ins,.05);o=[];q=n//4
    for k,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for i in range(q):t=(k+i/(q-1))*math.pi/2;o.append((sx*(w-r)+r*math.cos(t),sy*(d-r)+r*math.sin(t)))
    return o
def room(x,y,a,b,h,cove=1.2,rc=1.6,kind='r',wain=1.35,n=None,z0=0):
    n=n or(48 if kind=='c' else 32);R=[(0,z0,None),(0,z0+.22,'dark'),(0,z0+wain,'tile'),(0,h-cove,'wall')]
    for i in range(1,7):t=i/6*math.pi/2;R.append((cove*(1-math.cos(t)),h-cove+cove*math.sin(t),'steel' if i>2 else 'wall'))
    V=[];F=[];MI=[]
    for ins,z,_ in R:V+=[(x+p[0],y+p[1],z) for p in ringpts(kind,a,b,rc,ins,n)]
    for k in range(len(R)-1):
        for i in range(n):j=(i+1)%n;F.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i));MI.append(MN.index(R[k+1][2]))
    F.append(tuple(range(n))[::-1]);MI.append(MN.index('floor'));F.append(tuple(range((len(R)-1)*n,len(R)*n)));MI.append(MN.index('steel'));air.append((V,F,MI))
def hallprof(w,h):
    P=[(-w/2+.15,0,'floor'),(w/2-.15,0,'dark'),(w/2,.2,'tile'),(w/2+.12,1.35,'wall')];k=8;cz=1.7
    for i in range(k+1):
        t=i/k*math.pi;P.append(((w/2+.1)*math.cos(t),cz+(h-cz)*math.sin(t),'steel' if 1<i<k-2 else 'wall'))
    P+=[(-w/2-.12,1.35,'tile'),(-w/2,.2,'dark')];return P
def hall(a,b,w=3.7,h=3.3,ribs=True,lm=True,col=AMB,vent=False):
    a=Vector((*a,0));b=Vector((*b,0));d=(b-a).normalized();s=Vector((d.y,-d.x,0));L=(b-a).length
    if vent:P=[(.62*math.cos(t),.6+.58*math.sin(t),'rust') for t in[2*math.pi*i/14 for i in range(14)]]
    else:P=hallprof(w,h)
    n=len(P);V=[(q+s*p[0]+Vector((0,0,p[1])))[:] for q in(a,b) for p in P]
    F=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)];MI=[MN.index(p[2]) for p in P]
    F+= [tuple(range(n))[::-1],tuple(range(n,2*n))];MI+=[0,0];air.append((V,F,MI))
    return a,d,s,L,P
def ribs(info,step=3.1,trim=(2.4,2.4),lampc=AMB,e=55):
    a,d,s,L,P=info;x=trim[0];i=0;Q=[p for p in P[2:]]
    while x<L-trim[1]+.01:
        tube([a+d*x+s*(p[0]*.985)+Vector((0,0,p[1]*.99)) for p in Q],.11,'teal' if i%2 else 'rust',8)
        if i%2==0 and x+step/2<L-1:
            p=a+d*(x+step/2)+Vector((0,0,3.02));cage(p,lampc,e)
        x+=step;i+=1
def cage(p,c,e,mat=None):
    p=Vector(p);mat=mat or('eAmber' if c==AMB else 'eCyan' if c==CY else 'eGreen' if c==GR else 'eRed' if c==RD else 'eWhite')
    T=Matrix.Translation(p);rlathe([(0,.3),(.09,.3),(.1,.16),(.24,.06),(.26,0),(.22,.0)],'dark',T,16,.02);lathe([(.19,.03),(.18,-.06),(.12,-.13),(0,-.16)],mat,T,14)
    for k in range(4):t=k*math.pi/2;tube([p+Vector((.22*math.cos(t)*math.cos(q),.22*math.sin(t)*math.cos(q),.0-.2*math.sin(q))) for q in(0,.4,.8,1.2,1.57)],.011,'dark',5)
    lamp(p-Vector((0,0,.32)),c,e)
def porthole(x,y,z,ang,r=.75,e=70):
    """on wall, facing direction ang (deg, outward normal into the room)"""
    T=Tr(x,y,z,ang)@Ry(90);rlathe([(r+.2,-.1),(r+.22,.1),(r+.1,.17),(r-.02,.14),(r-.05,-.05)],'brass',T,32,.03);lathe([(r,.03),(r*.6,.045),(0,.05)],'eCyan',T,32)
    for k in range(10):t=k*.628;lathe([(.045,.09),(.04,.18),(0,.195)],'brass',T@Matrix.Translation(((r+.12)*math.cos(t),(r+.12)*math.sin(t),0)),8)
    d=Vector((math.cos(math.radians(ang)),math.sin(math.radians(ang)),0));lamp(Vector((x,y,z))+d*.6,CY,e,.4)
    marks.setdefault('ports',[]).append([x+d.x*.055,z,-(y+d.y*.055),d.x,-d.y,r])
def pipe(pts,r=.13,mat='rust',fl=2.2,b=.4):
    P=bend(pts,b);tube(P,r,mat,12);acc=0
    for i in range(1,len(P)):
        acc+=(P[i]-P[i-1]).length
        if acc>fl or i in(1,len(P)-1):
            acc=0;d=(P[i]-P[i-1]).normalized();n=max(1,int((P[i]-P[i-1]).length//fl))
            for k in range(n):
                c=P[i-1].lerp(P[i],(k+.5)/n);T=Matrix.Translation(c)@d.to_track_quat('Z','Y').to_matrix().to_4x4();rlathe([(r,-.05),(r*1.45,-.05),(r*1.45,.05),(r,.05)],mat,T,14,.015)
def barrel(x,y,mat='teal',tip=None):
    T=Tr(x,y,0,rnd.random()*360)if tip is None else Tr(x,y,.31,tip)@Ry(90)
    rlathe([(0,.0),(.29,0),(.3,.03),(.3,.28),(.325,.31),(.3,.34),(.3,.58),(.325,.61),(.3,.64),(.3,.9),(.29,.93),(.26,.9),(0,.9)],mat,T,22,.015);lathe([(.04,.9),(.04,.93),(0,.93)],'brass',T@Matrix.Translation((.16,0,0)),10)
def pod(x,y,a=0,z=0,mat='ochre',s=(1.3,.85,.8)):
    T=Tr(x,y,z+s[2]/2,a);rbox(s,mat,T,.13,4)
    for q in(-.32,.32):rbox((.09,s[1]+.05,s[2]+.04),'dark',T@Matrix.Translation((q*s[0],0,0)),.03,2)
    tube([(T@Vector((-.15,s[1]/2,.05)))[:],(T@Vector((-.15,s[1]/2+.08,.05)))[:],(T@Vector((.15,s[1]/2+.08,.05)))[:],(T@Vector((.15,s[1]/2,.05)))[:]],.018,'brass',6)
def cyl(x,y,h=1.5,mat='red'):
    rlathe([(0,0),(.16,0),(.16,h-.25),(.12,h-.08),(.05,h-.03),(.05,h+.06),(0,h+.06)],mat,Tr(x,y,0),16,.05);rlathe([(.05,h),(.07,h+.02),(.07,h+.07),(0,h+.08)],'brass',Tr(x,y,0),10,.01)
def tank(x,y,r=.95,h=3.1,glow='eGreen',c=GR,e=70,broken=False):
    T=Tr(x,y,0);rlathe([(0,0),(r+.25,0),(r+.25,.35),(r+.08,.5),(r-.02,.52),(0,.5)],'metal',T,32,.06)
    lathe([(0,.505),(r-.06,.51)],glow if not broken else 'dark',T,24)
    if not broken:
        rlathe([(0,h),(r,h),(r+.12,h+.08),(r+.2,h+.4),(r*.5,h+.7),(.2,h+.75),(0,h+.75)],'metal',T,32,.06);marks.setdefault('tanks',[]).append([x,-y,r,h]);lamp((x,y,1.1),c,e,.5)
        pipe([(x,y,h+.7),(x,y,h+1.9)],.14,'brass')
    for k in range(4):t=k*1.5708+.4;tube([(x+(r+.12)*math.cos(t),y+(r+.12)*math.sin(t),.4),(x+(r+.12)*math.cos(t),y+(r+.12)*math.sin(t),h+.1 if not broken else .9+.5*k)],.045,'brass',8)
def console(x,y,a,w=2.4,scr='eGreen',n=3):
    T=Tr(x,y,0,a);prof=[(-.45,0),(.38,0),(.45,.12),(.42,.7),(.5,.82),(.46,.9),(.02,1.04),(-.12,1.12),(-.2,1.75),(-.32,1.84),(-.45,1.8)];P=[]
    # extruded side profile, faces +y local
    k=len(prof);V=[(sx*w/2,p[0],p[1]) for sx in(-1,1) for p in prof];F=[(i,(i+1)%k,k+(i+1)%k,k+i)[::-1] for i in range(k)]+[tuple(range(k)),tuple(range(k,2*k))[::-1]]
    bm=bmesh.new();vs=[bm.verts.new(v) for v in V];[bm.faces.new([vs[i] for i in f]) for f in F];bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.03,segments=2,profile=.5,affect='EDGES');bm.verts.index_update();add([v.co[:] for v in bm.verts],[tuple(v.index for v in f.verts) for f in bm.faces],'teal',T);bm.free()
    for i in range(n):
        q=(i-(n-1)/2)*w/n;U=T@Matrix.Translation((q,-.13,1.44))@Rx(-83);rs=min(.27,w/n*.42)
        rlathe([(rs+.06,-.02),(rs+.07,.05),(rs+.02,.08),(rs-.02,.03)],'brass',U,24,.015);lathe([(rs,.03),(rs*.7,.06),(0,.075)],scr,U,24)
        for j in range(5):U2=T@Matrix.Translation((q-.22+j*.11,.22,.975))@Rx(-17);lathe([(.032,0),(.03,.03),(0,.036)],rnd.choice(['eRed','eAmber','brass','dark','eGreen']),U2,10)
        lathe([(0,.0),(.07,0),(.07,.03),(0,.04)],'dark',T@Matrix.Translation((q,.36,.935))@Rx(-17),14)
    p=T@Vector((0,.35,1.5));lamp(p,GR if scr=='eGreen' else CY if scr=='eCyan' else AMB,14,.3)
def pump(x,y,a=0,s=1.):
    T=Tr(x,y,0,a)@Matrix.Scale(s,4);rbox((3.0,1.7,.3),'dark',T@Matrix.Translation((0,0,.15)),.08)
    U=T@Matrix.Translation((-.2,0,1.15))@Ry(90);rlathe([(0,-1.1),(.55,-1.08),(.72,-.9),(.72,.3),(.8,.32),(.8,.46),(.72,.48),(.55,.75),(.3,.85),(.3,1.4),(0,1.4)],'ochre',U,32,.06)
    for i in range(9):rlathe([(.7,-.8+i*.12),(.79,-.8+i*.12),(.79,-.76+i*.12),(.7,-.76+i*.12)],'ochre',U,28,.01)
    U=T@Matrix.Translation((1.35,0,1.05))@Rx(90);rlathe([(0,-.32),(.75,-.3),(.9,-.18),(.9,.18),(.75,.3),(0,.32)],'metal',U,32,.08);lathe([(.12,-.33),(.12,-.45),(0,-.46)],'brass',U,14)
    p=[(T@Vector(q))[:] for q in((1.35,0,1.8),(1.35,0,3.2))];pipe(p,.24*s,'rust')
    for q in(-.9,.6):rbox((.3,1.2,.5),'dark',T@Matrix.Translation((q,0,.45)),.06)
def valve(x,y,z,a,r=.32,mat='red'):
    T=Tr(x,y,z,a)@Ry(90);tube([(r*math.cos(t),r*math.sin(t),.2) for t in[k*.3307 for k in range(19)]],.035,mat,8,closed=True,T=T)
    for k in range(5):t=k*1.2566;tube([(0,0,.2),(r*math.cos(t),r*math.sin(t),.2)],.02,mat,6,T=T)
    lathe([(.05,0),(.05,.22),(.03,.26),(0,.27)],'brass',T,10)
def coral(x,y,n=6,s=1.):
    for i in range(n):
        a=rnd.random()*6.28;d=rnd.random()*.6*s;px,py=x+d*math.cos(a),y+d*math.sin(a);k=rnd.random()
        if k<.5:
            h=rnd.uniform(.3,1.)*s;pts=[(px,py,-.05)];q=[0,0]
            for j in range(4):q=[q[0]+rnd.uniform(-.12,.12),q[1]+rnd.uniform(-.12,.12)];pts.append((px+q[0]*s,py+q[1]*s,h*(j+1)/4))
            tube(pts,[.09*s,.075*s,.06*s,.05*s,.065*s],'coral',8)
            for j in(2,3):p=pts[j];b=rnd.random()*6.28;tube([p,(p[0]+.16*math.cos(b)*s,p[1]+.16*math.sin(b)*s,p[2]+.1*s),(p[0]+.2*math.cos(b)*s,p[1]+.2*math.sin(b)*s,p[2]+.3*s)],[.05*s,.045*s,.055*s],'coral',7)
        elif k<.8:blob((px,py,.05),rnd.uniform(.14,.34)*s,'coral',(1,1,.75),.35)
        else:rlathe([(0,0),(.07*s,0),(.06*s,.18*s),(.26*s,.3*s),(.28*s,.34*s),(0,.31*s)],'kelp',Tr(px,py,0),14,.03)
def kelp(x,y,z,n=5,L=1.6):
    for i in range(n):
        px,py=x+rnd.uniform(-.4,.4),y+rnd.uniform(-.4,.4);l=L*rnd.uniform(.6,1.2);a=rnd.random()*6.28;V=[];F=[];K=7
        for k in range(K+1):
            t=k/K;w=.055*math.sin(math.pi*min(1,t*.93+.07))**.5;tw=a+t*1.8;c=(px+.06*math.sin(t*7+i),py+.06*math.cos(t*6+i),z-l*t)
            V+=[(c[0]+w*math.cos(tw),c[1]+w*math.sin(tw),c[2]),(c[0]-w*math.cos(tw),c[1]-w*math.sin(tw),c[2])]
            if k:F+=[(2*k-2,2*k-1,2*k+1,2*k),(2*k,2*k+1,2*k-1,2*k-2)] if 0 else [(2*k-2,2*k-1,2*k+1,2*k)]
        add(V,F,'kelp')
def table(x,y):
    rlathe([(0,0),(.4,0),(.42,.05),(.1,.12),(.08,.68),(.2,.72),(0,.72)],'metal',Tr(x,y,0),20,.03);rlathe([(0,.72),(.75,.72),(.78,.75),(.75,.79),(0,.79)],'ochre',Tr(x,y,0),32,.015)
    for k in range(4):t=k*1.5708+.5;stool(x+1.05*math.cos(t),y+1.05*math.sin(t))
    rlathe([(0,.79),(.04,.79),(.045,.9),(.035,.9),(.03,.8),(0,.8)],'brass',Tr(x+.3,y-.2,0),12,.005)
def stool(x,y):rlathe([(0,0),(.2,0),(.2,.03),(.04,.06),(.04,.42),(.2,.44),(.22,.48),(.18,.53),(0,.54)],'red',Tr(x,y,0),18,.015)
def bunk(x,y,a):
    T=Tr(x,y,0,a)
    for z in(.42,1.55):
        rbox((2.1,.95,.1),'metal',T@Matrix.Translation((0,0,z)),.04);rbox((2.0,.86,.18),'cloth',T@Matrix.Translation((0,0,z+.13)),.08,4);rbox((.42,.66,.15),'wall',T@Matrix.Translation((-.72,0,z+.27)),.07,4)
    for q in((-1.05,-.47),(-1.05,.47),(1.05,-.47),(1.05,.47)):tube([(T@Vector((*q,0)))[:],(T@Vector((*q,2.1)))[:]],.035,'metal',8)
    for z in(.7,1.0,1.3):tube([(T@Vector((1.05,-.47,z)))[:],(T@Vector((1.05,.47,z)))[:]],.02,'metal',6)
def column(x,y,h,r=.4):
    rlathe([(0,0),(r+.25,0),(r+.25,.12),(r+.05,.4),(r,.5),(r,h-.6),(r+.08,h-.5),(r+.45,h-.05),(r+.45,h+.2)],'tile',Tr(x,y,0),24,.08)
    for z in(1.4,h*.6):rlathe([(r,z-.08),(r+.07,z-.08),(r+.07,z+.08),(r,z+.08)],'brass',Tr(x,y,0),24,.02)
def rail(cx,cy,R,z,a0,a1,mat='brass'):
    n=max(6,int(abs(a1-a0)*R/.5))
    for h in(.5,1.0):tube([(cx+R*math.cos(a0+(a1-a0)*i/n),cy+R*math.sin(a0+(a1-a0)*i/n),z+h) for i in range(n+1)],.032,mat,7)
    for i in range(0,n+1,3):t=a0+(a1-a0)*i/n;tube([(cx+R*math.cos(t),cy+R*math.sin(t),z),(cx+R*math.cos(t),cy+R*math.sin(t),z+1.0)],.03,mat,7)
def deck(cx,cy,r0,r1,z,a0,a1,th=.16):
    n=max(8,int(abs(a1-a0)*r1/.8));V=[];F=[]
    for i in range(n+1):
        t=a0+(a1-a0)*i/n
        for r,h in((r0,z),(r1,z),(r1,z-th),(r0,z-th)):V.append((cx+r*math.cos(t),cy+r*math.sin(t),h))
    for i in range(n):
        for k in range(4):F.append((i*4+k,i*4+(k+1)%4,i*4+4+(k+1)%4,i*4+4+k)[::-1] if 0 else (i*4+k,i*4+4+k,i*4+4+(k+1)%4,i*4+(k+1)%4)[::-1])
    F+=[(0,1,2,3)[::-1],(n*4,n*4+1,n*4+2,n*4+3)];add(V,F,'steel')
def ladderpipe(x,y,z,a):
    d=(math.cos(a),math.sin(a));s=(-d[1],d[0])
    for q in(-.28,.28):tube([(x+s[0]*q,y+s[1]*q,0),(x+s[0]*q,y+s[1]*q,z+.9)],.04,'brass',8)
    k=.35
    while k<z+.8:tube([(x+s[0]*-.28,y+s[1]*-.28,k),(x+s[0]*.28,y+s[1]*.28,k)],.025,'brass',6);k+=.35
sign=lambda x,y,z,a,t,s=1.:marks.setdefault('signs',[]).append([x,z,-y,a,t,s])
# ============ ZONES
if Z=='facility':
    room(0,0,10,10,9,4,kind='c',n=64);room(0,24,22,14,5.6,1.5,2.5);room(26,2,16,20,6.6,1.8,2.5);room(2,-24,24,13,4.4,1.3,2.5);room(-26,4,15,18,5.2,1.5,3)
    for x,y in((26,24),(26,-24),(-26,24),(-26,-24)):room(x,y,5.2,5.2,4.6,2.2,kind='c')
    H=[hall((0,8.5),(0,18)),hall((8.5,0),(19,0)),hall((0,-8.5),(0,-18.5)),hall((-8.5,0),(-19.5,0)),hall((10,24),(22,24)),hall((26,20),(26,11)),hall((26,-7),(26,-20)),hall((22,-24),(13,-24)),hall((-9,-24),(-22,-24)),hall((-26,-20),(-26,-4)),hall((-26,12),(-26,20)),hall((-22,24),(-10,24))]
    cols=[AMB,AMB,WH,CY,AMB,AMB,RD,WH,RD,CY,AMB,GR]
    for h,c in zip(H,cols):ribs(h,trim=(1.6,1.2),lampc=c,e=60 if c!=RD else 45)
    for a,b in(((-6,-6),(-23,-21)),((6,6),(23,21)),((-8,18.5),(-20.5,10.5)),((12,-19),(20,-6))):hall(a,b,vent=True)
    # vent mouths
    for x,y,a in((-7.0,-7.0,45),(7.0,7.0,225)):tube([(x+.66*math.cos(t)*-math.sin(math.radians(a)),y+.66*math.cos(t)*math.cos(math.radians(a)),.6+.62*math.sin(t)) for t in[k*.349 for k in range(18)]],.06,'brass',8,closed=True)
    # reactor atrium
    rlathe([(0,0),(3.1,0),(3.1,.25),(2.5,.7),(2.3,.75),(0,.75)],'dark',Tr(0,0,0),48,.1);lathe([(1.25,.75),(1.25,6.9)],'eCyan',Tr(0,0,0),32)
    for z in(1.0,2.3,3.6,4.9,6.2):rlathe([(1.25,z-.2),(1.7,z-.2),(1.8,z-.1),(1.8,z+.1),(1.7,z+.2),(1.25,z+.2)],'brass' if z in(2.3,4.9) else 'metal',Tr(0,0,0),40,.05)
    for k in range(6):t=k*1.0472;tube([(1.62*math.cos(t),1.62*math.sin(t),.6),(1.62*math.cos(t),1.62*math.sin(t),7)],.1,'metal',10);pipe([(1.5*math.cos(t),1.5*math.sin(t),7.2),(3.4*math.cos(t),3.4*math.sin(t),7.6),(6.4*math.cos(t),6.4*math.sin(t),7.7),(8.6*math.cos(t),8.6*math.sin(t),6.1)],.19,'rust',b=.8)
    rlathe([(1.2,6.8),(2.2,6.9),(2.3,7.6),(1.4,8.2),(1.2,9.2)],'metal',Tr(0,0,0),40,.12);
    for z in(1.6,3,4.3,5.6):lamp((2.6,0,z),CY,45,.6);lamp((-1.4,2.2,z),CY,45,.6);lamp((-1.4,-2.2,z),CY,45,.6)
    deck(0,0,7.0,9.9,3.9,.35,2.79);deck(0,0,7.0,9.9,3.9,3.49,5.93);rail(0,0,7.05,3.9,.35,2.79);rail(0,0,7.05,3.9,3.49,5.93)
    for t in(.9,2.24,4.04,5.38):column(7.2*math.cos(t),7.2*math.sin(t),3.74,.24)
    for t in(.35,2.79,3.49,5.93):ladderpipe(7.6*math.cos(t),7.6*math.sin(t),3.9,t+(1.57 if t in(2.79,5.93) else -1.57))
    for k in range(8):t=k*.785+.39;cage((6.0*math.cos(t),6.0*math.sin(t),7.1),AMB if k%2 else WH,85)
    marks['sockets']=[[2.75*math.cos(k*1.2566+.6),.55,-2.75*math.sin(k*1.2566+.6)] for k in range(5)]
    for k in range(5):t=k*1.2566+.6;rlathe([(0,.3),(.26,.3),(.26,.62),(.2,.72),(.13,.72),(.13,.6),(0,.6)],'brass',Tr(2.75*math.cos(t),2.75*math.sin(t),0),18,.03)
    for x,y in((8,-3.2),(7.6,-3.9),(-8.2,3)):barrel(x,y,rnd.choice(['teal','ochre','rust']))
    coral(-5.5,7,8);coral(5.6,-7.2,7,1.2);kelp(3,8,8,6,2.2);kelp(-7,3,7,6,2.4)
    # specimen hall
    for i,x in enumerate((-8,-4.6,4.6,8)):tank(x,27.6,broken=i==2)
    for i,x in enumerate((-4.6,4.6)):tank(x,20.6,broken=i==0)
    console(0,29.6,180,3.4);console(8.6,20,-20+180-160,1.7,n=2);coral(4.8,26.4,8,.9);coral(-4.6,21.7,7,.8);kelp(5,24,5.3,8,2);pod(9.6,24+4.2,80);cage((-3,24,4.9),GR,60);cage((3.6,24,4.9),WH,60);cage((9,24,4.9),AMB,55)
    for y in(18.0,30.2):pipe([(-10.6,y,4.3),(10.6,y,4.3)],.17,'brass')
    # pump room
    pump(22.5,7,0);pump(29.4,7,180);pump(30,-3.5,90,.9);pump(21.6,-4.6,0,.8)
    pipe([(33.5,-7.5,5),(33.5,11,5)],.3,'rust');pipe([(18.5,11,4.8),(18.5,-7,4.8)],.22,'teal');pipe([(24,11.6,5.2),(24,-7.4,5.2)],.26,'ochre');pipe([(32.9,2,5),(32.9,2,.0)],.24,'rust');valve(32.6,2,1.4,180,.42)
    for x,y in((21,1.5),(31,2.4),(26,8.5),(26,-4.8)):cage((x,y,5.8),AMB if x>25 else CY,90)
    for x,y,m in((19.2,3.6,'teal'),(19,2.8,'ochre'),(19.8,3.1,'red')):barrel(x,y,m)
    barrel(24.7,3.2,'ochre',35);coral(32.6,-6.4,8,1.1);kelp(27,1,6.2,8,2.4);valve(18.5,-2.8,1.5,0,.4);valve(18.5,-1.9,1.2,0,.28,'ochre')
    # galley + bunks
    for x,y in((-3,-22),(-3,-26.4),(2.4,-26.6),(5,-21.6)):table(x,y)
    for y in(-19.4,-28.7):bunk(11.0,y,0);bunk(8.2,y,0)
    bunk(12.7,-26.4,90) if 0 else None
    T=Tr(-8.9,-28.9,0);rbox((3.2,1.0,.95),'teal',Tr(-7.2,-29.4,.475),.08);rlathe([(0,.95),(.3,.95),(.36,1.25),(.33,1.25),(.27,1.0),(0,1.0)],'brass',Tr(-7.8,-29.3,0),20,.01);rlathe([(0,.95),(.16,.95),(.17,1.3),(.1,1.36),(0,1.4)],'metal',Tr(-6.8,-29.4,0),16,.02)
    for x,y,c in((-3,-24,WH),(3,-24,AMB),(9.5,-24,AMB)):cage((x,y,3.8),c,60)
    pipe([(-9.7,-18.2,3.4),(13,-18.2,3.4)],.13,'brass');coral(-9.0,-19,5,.8);cyl(13.3,-21);cyl(13.3,-21.4,1.3,'teal')
    for x in(-6,2,9):porthole(x,-30.38,1.9,90,.7,60)
    # control room
    for y in(-1,4,9):porthole(-33.38,y,2.3,0,1.15,110)
    for y in(.5,4,7.5):console(-31.3,y,-90,2.9,'eCyan' if y==4 else 'eGreen')
    console(-25,12.2,180,2.4,'eAmber') if 0 else None
    rlathe([(0,0),(1.5,0),(1.5,.2),(1.3,.3),(1.25,.8),(1.6,.95),(1.6,1.02),(0,1.05)],'teal',Tr(-25.5,4,0),36,.06);lathe([(1.35,1.055),(0,1.07)],'eGreen',Tr(-25.5,4,0),36);lamp((-25.5,4,1.7),GR,50,.6)
    for y in(0,8.4):stool(-29.6,y);cage((-23,y,4.5),AMB,60)
    for y in(6,7,8,9):rbox((.7,.9,2.1),'dark',Tr(-19.3,y+.4,1.05),.06);[lathe([(.03,0),(0,.015)],rnd.choice(['eRed','eGreen','eAmber']),Tr(-19.66,y+.1+.13*k,1.6-.2*j)@Ry(-90),8) for k in range(5) for j in range(3)]
    kelp(-30,-2,4.9,6,1.8);coral(-31.5,-3.4,6)
    # corner rooms
    for i in range(6):t=i*.5-.4;barrel(26+4.2*math.cos(t),24+4.2*math.sin(t),['teal','ochre','rust','red'][i%4])
    pod(24.4,27.2,25);pod(24.4,27.2,20,.8,'teal');pod(27.4,27.6,-15,0,'red');cage((26,24,4.2),WH,80);cyl(29.6,21.6);cyl(29.9,22)
    rbox((2.2,.9,.12),'metal',Tr(26,-25.6,.95),.04);rlathe([(0,0),(.45,0),(.4,.06),(.09,.1),(.09,.9),(0,.9)],'metal',Tr(26,-25.6,0),18,.02);rbox((1.9,.7,.1),'cloth',Tr(26,-25.6,1.05),.05);cage((26,-24.6,3.4),WH,75)
    for t in(-1.2,-.7,-.2,.3):rbox((.9,.5,1.9),'metal',Tr(26+4.55*math.cos(t),-24+4.55*math.sin(t),.95,math.degrees(t)+90),.08)
    rlathe([(0,0),(1.7,0),(1.7,.3),(1.4,.5),(1.4,1.9),(1.1,2.4),(.5,2.7),(.5,4.6)],'rust',Tr(-27.6,-25.6,0),32,.1);valve(-26.2,-25.6,1.2,0,.4);cage((-24.5,-23,4.0),RD,75);cage((-27,-21.5,3.9),AMB,55);pod(-29.7,-22.2,50,0,'teal');cyl(-23,-27.4);barrel(-24,-28,'ochre')
    porthole(-30.55,-26.4,2,27,.6,40)
    rlathe([(0,0),(1.6,0),(1.65,.12),(1.5,.2),(0,.2)],'brass',Tr(-26,24,0),40,.04);cage((-26,24,4.2),CY,85)
    for t in(2.0,2.6,3.6,4.3):rbox((.8,.5,2.0),'ochre',Tr(-26+4.6*math.cos(t),24+4.6*math.sin(t),1,math.degrees(t)+90),.12,4)
    for s in((.8,23.5,16.2),):pass
    sign(0,17.05,2.75,0,'SPECIMENS');sign(18.05,0,2.75,-90,'PUMPS');sign(0,-17.55,2.75,180,'CREW');sign(-18.55,0,2.75,90,'CONTROL')
    marks['spawn']=[[-26,.2,-24]];marks['cells']=[[-9.6,1,-21],[9.8,1,-21.2],[-1,1,-22],[32.6,1,-9.5],[27,1,1.8],[19.6,1,7],[12.6,1,23.6],[-9,1,26],[5,1,24],[-20.4,1,2.6],[-28,1,-11],[28.4,1,-21.4],[23,1,25.2],[-28.8,1,24.6],[-24,1,20.4],[8.2,4.9,3.8],[-8,4.9,-4.2]]
    marks['mon']=[[26,0,-24],[26,0,24],[-26,0,24],[29,0,1],[0,0,24],[0,0,-24]]
    LS=(2048,2048)
def ramp(x0,x1,y,w,h,mat):
    """walkable slope from x0 (height h) down to x1 (floor), with a flat deck before x0"""
    xs=[(x0[0],0),(x0[0],h),(x0[1],h),(x1,0)];V=[(x,y+s*w/2,z) for s in(-1,1) for x,z in xs];add(V,[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],mat)
def drift(x,y,r,h=.16):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1);from mathutils import noise;o=rnd.random()*50;V=[]
    for v in bm.verts:p=v.co*(1+.3*noise.noise(v.co*1.7+Vector((o,0,0))));V.append((x+p.x*r,y+p.y*r*.8,-.03+max(-.02,p.z)*h))
    bm.verts.index_update();add(V,[tuple(v.index for v in f.verts) for f in bm.faces],'snow');bm.free()
def gate(cx,cy,R,t,name,c,e):
    """brass dive-bell doorway set against a round wall, facing the room centre"""
    x,y=cx+R*math.cos(t),cy+R*math.sin(t);T=Tr(x,y,0,math.degrees(t)+90);A=[(1.12*math.cos(q),0,1.55+1.12*math.sin(q)) for q in[i*math.pi/16 for i in range(17)]]
    path=[(1.12,0,0),(1.12,0,.8)]+A+[(-1.12,0,.8),(-1.12,0,0)];tube([(T@Vector(p))[:] for p in path],.17,'brass',12);tube([(T@Vector((p[0]*1.2,-.14,p[2]*1.06)))[:] for p in path],.1,'teal',10)
    for q in range(9):a=q*math.pi/8;lathe([(.05,.0),(.045,.05),(0,.065)],'brass',T@Matrix.Translation((1.12*math.cos(a),.15,1.55+1.12*math.sin(a)))@Rx(-90),10)
    rlathe([(0,0),(1.5,0),(1.5,.06),(1.42,.1),(0,.1)],'metal',T@Matrix.Translation((0,.55,0)),36,.03);rbox((2.0,.12,.44),'wood',T@Matrix.Translation((0,.12,3.12)),.05,3)
    p=T@Vector((0,1.1,1.6));lamp(p,c,e,.5);d=T.to_3x3()@Vector((0,1,0));marks.setdefault('gates',[]).append([round(x,3),round(-y,3),round(d.x,4),round(-d.y,4),name])
if Z=='hub':
    room(0,0,20,14,5.4,1.8,3.2);room(17.5,1,9,9,3.6,1.0,1.6);hall((9,1),(14,1),2.2,2.9)
    room(0,18.5,9.6,9.6,8.4,3.6,kind='c',n=64);hall((0,6),(0,11),5.4,4.3)   # hall of gates
    for x in(-6,-3.4,3.4,6):
        P=[(x,-6.92,0),(x,-6.92,3.7)]+[(x,-5.2-1.68*math.cos(t),3.62+1.7*math.sin(t)) for t in(.3,.6,.9,1.2,1.5)]+[(x,0,5.33)];P+= [(x,-p[1],p[2]) for p in P[::-1][1:]];tube(P,.14,'teal',8)
    for x,y in((-6.6,-3),(-6.6,3),(0,-2.6),(0,2.6),(6.4,-3),(6.4,3)):cage((x,y,4.7),WH if x==0 else AMB,95)
    for x in(-4,0,4):porthole(x,-6.88,2.3,90,1.05,75)
    pipe([(-9.7,6.6,4.2),(-9.7,-6.6,4.2)],.18,'rust');pipe([(9.7,-1.5,3.8),(9.7,-6.3,3.8)],.16,'brass');pipe([(-9.2,-6.0,0),(-9.2,-6.0,4.4)],.2,'teal')
    # hall of gates: five doors around the tree
    G=[('dive',-1.22+math.pi,CY),('outbreak',-2.13+math.pi*1.0,GR),('roulette',math.pi/2,AMB),('monster',-1.0,RD),('pvp',-1.9,WH)]
    G=[('dive',2.98,CY),('outbreak',2.27,GR),('roulette',1.5708,AMB),('pvp',.87,WH),('monster',.16,RD)]
    for n,t,c in G:gate(0,18.5,8.75,t,n,c,95)
    for t in(2.625,1.92,1.22,.515):
        column(9.0*math.cos(t),18.5+9.0*math.sin(t),6.2,.26)
        cage((7.3*math.cos(t),18.5+7.3*math.sin(t),6.3),AMB,85)
    for t,m in((-.45,'red'),(-2.7,'teal')):barrel(8.6*math.cos(t),18.5+8.6*math.sin(t),m)
    rlathe([(0,0),(2.3,0),(2.3,.16),(2.1,.34),(1.7,.36),(0,.36)],'brass',Tr(0,18.5,0),48,.06);rlathe([(0,.34),(2.05,.34),(1.6,.46),(.8,.54),(0,.56)],'snow',Tr(0,18.5,0),40,.05)
    for k in range(5):t=k*1.2566;lamp((2.6*math.cos(t),18.5+2.6*math.sin(t),1.5+k*.55),(AMB,RD,GR,CY,AMB)[k],34,.5)
    marks['tree']=[[0,-18.5,6.6,.5],[-8.4,4.7,2.9,0],[8.2,-3.9,2.9,0]]
    for i in range(34):t=rnd.random()*6.28;d=rnd.uniform(6.2,9.0);drift(d*math.cos(t),18.5+d*math.sin(t),rnd.uniform(.35,.9),rnd.uniform(.08,.2)) if abs(math.sin((t-.16)*4.42))>.55 or math.sin(t)<-.1 else None
    for i in range(20):sx=rnd.choice((-1,1));drift(sx*rnd.uniform(8.3,9.5),rnd.uniform(-6,6) if sx>0 and 0 else rnd.choice((-1,1))*rnd.uniform(4.2,6.2),rnd.uniform(.4,.9),rnd.uniform(.08,.18))
    # computer housing on a raised deck with a ramp
    ramp((-8.3,-5.9),-4.7,0,4.6,.42,'metal');T=Tr(-8.6,0,0,-90)
    # desk, then a beige desktop machine: base unit, fat CRT, wedge keyboard (keys and glass are added by the game)
    B_=lambda x,y,z,s,m,b=.02,n=2:rbox(s,m,T@Matrix.Translation((x,y,z)),b,n)
    B_(0,-.14,.6,(3.5,1.25,.075),'wood',.03,3)
    for x in(-1.6,1.6):B_(x,-.16,.29,(.09,1.1,.58),'dark')
    B_(0,-.6,.36,(3.1,.05,.4),'dark',.015);B_(-1.2,-.16,.3,(.62,1.0,.5),'metal',.025)
    for q in range(2):B_(-1.2,.345,.18+.23*q,(.54,.03,.2),'metal',.012);B_(-1.2,.37,.21+.23*q,(.16,.03,.02),'dark',.008)
    B_(0,-.47,.82,(1.66,.62,.36),'beige',.03,3)
    rlathe([(0,0),(.36,0),(.38,.03),(.3,.07),(0,.07)],'beige',T@Matrix.Translation((0,-.5,.985)),32,.015)
    F_=T@Matrix.Translation((0,-.2,1.585))@Rx(6)
    for x,z,sx,sz in((0,.455,1.42,.13),(0,-.455,1.42,.19),(-.645,0,.13,.86),(.645,0,.13,.86)):rbox((sx,.2,sz),'beige',F_@Matrix.Translation((x,-.03,z)),.035,3)
    rbox((1.4,.3,1.0),'beige',F_@Matrix.Translation((0,-.25,0)),.05,3);rbox((1.12,.34,.8),'beige',F_@Matrix.Translation((0,-.5,-.02)),.09,4)
    q=[(-.12,.638),(.47,.638),(.47,.662),(.45,.678),(-.09,.828),(-.12,.822)];w=1.86;n=len(q)
    bm=bmesh.new();vs=[bm.verts.new((sx*w/2,p[0],p[1])) for sx in(-1,1) for p in q];[bm.faces.new([vs[i] for i in f]) for f in [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n)),tuple(range(n,2*n))]];bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.008,segments=2,profile=.5,affect='EDGES');bm.verts.index_update();add([v.co[:] for v in bm.verts],[tuple(v.index for v in f.verts) for f in bm.faces],'beige',T);bm.free()
    marks['pc']=[-8.6,0,0];lamp((-7.2,0,2.6),WH,26,.4)
    for x,y in((4.6,-4.6),(-4.2,-4.8)):table(x,y)
    for x,y,m in((8.6,5.2,'teal'),(8.0,5.7,'ochre'),(8.7,4.4,'rust')):barrel(x,y,m)
    pod(7.4,-5.9,8,0,'red');pod(7.3,-5.9,2,.8,'ochre',(1.1,.75,.65));cyl(-8.6,-4.4);cyl(-8.3,-4.9,1.3,'teal');coral(-7.7,-5.8,7);kelp(5,-5.5,4.7,7,1.5)
    for i,x in enumerate((-6.6,-4.9,4.9,6.6)):rlathe([(0,0),(.42,0),(.42,.1),(.3,.2),(.28,.75),(.4,.85),(.4,.92),(0,.94)],'metal',Tr(x,5.9,0),28,.04);marks.setdefault('plinth',[]).append([x,.94,-5.9])
    # staff room
    cage((16.2,1,3.0),AMB,55);cage((19.6,-1,3.0),WH,45);console(17.4,4.5,180,3.0,'eAmber')
    rbox((2.4,.95,.42),'cloth',Tr(20.9,2.6,.24,90),.13,4);rbox((2.4,.3,.75),'cloth',Tr(21.45,2.6,.6,90),.13,4)
    for q in(-1.2,1.2):rbox((.3,.95,.6),'cloth',Tr(20.95,2.6+q,.34,90),.13,4)
    rlathe([(0,0),(.3,0),(.06,.1),(.05,.4),(.5,.42),(.52,.46),(0,.47)],'brass',Tr(19.4,2.6,0),24,.02)
    for y in(-2.6,-1.7):rbox((.75,.8,2.2),'dark',Tr(21.4,y,1.1),.06);[lathe([(.025,0),(0,.015)],rnd.choice(['eRed','eGreen','eAmber']),Tr(21.01,y-.28+.14*k,1.9-.17*j)@Ry(-90),8) for k in range(5) for j in range(8)]
    porthole(17.5,-3.38,1.8,90,.7,45);barrel(14,-2.6,'red');marks['staff']=[17.5,1.55,-4.05];marks['door']=[11.3,0,-1];marks['scan']=[9.86,1.05,1.15]
    marks['spawn']=[[0,.2,3.2]];sign(9.9,1,3.45,-90,'STAFF ONLY',.8);LS=(2048,1536)
def captainchair(x,y,a):
    T=Tr(x,y,0,a);W=lambda p:(T@Vector(p))[:]
    rlathe([(0,.44),(.3,.44),(.325,.47),(.315,.5),(.2,.505),(0,.49)],'wood',T,24,.012);rlathe([(0,.5),(.24,.5),(.25,.525),(.2,.545),(0,.55)],'cloth',T,24,.01)
    for q in(.6,2.54,3.74,5.68):c,s_=math.cos(q),math.sin(q);tube([W((c*.2,s_*.2,.45)),W((c*.23,s_*.23,.32)),W((c*.25,s_*.25,.2)),W((c*.29,s_*.29,0))],[.026,.034,.022,.02],'wood',8)
    ring=[(.33*math.sin(q),-.33*math.cos(q)*.92,.93-.18*(abs(q)/2.0)**2) for q in[i*.2 for i in range(-9,10)]];tube([W(p) for p in ring],[.03]*len(ring),'wood',9)
    for i in range(1,18,2):p=ring[i];tube([W((p[0]*.82,p[1]*.82,.5)),W((p[0]*.95,p[1]*.95,.7)),W(p)],[.014,.019,.013],'brass' if i%4==1 else 'wood',7)
if Z=='table':
    # Captain's mess: panelled round room, one lamp, one table
    room(0,0,6.2,6.2,4.7,1.7,kind='c',n=64,wain=2.0);rc=2.15
    rlathe([(0,0),(1.0,0),(1.05,.08),(.55,.2),(.42,.36),(.5,.62),(.9,.72),(rc-.12,.735),(rc+.05,.75),(rc+.09,.8),(rc+.05,.85),(rc-.08,.862),(rc-.17,.845),(rc-.19,.815)],'wood',Tr(0,0,0),72,.03);lathe([(rc-.185,.818),(1.2,.82),(0,.82)],'felt',Tr(0,0,0),72)
    # brass compass rose, flush in the felt
    for k in range(8):
        a=k*math.pi/4;L=1.35 if k%2==0 else .85;w=.13;c,s_=math.cos(a),math.sin(a);V=[(0,0,.8235),(c*.3-s_*w,s_*.3+c*w,.8235),(c*L,s_*L,.8235),(c*.3+s_*w,s_*.3-c*w,.8235)];add(V,[(0,3,2),(0,2,1)],'brass')
    for r in(.46,1.45):tube([(r*math.cos(q),r*math.sin(q),.822) for q in[i*math.pi/36 for i in range(72)]],.007,'brass',5,closed=True)
    for k in range(20):a=(k+.5)*math.pi/10;lathe([(.024,0),(.02,.014),(0,.018)],'brass',Tr((rc-.02)*math.cos(a),(rc-.02)*math.sin(a),.853),10)
    for k in range(8):a=k*math.pi/4+math.pi/8;captainchair(2.78*math.cos(a),2.78*math.sin(a),math.degrees(a)+90);marks.setdefault('seats',[]).append([round(2.72*math.cos(a),3),.55,round(-2.72*math.sin(a),3)])
    # lamp
    rlathe([(.05,3.05),(.12,3.02),(.2,2.9),(.62,2.62),(.66,2.58),(.6,2.6),(.17,2.86),(.05,2.9)],'brass',Tr(0,0,0),40,.02);lathe([(.0,2.55),(.09,2.58),(.13,2.68),(.09,2.8),(0,2.84)],'eWhite',Tr(0,0,0),20);tube([(0,0,3.0),(0,0,4.7)],.025,'dark',8);lamp((0,0,2.42),WH,150,.16)
    for k in range(6):a=k*math.pi/3;lamp((4.9*math.cos(a),4.9*math.sin(a),3.2),AMB if k%2 else (1,.3,.16),20,.4)
    for k in range(12):a=k*math.pi/6;tube([(6.12*math.cos(a),6.12*math.sin(a),0),(6.12*math.cos(a),6.12*math.sin(a),3.0),(5.6*math.cos(a),5.6*math.sin(a),4.0),(4.4*math.cos(a),4.4*math.sin(a),4.62)],[.13,.13,.12,.11],'wood',9)
    tube([(6.08*math.cos(q),6.08*math.sin(q),2.03) for q in[i*math.pi/32 for i in range(64)]],.075,'wood',8,closed=True)
    for a in(0,math.pi*2/3,math.pi*4/3):porthole(6.05*math.cos(a+.26),6.05*math.sin(a+.26),2.75,math.degrees(a+.26)+180,.5,26)
    for a,m in((.9,'ochre'),(1.05,'red'),(3.3,'teal'),(5.0,'rust')):barrel(5.5*math.cos(a),5.5*math.sin(a),m)
    for a in(1.85,3.95):  # bottle shelves
        T=Tr(5.55*math.cos(a),5.55*math.sin(a),0,math.degrees(a)+90);rbox((1.9,.5,1.0),'wood',T@Matrix.Translation((0,0,.5)),.04);rbox((1.7,.3,.06),'wood',T@Matrix.Translation((0,-.12,1.5)),.02)
        for z in(1.0,1.53):
            for i in range(7):h=rnd.uniform(.8,1.15);rlathe([(0,0),(.045,0),(.047,.02),(.047,.15*h),(.018,.21*h),(.016,.28*h),(0,.28*h)],rnd.choice(['kelp','red','ochre','teal']),T@Matrix.Translation((-.7+i*.23+rnd.uniform(-.04,.04),-.1,z)),10,.012)
    for i in range(26):a=rnd.random()*6.28;d=rnd.uniform(4.6,5.9);drift(d*math.cos(a),d*math.sin(a),rnd.uniform(.3,.8),rnd.uniform(.06,.16))
    marks['tree']=[[5.0*math.cos(2.62),-5.0*math.sin(2.62),2.7,0],[5.0*math.cos(5.76),-5.0*math.sin(5.76),2.4,0]];marks['spawn']=[[4.0,.2,0]];marks['mon']=[];marks['sockets']=[];LS=(1536,2048)
    for v,f,mi in air:mi[:]=[MN.index('wood') if MN[q] in('tile','floor') else q for q in mi]
if Z=='arena':
    room(0,0,16,16,11,5,kind='c',n=64);room(0,19,9,8,4.2,1.3,2);room(0,-19,9,8,4.2,1.3,2);hall((0,14),(0,17),4.4,3.6);hall((0,-14),(0,-17),4.4,3.6)
    for t in(.785,2.356,3.927,5.498):
        column(9.6*math.cos(t),9.6*math.sin(t),8.2,.6);deck(0,0,11.8,15.9,3.4,t-.5,t+.5);rail(0,0,11.85,3.4,t-.5,t+.5);x,y=10.9*math.cos(t+.42),10.9*math.sin(t+.42);pod(x,y,math.degrees(t));pod(x,y,math.degrees(t)+6,.8,'teal')
        cage((8*math.cos(t),8*math.sin(t),8.8),AMB,150);cage((13*math.cos(t),13*math.sin(t),6.4),CY,70);coral(14.6*math.cos(t+.6),14.6*math.sin(t+.6),7,1.1)
        for q in(-.3,.3):column(12.0*math.cos(t+q),12.0*math.sin(t+q),3.24,.2)
    rlathe([(0,0),(4.2,0),(4.2,.9),(4.0,1.05),(3.2,1.05),(3.0,.9),(1.6,.9),(1.4,1.1),(1.0,3.4),(1.8,4.0),(2.6,4.2),(2.6,4.4),(0,4.45)],'metal',Tr(0,0,0),48,.08);lathe([(1.62,.95),(2.98,.95)],'eGreen',Tr(0,0,0),40);[lamp((2.4*math.cos(k*2.1),2.4*math.sin(k*2.1),1.4),GR,55,.4) for k in range(3)]
    for k in range(4):
        t=k*1.5708+.4;tube([(5.5*math.cos(t),5.5*math.sin(t),10.8),(5.5*math.cos(t),5.5*math.sin(t),6.0)],.05,'dark',6);tube([(5.5*math.cos(t)+.7*math.cos(q),5.5*math.sin(t),5.3+.7*math.sin(q)) for q in[j*.3927 for j in range(16)]],.09,'brass',9,closed=True)
    for t in(0,3.1416):porthole(15.75*math.cos(t),15.75*math.sin(t),2.6,math.degrees(t)+180,1.5,170);[barrel(13.8*math.cos(t+q),13.8*math.sin(t+q),m) for q,m in((.16,'ochre'),(.21,'teal'),(-.18,'red'))]
    for y in(19,-19):cage((0,y,3.7),RD if y>0 else WH,75);cyl(3.4,y+2);bunk(-3,y+(2.4 if y>0 else -2.4),0)
    for k in range(8):t=k*.785+.2;kelp(12*math.cos(t),12*math.sin(t),8.6,5,2.4)
    marks['spawn']=[[0,.2,-19],[0,.2,19],[7,.2,0],[-7,.2,0],[5.4,.2,-12.6],[-5.4,.2,12.6]];marks['mon']=[[7,0,0],[-7,0,0],[0,0,8]];marks['cells']=[[0,5.2,0],[12.6,4.3,12],[-9.6,4.3,9.6],[9.6,4.3,-9.6],[0,1,19],[2.6,1,-20],[-12,1,1.5]];marks['sockets']=[]
    LS=(1024,1024)
# ============ assemble shell
t0=time.time()
def mk(V,F,MI=None,nm='o'):
    me=bpy.data.meshes.new(nm);me.from_pydata(V,[],F);o=bpy.data.objects.new(nm,me);S.collection.objects.link(o)
    for n in MN:me.materials.append(M[n])
    if MI is not None:me.polygons.foreach_set('material_index',MI)
    return o
sh=[]
for V,F,MI in air:
    o=mk(V,F,MI);bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(o.data);bm.free();sh.append(o)
arch=sh[0]
for o in sh[1:]:
    bpy.context.view_layer.objects.active=arch;m=arch.modifiers.new('b','BOOLEAN');m.operation='UNION';m.object=o;m.solver='EXACT';bpy.ops.object.modifier_apply(modifier='b');bpy.data.objects.remove(o)
arch.data.flip_normals()
V=[];F=[];MI=[]
for v,f,m in parts:b=len(V);V+=v;F+=[tuple(i+b for i in q) for q in f];MI+=[MN.index(m)]*len(f)
prop=mk(V,F,MI,'prop');bm=bmesh.new();bm.from_mesh(prop.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(prop.data);bm.free()
# recalc_face_normals flips open rings/lathes unpredictably only when open; emissive/kelp rendered double sided at runtime
W=bpy.data.worlds.new('w');S.world=W;W.use_nodes=True;W.node_tree.nodes['Background'].inputs[0].default_value=(.05,.06,.065,1)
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
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=6,use_clear=True,target='IMAGE_TEXTURES')
    px=np.array(im.pixels[:],np.float32).reshape(size,size,4)[::-1,:,:3]
    ok=(px.sum(2)>1e-6).astype(np.float32);from scipy.ndimage import gaussian_filter,median_filter
    for c in range(3):px[...,c]=np.where(ok>0,median_filter(px[...,c],3),px[...,c])
    s=.8;w=gaussian_filter(ok,s)+1e-5;px=np.stack([gaussian_filter(px[...,c]*ok,s)/w for c in range(3)],-1)
    K=5.;v=np.clip(px/K,0,1);v=np.where(v<.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
    Image.fromarray((v*255+.5).astype(np.uint8)).save(f'{OUT}/{Z}_lm{tag}.webp',quality=93)
    # export
    nt=len(me.polygons);L=np.empty(nt*3,int);me.loops.foreach_get('vertex_index',L);co=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)
    no=np.empty(nt*9,np.float32);me.corner_normals.foreach_get('vector',no);no=no.reshape(-1,3);u1=np.empty(nt*6,np.float32);me.uv_layers['uv1'].data.foreach_get('uv',u1);u1=u1.reshape(-1,2);mi=np.empty(nt,int);me.polygons.foreach_get('material_index',mi)
    P=co[L];fn=np.empty(nt*3);me.polygons.foreach_get('normal',fn);fn=np.repeat(np.abs(fn.reshape(-1,3)),3,0);ax=fn.argmax(1)
    u0=np.where((ax==2)[:,None],P[:,:2],np.where((ax==0)[:,None],P[:,[1,2]],P[:,[0,2]]))
    P3=P[:,[0,2,1]]*[1,1,-1];N3=no[:,[0,2,1]]*[1,1,-1]
    cen=P3.reshape(-1,3,3).mean(1);sec=(np.floor((cen[:,0]+40)/20).astype(int)*8+np.floor((cen[:,2]+40)/20).astype(int)) if Z=='facility' else np.zeros(nt,int)
    for g in np.unique(sec*100+mi):
        f=np.nonzero(sec*100+mi==g)[0];ix=(f[:,None]*3+np.arange(3)).ravel()
        dat=np.concatenate([P3[ix],N3[ix],u0[ix],u1[ix]],1).astype(np.float32);uq,inv=np.unique(np.round(dat,4),axis=0,return_inverse=True);inv=inv.ravel()
        lo,hi=uq[:,:3].min(0),uq[:,:3].max(0);e=np.maximum(hi-lo,1e-4)
        blob_+= [np.round((uq[:,:3]-lo)/e*65535).astype('<u2').tobytes(),np.round(np.clip(uq[:,3:6],-1,1)*127).astype(np.int8).tobytes()]
        ulo=np.floor(uq[:,6:8].min(0));us=float(max(1,np.ceil((uq[:,6:8]-ulo).max())));blob_+=[np.round((uq[:,6:8]-ulo)/us*65535).astype('<u2').tobytes(),np.round(np.clip(uq[:,8:10],0,1)*65535).astype('<u2').tobytes(),inv.astype('<u4').tobytes()]
        meta['groups'].append(dict(m=MN[g%100],l=tag,nv=len(uq),ni=len(inv),lo=lo.round(4).tolist(),e=e.round(5).tolist(),us=us,uo=ulo.tolist()))
    print(Z,tag,'tris',nt,'t',round(time.time()-t0),flush=True)
open(f'{OUT}/{Z}.bin','wb').write(b''.join(blob_));json.dump(meta,open(f'{OUT}/{Z}.json','w'))
