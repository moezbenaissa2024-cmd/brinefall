import numpy as np
from PIL import Image
import os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','web','assets')
N=1024;rs=np.random.RandomState(4)
fx=np.fft.fftfreq(N)[:,None]*N;fy=np.fft.fftfreq(N)[None]*N
def noise(lo,hi,p=1.2,ax=1,ay=1):
    f=np.sqrt((fx*ay)**2+(fy*ax)**2);a=np.where((f>=lo)&(f<=hi),1/np.maximum(f,1)**p,0)
    n=np.real(np.fft.ifft2(np.fft.fft2(rs.randn(N,N))*a));return n/n.std()
def blur(a,s):
    g=np.exp(-2*(np.pi*s/N)**2*(fx**2+fy**2));return np.real(np.fft.ifft2(np.fft.fft2(a)*g))
Y,X=np.mgrid[0:N,0:N]/N
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
H=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
mix=lambda a,b,t:a*(1-t[...,None])+b*t[...,None]
def save(n,col,h,rough,st):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*st;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*st
    l=np.sqrt(gx**2+gy**2+1);nm=np.stack([-gx/l,gy/l,1/l],-1)*.5+.5
    q=lambda a:(np.clip(a,0,1)*255).astype(np.uint8)
    Image.fromarray(q(col)).save(f'{OUT}/t_{n}_c.webp',quality=84);Image.fromarray(q(nm)).resize((768,768),3).save(f'{OUT}/t_{n}_n.webp',quality=86)
    r=np.zeros((N,N,3));r[...,1]=rough;Image.fromarray(q(r)).resize((512,512),3).save(f'{OUT}/t_{n}_r.webp',quality=80)
fine=noise(60,400,.6);mid=noise(8,120,1.2);big=noise(1,14,1.6);drip=noise(2,200,1.0,ax=1,ay=14)
grime=ss(.2,1.7,big*.6+drip*.6+mid*.25)
def edgedist_hex(nx):
    ny=nx*0.875 # rows even
    R=8;best=np.full((N,N),9.);sec=best.copy();idx=np.zeros((N,N),int);rows=8
    for j in range(-1,rows+1):
        for i in range(-1,nx+1):
            cx=(i+(j%2)*.5)/nx;cy=(j+.5)/rows
            d=np.hypot((X-cx)*nx,(Y-cy)*rows*.866);c=d<best
            sec=np.where(c,best,np.minimum(sec,d));best=np.where(c,d,best);idx=np.where(c,(i%nx)+(j%rows)*17,idx)
    return (sec-best),idx
# floor: worn hexagon pavers, wet
e,idx=edgedist_hex(8);rv=rs.rand(400)[idx]
gr=ss(.03,.11,e);wet=ss(.1,1.0,noise(1,9,1.5))
c=mix(H('#5d6460'),H('#8b8f86'),np.clip(.5+mid*.16+(rv-.5)*.6,0,1));sp=noise(150,420,.1);c*=(1-.35*ss(1.2,2,sp))[...,None];c=mix(c,H('#3a2f22'),grime*.45);c=mix(H('#1c1f1e'),c,gr);c*=(1-.35*wet)[...,None]
save('floor',c,gr*.9+mid*.03+(rv-.5)*.12-ss(1.4,2.2,sp)*.1*(1-wet),np.clip(.72-.52*wet+fine*.03,.1,1),5)
# scallop glazed tile
def scal(n=8):
    h=np.zeros((N,N));idx=np.zeros((N,N),int);R=.5/n*1.02;rows=n*2;done=np.zeros((N,N),bool)
    for j in range(rows+1,-3,-1)[::-1] if False else range(-2,rows+2):
        for i in range(-1,n+1):
            cx=(i+(j%2)*.5+.25)/n;cy=j/rows
            d=np.hypot(X-cx,Y-cy);inn=(d<R)&(Y>=cy-1e-9)&~done if False else (d<R)&~done
            h=np.where(inn,ss(0,.16,(R-d)/R)*(.75+.25*np.clip((Y-cy)/R,0,1)),h);idx=np.where(inn,(i%n)+(j%rows)*23,idx);done|=inn
    return h,idx
h,idx=scal();rv=rs.rand(800)[idx];g=ss(.05,.5,h)
c=mix(H('#0d4a4b'),H('#1f8277'),np.clip(rv*.8+mid*.12,0,1));c=mix(c,H('#6d4a26'),(rv>.965)*.6);c=mix(c,H('#2a2013'),grime*.6);c=mix(H('#141a18'),c,g)
save('tile',c,h+mid*.015,np.clip(.2+grime*.45+(1-g)*.5+fine*.015,.08,1),7)
# cream enamel, chipped to rust
chip=ss(1.55,1.85,noise(5,160,1.35)+big*.35);c=mix(H('#a9a288'),H('#cfc8ae'),np.clip(.5+big*.18+mid*.1,0,1));c=mix(c,H('#6a4526'),grime*.55);ru=mix(H('#3a1a0d'),H('#8a4420'),np.clip(.5+mid*.3+fine*.15,0,1));c=c*(1-chip[...,None])+ru*chip[...,None]
save('wall',c,-chip*.35+mid*.05+fine*.012,np.clip(.42+chip*.45+grime*.2,.1,1),5)
# riveted ceiling steel
px=(X*4)%1;py=(Y*4)%1;seam=np.minimum(np.minimum(px,1-px),np.minimum(py,1-py));sm=ss(.008,.03,seam);riv=np.zeros((N,N))
for off in(.07,):
    rx=np.abs(((X*32)%1)-.5)/32*4;ry=np.minimum(np.abs(py-off),np.abs(py-1+off));riv=np.maximum(riv,1-ss(.012,.02,np.hypot(rx,ry)))
    rx=np.abs(((Y*32)%1)-.5)/32*4;ry=np.minimum(np.abs(px-off),np.abs(px-1+off));riv=np.maximum(riv,1-ss(.012,.02,np.hypot(rx,ry)))
c=mix(H('#2b3335'),H('#4a5555'),np.clip(.5+mid*.2,0,1));c=mix(c,H('#5e3318'),ss(.3,1.8,big+mid*.6+(1-sm))*.7);c*=(.5+.5*sm)[...,None]
save('steel',c,sm*.5+riv*.7+mid*.05,np.clip(.5+mid*.06,.1,1),6)
# painted machine metal (tinted at runtime)
ch=ss(1.3,1.55,noise(8,220,1.2)+big*.3);c=mix(H('#a8a8a8'),H('#d4d4d4'),np.clip(.5+mid*.15,0,1));c=mix(c,H('#5a4a3c'),grime*.5);c=c*(1-ch[...,None])+mix(H('#33180c'),H('#7a4022'),np.clip(.5+mid*.4,0,1))*ch[...,None]
save('metal',c,-ch*.25+fine*.015+mid*.03,np.clip(.38+ch*.4+grime*.2,.1,1),5)
# rust pipe
c=mix(H('#4a2313'),H('#a85a2a'),np.clip(.45+mid*.25+big*.15+fine*.1,0,1));c=mix(c,H('#2f6f63'),ss(.9,1.6,noise(4,70,1.3))*.8)
save('rust',c,mid*.12+fine*.05,np.clip(.7+mid*.08,.1,1),5)
# varnished ship planks
pw=6;pi=np.floor(X*pw).astype(int);fx_=(X*pw)%1;off=rs.rand(pw)[pi];pj=np.floor((Y*2+off)%2).astype(int);fy_=((Y*2+off)%1);rv=rs.rand(64)[pi*3+pj];gap=np.minimum(np.minimum(fx_,1-fx_)/pw,np.minimum(fy_,1-fy_)/2);gs=ss(.0012,.005,gap)
grain=noise(3,340,.75,ax=14,ay=1);ring=np.sin((X*90+big*2.2+mid*.6+rv*40))*.5
t=np.clip(.45+grain*.16+ring*.16+(rv-.5)*.5,0,1);c=mix(H('#2c170b'),H('#8a5427'),t);c=mix(c,H('#1a0f08'),grime*.45);c*=(.25+.75*gs)[...,None]
save('wood',c,gs*.5+grain*.035+ring*.02,np.clip(.34+grime*.35+(1-gs)*.4-grain*.03,.12,1),5)
# worn billiard felt
fz=noise(120,500,.05);wr=ss(.6,1.9,noise(1,18,1.5));c=mix(H('#0c4a44'),H('#17726a'),np.clip(.5+fz*.13+mid*.06,0,1));c=mix(c,H('#4d8a7e'),wr*.35);c=mix(c,H('#1a2a20'),ss(1.2,2.,noise(2,30,1.5))*.5)
save('felt',c,fz*.02+mid*.012,np.clip(.93+fz*.02,.1,1),4)
# packed snow with sparkle grit
c=mix(H('#b9cbd6'),H('#f4f8fa'),np.clip(.6+mid*.14+noise(60,400,.3)*.1,0,1))
save('snow',c,mid*.06+noise(40,400,.4)*.035,np.clip(.75-ss(1.8,2.4,noise(100,500,0))*.5,.1,1),5)
