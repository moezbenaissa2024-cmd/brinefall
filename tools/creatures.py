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
    """Legless plush diver ape: big head, long arms, chunky three-digit hands."""
    m=Model('ape')
    m.mat('fur','#b4b4b4','#f6f6f6',7,.0021,100,30,.93,mask=1);m.mat('dark','#8a8a8a','#c4c4c4',7,.0021,100,30,.93,mask=1)
    m.mat('face','#cdbfa6','#f3ead6',7,.0009,130,30,.8);m.mat('pad','#8b7f6d','#d9ceb8',5,.0008,60,18,.62)
    m.mat('hole','#1a0d0b','#2c1613',0,0,1,5,.7);m.mat('eye','#060505','#0c0908',0,0,1,5,.04);m.mat('iris','#d98a1c','#ffc45a',0,0,1,30,.12,emis=.28);m.mat('glint','#ffffff','#ffffff',0,0,1,5,.1,emis=.6)
    m.mat('brass','#6d4a1c','#c8963f',5,.0008,55,10,.3);m.mat('lamp','#ffd98a','#fff3d0',0,0,1,5,.2,emis=1);m.mat('strap','#1c1512','#3d2c22',5,.0008,70,16,.6)
    m.bone('root',(0,.2,0));m.bone('chest',(0,.33,0),'root');m.bone('head',(0,.475,.0),'chest');m.bone('jaw',(0,.52,.05),'head')
    m.bone('uarmL',(.125,.4,0),'chest',True);m.bone('larmL',(.36,.39,-.01),'uarmL',True);m.bone('handL',(.6,.385,0),'larmL',True)
    # torso tapers to a round seat, no legs
    m.ell((0,.35,-.004),(.158,.13,.122),'fur','chest');m.ell((0,.215,.0),(.15,.14,.13),'fur','root',.07);m.ell((0,.1,0),(.112,.052,.1),'dark','root',.05)
    m.ell((0,.25,.1),(.095,.118,.041),'face','root',.014);m.ell((0,.345,.096),(.08,.055,.036),'face','chest',.03)
    m.ell((.13,.4,-.004),(.072,.066,.07),'fur','chest',.045,mir=True);m.ell((0,.44,-.012),(.07,.05,.066),'fur','chest',.05)
    m.chain([(.125,.4,0),(.24,.396,-.008),(.36,.39,-.01)],[.06,.056,.053],'fur','uarmL',.006,True)
    m.chain([(.36,.39,-.01),(.45,.388,-.006),(.54,.386,0),(.585,.385,0)],[.053,.06,.056,.044],'fur','larmL',.006,True)
    # hand: thick palm, two broad fingers and a thumb
    m.ell((.645,.384,.0),(.06,.036,.06),'fur','handL',.02,mir=True);m.ell((.65,.36,.002),(.044,.0165,.044),'pad','handL',.006,mir=True)
    for z,a in((.034,.12),(-.03,-.1)):
        m.chain([(.69,.386,z),(.745,.383,z+a*.06),(.79,.37,z+a*.1)],[.031,.03,.0265],'fur','handL',.008,True);m.ell((.783,.35,z+a*.09),(.02,.009,.0175),'pad','handL',.004,mir=True);m.ell((.808,.379,z+a*.11),(.0095,.0065,.0145),'dark','handL',.003,mir=True)
    m.chain([(.628,.38,.046),(.66,.373,.09),(.695,.365,.112)],[.03,.0285,.0245],'fur','handL',.01,True);m.ell((.688,.345,.108),(.0165,.0085,.0155),'pad','handL',.004,mir=True)
    # head: round crown, light face plate with brow and muzzle, big ears
    m.ell((0,.605,-.008),(.138,.13,.128),'fur','head',.03);m.ell((0,.7,-.03),(.075,.04,.075),'fur','head',.04)
    m.chain([(0,.725,-.02),(.006,.755,-.035),(.016,.772,-.06)],[.022,.014,.005],'fur','head',.025);m.chain([(-.012,.722,-.03),(-.02,.746,-.05)],[.018,.005],'fur','head',.02)
    m.ell((.142,.6,-.012),(.026,.05,.044),'fur','head',.012,rot=(0,12,-8),mir=True);m.ell((.156,.598,.002),(.013,.034,.028),'face','head',.006,rot=(0,20,-8),mir=True)
    m.ell((.04,.632,.088),(.054,.05,.036),'face','head',.02,mir=True);m.ell((0,.565,.092),(.08,.05,.05),'face','head',.022);m.ell((0,.542,.085),(.068,.036,.05),'face','jaw',.022)
    m.chain([(-.075,.67,.085),(-.036,.678,.107),(0,.668,.112),(.036,.678,.107),(.075,.67,.085)],[.015,.017,.013,.017,.015],'face','head',.016)
    m.ell((.043,.628,.118),(.026,.027,.015),'hole','head',.008,mir=True,cut=True)
    m.ell((.043,.628,.103),(.0245,.0255,.021),'iris','head',.002,mir=True);m.ell((.0425,.628,.1175),(.0165,.018,.0085),'eye','head',.0015,mir=True)
    for s_ in(-1,1):m.ell((s_*.043-.0065,.6365,.1255),(.0042,.0048,.0022),'glint','head',.0006)
    m.ell((.012,.59,.143),(.0065,.005,.014),'hole','head',.004,mir=True,cut=True)
    m.chain([(-.05,.558,.121),(-.025,.549,.137),(0,.546,.141),(.025,.549,.137),(.05,.558,.121)],[.0032,.0038,.004,.0038,.0032],'hole','jaw',.004,cut=True)
    # brass collar, strap and porthole lamp
    m.tor((0,.462,.0),.092,.0145,'brass','chest',.004,rot=(8,0,0));[m.ell((math.sin(t)*.097,.474-math.cos(t)*.013,math.cos(t)*.097),.0075,'brass','chest',.002) for t in[a/8*6.283+.39 for a in range(8)]]
    m.ell((0,.412,.122),(.03,.03,.016),'brass','chest',.005);m.ell((0,.412,.132),(.0205,.0205,.011),'lamp','chest',.0015)
    return m,dict(voxel=.0042,tris=11000,tex=2048,tau=.016,ao=.6)
def arm():
    """First-person right arm, wrist at origin, fingers +Z, thumb +X, palm -Y. Left is mirrored at load."""
    m=Model('arm')
    m.mat('fur','#b4b4b4','#f6f6f6',7,.00135,150,40,.93,mask=1);m.mat('dark','#454545','#8d8d8d',5,.0006,90,20,.4,mask=1);m.mat('pad','#b9a88c','#eadfc6',5,.0006,95,30,.55)
    m.mat('brass','#6d4a1c','#c8963f',5,.0005,90,14,.3);m.mat('lamp','#ffd98a','#fff3d0',0,0,1,5,.2,emis=1);m.mat('strap','#1c1512','#3d2c22',5,.0006,110,22,.6)
    B=m.bone;B('uarm',(0,0,-.66));B('larm',(0,0,-.33),'uarm');B('hand',(0,0,0),'larm')
    B('f1a',(.0235,.002,.062),'hand');B('f1b',(.030,.0,.103),'f1a');B('f2a',(-.0245,.002,.062),'hand');B('f2b',(-.033,.0,.103),'f2a');B('ta',(.036,-.004,.018),'hand');B('tb',(.065,-.008,.05),'ta')
    m.chain([(0,0,-.72),(0,.002,-.5),(0,0,-.33)],[.044,.044,.041],'fur','uarm',.003)
    m.chain([(0,0,-.33),(0,.003,-.2),(0,.002,-.085),(0,0,-.02)],[.041,.0465,.043,.031],'fur','larm',.003)
    # palm: wide, thick, with a heel and knuckle row
    m.ell((0,.001,.03),(.0465,.0255,.047),'fur','hand',.02);m.ell((.0,.009,.055),(.041,.016,.02),'fur','hand',.012)
    m.ell((0,-.0165,.032),(.034,.0125,.033),'pad','hand',.006);m.ell((.027,-.0145,.018),(.0165,.0125,.022),'pad','hand',.008)
    for n,x,a in(('f1',.0235,.16),('f2',-.0245,-.2)):
        p=(x,.003,.06);q=(x+a*.043,.001,.103);r=(q[0]+a*.03,-.0085,q[2]+.03)
        m.chain([p,q],[.0215,.0205],'fur',n+'a',.004);m.chain([q,r],[.0205,.0185],'fur',n+'b',.003)
        m.ell((q[0],q[1]+.006,q[2]),(.0182,.0155,.0145),'fur',n+'a',.006);m.ell((p[0]+a*.02,-.015,.084),(.0125,.0066,.0125),'pad',n+'a',.004)
        m.ell((r[0],r[1]-.0135,r[2]+.001),(.0135,.0066,.0145),'pad',n+'b',.004);m.ell((r[0],r[1]+.0085,r[2]+.0105),(.0105,.005,.0088),'dark',n+'b',.0025,rot=(35,0,0))
    m.chain([(.034,-.003,.012),(.0625,-.0075,.045)],[.0215,.0198],'fur','ta',.014);m.chain([(.0625,-.0075,.045),(.078,-.015,.073)],[.0198,.017],'fur','tb',.007)
    m.ell((.0745,-.0275,.069),(.0115,.006,.0135),'pad','tb',.004,rot=(0,25,0));m.ell((.0825,-.006,.0805),(.009,.0046,.0082),'dark','tb',.0025,rot=(35,28,0))
    # dive cuff
    m.tor((0,.001,-.062),.0405,.0062,'brass','larm',.0015,rot=(90,0,0));m.tor((0,.001,-.096),.0445,.0062,'brass','larm',.0015,rot=(90,0,0));m.cap((0,.001,-.064),(0,.001,-.094),.043,.0462,'strap','larm',.001)
    m.ell((0,.047,-.08),(.0165,.009,.0165),'brass','larm',.003);m.ell((0,.0525,-.08),(.0112,.0062,.0112),'lamp','larm',.0008)
    return m,dict(voxel=.0024,tris=8000,tex=2048,tau=.007,ao=.3)
def marm():
    """First-person nutcracker arm: split red lacquer over steel rods, coil springs and claws. Same bones as arm."""
    m=Model('marm')
    m.mat('lac','#5a0a0a','#b01c14',3,.0014,38,12,.24);m.mat('wood','#4a2c14','#a8743c',4,.0016,46,14,.6);m.mat('steel','#4c5254','#b4bcbd',5,.0007,60,16,.28);m.mat('gold','#7a5418','#e0ab48',5,.0006,70,14,.26);m.mat('wire','#1a1212','#5a1512',5,.0005,60,14,.4);m.mat('blade','#6b6257','#d9d2c2',5,.0007,60,20,.22)
    B=m.bone;B('uarm',(0,0,-.66));B('larm',(0,0,-.33),'uarm');B('hand',(0,0,0),'larm')
    B('f1a',(.024,.002,.055),'hand');B('f1b',(.031,.0,.112),'f1a');B('f2a',(-.026,.002,.053),'hand');B('f2b',(-.035,.0,.108),'f2a');B('ta',(.034,-.006,.014),'hand');B('tb',(.075,-.012,.05),'ta')
    m.cap((0,0,-.74),(0,0,-.36),.02,.017,'steel','uarm',.004)
    for i in range(9):m.tor((0,0,-.7+i*.038),.036,.0055,'steel','uarm',.001,rot=(90+8*(i%2*2-1),0,0))
    m.ell((0,0,-.33),(.04,.034,.034),'gold','larm',.004);m.cap((-.042,0,-.33),(.042,0,-.33),.014,.014,'steel','larm',.003)
    for x in(-.017,.017):m.cap((x,0,-.32),(x*.8,0,-.02),.0085,.0085,'steel','larm',.002)
    m.chain([(0,.02,-.32),(.02,.03,-.2),(-.01,.026,-.1),(.005,.012,-.02)],[.005]*4,'wire','larm',.002)
    m.chain([(0,.002,-.27),(0,.004,-.17),(0,.002,-.06)],[.052,.06,.05],'lac','larm',.006);m.ell((.0,.0,-.29),(.05,.05,.03),'lac','larm',.004,cut=True);m.ell((.045,.035,-.15),(.035,.034,.06),'wood','larm',.004,cut=True);m.ell((-.03,-.05,-.2),(.03,.03,.05),'wood','larm',.004,cut=True);m.ell((0,.002,-.045),(.04,.038,.03),'wood','larm',.003,cut=True)
    m.tor((0,.002,-.085),.054,.0075,'gold','larm',.002,rot=(90,0,0));m.tor((0,.003,-.115),.0575,.005,'gold','larm',.002,rot=(90,0,0))
    m.ell((0,0,0),(.022,.02,.022),'gold','hand',.003);m.ell((0,0,.032),(.045,.017,.036),'steel','hand',.01);[m.ell((x,.015,.03),.0055,'gold','hand',.001) for x in(-.028,0,.028)]
    def claw(n,p,q,r,t):
        m.ell(p,.0165,'gold',n+'a',.002);m.chain([p,q],[.0105,.0095],'steel',n+'a',.003);m.ell(q,.0135,'gold',n+'b',.002);m.chain([q,r,t],[.0125,.0095,.0012],'blade',n+'b',.004)
    claw('f1',(.024,.002,.058),(.031,.004,.112),(.036,-.004,.155),(.036,-.032,.19));claw('f2',(-.026,.002,.056),(-.035,.004,.108),(-.041,-.004,.15),(-.041,-.032,.184));claw('ta',(.034,-.006,.016),(.075,-.012,.05),(.096,-.02,.082),(.096,-.04,.108)) if 0 else None
    m.ell((.036,-.006,.016),.016,'gold','ta',.002);m.chain([(.036,-.006,.016),(.075,-.012,.05)],[.0105,.0095],'steel','ta',.003);m.ell((.075,-.012,.05),.013,'gold','tb',.002);m.chain([(.075,-.012,.05),(.096,-.02,.082),(.098,-.042,.108)],[.0118,.009,.0012],'blade','tb',.004)
    m.blood=[(.0,.0,.17,.09),(.03,.03,-.03,.07)]
    return m,dict(voxel=.0024,tris=9000,tex=1024,tau=.004,ao=.3)
def cracker():
    """CRACKJAW: a two-and-a-half metre wind-up nutcracker whose body rotted off its clockwork."""
    m=Model('cracker')
    m.mat('lac','#4e0808','#a81a12',3,.006,16,6,.26);m.mat('blue','#0c1630','#27407a',3,.005,16,6,.3);m.mat('paint','#8d7458','#e6d6b8',3,.005,18,7,.42);m.mat('wood','#3a2210','#94632f',4,.006,20,8,.62)
    m.mat('steel','#3a4042','#a9b2b3',5,.0025,24,9,.3);m.mat('gold','#6b4814','#dca644',5,.0018,26,9,.26);m.mat('hat','#0b0a0c','#2b272c',2,.012,34,9,.95);m.mat('beard','#8d877c','#efe9dc',2,.014,30,9,.92)
    m.mat('mouth','#1c0304','#5a1013',4,.004,24,8,.25);m.mat('tooth','#9c8a62','#f0e6c6',5,.0012,40,16,.3);m.mat('eye','#ff7a1a','#ffd07a',0,0,1,5,.1,emis=1);m.mat('core','#ff2a10','#ff9a50',0,0,1,5,.2,emis=1);m.mat('boot','#080808','#2a2624',5,.002,20,8,.22);m.mat('blade','#5a5248','#d2cbbb',5,.0015,30,12,.24)
    B=m.bone;B('root',(0,1.02,0));B('chest',(0,1.3,0),'root');B('head',(0,1.74,.02),'chest');B('jaw',(0,1.86,-.02),'head')
    B('uarmL',(.33,1.62,0),'chest',True);B('larmL',(.5,1.22,-.02),'uarmL',True);B('handL',(.55,.8,.12),'larmL',True);B('ulegL',(.14,1.0,0),'root',True);B('llegL',(.17,.56,.05),'ulegL',True);B('footL',(.17,.12,-.02),'llegL',True)
    # clockwork torso inside a broken coat
    m.cap((0,1.0,-.03),(0,1.7,-.04),.045,.04,'steel','chest',.01)
    for i in range(6):m.tor((0,1.18+i*.085,0),.2+.035*math.sin(i*.6),.0165,'gold' if i%2 else 'steel','chest',.004,rot=(0,0,(-1)**i*5))
    m.ell((0,1.42,.03),(.085,.095,.075),'core','chest',.004);m.tor((0,1.42,.03),.12,.02,'gold','chest',.004,rot=(90,0,0));[m.ell((math.sin(a)*.135,1.42+math.cos(a)*.135,.03),(.02,.02,.017),'gold','chest',.004) for a in[k*.7854 for k in range(8)]]
    m.ell((0,1.5,-.02),(.31,.23,.2),'lac','chest',.03);m.ell((0,1.42,.17),(.17,.2,.16),'wood','chest',.012,cut=True);m.ell((0,1.4,.02),(.215,.2,.13),'wood','chest',.01,cut=True)
    for i in range(6):m.tor((0,1.24+i*.07,.0),.205,.0125,'steel' if i%2 else 'gold','chest',.003,rot=(0,0,(-1)**i*4))
    m.cap((0,1.0,-.03),(0,1.7,-.04),.045,.04,'steel','chest',.004);m.ell((0,1.42,.02),(.08,.09,.07),'core','chest',.003);m.tor((0,1.42,.05),.105,.017,'gold','chest',.003,rot=(90,0,0));[m.ell((math.sin(a)*.12,1.42+math.cos(a)*.12,.05),.019,'gold','chest',.003) for a in[k*.7854 for k in range(8)]]
    m.ell((0,1.08,0),(.2,.15,.15),'blue','root',.04);m.tor((0,1.17,0),.175,.026,'gold','root',.006);m.ell((0,1.17,.18),(.055,.05,.02),'gold','root',.006)
    m.ell((.335,1.66,0),(.13,.09,.125),'lac','chest',.02,mir=True);m.tor((.36,1.655,0),.125,.018,'gold','chest',.004,rot=(0,0,-24),mir=True)
    for k in range(7):a=k*.9;m.cap((.37+.12*math.cos(a),1.63-.04*math.cos(a),.12*math.sin(a)),(.375+.13*math.cos(a),1.53-.04*math.cos(a),.13*math.sin(a)),.014,.009,'gold','chest',.004,True)
    # wind-up key
    m.cap((0,1.45,-.18),(0,1.45,-.36),.022,.022,'gold','chest',.004);[m.tor((s_*.095,1.45,-.38),.075,.021,'gold','chest',.006,rot=(90,0,0)) for s_ in(-1,1)]
    # arms: sprung upper, lacquer sleeve torn over rods
    m.chain([(.35,1.6,0),(.5,1.22,-.02)],[.026,.024],'steel','uarmL',.006,True);[m.tor((.36+.15*k/7,1.56-.32*k/7,-.002*k),.052,.0095,'steel','uarmL',.002,rot=(0,0,-22+9*(k%2)),mir=True) for k in range(8)]
    m.ell((.5,1.22,-.02),(.06,.06,.06),'gold','larmL',.006,mir=True)
    for d in(-.026,.026):m.cap((.5+d,1.22,-.02),(.55+d,.84,.11),.0125,.0125,'steel','larmL',.003,True)
    m.chain([(.51,1.12,.01),(.535,.99,.055),(.55,.88,.095)],[.078,.092,.07],'lac','larmL',.012,True);m.ell((.6,1.03,.09),(.05,.09,.06),'wood','larmL',.008,mir=True,cut=True);m.ell((.5,1.0,-.05),(.05,.07,.05),'wood','larmL',.008,mir=True,cut=True);m.tor((.548,.9,.09),.078,.014,'gold','larmL',.004,rot=(-16,0,8),mir=True)
    m.ell((.555,.77,.13),(.06,.075,.035),'steel','handL',.014,rot=(-18,0,0),mir=True)
    for off,d in((-.045,-.25),(-.01,-.05),(.028,.12),(.055,.4)):
        p=(.555+off,.72,.145);q=(p[0]+d*.1,.61,.185);r=(q[0]+d*.06,.52,.26);t=(r[0]+d*.02,.45,.38);m.chain([p,q],[.018,.016],'steel','handL',.004,True);m.ell(q,.022,'gold','handL',.003,mir=True);m.chain([q,r,t],[.02,.015,.002],'blade','handL',.006,True)
    # legs
    m.chain([(.14,1.0,0),(.17,.56,.05)],[.07,.045],'blue','ulegL',.03,True);m.ell((.17,.56,.05),(.055,.06,.055),'gold','llegL',.006,mir=True)
    for d in(-.022,.022):m.cap((.17+d,.55,.05),(.17+d,.34,.01),.0135,.0135,'steel','llegL',.003,True)
    m.chain([(.17,.4,.02),(.17,.24,-.01),(.17,.1,-.02)],[.075,.07,.062],'boot','llegL',.02,True);m.tor((.17,.41,.02),.075,.015,'gold','llegL',.004,mir=True)
    m.ell((.175,.055,.07),(.07,.05,.15),'boot','footL',.03,mir=True)
    # head: square carved face, huge hinged jaw
    m.ell((0,1.74,-.01),(.09,.09,.085),'wood','chest',.02);m.ell((0,2.0,0),(.17,.17,.165),'paint','head',.02);m.ell((0,1.87,-.03),(.155,.1,.13),'paint','head',.03)
    m.ell((0,1.9,.13),(.125,.07,.12),'mouth','head',.02,cut=True)
    m.ell((0,1.775,.04),(.15,.075,.15),'paint','jaw',.02);m.ell((0,1.83,.075),(.115,.045,.115),'mouth','jaw',.012,cut=True)
    for i in range(9):
        a=-1.25+i*.3125;x,z=math.sin(a)*.128,.03+math.cos(a)*.135;L=.05+.028*((i*7)%3);m.cap((x*.98,1.945,z*.98),(x*.96,1.945-L,z+.004),.0175,.006,'tooth','head',.004);L=.05+.03*((i*5)%3);m.cap((x*.92,1.815,.03+(z-.03)*.92),(x*.95,1.815+L,z),.0165,.005,'tooth','jaw',.004)
    m.ell((.068,2.035,.135),(.045,.042,.04),'mouth','head',.012,mir=True,cut=True);m.ell((.068,2.035,.115),(.026,.026,.02),'eye','head',.004,mir=True)
    m.chain([(.02,2.075,.165),(.07,2.105,.155),(.12,2.09,.12)],[.016,.02,.01],'hat','head',.012,True);m.ell((0,1.985,.185),(.026,.05,.04),'paint','head',.018,rot=(-14,0,0))
    m.chain([(.01,1.945,.165),(.06,1.93,.17),(.13,1.955,.12)],[.018,.02,.008],'beard','head',.01,True);m.ell((.12,1.99,.115),(.03,.024,.02),'lac','head',.012,mir=True)
    m.chain([(0,1.72,.15),(0,1.6,.18),(.02,1.48,.17)],[.075,.06,.012],'beard','jaw',.035);m.chain([(.1,1.76,.09),(.11,1.64,.12)],[.05,.012],'beard','jaw',.03,True)
    m.tor((0,2.12,0),.172,.022,'gold','head',.006);m.chain([(0,2.14,-.005),(0,2.32,-.015),(.02,2.46,-.03)],[.165,.2,.15],'hat','head',.03);m.ell((.12,2.42,.1),(.09,.1,.09),'hat','head',.02,cut=True);m.ell((0,2.22,.19),(.045,.055,.02),'gold','head',.008)
    m.blood=[(0,1.8,.18,.17),(.05,1.62,.18,.13),(.56,.5,.27,.17),(-.56,.5,.27,.17)]
    return m,dict(voxel=.0068,tris=20000,tex=2048,tau=.014,ao=1.)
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
    m.bone('g0',(0,0,0));m.bone('g1',(.6,0,0));m.bone('g2',(1.2,0,0));m.bone('g3',(1.8,0,0));m.bone('g4',(2.4,0,0));m.bone('g5',(3.0,0,0));m.bone('g6',(3.6,0,0));m.mat('eyew','#c9b9a4','#f4ece0',5,.0005,30,10,.08);m.mat('irisg','#b86a14','#e8a040',0,0,1,20,.08);m.mat('pupg','#050404','#080606',0,0,1,5,.05);m.mat('face','#a89c88','#efe6d2',5,.001,60,12,.7)
    m.ell((0,0,0),(.1,.075,.085),'meat','g0');m.cap((-.09,.02,0),(.13,.05,.02),.018,.022,'bone','g0',.01);m.ell((.14,.05,.02),(.03,.032,.03),'bone','g0',.01);m.ell((-.03,-.03,.03),(.09,.06,.06),'fur','g0',.02)
    for i in range(5):m.chain([(.6-.08+i*.04,.08,-.04),(.6-.09+i*.045,.02,.06),(.6-.08+i*.04,-.07,.05)],[.011,.013,.009],'bone','g1',.01)
    m.ell((.6,0,-.02),(.11,.09,.05),'meat','g1',.02);m.cap((.5,.03,-.06),(.7,.03,-.06),.022,.022,'bone','g1',.015)
    pts=[(1.2+math.sin(i*1.05)*.075,math.cos(i*1.7)*.035,math.cos(i*1.05)*.075) for i in range(11)];m.chain(pts,[.028]*11,'gut','g2',.006)
    m.ell((1.8,0,0),(.07,.05,.06),'meat','g3');m.ell((1.83,.02,.02),(.04,.04,.03),'gut','g3',.02);m.ell((1.76,-.01,.02),(.035,.03,.04),'fur','g3',.015)
    # g4 neck stump, opening upward
    m.ell((2.4,-.012,0),(.075,.03,.07),'fur','g4',.012);m.ell((2.4,.008,0),(.064,.026,.06),'meat','g4',.012);m.cap((2.4,-.02,-.018),(2.402,.048,-.02),.02,.0225,'bone','g4',.005);m.ell((2.402,.056,-.02),(.011,.014,.011),'meat','g4',.003,cut=True)
    for i in range(9):a=i*.698;m.chain([(2.4+math.sin(a)*.056,.005,math.cos(a)*.052),(2.4+math.sin(a)*.068,.03+.012*(i%3),math.cos(a)*.064)],[.013,.004],'meat','g4',.01)
    m.cap((2.418,.0,.022),(2.426,.05,.034),.0095,.0085,'gut','g4',.004);m.cap((2.383,.0,.02),(2.374,.042,.03),.0075,.0065,'gut','g4',.004)
    # g5 skull shell with face fur still on
    m.ell((3.0,0,0),(.1,.095,.045),'fur','g5');m.ell((3.0,0,-.035),(.082,.078,.045),'meat','g5',.006,cut=True);m.ell((3.0,.0,-.006),(.088,.083,.032),'bone','g5',.004) if 0 else None;m.ell((3.02,-.03,.03),(.05,.04,.03),'face','g5',.01)
    for i in range(7):a=i*.9;m.cap((3.0+math.cos(a)*.088,math.sin(a)*.083,-.008),(3.0+math.cos(a)*.1,math.sin(a)*.096,-.03),.013,.004,'bone','g5',.006)
    # g6 eyeball on its nerve, and brain
    m.ell((3.62,.03,.03),.026,'eyew','g6',.002);m.ell((3.62,.03,.0515),(.0125,.0125,.0052),'irisg','g6',.001);m.ell((3.62,.03,.0555),(.006,.006,.003),'pupg','g6',.0006);m.chain([(3.62,.03,.005),(3.6,.0,-.03),(3.56,-.02,-.05)],[.007,.005,.003],'meat','g6',.004)
    return m,dict(voxel=.004,tris=6500,tex=1024,tau=.001,ao=.5)
if __name__=='__main__':
    for n in sys.argv[1:]:
        m,o=globals()[n]();m.build(**o)
