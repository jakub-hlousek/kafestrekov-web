import bpy,math,sys,os,mathutils
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
VARIANT=argv[0]; FRAMES=int(argv[1]); OUT=argv[2]; RES=int(argv[3]); SAMPLES=int(argv[4]); ONLY=int(argv[5]) if len(argv)>5 else -1
bpy.ops.wm.open_mainfile(filepath='/tmp/blend/cup.blend')
sc=bpy.context.scene
R_BOT,R_TOP,H_CUP,WALL,SAUCER_TOP=0.72,1.05,1.42,0.055,0.11
outerR=lambda y:R_BOT+(R_TOP-R_BOT)*(y/H_CUP)+0.022*math.sin(math.pi*y/H_CUP)
FILL_Y=H_CUP-0.12; fillR=outerR(FILL_Y)-WALL-0.004
cup=bpy.data.objects['Cup'];sau=bpy.data.objects['Saucer']
# --- materiály ---
def mat(name,base,rough,coat=0.0,sss=0.0):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=base;b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=0.25
    b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Radius'].default_value=(0.05,0.04,0.03)
    return m,b
porc,_=mat('porc',(0.84,0.84,0.83,1),0.3,coat=0.35,sss=0.06)
for o in (cup,sau): o.data.materials.clear();o.data.materials.append(porc)
def texmat(name,img):
    m,b=mat(name,(1,1,1,1),0.45,coat=0.0)
    t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(img)
    m.node_tree.links.new(t.outputs['Color'],b.inputs['Base Color']);return m
# --- hladina ---
def disc(name,m,y,r):
    bpy.ops.mesh.primitive_circle_add(vertices=128,radius=1,fill_type='NGON',location=(0,0,y))
    o=bpy.context.object;o.name=name;o.scale=(r,r,1)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.uv.cylinder_project() if False else None;bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.project_from_view(scale_to_bounds=True) if False else bpy.ops.uv.smart_project();bpy.ops.object.mode_set(mode='OBJECT')
    # UV: planární podle x,y
    me=o.data;uv=me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            v=me.vertices[me.loops[li].vertex_index].co;uv[li].uv=(v.x*0.5+0.5,-v.y*0.5+0.5)
    o.data.materials.append(m);o.parent=cup;return o
lat=texmat('latte','/tmp/blend/latte.png');mat_m=texmat('matcha','/tmp/blend/matcha.png')
drain=0.0
if VARIANT.startswith('drain'): pass
liq=None
if VARIANT in('coffee','coffee_saucer','cream','cream_saucer','drain'): liq=disc('Liquid',lat,FILL_Y,fillR)
if VARIANT=='matcha': liq=disc('Liquid',mat_m,FILL_Y,fillR)
if VARIANT.startswith('cream'):
    bpy.ops.import_scene.gltf(filepath='/tmp/blend/parts.glb')
    cr=bpy.data.objects['Cream'];bpy.data.objects['Bean'].hide_render=True
    m,b=mat('cream',(1,1,1,1),0.65,sss=0.3)
    vc=m.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name=cr.data.color_attributes[0].name
    m.node_tree.links.new(vc.outputs['Color'],b.inputs['Base Color'])
    cr.data.materials.clear();cr.data.materials.append(m)
    cr.rotation_euler=(0,0,0);cr.location=(0,0,FILL_Y-0.02);cr.parent=cup
saucer=VARIANT.endswith('saucer')
sau.hide_render=not saucer
cup.location.z=SAUCER_TOP if saucer else 0
# --- otočný stůl ---
pivot=bpy.data.objects.new('pivot',None);sc.collection.objects.link(pivot)
cup.parent=pivot;sau.parent=pivot
# --- stínový podklad ---
bpy.ops.mesh.primitive_plane_add(size=30,location=(0,0,0));pl=bpy.context.object;pl.is_shadow_catcher=True
# --- kamera ---
cam=bpy.data.cameras.new('c');cam.lens=85;co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
EL=math.radians(24);D=8.9;T=mathutils.Vector((0,0,0.78))
co.location=T+mathutils.Vector((0,-D*math.cos(EL),D*math.sin(EL)))
co.rotation_euler=(T-co.location).to_track_quat('-Z','Y').to_euler()
# --- světlo: teplé jako lampy v kavárně ---
def area(loc,energy,size,col):
    l=bpy.data.lights.new('l','AREA');l.energy=energy;l.size=size;l.color=col
    o=bpy.data.objects.new('l',l);o.location=loc;sc.collection.objects.link(o)
    o.rotation_euler=(mathutils.Vector((0,0,0.7))-o.location).to_track_quat('-Z','Y').to_euler()
area((-3.5,-5,6.5),1300,2.4,(1.0,0.95,0.9))
area((5,-2,2.5),220,4,(1.0,0.96,0.92))
area((1.5,5,4),120,2,(1.0,0.92,0.82))
sc.world=bpy.data.worlds.new('w');sc.world.use_nodes=True
bg=sc.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(0.62,0.5,0.4,1);bg.inputs[1].default_value=0.45
# --- jen hladina (LIQ=1): šálek a podšálek jako holdout, bez stínového podkladu ---
if os.environ.get('LIQ'):
    ho=bpy.data.materials.new('hold');ho.use_nodes=True;nt=ho.node_tree
    for n in list(nt.nodes):nt.nodes.remove(n)
    h=nt.nodes.new('ShaderNodeHoldout');o=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(h.outputs[0],o.inputs[0])
    for ob in (cup,sau):ob.data.materials.clear();ob.data.materials.append(ho)
    pl.hide_render=True
# --- render ---
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=SAMPLES;sc.cycles.use_denoising=True
sc.cycles.max_bounces=4;sc.render.film_transparent=True
sc.render.resolution_x=RES;sc.render.resolution_y=RES;sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='Khronos PBR Neutral'
sc.render.use_persistent_data=True;sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=0.03;sc.cycles.caustics_reflective=False;sc.cycles.caustics_refractive=False
os.makedirs(OUT,exist_ok=True)
for i in range(FRAMES):
    if ONLY>=0 and i!=ONLY: continue
    if VARIANT=='drain':
        t=i/(FRAMES-1);pivot.rotation_euler=(0,0,math.radians(-30))
        ly=FILL_Y+(0.19-FILL_Y)*t
        lr=outerR(ly)-WALL-0.006 if ly>=0.3 else 0.64+(outerR(0.3)-WALL-0.006-0.64)*((ly-0.19)/0.11)
        liq.location.z=ly;liq.scale=(lr,lr,1)
    else:
        pivot.rotation_euler=(0,0,math.radians(float(os.environ['ANG0'])+i*float(os.environ['STEP']))) if os.environ.get('ANG0') else (0,0,2*math.pi*i/FRAMES+math.radians(float(os.environ.get('ROT_OFF','0'))))
    sc.render.filepath=f'{OUT}/{i:03d}.png'
    if os.path.exists(sc.render.filepath): continue
    bpy.ops.render.render(write_still=True)
