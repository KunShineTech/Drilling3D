"""Run in Blender 5.3, background, from repository root. Illustrative geometry, arbitrary units."""
import bpy, math, os
from mathutils import Vector
from math import sin,cos,pi
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,rgb,metal=.65):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.metallic=metal
    m.roughness=.31
    m.use_nodes=True
    shader=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=(*rgb,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=.31
    return m
steel=mat('Titanium',(.39,.51,.63))
black=mat('Gunmetal',(.046,.065,.084))
gold=mat('Carbide',(.98,.43,.045))
light=mat('Chrome',(.72,.84,.99))
turq=mat('Enamel',(.018,.69,.62),.25)
def finish(m,bev=0):
    o=bpy.context.object
    o.data.materials.append(m)
    if bev:
        mod=o.modifiers.new('Edge','BEVEL')
        mod.width=bev
        mod.segments=1
    return o
def rod(a,b,r,m,n=12,bev=0):
    a,b=Vector(a),Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=(b-a).length,location=(a+b)/2)
    o=finish(m,bev)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
def save(name):
    bpy.ops.object.select_all(action='SELECT')
    for o in list(bpy.context.scene.objects):
        if o.modifiers:
            bpy.context.view_layer.objects.active=o
            bpy.ops.object.modifier_apply(modifier='Edge')
    bpy.context.view_layer.objects.active=bpy.context.scene.objects[0]
    bpy.ops.object.join()
    bpy.context.scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.object.name=name
    bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/'+name+'.glb'),export_format='GLB',export_animations=False)
    bpy.ops.object.delete()
for z1,z2,r,m in [(0,.35,.55,black),(.32,1.48,.69,steel),(1.42,1.56,.81,gold),(1.55,2.15,.72,black),(2.12,2.45,.58,steel)]:
    rod((0,0,z1),(0,0,z2),r,m,48,.035)
for j in range(6):
    t=j*pi/3
    def p(r,z,a):return (r*cos(a),r*sin(a),z)
    path=[(.15,.05),(.38,.09),(.59,.16),(.74,.28),(.83,.45),(.86,.65),(.86,.86),(.86,1.07),(.86,1.28),(.85,1.44)]
    for i,(r,z) in enumerate(path):
        a=t+i*.071
        if i:
            rod(old,p(r,z,a),.165,gold,8,.018)
        old=p(r,z,a)
        if i or j%2==0:
            u=Vector(p(r+.05,z-.025,a))
            d=Vector((-sin(a),cos(a),.15))
            rod(u+d*.06,u+d*.18,.113,light,12,.012)
            rod(u+d*.175,u+d*.195,.098,black,12,0)
    rod(p(.455,.1,t+.56),p(.455,.24,t+.56),.087,black)
for i in range(5):
    z=1.62+i*.102
    rod((0,0,z),(0,0,z+.043),.737,steel,40,.01)
save('bit')
for i in range(9):
    z=i*.4
    r=.64-i*.05
    def v(j,z,r):return (cos(pi/4+j*pi/2)*r,sin(pi/4+j*pi/2)*r,z)
    for k in range(4):
        for j,m,radius in [(k,light,.034),(k+1,turq if i%3==0 else steel,.018)]:
            rod(v(k,z,r),v(j,z+.4,r-.05),radius,m,6)
        rod(v(k,z,r),v(k+1,z,r),.025,light,6)
rod((0,0,0),(0,0,3.62),.046,gold)
rod((0,0,-.09),(0,0,.1),.83,steel,8)
rod((0,0,3.56),(0,0,3.73),.25,gold,8)
save('rig')
