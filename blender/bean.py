import bpy,math,os,mathutils
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
bpy.ops.import_scene.gltf(filepath='/tmp/blend/parts.glb')
for o in list(bpy.data.objects):
  if o.name!='Bean': bpy.data.objects.remove(o)
b=bpy.data.objects['Bean'];b.parent=None
dims=max(b.dimensions);b.scale=[s/dims for s in b.scale];bpy.context.view_layer.update()
b.location=(0,0,0);b.rotation_mode='XYZ'
m=bpy.data.materials.new('bean');m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF']
p.inputs['Base Color'].default_value=(0.028,0.012,0.005,1);p.inputs['Roughness'].default_value=0.45
p.inputs['Coat Weight'].default_value=0.25;p.inputs['Coat Roughness'].default_value=0.3
b.data.materials.clear();b.data.materials.append(m)
cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=1.25
co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
co.location=(0,-6,0);co.rotation_euler=(math.radians(90),0,0)
def area(loc,e,size,col):
  l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=size;l.color=col
  o=bpy.data.objects.new('l',l);o.location=loc;sc.collection.objects.link(o)
  o.rotation_euler=(mathutils.Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
area((-3.5,-5,4),900,2.4,(1,.95,.9));area((5,-2,0),150,4,(1,.96,.92));area((1.5,5,3),200,2,(1,.92,.82))
sc.world=bpy.data.worlds.new('w');sc.world.use_nodes=True
bg=sc.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(0.62,0.5,0.4,1);bg.inputs[1].default_value=0.5
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=32;sc.cycles.use_denoising=True
sc.render.film_transparent=True;sc.render.resolution_x=sc.render.resolution_y=160
sc.view_settings.view_transform='Khronos PBR Neutral'
N=72;os.makedirs('/tmp/seq/bean72',exist_ok=True)
for i in range(N):
  t=2*math.pi*i/N
  b.rotation_euler=(t,0.5*math.sin(t)+0.4,t)
  sc.render.filepath=f'/tmp/seq/bean72/{i:03d}.png'
  if os.path.exists(sc.render.filepath): continue
  bpy.ops.render.render(write_still=True)
