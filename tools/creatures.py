import sys,math,random
from sdf import Model
rnd=random.Random(7)
def V(*a):return a
def hand(m,w,s,dirs,mat,claw,bone,r=.016,l=.09,cl=.03,mir=True,k=.012,palm=None):
    """fingers from wrist-forward spec: list of (offset, direction, lenscale); curled 3-segment"""
    for off,d,ls in dirs:
        p=[w[i]+off[i] for i in range(3)];n=math.sqrt(sum(c*c for c in d));d=[c/n for c in d]
        pts=[p];dd=list(d)
        for q in range(3):
            L=l*ls*(.42,.34,.26)[q];pts.append([pts[-1][i]+dd[i]*L for i in range(3)])
            dd=[dd[i]+s[i]*.38 for i in range(3)];n=math.sqrt(sum(c*c for c in dd));dd=[c/n for c in dd]
        m.chain(pts,[r,r*.98,r*.88,r*.8],mat,bone,k,mir)
        if claw:
            e=[pts[-1][i]+dd[i]*cl for i in range(3)];m.cap(pts[-1],e,r*.72,r*.1,claw,bone,.004,mir)
def ape():
    m=Model('ape')
    m.mat('fur','#4c4c4c','#e2e2e2',2,.0085,42,9,.88,mask=1)
    m.mat('skin','#2a211f','#5b4640',1,.0035,38,14,.55)
    m.mat('mouth','#2a0a0c','#5a1c1e',5,.002,30,10,.3)
    m.mat('eye','#ffb84a','#ffdf9a',0,0,1,5,.08,emis=.35);m.mat('pup','#050303','#080505',0,0,1,5,.05)
    m.mat('brass','#6d4a1c','#c8963f',5,.0012,45,9,.32);m.mat('lamp','#7df3ff','#d5fdff',0,0,1,5,.2,emis=1)
    m.mat('tooth','#b9a887','#efe6cf',0,0,1,20,.35)
    m.bone('root',(0,.42,0));m.bone('chest',(0,.55,0),'root');m.bone('head',(0,.76,.03),'chest');m.bone('jaw',(0,.79,.08),'head')
    m.bone('uarmL',(.19,.66,0),'chest',True);m.bone('larmL',(.43,.60,-.02),'uarmL',True);m.bone('handL',(.68,.54,.02),'larmL',True)
    m.bone('legL',(.1,.36,.03),'root',True)
    m.ell((0,.56,0),(.2,.19,.155),'fur','chest');m.ell((0,.4,.02),(.19,.17,.165),'fur','root',.08)
    m.ell((0,.47,.105),(.115,.13,.08),'skin','root',.045)
    m.ell((.15,.66,-.01),(.105,.1,.1),'fur','chest',.05,mir=True)
    m.chain([(.18,.66,0),(.43,.6,-.02)],[.082,.066],'fur','uarmL',.05,True)
    m.chain([(.43,.6,-.02),(.53,.575,0),(.66,.545,.02)],[.068,.074,.05],'fur','larmL',.035,True)
    m.ell((.715,.53,.03),(.055,.028,.05),'skin','handL',.025,rot=(0,0,-12),mir=True)
    hand(m,(.75,.522,.035),(-.05,-.75,.05),[((0,0,.04),(1,-.1,.3),.85),((.005,.004,.012),(1,-.05,.08),1),((.004,.002,-.017),(1,-.08,-.12),.95),((-.006,-.002,-.043),(.95,-.12,-.36),.8),((-.05,-.012,.05),(.45,-.25,1),.8)],'skin',None,'handL',.0165,.115)
    # short tucked legs + feet
    m.chain([(.1,.36,.03),(.2,.24,.12),(.14,.1,.08)],[.09,.075,.055],'fur','legL',.05,True)
    m.ell((.145,.055,.13),(.05,.032,.1),'skin','legL',.02,mir=True)
    for i in range(4):m.cap((.108+i*.025,.045,.2-abs(i-1.4)*.01),(.106+i*.028,.034,.24-abs(i-1.4)*.012),.014,.012,'skin','legL',.008,True)
    # head: tall shaggy crown, cheek flanges, long muzzle
    m.ell((0,.86,.0),(.115,.135,.12),'fur','head',.03);m.ell((0,.97,-.045),(.075,.07,.09),'fur','head',.05)
    m.ell((.115,.835,.055),(.075,.105,.032),'skin','head',.03,rot=(0,28,-14),mir=True)
    m.ell((0,.86,.075),(.085,.08,.055),'skin','head',.03)
    m.ell((0,.815,.12),(.078,.052,.065),'skin','head',.04)
    m.chain([(-.07,.893,.112),(0,.902,.132),(.07,.893,.112)],[.02,.022,.02],'skin','head',.02)
    m.ell((0,.765,.1),(.07,.032,.062),'skin','jaw',.02)
    m.ell((0,.787,.15),(.062,.009,.05),'mouth','jaw',.012,cut=True)
    for x in(-.032,.032):m.cap((x,.793,.166),(x,.777,.17),.0075,.003,'tooth','head',.002)
    m.ell((.013,.85,.166),(.009,.006,.02),'mouth','head',.008,mir=True,cut=True)
    m.ell((.042,.862,.121),.0245,'eye','head',.004,mir=True);m.ell((.043,.862,.143),(.0095,.0105,.0055),'pup','head',.0015,mir=True)
    m.cap((.02,.893,.132),(.066,.889,.12),.009,.0085,'skin','head',.008,True)
    m.chain([(0,.75,.09),(0,.67,.12),(0,.61,.13)],[.05,.045,.012],'fur','jaw',.03)
    # brass dive collar and chest lamp
    m.tor((0,.695,.02),.148,.022,'brass','chest',.006,rot=(12,0,0))
    for a in range(8):
        t=a/8*6.283+.39;m.ell((math.sin(t)*.148,.72-math.cos(t)*.03,.02+math.cos(t)*.146),.0125,'brass','chest',.003)
    m.ell((0,.62,.165),(.046,.046,.026),'brass','chest',.008);m.ell((0,.62,.18),(.03,.03,.018),'lamp','chest',.002)
    return m,dict(voxel=.0055,tris=10500,tex=1024,tau=.022,ao=.7)
def arm():
    # first-person arm: bigger detail. origin at wrist, fingers +Z, palm -Y, left hand (thumb +x is mirrored in game)
    m=Model('arm')
    m.mat('fur','#454545','#e6e6e6',6,.0052,85,16,.88,mask=1);m.mat('skin','#241b19','#604a42',1,.0024,70,24,.5)
    m.mat('nail','#15100f','#3a2c28',5,.0005,60,20,.28);m.mat('brass','#6d4a1c','#c8963f',5,.0006,80,14,.3);m.mat('lamp','#7df3ff','#d5fdff',0,0,1,5,.2,emis=1)
    m.bone('fore',(0,0,-.3));m.bone('hand',(0,0,0),'fore')
    m.bone('f1',(0,0,.055),'hand')
    m.chain([(0,.0,-.36),(0,.004,-.2),(0,0,-.04)],[.062,.06,.037],'fur','fore',.03)
    m.ell((0,-.002,.02),(.043,.022,.052),'skin','hand',.03);m.ell((.0,-.014,.03),(.034,.014,.034),'skin','hand',.015)
    for x,L,a in((-.031,.82,-.16),(-.0105,.97,-.05),(.0105,1,.05),(.031,.86,.18)):
        p=(x,.002,.062);q=(x+a*.035,-.002,.062+.036*L);r=(q[0]+a*.02,-.012,q[2]+.028*L);t=(r[0]+a*.01,-.026,r[2]+.018*L)
        m.chain([p,q,r,t],[.0135,.0128,.0118,.0105],'skin','f1',.008)
        m.ell(q,(.0142,.0135,.012),'skin','f1',.006);m.ell((t[0],t[1]+.007,t[2]+.006),(.0068,.003,.0085),'nail','f1',.0015,rot=(48,0,0))
    m.chain([(.03,-.006,.0),(.058,-.014,.026),(.066,-.02,.052),(.064,-.027,.07)],[.018,.0155,.0135,.011],'skin','hand',.012)
    m.ell((.066,-.02,.074),(.006,.003,.008),'nail','hand',.0015,rot=(40,0,0))
    m.tor((0,0,-.075),.05,.0095,'brass','fore',.003,rot=(90,0,0));m.tor((0,0,-.105),.054,.0095,'brass','fore',.003,rot=(90,0,0))
    m.ell((0,.056,-.09),(.022,.012,.024),'brass','fore',.004);m.ell((0,.064,-.09),(.014,.007,.016),'lamp','fore',.001)
    return m,dict(voxel=.0026,tris=6500,tex=1024,tau=.012,ao=.35)
def maw(m,c,rx,rz,n,l,r,bone,up,mat='tooth',a0=-1.35,a1=1.35,lean=.25,jit=.35):
    for i in range(n):
        a=a0+(a1-a0)*(i+.5)/n+rnd.uniform(-.04,.04);L=l*rnd.uniform(1-jit,1+jit)
        p=(c[0]+math.sin(a)*rx,c[1],c[2]+math.cos(a)*rz);s=-1 if up else 1
        mid=(p[0]+math.sin(a)*L*lean,p[1]+s*L*.5,p[2]+math.cos(a)*L*lean);e=(p[0]+math.sin(a)*L*lean*.5,p[1]+s*L,p[2]+math.cos(a)*L*lean*.5)
        m.chain([p,mid,e],[r,r*.7,r*.12],mat,bone,.004)
def lantern():
    m=Model('lantern')
    m.mat('skin','#10181c','#3d4a48',1,.011,13,5,.32);m.mat('belly','#4c4038','#9b8b75',1,.008,16,6,.4)
    m.mat('mouth','#2e0508','#7c1a1e',4,.006,30,8,.18);m.mat('tooth','#8d7a52','#eadfb8',5,.0008,50,16,.25)
    m.mat('eye','#d9e8e0','#ffffff',0,0,1,5,.05,emis=.55);m.mat('lure','#8dffcf','#eafff4',0,0,1,5,.2,emis=1);m.mat('fin','#0f2226','#44706c',4,.005,40,8,.35);m.mat('claw','#0a0908','#4a4136',5,.001,40,10,.25)
    B=m.bone;B('root',(0,1.0,0));B('chest',(0,1.35,.05),'root');B('head',(0,1.72,.22),'chest');B('jaw',(0,1.58,.18),'head');B('lure1',(0,2.12,.3),'head');B('lure2',(0,2.42,.62),'lure1')
    B('uarmL',(.42,1.66,.05),'chest',True);B('larmL',(.72,1.2,.02),'uarmL',True);B('handL',(.78,.72,.22),'larmL',True)
    B('ulegL',(.2,.98,0),'root',True);B('llegL',(.3,.55,.14),'ulegL',True);B('footL',(.29,.12,-.04),'llegL',True)
    m.ell((0,1.02,-.01),(.27,.25,.24),'skin','root');m.ell((0,1.18,.1),(.27,.32,.24),'belly','root',.1);m.ell((0,1.48,0),(.42,.34,.33),'skin','chest',.12)
    m.ell((.33,1.66,0),(.2,.19,.19),'skin','chest',.1,mir=True)
    m.ell((0,1.88,.2),(.36,.3,.37),'skin','head',.1);m.ell((0,1.55,.26),(.33,.17,.35),'skin','jaw',.07)
    m.ell((0,1.71,.46),(.31,.17,.33),'mouth','head',.05,cut=True);m.ell((0,1.7,.24),(.24,.15,.3),'mouth','head',.03,cut=True)
    m.ell((0,1.585,.33),(.13,.04,.23),'mouth','jaw',.03,rot=(-8,0,0))
    maw(m,(0,1.845,.29),.265,.27,13,.2,.0165,'head',True);maw(m,(0,1.585,.28),.27,.29,13,.23,.0175,'jaw',False)
    maw(m,(0,1.83,.2),.19,.24,8,.1,.01,'head',True)
    m.ell((.2,2.0,.44),(.07,.066,.05),'skin','head',.03,mir=True);m.ell((.205,2.0,.475),.044,'eye','head',.005,mir=True)
    m.chain([(0,2.12,.3),(0,2.36,.36),(0,2.46,.56)],[.045,.026,.018],'skin','lure1',.04);m.chain([(0,2.46,.56),(0,2.4,.76),(0,2.28,.83)],[.018,.013,.016],'skin','lure2',.02);m.ell((0,2.22,.84),(.062,.075,.062),'lure','lure2',.012)
    for t in range(4):m.cap((0,2.2,.84),(math.sin(t*1.6)*.06,2.08,.84+math.cos(t*1.6)*.06),.008,.003,'fin','lure2',.01)
    for i in range(7):  # dorsal spines and webbing
        y=2.02-i*.15;z=-.12-.18*math.sin(i*.55);b='chest' if i>1 else 'head'
        m.chain([(0,y,z),(0,y+.13,z-.24),(0,y+.17,z-.36)],[.04,.018,.004],'fin',b,.05)
        if i<6:m.ell((0,y-.02,z-.1),(.011,.12,.13),'fin',b,.03)
    m.chain([(.42,1.64,.04),(.6,1.42,.0),(.72,1.2,.02)],[.15,.135,.1],'skin','uarmL',.07,True);m.chain([(.72,1.2,.02),(.78,1.0,.1),(.78,.74,.22)],[.1,.12,.07],'skin','larmL',.05,True)
    for i in range(3):m.chain([(.8,1.14-i*.12,-.02+i*.04),(.9,1.2-i*.12,-.16+i*.03)],[.03,.003],'fin','larmL',.03,True)
    m.ell((.785,.65,.26),(.085,.1,.05),'skin','handL',.04,rot=(-20,0,0),mir=True)
    hand(m,(.785,.58,.28),(-.12,-.1,.35),[((-.06,0,.015),(-.4,-1,.25),.95),((-.02,-.02,.01),(-.1,-1,.1),1.1),((.03,-.02,0),(.15,-1,.1),1.1),((.065,.01,-.01),(.45,-1,.05),.95),((-.07,.09,.03),(-.9,-.5,.6),.8)],'skin','claw','handL',.027,.26,.12,k=.02)
    m.chain([(.2,.98,0),(.3,.55,.14)],[.18,.11],'skin','ulegL',.09,True);m.chain([(.3,.55,.14),(.3,.36,.05),(.29,.12,-.04)],[.11,.105,.06],'skin','llegL',.05,True)
    m.chain([(.29,.11,-.05),(.3,.06,.12)],[.07,.055],'skin','footL',.04,True)
    for x in(-.08,0,.08):m.chain([(.3+x*.5,.06,.1),(.3+x,.05,.24)],[.045,.034],'skin','footL',.03,True);m.cap((.3+x,.05,.25),(.3+x*1.2,.02,.34),.024,.004,'claw','footL',.006,True)
    m.blood=[(0,1.62,.55,.26),(.78,.42,.32,.18),(-.78,.42,.32,.18),(0,1.3,.35,.18)]
    return m,dict(voxel=.0095,tris=15000,tex=2048,tau=.045,ao=2)
def hush():
    m=Model('hush')
    m.mat('skin','#8d8a80','#d9d3c4',1,.006,20,7,.42);m.mat('dark','#3b3733','#85796c',4,.007,30,9,.4);m.mat('mouth','#270406','#8e2023',4,.004,40,10,.16)
    m.mat('tooth','#a89468','#f0e6c8',5,.0006,50,16,.25);m.mat('claw','#0d0b0a','#54483c',5,.001,40,10,.25);m.mat('vein','#4b1f2a','#8a4a55',5,.002,40,10,.35)
    B=m.bone;B('root',(0,1.25,0));B('chest',(0,1.7,0),'root');B('head',(0,2.2,.1),'chest');B('jaw',(0,2.12,.12),'head')
    B('uarmL',(.26,1.98,0),'chest',True);B('larmL',(.42,1.38,-.06),'uarmL',True);B('handL',(.48,.72,.1),'larmL',True)
    B('ulegL',(.12,1.2,0),'root',True);B('llegL',(.17,.66,.1),'ulegL',True);B('footL',(.17,.1,-.04),'llegL',True)
    m.ell((0,1.24,0),(.155,.13,.11),'skin','root');m.ell((0,1.45,.0),(.1,.2,.085),'skin','root',.07);m.ell((0,1.8,-.02),(.21,.27,.15),'skin','chest',.07)
    m.ell((0,1.52,.09),(.1,.12,.05),'dark','root',.05,cut=True)
    for i in range(6):
        y=1.98-i*.075;w=.2-.012*i;m.chain([(0.02,y,.13),(w*.75,y-.02,.105),(w,y+.02,-.03),(w*.4,y+.05,-.15)],[.013,.016,.015,.013],'skin','chest',.016,True)
    m.chain([(0,1.98,.09),(0,1.7,.13)],[.03,.02],'dark','chest',.02)
    for i in range(12):m.ell((0,2.1-i*.078,-.13-.05*math.sin(i*.3)),(.022,.026,.045),'skin','chest' if i<7 else 'root',.018)
    m.chain([(.03,1.98,.08),(.24,2.03,.03)],[.024,.03],'skin','chest',.025,True)
    m.chain([(0,1.98,-.02),(0,2.14,.06)],[.07,.055],'skin','chest',.05)
    for x in(.035,-.035):m.chain([(x,2.0,.05),(x*1.2,2.15,.1)],[.014,.013],'dark','chest',.015)
    m.ell((0,2.32,.08),(.115,.175,.14),'skin','head',.05)
    m.ell((0,2.27,.19),(.042,.155,.13),'mouth','head',.022,cut=True)  # vertical split face
    m.ell((0,2.27,.1),(.03,.12,.05),'mouth','head',.02)
    for s in(1,-1):
        for i in range(11):
            y=2.4-i*.026;L=rnd.uniform(.035,.06);z=.205-abs(i-5)*.006;m.cap((s*.046,y,z),(s*(.046-L),y-.008,z+.02),.0075,.0012,'tooth','head',.003)
    m.ell((.066,2.36,.18),(.026,.03,.02),'dark','head',.02,mir=True,cut=True)
    for i in range(5):m.chain([(.05+i*.012,2.43-i*.05,.17),(.105,2.42-i*.06,.08),(.1,2.4-i*.05,-.02)],[.004,.005,.003],'vein','head',.006,True)
    m.chain([(.25,1.99,0),(.36,1.7,-.02),(.42,1.38,-.06)],[.062,.052,.042],'skin','uarmL',.04,True);m.chain([(.42,1.38,-.06),(.46,1.12,.0),(.48,.74,.09)],[.045,.044,.028],'skin','larmL',.03,True)
    m.ell((.485,.66,.11),(.05,.075,.026),'dark','handL',.025,mir=True)
    hand(m,(.485,.6,.12),(-.1,-.1,.3),[((-.035,0,.01),(-.25,-1,.1),1),((-.01,-.01,.005),(-.05,-1,.05),1.12),((.015,-.01,0),(.1,-1,.05),1.1),((.038,0,-.005),(.3,-1,0),.95),((-.045,.07,.01),(-.8,-.8,.5),.6)],'dark','claw','handL',.0145,.36,.1,k=.012)
    m.chain([(.11,1.22,0),(.17,.66,.1)],[.085,.052],'skin','ulegL',.05,True);m.ell((.17,.66,.12),(.05,.055,.045),'skin','llegL',.02,mir=True);m.chain([(.17,.66,.1),(.175,.45,.03),(.17,.1,-.04)],[.052,.052,.03],'skin','llegL',.03,True)
    m.chain([(.17,.07,-.06),(.18,.04,.14)],[.035,.028],'dark','footL',.03,True)
    for i in range(4):m.cap((.15+i*.021,.035,.12),(.14+i*.03,.022,.23),.0145,.009,'dark','footL',.01,True)
    m.blood=[(0,2.2,.24,.15),(.48,.4,.14,.17),(-.48,.4,.14,.17),(0,1.95,.16,.1)]
    return m,dict(voxel=.0075,tris=14000,tex=2048,tau=.03,ao=1.4)
def dredger():
    m=Model('dredger')
    m.mat('shell','#3a1712','#a2492c',3,.017,11,5,.38);m.mat('under','#6b5a46','#b9a47e',1,.007,18,6,.4);m.mat('barn','#77705f','#d6cfba',3,.022,22,12,.7)
    m.mat('mouth','#24060a','#6d1a20',4,.005,30,8,.2);m.mat('tooth','#a29068','#efe3c2',5,.0008,50,16,.28);m.mat('eye','#ff5a24','#ffc27a',0,0,1,5,.1,emis=.9)
    B=m.bone;B('root',(0,.95,0));B('chest',(0,1.35,.0),'root');B('head',(0,1.6,.38),'chest');B('jaw',(0,1.46,.4),'head')
    B('uarmL',(.6,1.55,.08),'chest',True);B('larmL',(.95,1.1,.2),'uarmL',True);B('handL',(.98,.72,.5),'larmL',True);B('clawL',(.98,.62,.6),'handL',True)
    B('ulegL',(.28,.92,0),'root',True);B('llegL',(.46,.52,.16),'ulegL',True);B('footL',(.42,.12,-.02),'llegL',True)
    m.ell((0,1.0,0),(.38,.3,.33),'under','root');m.ell((0,1.5,-.12),(.72,.46,.52),'shell','chest',.08);m.ell((0,1.28,.14),(.44,.32,.3),'under','chest',.07)
    for i in range(5):m.ell((0,1.2-i*.085,.33-i*.02),(.3-i*.025,.05,.09),'under','chest' if i<2 else 'root',.018)
    for i in range(26):
        a=rnd.uniform(-1.5,1.5);e=rnd.uniform(.15,1.35);d=(math.sin(a)*math.cos(e),math.sin(e),-abs(math.cos(a))*math.cos(e)+.1);p=(d[0]*.71,1.5+d[1]*.45,-.12+d[2]*.51);r=rnd.uniform(.03,.075)
        if i%3:m.ell(p,(r,r*1.0,r),'barn','chest',.02);m.ell((p[0]+d[0]*r,p[1]+d[1]*r,p[2]+d[2]*r),r*.55,'mouth','chest',.008,cut=True)
        else:m.cap(p,(p[0]+d[0]*.22,p[1]+d[1]*.2+.02,p[2]+d[2]*.22),.055,.006,'shell','chest',.05)
    m.ell((0,1.58,.4),(.2,.15,.2),'under','head',.06);m.ell((0,1.7,.4),(.25,.1,.2),'shell','head',.03)
    m.ell((0,1.52,.55),(.13,.085,.14),'mouth','head',.03,cut=True);m.ell((0,1.45,.45),(.15,.05,.15),'under','jaw',.02)
    maw(m,(0,1.585,.46),.115,.13,9,.075,.012,'head',True);maw(m,(0,1.475,.46),.12,.13,8,.085,.012,'jaw',False)
    for i in range(3):m.chain([(.09+i*.035,1.5,.56-i*.03),(.14+i*.05,1.36,.7-i*.05),(.07+i*.04,1.22-i*.03,.74-i*.05)],[.027,.02,.005],'shell','jaw',.015,True)
    m.chain([(.12,1.72,.5),(.2,1.86,.62)],[.03,.022],'under','head',.02,True);m.ell((.205,1.89,.64),.042,'eye','head',.008,mir=True);m.chain([(.05,1.74,.54),(.12,2.0,.8),(.3,2.12,1.0)],[.014,.009,.003],'shell','head',.015,True)
    m.ell((.6,1.56,.06),(.23,.22,.22),'shell','uarmL',.05,mir=True);m.chain([(.62,1.52,.08),(.95,1.1,.2)],[.15,.12],'under','uarmL',.06,True);m.ell((.82,1.3,.14),(.16,.24,.16),'shell','uarmL',.03,rot=(-10,0,38),mir=True)
    m.chain([(.95,1.1,.2),(.98,.75,.48)],[.13,.13],'shell','larmL',.04,True)
    # left = giant crusher, right = long shears
    m.ell((.99,.66,.58),(.24,.2,.27),'shell','handL',.04);m.chain([(1.07,.62,.75),(1.12,.52,.98),(1.0,.42,1.14)],[.13,.1,.02],'shell','handL',.04);m.chain([(.86,.6,.72),(.78,.44,.92),(.86,.36,1.1)],[.095,.075,.018],'shell','clawL',.03)
    for i in range(5):m.ell((1.05-i*.015,.51-i*.022,.8+i*.065),.031,'tooth','handL',.008);m.ell((.83-i*.004,.5-i*.03,.78+i*.06),.027,'tooth','clawL',.008)
    m.ell((-.99,.68,.56),(.13,.12,.17),'shell','handR',.04);m.chain([(-1.03,.64,.68),(-1.09,.5,1.0),(-1.0,.4,1.25)],[.07,.05,.007],'shell','handR',.03);m.chain([(-.94,.6,.66),(-.88,.42,.93),(-.94,.34,1.18)],[.06,.042,.007],'shell','clawR',.02)
    m.chain([(.28,.92,0),(.46,.52,.16)],[.2,.14],'under','ulegL',.08,True);m.ell((.4,.74,.12),(.17,.24,.15),'shell','ulegL',.03,rot=(-15,0,20),mir=True);m.chain([(.46,.52,.16),(.42,.12,-.02)],[.145,.1],'shell','llegL',.05,True)
    m.chain([(.42,.1,-.04),(.43,.07,.16)],[.1,.08],'under','footL',.04,True)
    for x in(-.09,.02,.12):m.cap((.43+x*.6,.07,.16),(.43+x*1.3,.03,.4),.06,.012,'shell','footL',.02,True)
    m.blood=[(0,1.4,.6,.2),(1.0,.5,.95,.24),(-1.0,.48,1.05,.2)]
    return m,dict(voxel=.0105,tris=16000,tex=2048,tau=.05,ao=2)
def ribbon():
    m=Model('ribbon')
    m.mat('skin','#1b1220','#5c3c5e',1,.008,17,5,.22);m.mat('belly','#a0808a','#dcc0bb',1,.006,20,6,.25);m.mat('mouth','#350408','#b0282c',4,.008,24,8,.12)
    m.mat('tooth','#b39c66','#f5ebc6',5,.0006,50,16,.22);m.mat('eye','#c7ff3a','#f4ffc0',0,0,1,5,.1,emis=1);m.mat('fin','#2c1230','#a8477f',4,.004,40,8,.3)
    N=14;S=.36;m.bone('b0',(0,.0,0))
    for i in range(1,N):m.bone(f'b{i}',(0,0,-i*S),f'b{i-1}')
    R=lambda i:.21*min(1,.78+i*.16)*(1-max(0,(i-6)/(N-5.2))**1.5*.93)
    for i in range(N-1):
        m.cap((0,0,-i*S),(0,0,-(i+1)*S),R(i),R(i+1),'skin',f'b{i}',.05);m.cap((0,-R(i)*.38,-i*S),(0,-R(i+1)*.38,-(i+1)*S),R(i)*.75,R(i+1)*.75,'belly',f'b{i}',.03)
        if 0<i<N-2:
            for q in range(3):
                z=-i*S-q*S/3;m.chain([(0,R(i)*.8,z),(0,R(i)+.13,z-.09),(0,R(i)+.17,z-.17)],[.03,.012,.003],'fin',f'b{i}',.03)
            m.ell((0,R(i)*.95,-i*S-S*.5),(.009,.09,S*.55),'fin',f'b{i}',.02)
    # lamprey mouth
    m.ell((0,0,.08),(.24,.24,.2),'skin','b0',.06);m.tor((0,0,.2),.185,.05,'mouth','b0',.03,rot=(90,0,0));m.ell((0,0,.27),(.175,.175,.3),'mouth','b0',.03,cut=True)
    for ring,(rr,z,n,L) in enumerate(((.2,.235,16,.12),(.165,.15,13,.1),(.14,.06,11,.09))):
        for i in range(n):
            a=(i+ring*.5)/n*6.283;l=L*rnd.uniform(.75,1.25);m.chain([(math.cos(a)*rr,math.sin(a)*rr,z),(math.cos(a)*(rr-l*.45),math.sin(a)*(rr-l*.45),z+l*.5),(math.cos(a)*(rr-l),math.sin(a)*(rr-l),z+l*.42)],[.015,.011,.0015],'tooth','b0',.004)
    for i in range(3):m.ell((.17-i*.012,.13+i*.02,.02-i*.11),.03-i*.005,'eye','b0',.012,mir=True)
    for i in range(4):
        z=-.2-i*.09;m.ell((.215,-.02,z),(.03,.075,.016),'mouth','b0',.02,rot=(18,0,0),mir=True,cut=True)
    for i in range(5):a=-.6+i*.3-1.57;m.chain([(math.cos(a)*.2,math.sin(a)*.2,.17),(math.cos(a)*.36,math.sin(a)*.34,.3),(math.cos(a)*.4,math.sin(a)*.44,.42)],[.016,.01,.003],'fin','b0',.02)
    m.blood=[(0,-.1,.24,.22),(0,.12,.2,.14)]
    return m,dict(voxel=.0095,tris=12000,tex=2048,tau=.07,ao=1.6)
def weeper():
    m=Model('weeper')
    m.mat('bell','#274a63','#8fd3d6',1,.007,15,5,.12,emis=.22);m.mat('spot','#5fe9ff','#d8fdff',0,0,1,5,.15,emis=1);m.mat('bone','#8a7b5e','#dccfae',5,.004,24,9,.5)
    m.mat('dark','#0c0608','#2a1014',5,.002,30,8,.3);m.mat('tent','#6d3a6f','#e39bc0',5,.004,30,8,.15,emis=.12);m.mat('tooth','#a48e60','#f0e2bd',5,.0005,50,16,.3);m.mat('eye','#ff3a6a','#ffc0d0',0,0,1,5,.1,emis=1)
    m.bone('root',(0,1.9,0));m.bone('head',(0,1.72,.05),'root');m.bone('jaw',(0,1.6,.0),'head')
    m.ell((0,2.02,0),(.56,.4,.56),'bell','root');m.ell((0,1.72,0),(.5,.32,.5),'dark','root',.04,cut=True);m.tor((0,1.88,0),.51,.04,'bell','root',.05)
    for i in range(14):a=i/14*6.283;m.ell((math.cos(a)*.545,1.9,math.sin(a)*.545),(.035,.05,.035),'spot','root',.02);m.chain([(math.cos(a)*.52,1.87,math.sin(a)*.52),(math.cos(a)*.55,1.74,math.sin(a)*.55)],[.05,.022],'bell','root',.03)
    for i in range(16):a=i*2.4;r=.1+.022*i;m.ell((math.cos(a)*r,2.02+.4*math.sqrt(max(0,1-(r/.56)**2)),math.sin(a)*r),(.03,.018,.03),'spot','root',.01)
    # skull hanging inside
    m.ell((0,1.76,.03),(.17,.17,.19),'bone','head',.04);m.ell((0,1.62,.12),(.1,.09,.09),'bone','head',.05);m.ell((.07,1.735,.185),(.05,.046,.06),'dark','head',.012,mir=True,cut=True);m.ell((.07,1.735,.165),.02,'eye','head',.004,mir=True)
    m.ell((0,1.655,.215),(.02,.032,.03),'dark','head',.01,cut=True);m.chain([(.12,1.68,.13),(.13,1.66,.02)],[.018,.016],'bone','head',.015,True)
    m.ell((0,1.52,.1),(.092,.035,.1),'bone','jaw',.02);m.chain([(.09,1.53,.06),(.12,1.66,-.0)],[.024,.018],'bone','jaw',.015,True)
    for i in range(9):a=-1.0+i*.25;p=(math.sin(a)*.085,0,.115+math.cos(a)*.085);m.cap((p[0],1.58,p[2]),(p[0],1.555,p[2]+.004),.011,.007,'tooth','head',.003);m.cap((p[0],1.54,p[2]),(p[0],1.562,p[2]),.01,.007,'tooth','jaw',.003)
    for t in range(8):
        a=t/8*6.283+.2;r=.3 if t%2 else .42;x,z=math.cos(a)*r,math.sin(a)*r;par='root';K=5;L=.3
        for q in range(K):m.bone(f't{t}_{q}',(x*(1-.06*q),1.8-q*L,z*(1-.06*q)),par);par=f't{t}_{q}'
        rad=[.05,.042,.034,.025,.016,.005] if t%2 else [.032,.026,.021,.016,.011,.003]
        for q in range(K):
            p=(x*(1-.06*q),1.8-q*L,z*(1-.06*q));e=(x*(1-.06*(q+1)),1.8-(q+1)*L,z*(1-.06*(q+1)));m.cap(p,e,rad[q],rad[q+1],'tent',f't{t}_{q}',.02)
            if t%2:
                for u in(.25,.6,.9):m.tor((p[0]+(e[0]-p[0])*u,p[1]-L*u,p[2]+(e[2]-p[2])*u),rad[q]*.9,rad[q]*.32,'bell',f't{t}_{q}',.01)
    m.blood=[(0,1.52,.2,.13)]
    return m,dict(voxel=.009,tris=13000,tex=2048,tau=.03,ao=1.5)
def skitter():
    m=Model('skitter')
    m.mat('shell','#1d2420','#69705a',3,.008,20,7,.3);m.mat('flesh','#7a3a38','#c98277',1,.006,24,7,.28);m.mat('mouth','#280406','#8a1c20',4,.004,34,9,.15)
    m.mat('tooth','#a08c62','#f2e8cc',5,.0005,50,16,.25);m.mat('eye','#ffe45c','#fffbd0',0,0,1,5,.1,emis=1);m.mat('tip','#0d0a09','#3a2f28',5,.001,40,9,.25)
    B=m.bone;B('root',(0,.62,0));B('head',(0,.66,.24),'root');B('jaw',(0,.6,.26),'head')
    legs=[(.55,.62),(.98,.16),(1.05,-.36),(.72,-.86)]
    for i,(x,z) in enumerate(legs):
        s=(.2,.62,.15-i*.12);n=math.hypot(x,z);k=(s[0]+x*.45,1.02,s[2]+z*.45);an=(x*1.05,.5,z*1.05+s[2]*.3);f=(x*1.22,.0,z*1.22+s[2]*.3)
        B(f'u{i}L',s,'root',True);B(f'l{i}L',k,f'u{i}L',True);B(f'e{i}L',f,f'l{i}L',True)
        m.chain([s,k],[.06,.038],'shell',f'u{i}L',.03,True);m.ell(k,.048,'flesh',f'l{i}L',.02,mir=True);m.chain([k,an,f],[.04,.032,.004],'shell',f'l{i}L',.012,True)
        for q in(.3,.6):m.cap([k[j]+(an[j]-k[j])*q for j in range(3)],[k[j]+(an[j]-k[j])*q+(.03*x/n,.06,.03*z/n)[j] for j in range(3)],.014,.002,'tip',f'l{i}L',.012,True)
    m.ell((0,.66,-.08),(.27,.17,.32),'shell','root');m.ell((0,.58,-.02),(.2,.12,.26),'flesh','root',.04)
    for i in range(9):a=i*2.1;m.cap((math.cos(a)*.13,.78,-.08+math.sin(a)*.18),(math.cos(a)*.17,.93,-.12+math.sin(a)*.22),.03,.004,'tip','root',.03)
    m.ell((0,.7,.27),(.17,.13,.17),'flesh','head',.05);m.ell((0,.57,.3),(.14,.065,.17),'flesh','jaw',.03);m.ell((0,.635,.42),(.135,.075,.16),'mouth','head',.02,cut=True)
    maw(m,(0,.705,.32),.12,.13,12,.075,.0095,'head',True);maw(m,(0,.585,.32),.122,.14,12,.085,.0095,'jaw',False)
    for x,y,z,r in((.05,.79,.37,.024),(.1,.77,.33,.018),(.03,.83,.31,.015),(.12,.8,.26,.013)):m.ell((x,y,z),r,'eye','head',.006,mir=True)
    m.chain([(.13,.6,.34),(.24,.52,.52),(.14,.44,.66)],[.035,.027,.004],'shell','jaw',.02,True)
    m.blood=[(0,.6,.45,.15),(.18,.47,.6,.1),(-.18,.47,.6,.1)]
    return m,dict(voxel=.0075,tris=14000,tex=2048,tau=.022,ao=1.2)
def gibs():
    m=Model('gibs')
    m.mat('meat','#3d0507','#a32423',4,.009,34,10,.14);m.mat('bone','#a8936c','#efe4c8',5,.002,30,10,.4);m.mat('gut','#7c2f38','#cf7f7e',5,.003,26,8,.1);m.mat('fur','#606060','#d0d0d0',2,.012,22,9,.8,mask=1)
    # four chunks side by side; split at load by x
    m.bone('g0',(0,0,0));m.bone('g1',(.6,0,0));m.bone('g2',(1.2,0,0));m.bone('g3',(1.8,0,0))
    m.ell((0,0,0),(.1,.075,.085),'meat','g0');m.cap((-.09,.02,0),(.13,.05,.02),.018,.022,'bone','g0',.01);m.ell((.14,.05,.02),(.03,.032,.03),'bone','g0',.01);m.ell((-.03,-.03,.03),(.09,.06,.06),'fur','g0',.02)
    for i in range(5):m.chain([(.6-.08+i*.04,.08,-.04),(.6-.09+i*.045,.02,.06),(.6-.08+i*.04,-.07,.05)],[.011,.013,.009],'bone','g1',.01)
    m.ell((.6,0,-.02),(.11,.09,.05),'meat','g1',.02);m.cap((.5,.03,-.06),(.7,.03,-.06),.022,.022,'bone','g1',.015)
    pts=[(1.2+math.sin(i*1.05)*.075,math.cos(i*1.7)*.035,math.cos(i*1.05)*.075) for i in range(11)];m.chain(pts,[.028]*11,'gut','g2',.006)
    m.ell((1.8,0,0),(.07,.05,.06),'meat','g3');m.ell((1.83,.02,.02),(.04,.04,.03),'gut','g3',.02);m.ell((1.76,-.01,.02),(.035,.03,.04),'fur','g3',.015)
    return m,dict(voxel=.0045,tris=3600,tex=512,tau=.001,ao=.5)
if __name__=='__main__':
    for n in sys.argv[1:]:
        m,o=globals()[n]();m.build(**o)
