import bpy,bmesh,math,numpy as np,random
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(4)
# ---------- šlehačka: spirála hvězdicovou špičkou ----------
R0=0.93; TURNS=3.2; NP=260; H=0.78
star=[]
for i in range(16):
    a=i/16*2*math.pi; r=1.0 if i%2==0 else 0.72
    star.append((r*math.cos(a),r*math.sin(a)))
verts=[];faces=[];cols=[]
ring=len(star)
pts=[]
for i in range(NP+1):
    t=i/NP
    ang=t*TURNS*2*math.pi
    rad=R0*(1-t)**0.9*0.86
    z=0.12+H*t**0.95
    tube=0.20*(1-t*0.75)+0.02
    pts.append((rad*math.cos(ang),rad*math.sin(ang),z,tube,ang))
# základna (plná placka pod spirálou)
for i,(x,y,z,tube,ang) in enumerate(pts):
    # tečna
    j=min(i+1,NP);k=max(i-1,0)
    T=np.array(pts[j][:3])-np.array(pts[k][:3]);T/=np.linalg.norm(T)+1e-9
    up=np.array([0,0,1.0]);N=np.cross(T,up);N/=np.linalg.norm(N)+1e-9;B=np.cross(N,T)
    tw=i*0.09   # zkroucení hvězdice
    for (sx,sy) in star:
        cx=sx*math.cos(tw)-sy*math.sin(tw); cy=sx*math.sin(tw)+sy*math.cos(tw)
        p=np.array([x,y,z])+tube*(cx*N+cy*B*0.85)
        verts.append(tuple(p))
for i in range(NP):
    for s in range(ring):
        a=i*ring+s;b=i*ring+(s+1)%ring;c=(i+1)*ring+(s+1)%ring;d=(i+1)*ring+s
        faces.append((a,b,c,d))
# špička
tip=len(verts);x,y,z,tube,ang=pts[-1];verts.append((x,y,z+0.12))
for s in range(ring): faces.append((NP*ring+s,NP*ring+(s+1)%ring,tip))
me=bpy.data.meshes.new('Cream');me.from_pydata(verts,[],faces);me.update()
cr=bpy.data.objects.new('Cream',me);bpy.context.collection.objects.link(cr)
# placka pod spirálou, aby nebyla vidět káva mezi závity
bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=R0,depth=0.16,location=(0,0,0.08))
base=bpy.context.object
bm=bmesh.new();bm.from_mesh(base.data)
for v in bm.verts:
    if v.co.z>0.1: v.co.x*=0.9;v.co.y*=0.9;v.co.z+=0.04
bm.to_mesh(base.data);bm.free()
bpy.ops.object.select_all(action='DESELECT');base.select_set(True);cr.select_set(True);bpy.context.view_layer.objects.active=cr
bpy.ops.object.join()
sub=cr.modifiers.new('s','SUBSURF');sub.levels=1;bpy.ops.object.modifier_apply(modifier='s')
for p in cr.data.polygons:p.use_smooth=True
bm=bmesh.new();bm.from_mesh(cr.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(cr.data);bm.free()
# skořice: tečky na plochách obrácených nahoru
me=cr.data;me.calc_loop_triangles() if hasattr(me,'calc_loop_triangles') else None
ca=me.color_attributes.new('Col','BYTE_COLOR','POINT')
for i,v in enumerate(me.vertices):
    up=v.normal.z; c=(0.97,0.95,0.91)
    if up>0.25 and random.random()<0.07*up+0.02:
        k=random.uniform(0.0,1.0); c=(0.10+0.10*k,0.045+0.05*k,0.02+0.025*k)
    ca.data[i].color=(*c,1)
# ---------- kávové zrno ----------
bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24,radius=1)
bean=bpy.context.object;bean.name='Bean'
for v in bean.data.vertices:
    x,y,z=v.co
    # plochá strana (z>0) s esovitou rýhou
    if z>0:
        cx=0.10*math.sin(y*2.4)
        g=math.exp(-((x-cx)**2)/0.0045)*math.sqrt(max(0,1-y*y))
        z=z*0.42-0.30*g
    else: z*=0.78
    v.co=(x*0.72,y,z*0.62)
for p in bean.data.polygons:p.use_smooth=True
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath='/tmp/blend/parts.glb',export_format='GLB',use_selection=True,export_vertex_color='ACTIVE',export_materials='NONE',export_texcoords=False,export_apply=True)
print('cream verts',len(cr.data.vertices),'bean',len(bean.data.vertices))
