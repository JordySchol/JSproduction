import bpy, math, random, os, sys
from mathutils import Vector
from math import sin,cos,pi,sqrt
random.seed(721)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.samples=16;S.cycles.use_denoising=False
S.render.resolution_x=600;S.render.resolution_y=450;S.render.resolution_percentage=100
S.render.film_transparent=True;S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
S.render.threads_mode='FIXED';S.render.threads=8
S.view_settings.view_transform='AgX'
S.world.color=(.045,.065,.085)
def material(name,c1,c2,rough=.48,sub=.05,scale=15,kind='tissue'):
    m=bpy.data.materials.new(name);m.use_nodes=True
    n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Subsurface Weight'].default_value=sub;bs.inputs['Subsurface Radius'].default_value=(1,.45,.23)
    tc=n.new('ShaderNodeTexCoord')
    tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=scale;tex.inputs['Detail'].default_value=4.5;tex.inputs['Roughness'].default_value=.7
    l.new(tc.outputs['Object'],tex.inputs['Vector'])
    ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.16;ramp.color_ramp.elements[0].color=(*c1,1);ramp.color_ramp.elements[1].position=.82;ramp.color_ramp.elements[1].color=(*c2,1)
    l.new(tex.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs['Color'],bs.inputs['Base Color'])
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.36;bump.inputs['Distance'].default_value=.055;l.new(tex.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],bs.inputs['Normal'])
    if kind=='fiber':
        # Fine oblique collagen bands individually aligned on alternate annular lamellae.
        vec=n.new('ShaderNodeVectorMath');vec.operation='DOT_PRODUCT';vec.inputs[1].default_value=(220,75,0)
        l.new(tc.outputs['UV'],vec.inputs[0])
        wave=n.new('ShaderNodeMath');wave.operation='SINE';l.new(vec.outputs['Value'],wave.inputs[0])
        noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=50;noise.inputs['Detail'].default_value=3;l.new(tc.outputs['Object'],noise.inputs['Vector'])
        mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.68;l.new(wave.outputs[0],mix.inputs[1]);l.new(noise.outputs['Fac'],mix.inputs[2])
        fb=n.new('ShaderNodeBump');fb.inputs['Strength'].default_value=.56;fb.inputs['Distance'].default_value=.032;l.new(mix.outputs['Color'],fb.inputs['Height']);l.new(bump.outputs['Normal'],fb.inputs['Normal']);l.new(fb.outputs['Normal'],bs.inputs['Normal'])
    if kind=='bone':
        v=n.new('ShaderNodeTexVoronoi');v.feature='DISTANCE_TO_EDGE';v.inputs['Scale'].default_value=29;l.new(tc.outputs['Object'],v.inputs['Vector'])
        pores=n.new('ShaderNodeValToRGB');pores.color_ramp.elements[0].position=.045;pores.color_ramp.elements[0].color=(.88,.72,.49,1);pores.color_ramp.elements[1].position=.20;pores.color_ramp.elements[1].color=(.12,.065,.038,1)
        l.new(v.outputs['Distance'],pores.inputs[0])
        mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.87;l.new(ramp.outputs['Color'],mix.inputs[1]);l.new(pores.outputs['Color'],mix.inputs[2]);l.new(mix.outputs['Color'],bs.inputs['Base Color'])
        bump2=n.new('ShaderNodeBump');bump2.inputs['Strength'].default_value=.72;bump2.inputs['Distance'].default_value=.047;l.new(pores.outputs['Color'],bump2.inputs['Height']);l.new(bump.outputs['Normal'],bump2.inputs['Normal']);l.new(bump2.outputs['Normal'],bs.inputs['Normal'])
    if kind=='gel':
        bs.inputs['Coat Weight'].default_value=.45;bs.inputs['Coat Roughness'].default_value=.21;bs.inputs['Subsurface Weight'].default_value=.16;bs.inputs['Transmission Weight'].default_value=.085;bs.inputs['IOR'].default_value=1.37
        bump.inputs['Strength'].default_value=.19;bump.inputs['Distance'].default_value=.034
    return m
AF=[]
for i in range(11):
    v=i/10; k=(i%2)*.035
    AF.append(material('Collagen lamella %02d'%i,(.12+.08*v+k,.047+.045*v+k,.025+.028*v),(.55+.14*v,.27+.15*v,.16+.10*v),.41,.065,18,'fiber'))
core_mat=material('Hydrated nucleus pulposus',(.007,.105,.14),(.055,.36,.39),.28,.10,12,'gel')
epmat=material('Hyaline cartilage',(.17,.31,.30),(.49,.65,.59),.43,.10,25)
boneouter=material('Cortical bone',(.20,.115,.065),(.72,.57,.37),.52,.055,19)
boneinside=material('Trabecular bone',(.28,.13,.07),(.79,.56,.33),.60,.02,17,'bone')
def xy(a,r):
    # Broad anterior arc and subtle posterior indentation.
    notch=1-.14*math.exp(-(sin((a-pi)/2)/.25)**2)
    s=1+.035*cos(3*a)+.016*sin(5*a)+.012*cos(8*a)
    return (1.42*r*sin(a)*s, -1.04*r*cos(a)*notch*s)
def pnt(a,r,z):
    x,y=xy(a,r);return (x,y,z)
def make_surface(name, funcs, mats, nu=124):
    verts=[];faces=[];uvs=[];mis=[]
    for fn,midx,nv,flip in funcs:
        o=len(verts)
        for j in range(nv+1):
            for i in range(nu+1):
                u=i/nu;v=j/nv;verts.append(fn(u,v));uvs.append((u,v))
        for j in range(nv):
            for i in range(nu):
                q=o+j*(nu+1)+i;f=(q,q+1,q+nu+2,q+nu+1)
                faces.append(f[::-1] if flip else f);mis.append(midx)
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
    for m in mats:me.materials.append(m)
    uv=me.uv_layers.new()
    for poly,mi in zip(me.polygons,mis):
        poly.use_smooth=True;poly.material_index=mi
        for loopidx in poly.loop_indices:uv.data[loopidx].uv=uvs[me.loops[loopidx].vertex_index]
    return ob
def band(name,r0,r1,h,zc,cut,mat,kind='disc',nu=124,bulge=.055):
    a0=pi*.32 if cut else 0;a1=2*pi-a0
    def pos(u,r,v):
        a=a0+(a1-a0)*u
        # Corrugated fibre surface / irregular bone geometry, shared nearby between bands
        bul=1+bulge*sin(pi*v)
        if kind=='bone':
            bul+=.014*sin(a*17+v*8)+.007*cos(a*29-v*11)
        elif kind=='disc':
            bul+=.006*sin(a*24+v*4)+.003*sin(a*49-v*12)
        z=zc+(v-.5)*h + .023*cos(a)*r + .009*sin(4*a)*r + .012*(1-r)*(1 if v>.5 else -1)
        if kind=='bone':z+=.008*sin(a*26+v*6)*r
        return pnt(a,r*bul,z)
    # Geometry orientation checked with recalculated normals after mesh creation.
    fun=[(lambda u,v:pos(u,r1,v),0,17,False)]
    if r0>0:fun.append((lambda u,v:pos(u,r0,v),0,12,True))
    fun += [(lambda u,v:pos(u,r0+(r1-r0)*v,1),1 if kind=='bone' else 0,13,False),(lambda u,v:pos(u,r0+(r1-r0)*v,0),1 if kind=='bone' else 0,13,True)]
    if cut:
        for edge in [0,1]:
            fun.append((lambda u,v,e=edge:pos(e,r0+(r1-r0)*u,v),1 if kind=='bone' else 0,15,edge==1))
    ob=make_surface(name,fun,[mat,boneinside] if kind=='bone' else [mat],nu)
    # Merge coincident vertices, recalc consistent face normals (UV retained).
    import bmesh
    bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00005);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
    return ob
def build(cut):
    obs=[]
    for i in range(11):
        r0=.53+i*.47/11;r1=.53+(i+1)*.47/11
        ob=band('Annular lamella %02d'%i,r0+.0015,r1-.0015,.53+.012*cos(i),0,cut,AF[i],nu=100)
        obs.append((ob,0))
    # NP with a rounded, broad, hydrated core that fills the central cavity.
    def gel(u,v):
        a=2*pi*u;ph=.002+(pi-.004)*v;r=.565*(sin(ph)**.49)
        z=.268*(1 if cos(ph)>=0 else -1)*abs(cos(ph))**.49
        x,y=xy(a,r*(1+.012*sin(7*a)*sin(ph)));return (x,y+.06,z+.009*sin(3*a)*r)
    ob=make_surface('Nucleus pulposus',[(gel,0,64,False)],[core_mat],132)
    import bmesh
    bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
    obs.append((ob,0))
    for sign in [-1,1]:
        istop=sign>0;is_cut=cut and istop
        ob=band('Cartilage endplate',0,1.005,.075,sign*.304,is_cut,epmat,'plate',140,.018)
        obs.append((ob,sign*.26))
        # Vertebral body stumps, not complete vertebrae. Contoured cortical boundary and porous cut surface.
        ob=band('Vertebral body',0,1.055,.29,sign*.495,is_cut,boneouter,'bone',152,.035)
        obs.append((ob,sign*.56))
    return obs
def area(name,location,power,color,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=location;o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
area('Large key',(-3.8,-4.2,5.6),600,(1,.88,.72),4.0)
area('Cyan rim',(3.6,2.4,3),750,(.25,.72,1),3.0)
area('Front softbox',(1,-5,1),160,(.72,.88,1),3.0)
area('Soft lower rim',(-3,1,-3),250,(.65,.87,.9),3.0)
camd=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',camd);bpy.context.collection.objects.link(cam);S.camera=cam
camd.type='ORTHO';camd.ortho_scale=3.95
def position(angle,view):
    # Turntable around axial axis, at a modest elevation for clear tissue cross-sections.
    theta=angle+pi*.10;cam.location=(6*sin(theta),-6*cos(theta),2.5 if view!='exploded' else 2.48);cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
    camd.ortho_scale=3.90 if view!='exploded' else 4.55
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['preview']
mode=args[0];dest=os.path.abspath(os.environ.get('DISC_RENDER_DIR','disc-render-frames'));os.makedirs(dest,exist_ok=True)
if mode=='preview':
    obs=build(True);position(0,'cutaway');S.cycles.samples=24;S.render.filepath=os.path.join(dest,'preview.png');bpy.ops.render.render(write_still=True)
else:
    view=mode;n=int(args[1]) if len(args)>1 else 24;start=int(args[2]) if len(args)>2 else 0;end=int(args[3]) if len(args)>3 else n
    obs=build(view!='intact')
    if view=='exploded':
        for ob,delta in obs:ob.location.z=delta
    for i in range(start,end):
        position(2*pi*i/n,view);S.render.filepath=os.path.join(dest,f'{view}-{i:02d}.png');bpy.ops.render.render(write_still=True)
