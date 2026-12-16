import bpy, math, random, os, sys
from mathutils import Vector
from math import sin,cos,pi,sqrt
random.seed(721)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.samples=18;S.cycles.use_denoising=False
S.render.resolution_x=600;S.render.resolution_y=450;S.render.resolution_percentage=100
S.render.film_transparent=True;S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
S.render.threads_mode='FIXED';S.render.threads=8
S.view_settings.view_transform='AgX'
S.world.color=(.055,.071,.084)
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
        vec=n.new('ShaderNodeVectorMath');vec.operation='DOT_PRODUCT';vec.inputs[1].default_value=(205,(-1 if int(name[-2:])%2 else 1)*92,0)
        l.new(tc.outputs['UV'],vec.inputs[0])
        wave=n.new('ShaderNodeMath');wave.operation='SINE';l.new(vec.outputs['Value'],wave.inputs[0])
        noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=50;noise.inputs['Detail'].default_value=3;l.new(tc.outputs['Object'],noise.inputs['Vector'])
        mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.68;l.new(wave.outputs[0],mix.inputs[1]);l.new(noise.outputs['Fac'],mix.inputs[2])
        fb=n.new('ShaderNodeBump');fb.inputs['Strength'].default_value=.32;fb.inputs['Distance'].default_value=.017;l.new(mix.outputs['Color'],fb.inputs['Height']);l.new(bump.outputs['Normal'],fb.inputs['Normal']);l.new(fb.outputs['Normal'],bs.inputs['Normal'])
    if kind=='bone':
        v=n.new('ShaderNodeTexVoronoi');v.feature='DISTANCE_TO_EDGE';v.inputs['Scale'].default_value=29;l.new(tc.outputs['Object'],v.inputs['Vector'])
        pores=n.new('ShaderNodeValToRGB');pores.color_ramp.elements[0].position=.045;pores.color_ramp.elements[0].color=(.88,.72,.49,1);pores.color_ramp.elements[1].position=.20;pores.color_ramp.elements[1].color=(.18,.105,.072,1)
        l.new(v.outputs['Distance'],pores.inputs[0])
        mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.87;l.new(ramp.outputs['Color'],mix.inputs[1]);l.new(pores.outputs['Color'],mix.inputs[2]);l.new(mix.outputs['Color'],bs.inputs['Base Color'])
        bump2=n.new('ShaderNodeBump');bump2.inputs['Strength'].default_value=.72;bump2.inputs['Distance'].default_value=.047;l.new(pores.outputs['Color'],bump2.inputs['Height']);l.new(bump.outputs['Normal'],bump2.inputs['Normal']);l.new(bump2.outputs['Normal'],bs.inputs['Normal'])
    if kind=='gel':
        bs.inputs['Coat Weight'].default_value=.15;bs.inputs['Coat Roughness'].default_value=.38;bs.inputs['Subsurface Weight'].default_value=.22;bs.inputs['Transmission Weight'].default_value=.055;bs.inputs['IOR'].default_value=1.36
        bump.inputs['Strength'].default_value=.23;bump.inputs['Distance'].default_value=.019
        # Subtle reticular matrix microtexture, not vascular structures.
        matrix=n.new('ShaderNodeTexVoronoi');matrix.feature='DISTANCE_TO_EDGE';matrix.inputs['Scale'].default_value=17
        l.new(tc.outputs['Object'],matrix.inputs['Vector'])
        mr=n.new('ShaderNodeValToRGB');mr.color_ramp.elements[0].position=.018;mr.color_ramp.elements[0].color=(.17,.38,.37,1);mr.color_ramp.elements[1].position=.105;mr.color_ramp.elements[1].color=(.66,.80,.76,1)
        l.new(matrix.outputs['Distance'],mr.inputs[0])
        blend=n.new('ShaderNodeMixRGB');blend.blend_type='MULTIPLY';blend.inputs[0].default_value=.24;l.new(ramp.outputs['Color'],blend.inputs[1]);l.new(mr.outputs['Color'],blend.inputs[2]);l.new(blend.outputs['Color'],bs.inputs['Base Color'])
    return m
AF=[]
for i in range(11):
    v=i/10; k=(i%2)*.065
    AF.append(material('Collagen lamella %02d'%i,(.15+.09*v+k,.075+.07*v+k,.052+.06*v),(.57+.16*v,.38+.18*v,.28+.14*v),.55,.09,22,'fiber'))
core_mat=material('Hydrated nucleus pulposus',(.023,.12,.135),(.18,.43,.43),.40,.16,14,'gel')
epmat=material('Hyaline cartilage',(.19,.32,.31),(.49,.64,.58),.52,.12,23)
boneouter=material('Cortical bone',(.20,.115,.065),(.72,.57,.37),.52,.055,19)
boneinside=material('Trabecular bone',(.31,.19,.115),(.78,.61,.43),.60,.02,17,'bone')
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
def band_point(a,r,v,h,zc,kind='disc',bulge=.055):
    bul=1+bulge*sin(pi*v)
    if kind=='bone':
        bul+=.014*sin(a*17+v*8)+.007*cos(a*29-v*11)
    elif kind=='disc':
        bul+=.004*sin(a*24+v*4)+.002*sin(a*49-v*12)
    z=zc+(v-.5)*h + .023*cos(a)*r + .009*sin(4*a)*r + .012*(1-r)*(2*v-1)
    if kind=='bone':z+=.008*sin(a*26+v*6)*r
    return pnt(a,r*bul,z)
def band(name,r0,r1,h,zc,cut,mat,kind='disc',nu=124,bulge=.055):
    a0=pi*.32 if cut else 0;a1=2*pi-a0
    def pos(u,r,v):
        return band_point(a0+(a1-a0)*u,r,v,h,zc,kind,bulge)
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
# Tissue-scale cellular detail: cells are deliberately enlarged for visibility.
# Instead of free-floating spheres, their sectioned profiles sit within the exposed matrix.
from mathutils import Matrix
import bmesh
def cell_material(name, color, roughness=.44, sub=.10):
    m=bpy.data.materials.new(name);m.use_nodes=True
    b=m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*color,1)
    b.inputs['Roughness'].default_value=roughness
    b.inputs['Subsurface Weight'].default_value=sub
    b.inputs['Coat Weight'].default_value=.025
    return m
cell_mats={
    'np_halo':cell_material('NP pericellular matrix',(.075,.25,.24),.62,.13),
    'np_body':cell_material('NP cell cytoplasm',(.16,.39,.32),.50,.13),
    'np_nucleus':cell_material('NP cell nucleus',(.058,.025,.09),.52,.02),
    'af_body':cell_material('AF elongated cell cytoplasm',(.40,.19,.15),.61,.08),
    'af_nucleus':cell_material('AF spindle nucleus',(.085,.022,.075),.57,.02),
    'ep_halo':cell_material('Endplate chondrocyte lacunar matrix',(.27,.40,.33),.63,.12),
    'ep_body':cell_material('Endplate chondrocyte cytoplasm',(.20,.36,.28),.54,.11),
    'ep_nucleus':cell_material('Endplate chondrocyte nucleus',(.085,.035,.125),.50,.02)
}
cell_meshes={}
for key,mat in cell_mats.items():
    bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=18,v_segments=12,radius=1)
    for vert in bm.verts:
        p=vert.co; f=1+.045*sin(p.x*7+p.y*4)*cos(p.z*7)+.017*sin(p.y*13-p.x*8)
        p*=f
    me=bpy.data.meshes.new(key);bm.to_mesh(me);bm.free();me.materials.append(mat)
    for poly in me.polygons:poly.use_smooth=True
    cell_meshes[key]=me

def cellular_shape(key,center,n,t,scales,obs,offset):
    n=Vector(n).normalized();t=Vector(t);t=(t-n*t.dot(n)).normalized()
    if t.length<.001:t=n.cross(Vector((0,1,0))).normalized()
    v=n.cross(t).normalized()
    ob=bpy.data.objects.new(key,cell_meshes[key]);bpy.context.collection.objects.link(ob)
    ob.location=center;ob.rotation_euler=Matrix((t,v,n)).transposed().to_euler();ob.scale=scales
    obs.append((ob,offset));return ob

def embedded_cell(key,p,n,t,length,width,obs,offset=0):
    p=Vector(p);n=Vector(n).normalized();t=Vector(t).normalized()
    if key in ('np','ep'):
        # Pericellular matrix surrounding the round or ovoid cell, nearly flush with the tissue.
        cellular_shape(key+'_halo',p-n*.001,n,t,(length*1.20,width*1.24,.0045),obs,offset)
    cellular_shape(key+'_body',p+n*.0038,n,t,(length,width,.008 if key!='af' else .0055),obs,offset)
    # The nucleus is slightly eccentric and rests within the cytoplasmic profile.
    eccentric=random.uniform(-.15,.15)*length
    cellular_shape(key+'_nucleus',p+n*.009+t*eccentric,n,t,(length*(.53 if key=='af' else .45),width*.48,.0048 if key!='af' else .0033),obs,offset)

def gel(u,v):
    a=2*pi*u;ph=.002+(pi-.004)*v;r=.565*(sin(ph)**.49)
    z=.268*(1 if cos(ph)>=0 else -1)*abs(cos(ph))**.49
    x,y=xy(a,r*(1+.012*sin(7*a)*sin(ph)));return (x,y+.06,z+.009*sin(3*a)*r)
def np_cells(obs):
    # Sparse, rounded and occasionally paired cells on the exposed hydrated matrix.
    placed=[]
    for k in range(28):
        for attempt in range(100):
            a=random.uniform(-1.1,1.1);v=random.uniform(.23,.77)
            u=(a/(2*pi))%1; p=Vector(gel(u,v))
            if all((p-other).length>.065 for other in placed):break
        else:continue
        placed.append(p)
        tangent=Vector(gel((u+.0007)%1,v))-Vector(gel((u-.0007)%1,v))
        dip=Vector(gel(u,v+.0008))-Vector(gel(u,v-.0008))
        n=tangent.cross(dip).normalized()
        if n.dot(Vector((p.x,p.y-.06,p.z)))<0:n=-n
        size=random.uniform(.025,.040)
        embedded_cell('np',p,n,tangent,size,size*random.uniform(.73,.99),obs)
def af_cells(obs):
    # Elongated, directionally oriented cells distributed between collagen lamellae.
    for side in (-1,1):
        a=side*pi*.32
        radial=Vector(pnt(a,1,0));radial.normalize()
        dp=Vector(pnt(a+.001,1,0))-Vector(pnt(a-.001,1,0))
        n=dp.normalized()*(-side)
        for i in range(11):
            h=.53+.012*cos(i)
            positions=[]
            for _ in range(random.choices([1,2,3],[.25,.56,.19])[0]):
                for attempt in range(30):
                    vv=random.uniform(.12,.88)
                    if all(abs(vv-pv)>.17 for pv in positions):positions.append(vv);break
            for v in positions:
                r=.53+(i+.5)*.47/11+random.uniform(-.008,.008)
                p=band_point(a,r,v,h,0)
                t=Vector((0,0,1))*.78+radial*((-1 if i%2 else 1)*.62)
                ld=random.uniform(.029,.043); wd=random.uniform(.011,.0145)
                embedded_cell('af',p,n,t,ld,wd,obs)
def ep_cells(obs,sign,cut):
    # Chondrocytes in lacuna-like pericellular profiles on the disc-facing cartilage.
    # During the exploded view, cells stay attached to their cartilage plate.
    placed=[]
    is_cut=cut and sign>0
    for k in range(33):
        for attempt in range(100):
            a=random.uniform(pi*.32,2*pi-pi*.32) if is_cut else random.uniform(-pi,pi)
            r=random.uniform(.21,.93)
            p=Vector(band_point(a,r,1 if sign<0 else 0,.075,sign*.304,'plate',.018))
            if all((p-q).length>.105 for q in placed):break
        else:continue
        placed.append(p);n=Vector((0,0,-sign));t=Vector((cos(a),sin(a),0))
        sz=random.uniform(.025,.037)
        embedded_cell('ep',p,n,t,sz,sz*random.uniform(.72,1),obs,sign*.26)
    if is_cut:
        for side in (-1,1):
            a=side*pi*.32
            dp=Vector(pnt(a+.001,1,0))-Vector(pnt(a-.001,1,0))
            n=dp.normalized()*(-side);t=Vector(pnt(a,1,0)).normalized()
            for r in (.27,.45,.62,.78,.90):
                p=band_point(a,r,.5,.075,sign*.304,'plate',.018)
                embedded_cell('ep',p,n,t,.022,.014,obs,sign*.26)

def build(cut):
    obs=[]
    for i in range(11):
        r0=.53+i*.47/11;r1=.53+(i+1)*.47/11
        ob=band('Annular lamella %02d'%i,r0+.0015,r1-.0015,.53+.012*cos(i),0,cut,AF[i],nu=100)
        obs.append((ob,0))
    # NP with a rounded, broad, hydrated core that fills the central cavity.
    ob=make_surface('Nucleus pulposus',[(gel,0,64,False)],[core_mat],132)
    import bmesh
    bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
    obs.append((ob,0))
    if cut:
        np_cells(obs);af_cells(obs)
    for sign in [-1,1]:
        istop=sign>0;is_cut=cut and istop
        ob=band('Cartilage endplate',0,1.005,.075,sign*.304,is_cut,epmat,'plate',140,.018)
        obs.append((ob,sign*.26))
        if cut:ep_cells(obs,sign,cut)
        # Vertebral body stumps, not complete vertebrae. Contoured cortical boundary and porous cut surface.
        ob=band('Vertebral body',0,1.055,.29,sign*.495,is_cut,boneouter,'bone',152,.035)
        obs.append((ob,sign*.56))
    return obs
def area(name,location,power,color,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=location;o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
area('Large key',(-3.8,-4.2,5.6),600,(1,.88,.72),4.0)
area('Cyan rim',(3.6,2.4,3),625,(.44,.75,1),3.0)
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
