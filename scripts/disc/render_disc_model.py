import bpy, math, random, os, sys, json
from mathutils import Vector
from math import sin,cos,pi,sqrt
random.seed(721)
# Optional illustrative degeneration level (0=healthy, 4=advanced).
GRADE=int(os.environ.get('DISC_IDD_GRADE','0'))
assert 0<=GRADE<=4
D=GRADE/4
COLOR_D=min(1,D*1.65)
HEIGHT=1-.37*D
# Optional low-variance profile for clean turntable exports. Default scene remains unchanged.
CLEAN=os.environ.get('DISC_RENDER_LOW_NOISE')=='1'
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.samples=int(os.environ.get('DISC_RENDER_SAMPLES','64'));S.cycles.use_denoising=os.environ.get('DISC_RENDER_DENOISE','1')!='0';S.cycles.max_bounces=10;S.cycles.transmission_bounces=7;S.cycles.transparent_max_bounces=12
# Use adaptive sampling to concentrate the ray budget on high-variance translucent tissue.
S.cycles.use_adaptive_sampling=True;
S.cycles.adaptive_threshold=float(os.environ.get('DISC_RENDER_NOISE','0.045' if CLEAN else '0.02'));S.cycles.adaptive_min_samples=min(8,S.cycles.samples)
if CLEAN:
    S.cycles.diffuse_bounces=1;S.cycles.glossy_bounces=2;S.cycles.transmission_bounces=3;S.cycles.max_bounces=6;S.cycles.sample_clamp_indirect=2.0;S.cycles.use_light_tree=True
if os.environ.get('DISC_RENDER_DETAIL')=='1':
    S.cycles.diffuse_bounces=2;S.cycles.glossy_bounces=3;S.cycles.sample_clamp_indirect=3.0
S.render.resolution_x=int(os.environ.get('DISC_RENDER_WIDTH','600'));S.render.resolution_y=round(S.render.resolution_x*.75);S.render.resolution_percentage=100
S.render.film_transparent=True;S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
S.render.threads_mode='FIXED';S.render.threads=int(os.environ.get('DISC_RENDER_THREADS','8'))
S.view_settings.view_transform='AgX'
S.world.color=(.055,.071,.084)
def material(name,c1,c2,rough=.48,sub=.05,scale=15,kind='tissue'):
    m=bpy.data.materials.new(name);m.use_nodes=True
    n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Subsurface Weight'].default_value=sub*(.25 if CLEAN else 1);bs.inputs['Subsurface Radius'].default_value=(1,.45,.23)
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
        mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.67;l.new(ramp.outputs['Color'],mix.inputs[1]);l.new(pores.outputs['Color'],mix.inputs[2]);l.new(mix.outputs['Color'],bs.inputs['Base Color'])
        bump2=n.new('ShaderNodeBump');bump2.inputs['Strength'].default_value=.53;bump2.inputs['Distance'].default_value=.047;l.new(pores.outputs['Color'],bump2.inputs['Height']);l.new(bump.outputs['Normal'],bump2.inputs['Normal']);l.new(bump2.outputs['Normal'],bs.inputs['Normal'])
    if kind=='gel':
        bs.inputs['Coat Weight'].default_value=.65;bs.inputs['Coat Roughness'].default_value=.085;bs.inputs['Subsurface Weight'].default_value=.025;bs.inputs['Transmission Weight'].default_value=.16;bs.inputs['IOR'].default_value=1.34;bs.inputs['Roughness'].default_value=.10
        bump.inputs['Strength'].default_value=.10;bump.inputs['Distance'].default_value=.009
        # Subtle reticular matrix microtexture, not vascular structures.
        matrix=n.new('ShaderNodeTexVoronoi');matrix.feature='DISTANCE_TO_EDGE';matrix.inputs['Scale'].default_value=17
        l.new(tc.outputs['Object'],matrix.inputs['Vector'])
        mr=n.new('ShaderNodeValToRGB');mr.color_ramp.elements[0].position=.018;mr.color_ramp.elements[0].color=(.38,.65,.61,1);mr.color_ramp.elements[1].position=.105;mr.color_ramp.elements[1].color=(.88,.97,.93,1)
        l.new(matrix.outputs['Distance'],mr.inputs[0])
        blend=n.new('ShaderNodeMixRGB');blend.blend_type='MULTIPLY';blend.inputs[0].default_value=.10;l.new(ramp.outputs['Color'],blend.inputs[1]);l.new(mr.outputs['Color'],blend.inputs[2]);l.new(blend.outputs['Color'],bs.inputs['Base Color'])
        # A clear, forward-scattering gel approximation makes embedded cells visible
        # at the turntable's tissue-scale resolution instead of obscuring them through
        # multiple strongly refracting surfaces. The glossy surface stays wet.
        clear=n.new('ShaderNodeBsdfTransparent');clear.inputs['Color'].default_value=(.94,.98-.12*D,.96-.16*D,1)
        optical=n.new('ShaderNodeMixShader')
        # Fresnel-weighted transparency retains the wet rim and reveals the matrix interior.
        fres=n.new('ShaderNodeFresnel');fres.inputs['IOR'].default_value=1.34
        edge=n.new('ShaderNodeMath');edge.operation='MULTIPLY_ADD';edge.inputs[1].default_value=-.12;edge.inputs[2].default_value=.66-.44*D;edge.use_clamp=True
        l.new(fres.outputs[0],edge.inputs[0]);l.new(edge.outputs[0],optical.inputs[0])
        l.new(bs.outputs[0],optical.inputs[1]);l.new(clear.outputs[0],optical.inputs[2]);l.new(optical.outputs[0],n.get('Material Output').inputs['Surface'])
    if kind=='cortex':
        # Dense mineralized cortical shell: finer relief, ivory rather than marrow-colored.
        bump.inputs['Strength'].default_value=.17;bump.inputs['Distance'].default_value=.025
    return m
AF=[]
for i in range(11):
    v=i/10; k=(i%2)*.065
    AF.append(material('Collagen lamella %02d'%i,(.15+.09*v+k,.075+.07*v+k,.052+.06*v),(.57+.16*v,.38+.18*v,.28+.14*v),.55,.09,22,'fiber'))
core_mat=material('Hydrated nucleus pulposus' if not GRADE else 'Fibrotic nucleus pulposus',tuple(a*(1-COLOR_D)+b*COLOR_D for a,b in zip((.56,.77,.74),(.16,.037,.01))),tuple(a*(1-COLOR_D)+b*COLOR_D for a,b in zip((.75,.94,.87),(.50,.17,.038))),.125+.38*D,.025,10+12*D,'gel')
if GRADE>=2:
    bs=core_mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Specular IOR Level'].default_value=.17
    bs.inputs['Roughness'].default_value=.18+.24*D
epmat=material('Hyaline cartilage',(.19,.32,.31),(.49,.64,.58),.52,.12,23)
boneouter=material('Dense cortical bone shell',(.48,.35,.22),(.87,.78,.59),.40,.04,18,'cortex')
boneinside=material('Trabecular bone',(.29,.16,.10),(.68,.48,.30),.63,.02,17,'bone')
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
        bul+=D*(.022*sin(a*15+v*8+r*18)+.015*sin(a*29-v*9+r*16))
    z=zc+(v-.5)*h + .023*cos(a)*r + .009*sin(4*a)*r + .012*(1-r)*(2*v-1)
    if kind=='bone':z+=.008*sin(a*26+v*6)*r
    if kind=='plate':z+=D*(.014*sin(a*12+r*17)+.009*cos(a*23-r*12))
    return pnt(a,r*bul,z)
def band(name,r0,r1,h,zc,cut,mat,kind='disc',nu=124,bulge=.055):
    a0=pi*.32 if cut else 0;a1=2*pi-a0
    def pos(u,r,v):
        return band_point(a0+(a1-a0)*u,r,v,h,zc,kind,bulge)
    # Geometry orientation checked with recalculated normals after mesh creation.
    fun=[(lambda u,v:pos(u,r1,v),0,17,False)]
    if r0>0:fun.append((lambda u,v:pos(u,r0,v),0,12,True))
    fun += [(lambda u,v:pos(u,r0+(r1-r0)*v,1),0,13,False),(lambda u,v:pos(u,r0+(r1-r0)*v,0),0,13,True)]
    if cut:
        for edge in [0,1]:
            fun.append((lambda u,v,e=edge:pos(e,r0+(r1-r0)*u,v),0,15,edge==1))
    ob=make_surface(name,fun,[mat],nu)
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
    b.inputs['Subsurface Weight'].default_value=sub*(.25 if CLEAN else 1)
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

# Cells within the gel volume, with optically transmissive cytoplasm and dark nuclei.
for key,trans,rough in [('np_halo',.65,.21),('np_body',.26,.28)]:
    bs=cell_mats[key].node_tree.nodes.get('Principled BSDF')
    bs.inputs['Transmission Weight'].default_value=trans
    bs.inputs['IOR'].default_value=1.38
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Base Color'].default_value=(.73,.79,.75,1) if key=='np_halo' else (.53,.25,.39,1)
cell_mats['np_nucleus'].node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.085,.020,.075,1)
npbody=cell_mats['np_body'];n=npbody.node_tree.nodes;l=npbody.node_tree.links;bs=n.get('Principled BSDF')
bs.inputs['Transmission Weight'].default_value=.08;bs.inputs['Coat Weight'].default_value=0;bs.inputs['Specular IOR Level'].default_value=.20
clear=n.new('ShaderNodeBsdfTransparent');clear.inputs['Color'].default_value=(.91,.86,.91,1)
mix=n.new('ShaderNodeMixShader');mix.inputs[0].default_value=.51;l.new(bs.outputs[0],mix.inputs[1]);l.new(clear.outputs[0],mix.inputs[2]);l.new(mix.outputs[0],n.get('Material Output').inputs['Surface'])

def np_cells(obs):
    placed=[]
    # Three-dimensional distribution throughout the space enclosed by the inner lamella.
    for k in range(round(49*(1-.78*D))):
        for attempt in range(150):
            a=random.uniform(-.90,.90) if k<15 else random.uniform(-pi,pi);r=random.uniform(.39,.47) if k<15 else .475*sqrt(random.random());z=random.uniform(-.207,.207)
            x,y=xy(a,r);p=Vector((x,y,z))
            if all((p-other).length>.071 for other in placed):break
        else:continue
        placed.append(p)
        size=random.uniform(.035,.052)
        n=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1))).normalized()
        t=Vector((0,1,0));q=random.uniform(.72,1.0);d=random.uniform(.77,1.10)
        cellular_shape('np_body',p,n,t,(size,size*q,size*d),obs,0)
        eccentric=n*size*.16+t*size*.10
        cellular_shape('np_nucleus',p+eccentric,n,t,(size*.58,size*q*.58,size*d*.60),obs,0)

# Vertebral blood vessels form paired arteriolar/venular branches and fine loops
# on the marrow side of the cartilage-bone interface. The exposed cross sections
# reveal the vessels; none extend into the adult disc or cartilaginous endplates.
arterial=cell_material('Arteriolar vessels',(.35,.018,.024),.38,.05)
venous=cell_material('Venular vessels',(.18,.018,.040),.42,.05)
capillary=cell_material('Endplate capillary loops',(.43,.039,.044),.43,.03)
BONE_H=.37
BONE_C=.533
vascular_links=[]
vascular_tips={}
def tube(name,points,radii,mat,obs,delta):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=7
    cu.bevel_depth=1;cu.bevel_resolution=3;cu.use_fill_caps=True
    sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
    # Illustrative loss of calibre at the normal vertebral microvascular bed.
    # Pathological ingrowth is a separate mechanism, not scaled with supply.
    vascular_scale=1.0
    if name=='Marrow vessel' or name.startswith(('Connected vascular arterial','Connected vascular venous')):
        vascular_scale=1-.18*D
    elif name in ('Terminal branch','Capillary bed loop','Capillary anastomosis') or name.startswith('Connected vascular capillary'):
        vascular_scale=1-.30*D
    for bp,co,r in zip(sp.bezier_points,points,radii):
        bp.co=co;bp.radius=r*vascular_scale;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
    ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);cu.materials.append(mat)
    obs.append((ob,delta))
    return ob
def vascular_link(name,points,radii,mat,obs,delta,side,sign,kind):
    ob=tube('Connected vascular '+name,points,radii,mat,obs,delta)
    vascular_links.append((ob,side,sign,kind))
    return ob
def vasculature(obs,sign):
    # Both exposed radial section planes. Capillary loops lie immediately next to
    # the osseous endplate; terminal vessel tips never cross its cartilage border.
    for side in (-1,1):
        a=side*pi*.32
        tangent=(Vector(pnt(a+.001,1,0))-Vector(pnt(a-.001,1,0))).normalized()
        outward=tangent*(-side)
        def co(r,depth,raise_=0):
            v=depth if sign>0 else 1-depth
            p=Vector(band_point(a,r,v,BONE_H,sign*BONE_C,'bone',.035))
            return p+outward*raise_
        # Original terminal paths stay bit-for-bit reproducible; the new
        # connected marrow trunks share their exact roots and do not consume RNG.
        roots={False:[],True:[]};beds=[]
        for j,center in enumerate((.19,.49,.78)):
            jitter=random.uniform(-.045,.045);center+=jitter
            for vein in (False,True):
                shift=.033 if vein else -.033
                base=center+shift
                mat=venous if vein else arterial
                lean=random.uniform(-.06,.065);bend=random.uniform(-.035,.038);depth=random.uniform(.85,.97)
                root=co(base+lean,depth,.001);roots[vein].append((center,root))
                tube('Marrow vessel',[root,co(base+bend,.70,.002),co(base+lean*.30,.49,.003),co(base,.36,.003)],[.014,.012,.009,.007],mat,obs,sign*.56)
                for k in (-1,0,1):
                    end=center+k*.082+shift*.40
                    tube('Terminal branch',[co(base,.37,.003),co(base+(end-base)*.58,.25,.002),co(end,.13,.001)],[.007,.005,.0038],mat,obs,sign*.56)
            bed=[]
            for k in (-1,0,1):
                middle=center+k*.082
                pts=[co(middle-.014,.13,.001),co(middle-.020,.060,.002),co(middle+random.uniform(-.006,.007),random.uniform(.018,.032),.003),co(middle+.019,.055,.002),co(middle+.014,.13,.001)]
                tube('Capillary bed loop',pts,[.0050,.0048,.0043,.0048,.0050],capillary,obs,sign*.56)
                bed.append((middle,pts))
            beds.append(bed)
            # Fine anastomotic connectors close to the marrow/endplate boundary.
            for k in (-1,0):
                left=center+k*.082;right=left+.082
                tube('Capillary anastomosis',[co(left+.018,.075,.001),co((left+right)/2,.047,.001),co(right-.018,.075,.001)],[.0041,.0037,.0041],capillary,obs,sign*.56)
        # Feed and return trunks connect each previously isolated branch tree.
        # A modest depth separation and irregular contour preserve the
        # distinction between arterial inflow and venous drainage.
        for vein,items in roots.items():
            mat=venous if vein else arterial;kind='venous' if vein else 'arterial'
            # Follow the actual proximal stem positions rather than an abstract
            # line across the cut surface. Keep both trunks in cancellous bone.
            level=.76 if vein else .89
            stations=[co(c+(.038 if vein else -.035),level+.065*sin(i*2.2+side+.8*int(vein)),-.002) for i,(c,_) in enumerate(items)]
            for i,((c,r),station) in enumerate(zip(items,stations)):
                vascular_link(kind+' feeder',[r,r.lerp(station,.48)-outward*.002,station],[.014,.012,.012],mat,obs,sign*.56,side,sign,kind)
            for i in range(len(stations)-1):
                left,right=items[i][0],items[i+1][0]
                # A gently meandering intramedullary path, not parallel
                # straight pipes. The ends retain exactly shared branch nodes.
                a1=left+(right-left)*.31;a2=left+(right-left)*.69
                bend=.066*sin(i*1.8+side+.8*int(vein))
                vascular_link(kind+' marrow trunk',[stations[i],co(a1,level+bend,-.004),co(a2,level-.055*sin(i+1.1+int(vein)),-.004),stations[i+1]],[.0135,.0117,.0122,.0135],mat,obs,sign*.56,side,sign,kind)
        # Connect neighbouring capillary beds near the osseous interface.
        # In the illustrative late stages, retain sparse fine channels rather
        # than implying a universal increase of normal endplate vascularity.
        for i in range(len(beds)-1):
            if GRADE>=3 and i==1:continue
            left,lp=beds[i][-1];right,rp=beds[i+1][0]
            radius=.0042*(1-.24*D)
            vascular_link('capillary interbed',[lp[3],co((left+right)/2,.095+.015*i,-.001),rp[1]],[radius,radius*.85,radius],capillary,obs,sign*.56,side,sign,'capillary')
        vascular_tips[(sign,side)]=[(middle,pts[4]) for bed in beds for middle,pts in bed]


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
    is_cut=cut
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
    # Watertight NP fills the complete central cavity to both cartilage endplates.
    # It shares the inner AF's axial contour with a slight overlap to avoid a false gap.
    ob=band('Hydrogel nucleus pulposus',0,.534,.544,0,False,core_mat,'disc',144,.055)
    obs.append((ob,0))
    if cut:
        np_cells(obs);af_cells(obs)
        if GRADE>=2:
            # Sparse visible cell profiles in the exposed fibrotic matrix.
            for j in range(9-GRADE):
                a=-.68+1.36*(j+.5)/(9-GRADE)
                p=Vector(band_point(a,.534,.31+.38*((j*3)%7)/6,.544,0))
                n=Vector((p.x,p.y,0)).normalized()
                embedded_cell('np',p,n,Vector((0,0,1)),.03,.026,obs)

    for sign in [-1,1]:
        is_cut=cut
        ob=band('Cartilage endplate',0,1.005,.075,sign*.304,is_cut,epmat,'plate',140,.018)
        obs.append((ob,sign*.26))
        if cut:ep_cells(obs,sign,cut)
        # Separate dense lateral cortical wall surrounding the trabecular core.
        # Cortex and interior share axial and angular boundaries, avoiding a visible gap.
        ob=band('Vertebral cancellous marrow core',0,1.005,BONE_H,sign*BONE_C,cut,boneinside,'bone',152,.035)
        obs.append((ob,sign*.56))
        cortex=band('Lateral cortical shell',1.005,1.055,BONE_H,sign*BONE_C,cut,boneouter,'bone',152,.035)
        obs.append((cortex,sign*.56))
        if cut:vasculature(obs,sign)
    ingrowth_roots=[]
    if GRADE:
        # Conceptual focal defects and neovascular ingrowth, not universal features.
        for sign in (-1,1):
            for j in range(GRADE-1):
                a=(-1 if j%2 else 1)*pi*.32
                r=.69+.07*j
                outward=Vector((cos(a),sin(a),0))*(-1 if a>0 else 1)
                def v(z,rr):
                    return Vector(pnt(a,rr,z))+outward*.008
                root=v(sign*.41,r)
                tube('Focal vascular ingrowth',[root,v(sign*.30,r),v(sign*(.26-.027*GRADE),r-.055),v(sign*(.19-.018*GRADE),r-.09)],[.011,.009,.006,.003],arterial,obs,0)
                ingrowth_roots.append((sign,-1 if a<0 else 1,r,root))
                tube('Endplate fissure',[v(sign*.343,r-.025),v(sign*.31,r),v(sign*.265,r+.024)],[.012,.017,.009],boneinside,obs,0)
        # Compress the disc and move both vertebral bodies and endplates inward coherently.
        for ob,delta in obs:
            if delta==0:
                ob.location.z*=HEIGHT
                ob.scale.z*=HEIGHT
            else:
                ob.location.z-=math.copysign(.27*(1-HEIGHT),delta)
        # Both endpoints must be in the final compressed coordinate system:
        # bone translates, disc/ingrowth shortens. Bridge only the representative
        # focal pathological vessels and never healthy cartilage.
        if cut:
            for sign,side,r,root in ingrowth_roots:
                tips=vascular_tips.get((sign,side),[])
                if not tips:continue
                _,p=min(tips,key=lambda item:abs(item[0]-r))
                start=p.copy();start.z-=sign*.27*(1-HEIGHT)
                end=root.copy();end.z*=HEIGHT
                vascular_link('focal pathological feeder',[start,start.lerp(end,.47),end],[.0045,.006,.0105],arterial,obs,0,side,sign,'ingrowth')
    return obs
def area(name,location,power,color,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=location;o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
area('Large key',(-3.8,-4.2,5.6),600,(1,.88,.72),4.0)
area('Cyan rim',(3.6,2.4,3),625,(.44,.75,1),3.0)
area('Front softbox',(1,-5,1),160,(.72,.88,1),3.0)
area('Soft lower rim',(-3,1,-3),250,(.65,.87,.9),3.0)
area('Wet surface highlight',(-2.5,-4.3,2.0),100,(.84,.97,1),1.3)
camd=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',camd);bpy.context.collection.objects.link(cam);S.camera=cam
camd.type='ORTHO';camd.ortho_scale=3.95
def position(angle,view):
    # Turntable around axial axis, at a modest elevation for clear tissue cross-sections.
    theta=angle+pi*.10;cam.location=(6*sin(theta),-6*cos(theta),2.5 if view!='exploded' else 2.48);cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
    camd.ortho_scale=3.90 if view!='exploded' else 5.10
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['preview']
mode=args[0];dest=os.path.abspath(os.environ.get('DISC_RENDER_DIR','disc-render-frames'));os.makedirs(dest,exist_ok=True)
if mode=='vascular-links':
    # Export only the added geometrically connected curves. Existing baked
    # anatomy and cell textures remain unchanged; coordinates match the camera.
    from mathutils.geometry import interpolate_bezier
    obs=build(True);bpy.context.view_layer.update()
    curves=[]
    for ob,side,sign,kind in vascular_links:
        sp=ob.data.splines[0].bezier_points
        points=[]
        for i in range(len(sp)-1):
            a,b=sp[i],sp[i+1]
            for j,p in enumerate(interpolate_bezier(a.co,a.handle_right,b.handle_left,b.co,7)):
                if i and j==0:continue
                q=ob.matrix_world@(a.co if j==0 else b.co if j==6 else p)
                radius=(a.radius+(b.radius-a.radius)*j/6)
                points.append([round(q.x,5),round(q.y,5),round(q.z,5),round(radius,5)])
        a=side*pi*.32
        outward=(Vector(pnt(a+.001,1,0))-Vector(pnt(a-.001,1,0))).normalized()*(-side)
        curves.append({'side':side,'sign':sign,'kind':kind,'normal':[round(v,5) for v in outward],'points':points})
    # Offline depth visibility from the original 3D anatomical surfaces. Normal
    # facing alone is insufficient: the opposite vertebral wall / annulus may
    # occlude a front-facing cut plane. Test centreline segments conservatively
    # against the true anatomy for assembled and separated poses.
    from mathutils.bvhtree import BVHTree
    surfaces=[(ob,delta) for ob,delta in obs if ob.name.startswith(('Annular lamella','Hydrogel nucleus pulposus','Cartilage endplate','Vertebral cancellous marrow core','Lateral cortical shell'))]
    def occluder(gap):
        verts=[];polys=[]
        for ob,delta in surfaces:
            offset=len(verts)
            shift=Vector((0,0,delta*gap))
            verts.extend(ob.matrix_world@v.co+shift for v in ob.data.vertices)
            polys.extend(tuple(offset+i for i in p.vertices) for p in ob.data.polygons)
        return BVHTree.FromPolygons(verts,polys,all_triangles=False)
    # 120 angle entries at 3-degree spacing. For each path segment, all three
    # locations must be unoccluded. Encode each angle as a hexadecimal bitset.
    N=120
    def mask(row,tree,angle,gap,elevation):
        theta=angle+pi*.10
        direction=Vector((6*sin(theta),-6*cos(theta),elevation)).normalized()
        if Vector(row['normal']).dot(direction)<=.025:return '0'
        if row['kind']=='ingrowth' and gap>.001:return '0'
        shift=Vector((0,0,0 if row['kind']=='ingrowth' else row['sign']*.56*gap))
        bits=0
        for i,(a,b) in enumerate(zip(row['points'],row['points'][1:])):
            p=Vector(a[:3])+shift;q=Vector(b[:3])+shift
            # A tiny forward lift covers the surface of the vessel itself, not
            # the thickness of a surrounding vertebra or disc tissue.
            lift=max(.002,min(a[3],b[3])*.7)
            if all(tree.ray_cast(v+direction*lift,direction)[0] is None for v in (p,p.lerp(q,.5),q)):
                bits|=1<<i
        return format(bits,'x')
    for name,gap,elevation in [('assembled',0,2.5),('exploded',1,2.48)]:
        tree=occluder(gap)
        for row in curves:
            row[name]=[mask(row,tree,i*2*pi/N,gap,elevation) for i in range(N)]
    # Intro only uses the forward camera; store five assembly visibility poses.
    for i in range(5):
        gap=i/4
        tree=occluder(gap)
        for row in curves:
            row.setdefault('intro',[]).append(mask(row,tree,0,gap,2.5-.02*gap))
    with open(os.path.join(dest,'vascular-'+str(GRADE)+'.json'),'w') as f:json.dump(curves,f,separators=(',',':'))
    print('Connected vascular curves:',len(curves))
elif mode=='validate':
    obs=build(True)
    gel_ob=next(ob for ob,_ in obs if ob.name.startswith('Hydrogel nucleus pulposus'))
    bm=bmesh.new();bm.from_mesh(gel_ob.data)
    assert all(e.is_manifold for e in bm.edges), 'NP geometry must be a closed volume'
    bm.free()
    cells=[ob for ob,_ in obs if ob.name.startswith('np_body')]
    assert len(cells)>=40, 'Volumetric NP cells missing'
    assert all(abs(ob.location.z)<.23 for ob in cells)
    assert max(ob.location.y for ob in cells)-min(ob.location.y for ob in cells)>.50, 'NP cells need depth distribution'
    shells=[ob for ob,_ in obs if ob.name.startswith('Lateral cortical shell')]
    assert len(shells)==2
    caps=[(ob,delta) for ob,delta in obs if ob.name.startswith('Capillary bed loop')]
    assert len(caps)==36, 'Capillary loops must be present in both vertebral bodies'
    for ob,delta in caps:
        assert all((p.co.z if delta>0 else -p.co.z)>.31 for p in ob.data.splines[0].bezier_points), 'Capillaries cannot cross into disc'
    print('Geometry validation passed: %s NP cells, %s cortical shells, %s capillary loops'%(len(cells),len(shells),len(caps)))
elif mode=='preview':
    obs=build(True);position(0,'cutaway');S.cycles.samples=32;S.render.filepath=os.path.join(dest,'preview.png');bpy.ops.render.render(write_still=True)
else:
    view=mode;n=int(args[1]) if len(args)>1 else 24;start=int(args[2]) if len(args)>2 else 0;end=int(args[3]) if len(args)>3 else n
    obs=build(view!='intact')
    if view=='exploded':
        for ob,delta in obs:
            ob.location.z+=delta
            if ob.name.startswith('Connected vascular focal pathological'):ob.hide_render=True
    if view=='assemble':
        # Keep each object's local cell/structure position, then translate tissue layers together.
        base=[(ob,ob.location.z,delta) for ob,delta in obs]
        for i in range(start,end):
            t=i/(n-1)
            for ob,z,delta in base:ob.location.z=z+delta*(1-t)
            position(0,'exploded');camd.ortho_scale=5.10-1.20*t
            cam.location.z=2.48+.02*t;cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
            S.render.filepath=os.path.join(dest,f'{view}-{i:02d}.png');bpy.ops.render.render(write_still=True)
    else:
        for i in ([int(v) for v in args[4].split(',')] if len(args)>4 else range(start,end)):
            position(2*pi*i/n,view);S.render.filepath=os.path.join(dest,f'{view}-{i:02d}.png');bpy.ops.render.render(write_still=True)


