import bpy, bmesh, math, numpy as np, sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
R_BOT,R_TOP,H_CUP,WALL=0.72,1.05,1.42,0.055
SAUCER_TOP=0.11
def outerR(y):
    t=y/H_CUP
    return R_BOT+(R_TOP-R_BOT)*t + 0.022*math.sin(math.pi*t)   # jemné bříško
# ---------- profil (r, y, wall_flag) zdola středem ven, nahoru, přes okraj, dovnitř ----------
P=[]
P.append((0.0,0.022,0)); 
for i in range(1,9): P.append(((R_BOT-0.17)*i/8,0.022,0))
# vnitřek nožky -> nožka
for i in range(0,7):
    a=i/6*math.pi/2; P.append((R_BOT-0.17+0.02*math.sin(a), 0.022-0.022*math.sin(a),0))
P.append((R_BOT-0.10,0.0,0))
for i in range(1,9):
    a=i/8*math.pi/2; P.append((R_BOT-0.10+0.10*math.sin(a)*0.98, 0.09-0.09*math.cos(a),0))
N=80
for i in range(1,N+1):
    y=0.09+(H_CUP-0.09)*i/N; P.append((outerR(y),y,1 if 0.12<y<H_CUP-0.05 else 0))
for i in range(1,13):
    a=i/12*math.pi; P.append((outerR(H_CUP)-WALL/2+math.cos(a)*WALL/2, H_CUP+math.sin(a)*WALL*0.55,0))
M=30
for i in range(1,M+1):
    y=H_CUP-(H_CUP-0.30)*i/M; P.append((outerR(y)-WALL,y,0))
for i in range(1,13):
    a=i/12*math.pi/2; r0=outerR(0.30)-WALL
    P.append(((r0-0.14)+0.14*math.cos(a), 0.30-0.14*math.sin(a),0))
for i in range(1,12): P.append(((outerR(0.30)-WALL-0.14)*(1-i/11),0.16,0))
# ---------- lístky (výška reliéfu) ----------
PHI_C=math.radians(0.88*360)
def leaf_h(s,y):
    """s = oblouk (m) od středu shluku, y = výška. vrací výšku reliéfu"""
    h=0.0
    leaves=[(0.10,1.10,0.22,0.10,0.75),(-0.07,0.80,0.36,0.15,-0.45),(0.03,0.40,0.56,0.23,0.20)]
    for cx,cy,L,W,ang in leaves:
        dx,dy=s-cx,y-cy
        u= dx*math.cos(ang)+dy*math.sin(ang); v=-dx*math.sin(ang)+dy*math.cos(ang)
        t=u/(L/2)
        if abs(t)>=1: continue
        half=(W/2)*(1-t*t)**0.9*(1+0.15*t)
        if half<=1e-5: continue
        q=abs(v)/half
        if q>=1: continue
        e=(1-q*q)**0.5*(1-t**8)
        rib=0.35*math.exp(-(v/0.006)**2)            # středová žilka (rýha)
        veins=0.18*math.exp(-((abs(v)-0.0-0.0)*0)**2)*0
        h=max(h,0.011*e*(1-rib))
    # stonek
    for k in range(40):
        tt=k/39; sx=0.05-0.09*tt+0.04*tt*tt; sy=0.15+1.0*tt
    return h
# ---------- mesh ----------
SEG=288
verts=[];faces=[];wallv=[]
prof=np.array([(p[0],p[1]) for p in P]); flags=[p[2] for p in P]
# normály profilu
nrm=[]
for i in range(len(P)):
    a=prof[max(0,i-1)];b=prof[min(len(P)-1,i+1)]
    d=b-a; n=np.array([d[1],-d[0]]); n/=np.linalg.norm(n)+1e-9; nrm.append(n)
for i,(r,y,f) in enumerate(P):
    for j in range(SEG):
        phi=2*math.pi*j/SEG
        rr,yy=r,y
        if f:
            dphi=(phi-PHI_C+math.pi)%(2*math.pi)-math.pi
            h=leaf_h(dphi*r,y)
            rr+=h*nrm[i][0]; yy+=h*nrm[i][1]
        verts.append((rr*math.sin(phi),-rr*math.cos(phi),yy))
for i in range(len(P)-1):
    for j in range(SEG):
        a=i*SEG+j;b=i*SEG+(j+1)%SEG;c=(i+1)*SEG+(j+1)%SEG;d=(i+1)*SEG+j
        faces.append((a,b,c,d))
me=bpy.data.meshes.new('Cup');me.from_pydata(verts,[],faces);me.update()
cup=bpy.data.objects.new('Cup',me);bpy.context.collection.objects.link(cup)
bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=1e-6);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
# ---------- ouško: kroužek s mírně oválným průřezem ----------
hy=0.86
bpy.ops.mesh.primitive_torus_add(major_radius=0.26,minor_radius=0.072,major_segments=96,minor_segments=32,
    location=(outerR(hy)+0.30,0,hy),rotation=(math.pi/2,0,0))
h=bpy.context.object; h.scale=(1,1,1)
# oválný průřez: zúžit do hloubky
for v in h.data.vertices:
    pass
h.scale[1]=1.0
bpy.ops.object.transform_apply(scale=True,rotation=True,location=False)
for v in h.data.vertices:
    v.co.y*=0.82
# napojení: přidat dvě krátká zesílení (patky) u těla
def pad(z):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.085,segments=32,ring_count=16,location=(outerR(z)+0.02,0,z))
    s=bpy.context.object; s.scale=(1.0,0.75,0.9); bpy.ops.object.transform_apply(scale=True); return s
pads=[]
bpy.context.view_layer.objects.active=h
for s in pads:
    mod=h.modifiers.new('u','BOOLEAN');mod.operation='UNION';mod.object=s;mod.solver='EXACT'
    bpy.ops.object.modifier_apply(modifier=mod.name); bpy.data.objects.remove(s)
# spojit s hrnkem
bpy.context.view_layer.objects.active=cup
mod=cup.modifiers.new('u','BOOLEAN');mod.operation='UNION';mod.object=h;mod.solver='EXACT'
bpy.ops.object.modifier_apply(modifier=mod.name); bpy.data.objects.remove(h)
# ---------- podšálek ----------
SP=[(0,0.0),(0.50,0.0),(0.54,0.012),(0.56,0.035),(0.62,0.042),(0.80,0.06),(1.00,0.082),(1.18,0.11),(1.27,0.14),(1.31,0.165),(1.32,0.178),(1.305,0.186),(1.28,0.182),(1.16,0.145),(0.98,0.118),(0.86,0.106),(0.80,0.096),(0.76,SAUCER_TOP-0.012),(0.70,SAUCER_TOP),(0,SAUCER_TOP)]
# zjemnit profil

def catmull(pts,n=8):
    out=[]
    for i in range(len(pts)-1):
        p0=pts[max(0,i-1)];p1=pts[i];p2=pts[i+1];p3=pts[min(len(pts)-1,i+2)]
        for k in range(n):
            t=k/n;t2=t*t;t3=t2*t
            out.append(tuple(0.5*((2*p1[c])+(-p0[c]+p2[c])*t+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*t2+(-p0[c]+3*p1[c]-3*p2[c]+p3[c])*t3) for c in (0,1)))
    out.append(pts[-1]);return out
SPs=catmull(SP,4)
SEG2=128;v2=[];f2=[]
for i,(r,y) in enumerate(SPs):
    for j in range(SEG2):
        phi=2*math.pi*j/SEG2;v2.append((r*math.sin(phi),-r*math.cos(phi),y))
for i in range(len(SPs)-1):
    for j in range(SEG2):
        a=i*SEG2+j;b=i*SEG2+(j+1)%SEG2;c=(i+1)*SEG2+(j+1)%SEG2;d=(i+1)*SEG2+j;f2.append((d,c,b,a))
me2=bpy.data.meshes.new('Saucer');me2.from_pydata(v2,[],f2);me2.update()
sau=bpy.data.objects.new('Saucer',me2);bpy.context.collection.objects.link(sau)
bm=bmesh.new();bm.from_mesh(me2);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me2);bm.free()
# hladké stínování s ostrostí podle úhlu
for o in (cup,sau):
    for p in o.data.polygons: p.use_smooth=True
    bpy.context.view_layer.objects.active=o
    try: bpy.ops.object.shade_auto_smooth(angle=math.radians(50))
    except Exception as e: print('autosmooth',e)
    mat=bpy.data.materials.new('Porcelain');mat.use_nodes=True
    o.data.materials.append(mat)
# zmenšit počet trojúhelníků u hrnku (zachová reliéf)
# ---------- AO do barev vrcholů ----------
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=384;sc.cycles.device='CPU'
world=bpy.data.worlds.new('w');sc.world=world
# hrnek položený na podšálku při pečení AO (aby se propsal kontaktní stín)
cup.location.z=SAUCER_TOP
for o in (cup,sau):
    other=sau if o is cup else cup
    other.hide_render=True                      # každý díl se peče samostatně (bez pruhů od fazet druhého)
    ca=o.data.color_attributes.new('AO','BYTE_COLOR','POINT');o.data.color_attributes.active_color=ca
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    sc.render.bake.target='VERTEX_COLORS'
    bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
    other.hide_render=False
cup.location.z=0
# vyhladit šum AO mezi sousedními vrcholy
for o in (cup,sau):
    me=o.data;ca=me.color_attributes['AO'];n=len(me.vertices)
    col=np.array([c.color[0] for c in ca.data])
    ed=np.array([e.vertices[:] for e in me.edges])
    for it in range(10):
        acc=np.zeros(n);cnt=np.zeros(n)
        np.add.at(acc,ed[:,0],col[ed[:,1]]);np.add.at(acc,ed[:,1],col[ed[:,0]])
        np.add.at(cnt,ed[:,0],1);np.add.at(cnt,ed[:,1],1)
        col=0.4*col+0.6*acc/np.maximum(cnt,1)
    for i,c in enumerate(ca.data): v=float(col[i]);c.color=(v,v,v,1)
dec=cup.modifiers.new('d','DECIMATE');dec.ratio=float(sys.argv[-1])
bpy.context.view_layer.objects.active=cup;bpy.ops.object.modifier_apply(modifier='d')
print('tris cup',sum(len(p.vertices)-2 for p in cup.data.polygons),'saucer',sum(len(p.vertices)-2 for p in sau.data.polygons))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath='/tmp/blend/cup.glb',export_format='GLB',use_selection=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='EXPORT',export_normals=True,export_texcoords=False,export_apply=True)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/blend/cup.blend')
