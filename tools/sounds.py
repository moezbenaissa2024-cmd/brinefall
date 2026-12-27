"""Builds web/audio from recorded sounds. Usage: sounds.py <Meta-open-sound dir> <free-sfx-library dir>
Sources and licences are listed in CREDITS.md. Christmas music box and sleigh bells are synthesised here."""
import sys,os,subprocess,numpy as np
R=44100;A,B=sys.argv[1:3];O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','web','audio');os.makedirs(O,exist_ok=True)
rng=np.random.default_rng(5)
def rd(f):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(R),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32).astype(float)
def m(n):
    d=f'{A}/corpora/oculus-audio-pack/ogg/';f=d+n[:-3]+'_OS'+n[-3:]+'.ogg'
    return rd(f if os.path.exists(f) else d+n+'.ogg')
def bang(n):return rd(f'{B}/sounds/lavender-cc0-sounds/25-CC0-bang-sfx/{n}.ogg')
def trim(a,th=.01,pre=.003):
    i=np.nonzero(np.abs(a)>th*np.abs(a).max())[0];return a[max(0,i[0]-int(pre*R)):i[-1]+1] if len(i) else a
def pitch(a,k):x=np.arange(0,len(a)-1,k);return np.interp(x,np.arange(len(a)),a)
def filt(a,lo=0,hi=1e9):
    F=np.fft.rfft(a);f=np.fft.rfftfreq(len(a),1/R);F*=1/(1+(lo/np.maximum(f,1e-3))**4)**.5/(1+(f/hi)**4)**.5;return np.fft.irfft(F,len(a))
def mix(*L):
    n=max(int(o*R)+len(a) for a,g,o in L);y=np.zeros(n)
    for a,g,o in L:i=int(o*R);y[i:i+len(a)]+=a*g/np.abs(a).max()
    return y
def verb(a,t=1.2,w=.3,dark=5000):
    n=int(t*R);ir=rng.standard_normal(n)*np.exp(-6.9*np.arange(n)/n);ir[:int(.006*R)]=0;ir=filt(ir,120,dark);N=len(a)+n;y=np.fft.irfft(np.fft.rfft(a,N)*np.fft.rfft(ir,N),N);return np.r_[a,np.zeros(n)]+w*y/np.abs(y).max()*np.abs(a).max()
def fade(a,t=.05,i=.001):
    a=a.copy();k=min(len(a)//2,int(t*R));a[-k:]*=np.linspace(1,0,k)**1.5;q=max(1,int(i*R));a[:q]*=np.linspace(0,1,q);return a
def out(n,a,drive=1.,mx=3.,br='80k'):
    a=fade(trim(filt(a,55))[:int(mx*R)]);a=a/np.abs(a).max()*drive;a=np.tanh(a)/np.tanh(drive)*.94
    p=subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','1','-i','-','-c:a','libmp3lame','-b:a',br,f'{O}/{n}.mp3'],input=a.astype(np.float32).tobytes(),check=True)
# --- revolver: recorded shot for the crack, recorded cannon for the chest punch, room tail
s=[trim(bang(f'shot_0{i}')) for i in(1,2,3)];c2=trim(bang('cannon_02'));c5=trim(bang('cannon_05'));t=np.arange(int(.18*R))/R
thump=np.sin(2*np.pi*(48*t+ (150-48)*.03*(1-np.exp(-t/.03))))*np.exp(-t/.055);crack=filt(rng.standard_normal(int(.012*R)),2500)*np.exp(-np.arange(int(.012*R))/R/.0022)
for i,(k,p) in enumerate(((1,1.),(0,.96),(1,.93))):
    d=mix((crack,.9,0),(pitch(s[k],p),1.,.0005),(filt(pitch(s[k],p*1.1),1800),1.1,.0008),(thump,.3,.001),(filt(pitch(c2,1.12*p),60,900),.38,.002),(filt(c5,500,8000)*np.exp(-np.arange(len(c5))/R/.22),.42,.012))
    out(f'gun{i}',verb(d,1.7,.28,3800),3.2,2.2,'112k')
clk=[trim(m(f'MECHLvr_LeverPull_0{i}'),.03) for i in(1,3,5)]
for i in(0,1):out(f'dry{i}',pitch(filt(clk[i],350),1.35+.15*i),1.6,.5)
out('cock',mix((pitch(filt(clk[2],250),1.2),1,0),(pitch(filt(clk[0],500),1.6),.8,.11)),1.4,.7)
ck=pitch(filt(clk[1],900),1.9)[:int(.05*R)]*np.exp(-np.arange(int(.05*R))/R/.012);out('spin',mix(*[(ck,1-.02*i,.032*i*(1+i*.035)) for i in range(17)]),1.2,1.6)
for i in(1,2,3):out(f'shell{i-1}',m(f'BLLTShel_ShellCasingConcrete_0{i}'),1,1.2)
# --- hands and feet
for i in range(1,6):
    out(f'tap{i-1}',mix((pitch(m(f'FEETHmn_ShoeConcreteRun_0{i}'),.92),.8,0),(filt(m(f'FGHTImpt_PunchRegular_0{i}'),0,700),.7,0)),1.3,.35);out(f'mtl{i-1}',m(f'FEETHmn_ShoeMetalRun_0{i}'),1.2,.45);out(f'snow{i-1}',m(f'FEETHmn_ShoeSnowRun_0{i}'),1.1,.5)
for i in(1,2):out(f'land{i-1}',mix((m(f'FEETHmn_ShoeConcreteLand_0{i}'),1,0),(filt(m(f'FGHTImpt_Kick_0{i}'),0,500),.8,0)),1.5,.6)
for i in range(1,4):out(f'stomp{i-1}',mix((pitch(filt(m(f'FGHTImpt_Kick_0{i}'),0,900),.6),1,0),(m(f'METLImpt_MetalHitSurface_0{i}'),.12,0)),2,.8);out(f'whoosh{i-1}',m(f'WHSH_WhooshMedium_0{i}'),1,.7);out(f'punch{i-1}',m(f'FGHTImpt_PunchHarder_0{i}'),1.8,.6)
# --- gore
for i in(1,2,3):out(f'rip{i-1}',mix((m(f'GOREBone_BonesBreaking_0{i}'),1,0),(m(f'GORESqsh_BloodSquishSlimy_0{i}'),.9,.03),(filt(m('FGHTImpt_PunchHardest_01'),0,600),.7,0)),1.8,1.6)
for i in(1,2):out(f'skull{i-1}',mix((m(f'GOREBone_SkullCracking_0{i}'),1,0),(m(f'GORESqsh_BloodSquishSlimy_0{i+2}'),1,.02),(pitch(m('FGHTImpt_PunchHardest_01'),.8),.8,0)),2,1.6)
for i in range(1,5):out(f'squish{i-1}',m(f'GORESqsh_BloodSquishSlimy_0{i}'),1.2,.9)
# --- voices
for i,(n,p) in enumerate((('VOXMale_Male01DeathScream_01',1.22),('VOXMale_Male02DeathScream_01',1.3),('VOXScrm_MaleScream_02',1.25),('VOXScrm_MaleScream_03',1.3))):out(f'die{i}',pitch(m(n),p),1.3,2)
for i,(n,p) in enumerate((('CREAHmn_TrollHurt_01',1.45),('CREAHmn_TrollHurt_02',1.5),('CREAHmn_TrollEffort_01',1.5),('VOXMale_Male02Hurt_02',1.3))):out(f'ape{i}',pitch(m(n),p),1.2,1)
for i,(n,p) in enumerate((('CREAHmn_GiantDeathScream_01',.82),('CREAHmn_OgreDeathScream_01',.8),('CREAHmn_TrollDeathScream_01',.7))):out(f'roar{i}',verb(mix((pitch(m(n),p),1,0),(pitch(m(n),p*.6),.6,.01)),1.2,.25),2.2,3)
for i,n in enumerate(('VOXScrm_FemaleScream_01','VOXFem_Female02DeathScream_01')):
    a=m(n);out(f'shriek{i}',verb(mix((pitch(a,1.12),1,0),(pitch(a,.86),.6,.015)),1.4,.3),2.2,3)
for i in(1,2,3):out(f'moan{i-1}',m(f'CREAMnstr_CreatureCreepyReverb_0{i}'),1.2,4)
out('laugh',pitch(m('VOXLaff_EvilLaugh_02'),.85),1.3,3.5);out('whisper',m('VOXWhsp_WhispersCreepyReverb_01'),1,6);out('breath',m('HMNBrth_MaleBreathing_01'),1,4)
# --- jump scare: slam, strings and a scream landing together
imp=m('DSGNImpt_ImpactCreepyReverb_01');st=trim(m('MUSCStr_StringsCreepy_01'))[:int(1.8*R)]
for i,(n,p) in enumerate((('CREAHmn_OgreDeathScream_01',1.1),('VOXScrm_MaleScream_01',.8))):out(f'scare{i}',verb(mix((trim(imp),1,0),(trim(m(n))*1.,1,0),(pitch(trim(m(n)),p*1.6),.6,.01),(st,.6,0),(crack,.5,0)),1.2,.25,7000),3.5,2.2,'112k')
# --- station
for n,s_,k in(('ok','UIClick_MetalConfirm_01',1),('back','UIClick_MetalBack_01',1),('key','UIClick_WoodConfirm_01',1.2),('win','MUSCStngr_VictoryOrchestral_02',1),('lose','MUSCStngr_LossOrchestral_01',1),('door','DOORMetl_HatchOpen_01',1),('servo0','MOTRSrvo_Servo_01',.8),('servo1','MOTRSrvo_Servo_02',.8),('scrape','METLFric_ScratchCreepyReverb_01',1),('chains','CHAINMvmt_ChainsCreepy_01',1),('creak','WOODFric_CreaksCreepyReverb_01',1),('hit0','METLImpt_MetalHitSurface_01',1),('hit1','METLImpt_MetalHitSurface_03',1),('bells','UIMisc_BelltreeUp_01',1)):out(n,pitch(m(s_),k),1.1,4)
def loop(n,a,t,g=1,br='64k'):
    a=a[:int(t*R)];k=int(1.2*R);a=a/np.abs(a).max();b=a[:-k].copy();w=np.linspace(0,1,k);b[:k]=b[:k]*w**.5+a[-k:]*(1-w)**.5;subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','1','-i','-','-c:a','libmp3lame','-b:a',br,f'{O}/{n}.mp3'],input=(b*.9).astype(np.float32).tobytes(),check=True)
loop('amb',mix((m('AMBUndwtr_Underwater_LOOP_01')[:22*R],.7,0),(m('MACHMisc_MachineHum_LOOP_02')[:22*R],.3,0)),20)
loop('drone',m('DSGNDron_DroneCreepy_01'),min(20,len(m('DSGNDron_DroneCreepy_01'))/R))
# --- Christmas: music box playing Leontovych's 1916 bell carol (public domain), slowed and detuned, with sleigh bells
mid=lambda n:440*2**((n-69)/12)
def box(n,d=2.2):
    t=np.arange(int(d*R))/R;f=mid(n)*(1+.0012*np.sin(2*np.pi*.7*t));return sum(g*np.sin(2*np.pi*f*h*t+p)*np.exp(-t*q) for h,g,q,p in((1,1,2.4,0),(2.76,.32,5,1),(5.4,.16,9,2),(1.003,.5,2.2,.4)))*(1-np.exp(-t*900))
q=.27;ev=[];mel=[(70,2),(69,1),(70,1),(67,2)];tt=0
for bar in range(16):
    x=tt
    for n,l in mel:
        ev.append((n+(12 if bar>=8 else 0),x,.8));x+=l*q
    ev.append(([55,53,51,50][bar%4],tt,.55))
    if bar>=4:
        for j,o in enumerate((0,2,3,4)):ev.append(([62,60,58,57][bar%4]-(0 if j%2 else 0),tt+o*q,.22))
    tt+=6*q
y=np.zeros(int((tt+3)*R))
for n,x,g in ev:b=box(n);i=max(0,int((x+rng.uniform(-.008,.008))*R));y[i:i+len(b)]+=b*g
T=int(tt*R);y[:len(y)-T]+=y[T:];y=y[:T];v=verb(y,2.2,.35,4500);tl=v[T:];v=v[:T];v[:len(tl)]+=tl
v=v/np.abs(v).max();subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','1','-i','-','-c:a','libmp3lame','-b:a','80k',f'{O}/xmas.mp3'],input=(v*.85).astype(np.float32).tobytes(),check=True)
sl=np.zeros(int(.35*R));t=np.arange(len(sl))/R
for k in range(26):sl+=np.sin(2*np.pi*rng.uniform(4200,9500)*t+rng.uniform(0,6))*np.exp(-t*rng.uniform(14,34))*rng.uniform(.3,1)*(t>rng.uniform(0,.02))
out('sleigh',mix(*[(sl,.6+.4*(i%2==0),i*.2) for i in range(8)]),1,2)
print(len(os.listdir(O)),'files',sum(os.path.getsize(f'{O}/{f}') for f in os.listdir(O))//1024,'KB')
