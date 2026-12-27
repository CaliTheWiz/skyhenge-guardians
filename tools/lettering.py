"""The game's own lettering. Every letter is a set of strokes on a grid; a face sets the weight, width, slant and how
corners turn. Running this writes src/lettering.css with both faces inside it, so nothing extra is downloaded.

    pip install shapely fonttools brotli
    python3 tools/lettering.py
"""
import base64, math, os, tempfile
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
from shapely import affinity
from shapely.geometry.polygon import orient
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

BIG=4000
class Face:
    H=700; X=510; D=-170; W=560; sv=100; sh=84; n=2.0
    R=dict(tl=180,tr=180,br=180,bl=180); slant=0; sb=52; steps=9; lcw=.86; dw=.84
    space=250; name='X'
    def __init__(s,**k): s.__dict__.update(k)
    # ---- strokes
    def corner(s,a,p,b,R):
        d1=(p[0]-a[0],p[1]-a[1]); d2=(b[0]-p[0],b[1]-p[1]); l1=math.hypot(*d1); l2=math.hypot(*d2)
        u1=(d1[0]/l1,d1[1]/l1); u2=(d2[0]/l2,d2[1]/l2)
        orth=abs(u1[0]*u2[0]+u1[1]*u2[1])<.02
        if R is None:
            if not orth: return [p]
            horiz=u1 if abs(u1[0])>.5 else u2; vert=u2 if abs(u1[0])>.5 else u1
            hx=-(u1[0]) if abs(u1[0])>.5 else u2[0]   # which way the arm runs from the corner
            vy=u2[1] if abs(u1[0])>.5 else -u1[1]
            R=s.R[('t' if vy<0 else 'b')+('l' if hx>0 else 'r')]
        r=max(0,R-s.sv/2)
        if r<=2: return [p]
        r1=min(r,l1*(.5 if a[2] else .98)); r2=min(r,l2*(.5 if b[2] else .98))
        q=min(r1,r2); c=(p[0]-u1[0]*q+u2[0]*q,p[1]-u1[1]*q+u2[1]*q); o=[]
        for i in range(s.steps+1):
            t=math.pi/2*i/s.steps; S=math.sin(t)**(2/s.n); C=math.cos(t)**(2/s.n) if i<s.steps else 0
            o.append((c[0]+u1[0]*q*S-u2[0]*q*C,c[1]+u1[1]*q*S-u2[1]*q*C))
        return o
    def st(s,pts,closed=False,clip=None,w=1):
        P=[(p[0],p[1],p[2] if len(p)>2 else None) for p in pts]; n=len(P); o=[]
        for i,p in enumerate(P):
            if not closed and i in(0,n-1): o.append(p[:2]); continue
            a=P[(i-1)%n]; b=P[(i+1)%n]
            A=(a[0],a[1],closed or (0<(i-1))); B=(b[0],b[1],closed or (i+1<n-1))
            o+=s.corner(A,p[:2],B,p[2])
        k=s.sh/s.sv
        q=[(x,y/k) for x,y in o]
        if closed: g=Polygon(q).buffer(s.sv*w/2,join_style=2,mitre_limit=12).difference(Polygon(q).buffer(-s.sv*w/2,join_style=2,mitre_limit=12))
        else: g=LineString(q).buffer(s.sv*w/2,cap_style=2,join_style=2,mitre_limit=12)
        g=affinity.scale(g,1,k,origin=(0,0))
        if clip: g=g.intersection(box(-BIG,clip[0],BIG,clip[1]))
        return g
    def dot(s,x,y,z=1.12):
        a=s.sv*z; h=max(s.sh,s.sv*.9)*z; b=box(x-a/2,y,x+a/2,y+h)
        return b

def ext(p,q,e=300):
    """run a slanting stroke past both ends so it can be cut flat"""
    d=math.hypot(q[0]-p[0],q[1]-p[1]); u=((q[0]-p[0])/d*e,(q[1]-p[1])/d*e)
    return [(p[0]-u[0],p[1]-u[1]),(q[0]+u[0],q[1]+u[1])]

def glyphs(F):
    G={}; sv,sh,H,X,D=F.sv,F.sh,F.H,F.X,F.D; S=F.sb; rd=S*.72; dg=S*.2; st=F.st
    b=sh/2; t=H-sh/2; m=H*.5; cap=(0,H)
    def put(c,w,shapes,L=S,Rr=S): G[c]=(unary_union([g for g in shapes if g is not None]),w,L,Rr)
    W=F.W
    def bar(l,x2,y): # crossbar that may stand clear of its stem
        return st([(l,y),(x2,y)])
    # --- capitals
    w=W; l=sv/2; r=w-sv/2
    ww=w*1.04; rr=ww-sv/2; x0=sv*.55; ax=ww*.47   # A is a fin: one raked side, one straight
    p=ext((x0,0),(ax,H))
    put('A',ww,[st([p[0],(ax-(ax-x0)*(sh/2)/H,t,0),(rr,t),(rr,0)],clip=cap),st([(x0+(ax-x0)*.3+sv*.2,H*.27),(rr,H*.27)])],dg)
    mb=H*.52; E=sum(F.R.values())/4*.95
    G['B']=(unary_union([st([(l,0),(l,H)]),st([(l,t),(r-W*.05,t,E),(r-W*.05,mb,E),(l,mb)]),st([(l,mb),(r,mb,E),(r,b,F.R['br']),(l,b)])]),w,S,rd)
    big=max(F.R.values())
    put('C',w*.96,[st([(w*.96,t),(l,t,big),(l,b,big),(w*.96,b)])],rd,S*.6)
    put('D',w,[st([(l,b,0),(l,t,0),(r,t,big),(r,b,big)],True)],S,rd)
    put('E',w*.88,[st([(w*.88,t),(l,t),(l,b),(w*.88,b)]),bar(l,w*.8,m)],S,S*.6)
    put('F',w*.86,[st([(w*.86,t),(l,t),(l,0)]),bar(l,w*.76,H*.47)],S,S*.3)
    put('G',w,[st([(w*.97,t),(l,t,big),(l,b,big),(r,b,F.R['br']),(r,H*.45,0),(w*.53,H*.45)])],rd,S)
    put('H',w,[st([(l,0),(l,H)]),st([(r,0),(r,H)]),st([(l,m),(r,m)])])
    put('I',sv,[st([(l,0),(l,H)])])
    put('J',w*.84,[st([(w*.84-l,H),(w*.84-l,b,F.R['br']),(0,b)])],S*.5,S)
    kx=l+sv*.55
    put('K',w,[st([(l,0),(l,H)]),st(ext((kx+sv*.15,H*.40),(w-sv*.55,H),200),clip=(0,H)).intersection(box(l,0,BIG,H)),st(ext((w*.40+sv*.1,H*.60),(w-sv*.5,0),0)[:1]+ext((w*.40+sv*.1,H*.60),(w-sv*.5,0),200)[1:],clip=(0,H))],S,dg)
    put('L',w*.82,[st([(l,H),(l,b,0),(w*.82,b)])],S,S*.3)
    ww=w*1.18; rr=ww-l; c=ww/2; vy=H*.30
    put('M',ww,[st([(l,0),(l,H)]),st([(rr,0),(rr,H)]),st([ext((l+sv*.1,H),(c,vy))[0],(c,vy),ext((rr-sv*.1,H),(c,vy))[0]],clip=(0,H)).intersection(box(0,0,ww,H))])
    put('N',w*1.02,[st([(l,0),(l,H)]),st([(w*1.02-l,0),(w*1.02-l,H)]),st(ext((l+sv*.12,H),(w*1.02-l-sv*.12,0)),clip=cap).intersection(box(0,0,w*1.02,H))])
    put('O',w,[st([(l,b),(l,t),(r,t),(r,b)],True)],rd,rd)
    pb=H*.36
    put('P',w*.96,[st([(l,0),(l,H)]),st([(l,t),(w*.96-l,t),(w*.96-l,pb),(l,pb)])],S,rd)
    put('Q',w,[st([(l,b),(l,t),(r,t),(r,b)],True),st(ext((w*.58,H*.24),(w*.93,-H*.06),20))],rd,rd)
    put('R',w,[st([(l,0),(l,H)]),st([(l,t),(w*.98-l,t),(w*.98-l,H*.39),(l,H*.39)]),st([(w*.48,H*.39+sh*.3)]+ext((w*.5,H*.36),(w-sv*.55,0),200)[1:],clip=(0,H))],S,dg*2)
    put('S',w*.95,[st([(w*.93,t),(l,t,big),(l,m,big),(w*.95-l,m,big),(w*.95-l,b,big),(w*.02,b)])],rd,rd)
    put('T',w*.94,[st([(0,t),(w*.94,t)]),st([(w*.47,0),(w*.47,H)])],S*.35,S*.35)
    put('U',w,[st([(l,H),(l,b),(r,b),(r,H)])])
    def vee(ww,q=.24): 
        c=ww/2; x0=sv*.56; return [st(ext((x0,H),(c-sv*q,0)),clip=cap),st(ext((ww-x0,H),(c+sv*q,0)),clip=cap)]
    put('V',w*1.04,vee(w*1.04),dg,dg)
    ww=w*1.5; x0=sv*.56; q=sv*.2; a=ww*.29; c=ww/2
    put('W',ww,[st(ext((x0,H),(a-q,0)),clip=cap),st(ext((c-q,H),(a+q,0)),clip=cap),st(ext((c+q,H),(ww-a-q,0)),clip=cap),st(ext((ww-x0,H),(ww-a+q,0)),clip=cap)],dg,dg)
    ww=w*1.02; x0=sv*.58
    put('X',ww,[st(ext((x0,0),(ww-x0,H)),clip=cap),st(ext((x0,H),(ww-x0,0)),clip=cap)],dg,dg)
    c=ww/2; q=sv*.12
    put('Y',ww,[st(ext((x0,H),(c-q,H*.40),200)[:1]+[(c,H*.36),ext((ww-x0,H),(c+q,H*.40),200)[0]],clip=(0,H)),st([(c,0),(c,H*.42)])],dg,dg)
    zz=w*.94; 
    put('Z',zz,[st([(0,t),(zz,t)]),st([(0,b),(zz,b)]),st(ext((sv*.62,sh*.3),(zz-sv*.62,H-sh*.3)),clip=cap).intersection(box(0,0,zz,H))],S*.6,S*.6)
    # --- numbers, all one width
    w=W*F.dw; l=sv/2; r=w-sv/2; N=S*.75
    put('0',w,[st([(l,b),(l,t),(r,t),(r,b)],True)],N,N)
    put('1',w,[st([(w*.58,0),(w*.58,H)]),st([ (w*.58-sv*.2,t-sh*.1)]+[(w*.13,H*.745)])],N,N)
    put('2',w,[st([(w*.03,t),(r,t,big),(r,m,big),(l,m,big),(l,b,0),(w,b)])],N,N)
    put('3',w,[st([(w*.02,t),(r,t,big),(r,b,big),(w*.02,b)]),st([(w*.2,m),(r,m)])],N,N)
    f=H*.27
    put('4',w,[st([(w*.74,0),(w*.74,H*.62)]),st([ext((w*.42,H),(sv*.52,f),200)[0],(sv*.52,f,0),(w,f)],clip=cap)],N*1.1,N*.9)
    put('5',w,[st([(w*.95,t),(l,t,0),(l,H*.565,0),(r,H*.565,big),(r,b,big),(w*.02,b)])],N,N)
    put('6',w,[st([(w*.93,t),(l,t,big),(l,b,big),(r,b,big),(r,H*.565,big),(l,H*.565,0)])],N,N)
    put('7',w,[st([(0,t),(w-sv*.5,t,0),ext((w-sv*.5,t),(w*.40,0),250)[1]],clip=cap).intersection(box(0,0,w,H))],N,N)
    G['8']=(unary_union([st([(l+W*.02,m,E),(l+W*.02,t,E),(r-W*.02,t,E),(r-W*.02,m,E)],True),st([(l,b,E),(l,m,E),(r,m,E),(r,b,E)],True)]),w,N,N)
    put('9',w,[st([(w*.07,b),(r,b,big),(r,t,big),(l,t,big),(l,H*.435,big),(r,H*.435,0)])],N,N)
    # --- small letters
    w=W*F.lcw; l=sv/2; r=w-sv/2; T=X-sh/2; xm=X*.5; s=S*.92; q=S*.68
    ab=(0,X)
    put('a',w,[st([(w*.08,T),(r,T,F.R['tr']),(r,0)]),st([(r,X*.55),(l,X*.55,F.R['tl']*.7),(l,b,F.R['bl']*.7),(r,b,0)])],q,s)
    put('b',w,[st([(l,0),(l,H)]),st([(l,T),(r,T,F.R['tr']),(r,b,F.R['br']),(l,b)])],s,q)
    put('c',w*.9,[st([(w*.9,T),(l,T,big),(l,b,big),(w*.9,b)])],q,s*.4)
    put('d',w,[st([(r,0),(r,H)]),st([(r,T),(l,T,F.R['tl']),(l,b,F.R['bl']),(r,b)])],q,s)
    put('e',w,[st([(w*.94,b),(l,b,big*.9),(l,T,big*.9),(r,T,big*.9),(r,X*.44,0),(l,X*.44)])],q,q)
    fw=w*.66; put('f',fw,[st([(fw,t),(sv*.95,t,F.R['tl']*.8),(sv*.95,0)]),st([(0,T),(fw*.94,T)])],s*.35,s*.15)
    put('g',w,[st([(r,X),(r,D+b,F.R['br']),(w*.08,D+b)]),st([(r,T),(l,T,F.R['tl']),(l,b,F.R['bl']),(r,b)])],q,s)
    put('h',w,[st([(l,0),(l,H)]),st([(l,T),(r,T,F.R['tr']),(r,0)])],s,s)
    put('i',sv,[st([(l,0),(l,X)]),F.dot(l,H-max(sh,sv*.9)*1.05,1.05)],s,s)
    jw=sv*1.6; put('j',jw,[st([(jw-l,X),(jw-l,D+b,F.R['br']*.7),(-sv*.1,D+b)]),F.dot(jw-l,H-max(sh,sv*.9)*1.05,1.05)],0,s)
    kw=w*.98; put('k',kw,[st([(l,0),(l,H)]),st(ext((l+sv*.6,X*.36),(kw-sv*.6,X),200),clip=ab).intersection(box(l,0,BIG,X)),st([(kw*.42,X*.58),ext((kw*.42,X*.58),(kw-sv*.52,0),200)[1]],clip=ab)],s,dg)
    lw=sv*1.55; put('l',lw,[st([(l,H),(l,b,F.R['bl']*.75),(lw,b)])],s,s*.25)
    ww=w*1.56; put('m',ww,[st([(l,0),(l,X)]),st([(l,T),(ww/2,T,F.R['tr']*.85),(ww/2,0)]),st([(ww/2-F.R['tr']*.3,T),(ww-l,T,F.R['tr']*.85),(ww-l,0)])],s,s)
    put('n',w,[st([(l,0),(l,X)]),st([(l,T),(r,T,F.R['tr']),(r,0)])],s,s)
    put('o',w,[st([(l,b),(l,T),(r,T),(r,b)],True)],q,q)
    put('p',w,[st([(l,D),(l,X)]),st([(l,T),(r,T,F.R['tr']),(r,b,F.R['br']),(l,b)])],s,q)
    put('q',w,[st([(r,D),(r,X)]),st([(r,T),(l,T,F.R['tl']),(l,b,F.R['bl']),(r,b)])],q,s)
    rw=w*.68; put('r',rw,[st([(l,0),(l,T,F.R['tl']*.8),(rw,T)])],s,s*.1)
    sw=w*.92; put('s',sw,[st([(sw*.94,T),(l,T,big*.8),(l,xm,big*.8),(sw-l,xm,big*.8),(sw-l,b,big*.8),(sw*.04,b)])],q,q)
    tw=w*.7; put('t',tw,[st([(sv*.95,X+(H-X)*.8),(sv*.95,b,F.R['bl']*.8),(tw,b)]),st([(0,T),(tw*.96,T)])],s*.35,s*.2)
    put('u',w,[st([(r,0),(r,X)]),st([(l,X),(l,b,F.R['bl']),(r,b)])],s,s)
    def vx(ww,q=.2): c=ww/2; x0=sv*.55; return [st(ext((x0,X),(c-sv*q,0)),clip=ab),st(ext((ww-x0,X),(c+sv*q,0)),clip=ab)]
    put('v',w,vx(w),dg,dg)
    ww=w*1.5; x0=sv*.55; qq=sv*.17; a=ww*.29; c=ww/2
    put('w',ww,[st(ext((x0,X),(a-qq,0)),clip=ab),st(ext((c-qq,X),(a+qq,0)),clip=ab),st(ext((c+qq,X),(ww-a-qq,0)),clip=ab),st(ext((ww-x0,X),(ww-a+qq,0)),clip=ab)],dg,dg)
    x0=sv*.58; put('x',w,[st(ext((x0,0),(w-x0,X)),clip=ab),st(ext((x0,X),(w-x0,0)),clip=ab)],dg,dg)
    put('y',w,[st([(l,X),(l,b,F.R['bl']),(r,b)]),st([(r,X),(r,D+b,F.R['br']),(w*.08,D+b)])],s,s)
    zz=w*.92; put('z',zz,[st([(0,T),(zz,T)]),st([(0,b),(zz,b)]),st(ext((sv*.62,sh*.3),(zz-sv*.62,X-sh*.3)),clip=ab).intersection(box(0,0,zz,X))],s*.6,s*.6)
    # --- marks
    d=sv*1.12; dh=max(sh,sv*.9)*1.12
    tail=Polygon([(0,dh),(d,dh),(d,dh*.4),(d*.45,-dh*.75),(-d*.05,-dh*.75),(d*.2,0),(0,0)])
    put('.',d,[F.dot(d/2,0)],S*.7,S*.7); put(',',d,[tail],S*.7,S*.7)
    put(':',d,[F.dot(d/2,X*.08),F.dot(d/2,X*.66)],S*.7,S*.7)
    qh=H*.3; put("'",sv,[Polygon([(0,H),(sv,H),(sv*.8,H-qh),(sv*.2,H-qh)])],S*.6,S*.6); G['’']=G["'"]
    put('"',sv*2.4,[Polygon([(o+0,H),(o+sv,H),(o+sv*.8,H-qh),(o+sv*.2,H-qh)]) for o in(0,sv*1.4)],S*.6,S*.6)
    put('!',d,[Polygon([(d*.0,H),(d,H),(d*.82,H*.27),(d*.18,H*.27)]),F.dot(d/2,0)],S*.8,S*.8)
    w=W*.76; r=w-sv/2
    put('?',w,[st([(0,t),(r,t,big),(r,H*.45,big),(w*.45,H*.45,0),(w*.45,H*.25)]),F.dot(w*.45,0)],S*.5,S*.7)
    hy=H*.36; put('-',W*.46,[st([(0,hy),(W*.46,hy)])],S*.8,S*.8); put('–',W*.8,[st([(0,hy),(W*.8,hy)])],S*.6,S*.6)
    p=W*.72; k=H*.42; put('+',p,[st([(0,k),(p,k)]),st([(p/2,k-p/2),(p/2,k+p/2)])],S*.7,S*.7)
    a=p*.42; put('×',a*2,[st([(0+sv*.1,k-a+sv*.1),(2*a-sv*.1,k+a-sv*.1)]),st([(sv*.1,k+a-sv*.1),(2*a-sv*.1,k-a+sv*.1)])],S*.6,S*.6)
    put('/',W*.62,[st(ext((sv*.5,0),(W*.62-sv*.5,H)),clip=(-40,H+40))],S*.3,S*.3)
    pw=sv*1.7; put('(',pw,[st([(pw,H+20),(l,H-60,0),(l,60,0),(pw,-20)])],S*.8,S*.3); put(')',pw,[st([(0,H+20),(pw-l,H-60,0),(pw-l,60,0),(0,-20)])],S*.3,S*.8)
    pc=W*1.3; o=W*.5; hh=H*.44; 
    def ring(x,y): return st([(x+l*.8,y+b),(x+l*.8,y+hh-b),(x+o-l*.8,y+hh-b),(x+o-l*.8,y+b)],True,w=.8)
    put('%',pc,[ring(0,H-hh),ring(pc-o,0),st(ext((pc*.24,0),(pc*.76,H)),clip=cap,w=.8)],S*.7,S*.7)
    w=W*F.dw
    put('−',w,[st([(w*.06,m),(w*.94,m)])],N,N)
    put(';',d,[tail,F.dot(d/2,X*.66)],S*.7,S*.7)
    put('#',w*1.15,[st(ext((w*.28,0),(w*.42,H)),clip=cap,w=.8),st(ext((w*.72,0),(w*.86,H)),clip=cap,w=.8),st([(w*.08,H*.32),(w*1.02,H*.32)],w=.8),st([(w*.13,H*.68),(w*1.07,H*.68)],w=.8)],N,N)
    ar=W*.95; ah=W*.30
    put('→',ar,[st([(0,m),(ar-sv*.4,m)]),st([(ar-ah-sv*.35,m+ah),(ar-sv*.62,m),(ar-ah-sv*.35,m-ah)]).intersection(box(0,0,ar,H))],S,S)
    return G

KERN=[('A','V',-55),('A','W',-45),('A','T',-55),('A','Y',-60),('V','A',-55),('W','A',-45),('T','A',-55),('Y','A',-60),('L','T',-70),('L','Y',-70),('L','V',-55),('L','W',-40),('P','A',-50),('F','A',-45),
 ('K','O',-18),('R','T',-15),('R','Y',-20),('T','O',-15),('Y','O',-20),('K','Y',0),('T','o',-55),('T','a',-55),('T','e',-55),('T','i',-10),('T','r',-40),('V','o',-30),('V','a',-30),('W','a',-25),('W','e',-25),('Y','o',-45),('r','a',-15),('r','o',-12),('7','.',-60),('L','A',0)]

def uname(c): return 'uni%04X'%ord(c)
def rings(g):
    if g.is_empty: return []
    ps=g.geoms if hasattr(g,'geoms') else [g]; o=[]
    for p in ps:
        if p.geom_type!="Polygon" or p.area<60: continue
        p=orient(p,-1)
        o.append(list(p.exterior.coords)[:-1]); o+=[list(i.coords)[:-1] for i in p.interiors if Polygon(i).area>60]
    return o
def build(F,path):
    G=glyphs(F); order=['.notdef','space']; gl={}; mt={}; cm={32:'space',160:'space'}; tan=math.tan(math.radians(F.slant))
    pen=TTGlyphPen(None); 
    for p in[(60,0),(60,700),(400,700),(400,0)]: (pen.moveTo if p==(60,0) else pen.lineTo)(p)
    pen.closePath(); gl['.notdef']=pen.glyph(); mt['.notdef']=(460,60); gl['space']=TTGlyphPen(None).glyph(); mt['space']=(round(F.space),0)
    for c,(g,w,L,R) in G.items():
        g=g.simplify(.35)
        if F.slant: g=affinity.affine_transform(g,[1,tan,0,1,-tan*(F.H*.5 if ord(c)<91 or c in'→×–' else F.X*.5),0])
        g=affinity.translate(g,L,0); pen=TTGlyphPen(None)
        for ring,is_ext in [(r,i) for i,r in enumerate(rings(g))]:
            area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]+ring[:1]))
            pen.moveTo(tuple(map(round,ring[0]))); [pen.lineTo(tuple(map(round,p))) for p in ring[1:]]; pen.closePath()
        n=uname(c); order.append(n); gl[n]=pen.glyph(); cm[ord(c)]=n; mt[n]=(round(L+w+R),0)
    fb=FontBuilder(1000,isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cm); fb.setupGlyf(gl)
    gt=fb.font['glyf']; mt={k:(v[0],getattr(gt[k],'xMin',0) or 0) for k,v in mt.items()}
    fb.setupHorizontalMetrics(mt); fb.setupHorizontalHeader(ascent=880,descent=-240)
    fb.setupNameTable(dict(familyName=F.name,styleName='Regular')); fb.setupOS2(sTypoAscender=880,sTypoDescender=-240,usWinAscent=900,usWinDescent=260,sxHeight=F.X,sCapHeight=F.H); fb.setupPost()
    k=F.W/600
    fea='feature kern {\n'+''.join(f'  pos {uname(a)} {uname(b)} {round(v*k)};\n' for a,b,v in KERN if v)+'} kern;'
    fb.addOpenTypeFeatures(fea); fb.font.flavor='woff2'; fb.save(path); return os.path.getsize(path)

# Glide is for names, buttons and numbers. Glide Text is upright and lighter, for sentences and small labels.
FACES=[
 ('Glide',Face(W=610,sv=104,sh=84,R=dict(tl=240,tr=100,br=240,bl=100),n=2.1,slant=12,sb=54,X=525,space=240,dw=.88)),
 ('Glide Text',Face(W=520,sv=84,sh=72,R=dict(tl=190,tr=120,br=190,bl=120),n=2.1,sb=62,X=525,space=235,dw=.94,lcw=.92)),
]
if __name__=='__main__':
    css='/* Written by tools/lettering.py. Change that and run it again rather than editing this. */\n'
    for n,F in FACES:
        F.name=n
        with tempfile.TemporaryDirectory() as d:
            p=os.path.join(d,'f.woff2'); print(n,build(F,p),'bytes'); data=base64.b64encode(open(p,'rb').read()).decode()
        css+=f"@font-face {{\n  font-family: '{n}';\n  font-display: block;\n  src: url(data:font/woff2;base64,{data}) format('woff2');\n}}\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/lettering.css'),'w').write(css)
