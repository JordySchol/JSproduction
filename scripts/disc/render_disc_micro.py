"""Original illustrative 3D tissue scenes. Blender 4.3+; no imported models."""
import bpy, math, random, os, sys, json
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from math import sin, cos, pi
mode=sys.argv[sys.argv.index('--')+1]
assert mode in ('np','af','ep')
grade=int(sys.argv[sys.argv.index('--')+2]) if len(sys.argv)>sys.argv.index('--')+2 else 0
assert 0<=grade<=4
deg=grade/4
exploded=os.environ.get('MICRO_EXPLODED')=='1'
pg_detail=mode=='np' and os.environ.get('MICRO_PG_DETAIL')=='1'
assert not (exploded and pg_detail)
af_load=0. if exploded or mode!='af' else float(os.environ.get('MICRO_AF_LOAD','0'))
assert 0<=af_load<=1
af_tracks=[]
out=os.environ.get('MICRO_RENDER_DIR','micro-render-frames')
os.makedirs(out,exist_ok=True); random.seed({'np':44,'af':45,'ep':46}[mode])
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.samples=int(os.environ.get('MICRO_SAMPLES','24'));S.cycles.use_denoising=os.environ.get('MICRO_DENOISE','0')=='1'
S.cycles.use_adaptive_sampling=True;S.cycles.adaptive_threshold=.055;S.cycles.max_bounces=7;S.cycles.transparent_max_bounces=12;S.cycles.transmission_bounces=4;S.cycles.diffuse_bounces=2
S.render.resolution_x=int(os.environ.get('MICRO_WIDTH','960'));S.render.resolution_y=round(S.render.resolution_x*.75);S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA';S.render.film_transparent=True
S.render.threads_mode='FIXED';S.render.threads=int(os.environ.get('MICRO_THREADS','3'))
S.view_settings.view_transform='AgX'; S.world.color=(.07,.09,.12)
def mat(name,c,rough=.4,sub=0,trans=0,noise=0,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;b=n.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough;b.inputs['Subsurface Weight'].default_value=sub;b.inputs['Metallic'].default_value=metal
 if noise:
  tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=9;tex.inputs['Detail'].default_value=3
  bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=noise;bump.inputs['Distance'].default_value=.037;l.new(tex.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],b.inputs['Normal'])
 if trans:
  t=n.new('ShaderNodeBsdfTransparent');mix=n.new('ShaderNodeMixShader');mix.inputs[0].default_value=trans;l.new(b.outputs[0],mix.inputs[1]);l.new(t.outputs[0],mix.inputs[2]);l.new(mix.outputs[0],n.get('Material Output').inputs['Surface'])
 return m
cell=mat('Violet cytoplasm',(.48,.19,.43),.32,.08,.67 if mode=="af" else .66,.07)
progen=mat('Emerald Tie2+ cytoplasm',(.04,.62,.31),.30,.08,.64,.07)
nuc=mat('Deep violet nucleus',(.105,.024,.22),.38,.04,0,.08)
pcm=mat('Hydrated pericellular matrix',(.13,.66,.53),.21,.03,.82,.10)
tie=mat('Illustrative Tie2 surface receptors',(.10,.86,.54),.28,.02,0,0,.08)
coll2=mat('Collagen II fibrils',(.24,.58,.71),.49,.05,0,.14)
pg=mat('Proteoglycan GAG chains',(.91,.035,.32),.40,.02)
pgcore=mat('Proteoglycan core protein',(.73,.025,.25),.38,.02)
col1=[mat('Type I collagen bundle '+str(j),c,.38,.05,0,.13) for j,c in enumerate([(.66,.43,.23),(.82,.61,.34),(.59,.36,.22),(.73,.48,.26)])]
elastic=mat('Interlamellar elastic fibers',(.43,.69,.51),.45,.03)
plate=mat('Hyaline cartilage',(.16+.28*deg,.42+.08*deg,.41-.17*deg),.37+.15*deg,.12,.22,.28+.1*deg)
lacuna=mat('Chondrocyte lacuna matrix',(.19,.69,.57),.28,.06,.45,.13)
bone=mat('Mineralized trabecular bone',(.72,.58,.39),.57,.08,0,.48)
artery=mat('Capillary blood lumen',(.63,.065,.08),.28,.08,0,.08)
vein=mat('Marrow venous vessel',(.31,.045,.16),.35,.05)
gel=mat('Water-rich ECM',(.08+.42*deg,.38-.13*deg,.40-.30*deg),.24+.25*deg,.03,.83-.24*deg,.06+.18*deg)
fibrotic=mat('Fibrotic collagen I',(.60,.36,.16),.51,.04,0,.16)
mineral=mat('Focal CEP mineralization',(.81,.73,.48),.58,.03,0,.4)
scar_pcm=mat('Dense pericellular cluster matrix',(.37,.28,.35),.48,.08,.60,.18)
cleft_inner=mat('Remodelled fibrotic fissure walls',(.34,.23,.15),.69,.06,0,.26)
# Matrix density varies spatially rather than changing to a uniformly solid color.
def heterogeneity(m,base,amount,scale):
 n=m.node_tree.nodes;l=m.node_tree.links;b=n.get('Principled BSDF')
 tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=scale;tex.inputs['Detail'].default_value=3.2;tex.inputs['Roughness'].default_value=.62
 coord=n.new('ShaderNodeTexCoord');l.new(coord.outputs['Generated'],tex.inputs['Vector'])
 ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.20;ramp.color_ramp.elements[1].position=.80
 ramp.color_ramp.elements[0].color=(*(max(0,c*(1-amount)) for c in base),1)
 ramp.color_ramp.elements[1].color=(*(min(1,c*(1+amount)) for c in base),1)
 l.new(tex.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs[0],b.inputs['Base Color'])
heterogeneity(gel,(.08+.42*deg,.38-.13*deg,.40-.30*deg),.14+.21*deg,4.5)
heterogeneity(plate,(.16+.28*deg,.42+.08*deg,.41-.17*deg),.10+.21*deg,6.5)
# NP tissue has a hydrated, disordered matrix rather than AF-like lamellae.
# Several scales of continuous texture recreate wet, mottled tissue without
# adding pores, geometric fibers or a new runtime rendering pass.
def np_matrix_surface(m):
 n=m.node_tree.nodes;l=m.node_tree.links;b=n.get('Principled BSDF')
 coord=n.new('ShaderNodeTexCoord')
 def noise(name,scale,detail,roughness):
  t=n.new('ShaderNodeTexNoise');t.label=name;t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=detail;t.inputs['Roughness'].default_value=roughness
  l.new(coord.outputs['Object'],t.inputs['Vector']);return t.outputs['Fac']
 cloud=noise('Broad hydration and fibrotic mottling',2.3+deg*1.0,4.5,.66)
 medium=noise('Disordered matrix microrelief',13.5,3.4,.70)
 fine=noise('Fine ECM grain',45,2.4,.66)
 def mathnode(op,a,bval):
  node=n.new('ShaderNodeMath');node.operation=op;l.new(a,node.inputs[0])
  if isinstance(bval,(int,float)):node.inputs[1].default_value=bval
  else:l.new(bval,node.inputs[1])
  return node.outputs[0]
 color_signal=mathnode('ADD',mathnode('MULTIPLY',cloud,.72),mathnode('MULTIPLY',medium,.28))
 ramp=n.new('ShaderNodeValToRGB');ramp.label='Natural hydrated to fibrotic matrix tones'
 healthy=[(.095,.19,.18),(.27,.43,.39),(.54,.68,.61)]
 advanced=[(.20,.105,.052),(.43,.27,.14),(.70,.54,.36)]
 ramp.color_ramp.elements.new(.51)
 for e,p,c0,c1 in zip(list(ramp.color_ramp.elements),[.24,.51,.78],healthy,advanced):
  e.position=p;e.color=(*(a*(1-deg)+v*deg for a,v in zip(c0,c1)),1)
 l.new(color_signal,ramp.inputs[0]);l.new(ramp.outputs['Color'],b.inputs['Base Color'])
 # The wet tissue catches varied, broad highlights rather than looking like
 # smooth tinted glass. Fine bump overlays the larger, nonlamellar relief.
 bump=n.new('ShaderNodeBump');bump.label='Mesoscopic ECM topography';bump.inputs['Strength'].default_value=.28+.22*deg;bump.inputs['Distance'].default_value=.065+.025*deg;l.new(medium,bump.inputs['Height'])
 detail=n.new('ShaderNodeBump');detail.label='Microscopic matrix texture';detail.inputs['Strength'].default_value=.25+.10*deg;detail.inputs['Distance'].default_value=.016;l.new(fine,detail.inputs['Height']);l.new(bump.outputs['Normal'],detail.inputs['Normal']);l.new(detail.outputs['Normal'],b.inputs['Normal'])
 rough=n.new('ShaderNodeMapRange');rough.inputs['From Min'].default_value=.15;rough.inputs['From Max'].default_value=.85;rough.inputs['To Min'].default_value=.25+.16*deg;rough.inputs['To Max'].default_value=.46+.20*deg;l.new(cloud,rough.inputs['Value']);l.new(rough.outputs['Result'],b.inputs['Roughness'])
 b.inputs['Subsurface Weight'].default_value=.075-.035*deg
 b.inputs['Coat Weight'].default_value=.16*(1-deg)+.025;b.inputs['Coat Roughness'].default_value=.30+.18*deg
 # Modulate opacity spatially but retain a clear view of the cells and ECM.
 # Transparent regions are illustrative, not literal pores or MRI intensity.
 opacity=n.new('ShaderNodeMapRange');opacity.label='Spatial hydration-dependent optical clarity';opacity.inputs['From Min'].default_value=.18;opacity.inputs['From Max'].default_value=.82;opacity.inputs['To Min'].default_value=.52-.24*deg;opacity.inputs['To Max'].default_value=.84-.25*deg;l.new(cloud,opacity.inputs['Value'])
 mix=next(node for node in n if node.type=='MIX_SHADER');l.new(opacity.outputs['Result'],mix.inputs[0])
def smooth(o):
 for p in o.data.polygons:p.use_smooth=True
 return o
def sphere(name,p,scale,m,rot=None,noise=.035):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16,location=p);o=bpy.context.object;o.name=name
 for v in o.data.vertices:
  x,y,z=v.co; v.co*=1+noise*sin(7*x+4*y)*cos(8*z+2*y)
 o.scale=scale
 if rot:o.rotation_euler=rot
 o.data.materials.append(m);return smooth(o)
def slab(name,p,scale,m,bevel=.09):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.name=name;o.dimensions=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 b=o.modifiers.new('Rounded tissue edge','BEVEL');b.width=bevel;b.segments=3
 o.modifiers.new('Smooth normal','WEIGHTED_NORMAL');o.data.materials.append(m);return o
def paths(name,segments,rad,m,res=2):
 c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=1;c.bevel_depth=rad;c.bevel_resolution=res;c.use_fill_caps=True
 for pts in segments:
  sp=c.splines.new('POLY');sp.points.add(len(pts)-1)
  for point,co in zip(sp.points,pts):point.co=(*co,1)
 o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);c.materials.append(m);return o
def wave(a,b,amp=.035,phase=0,n=25):
 a,b=Vector(a),Vector(b);d=b-a;perp=d.cross(Vector((0,0,1)))
 if perp.length<.01:perp=d.cross(Vector((0,1,0)))
 perp.normalize()
 return [a+d*(i/(n-1))+perp*(amp*sin(i/(n-1)*pi*5+phase)) for i in range(n)]
def cellbody(p,sc=(.4,.34,.35),ang=0,progenitor=False,halo=True,af_spindle=True):
 p=Vector(p);rx,ry,rz=sc
 if halo:sphere('Pericellular matrix sheath',p,(rx*1.22,ry*1.23,rz*1.22),pcm,rot=(0,0,ang))
 rot=(0,-ang,0) if mode=="af" else (0,0,ang)
 body=sphere('Cell membrane and translucent cytoplasm',p,sc,progen if progenitor else cell,rot=rot,noise=.065)
 if mode=="af" and af_spindle:
  # Tapered bipolar fibroblast-like outline, aligned with the collagen lamella.
  for v in body.data.vertices:
   x=v.co.x; taper=max(.16,1-.65*abs(x)**.85)
   v.co.y*=taper;v.co.z*=taper
  d=Vector((cos(ang),0,sin(ang)));n=Vector((-sin(ang),0,cos(ang)))
  for sign in (-1,1):
   tip=p+d*rx*sign
   paths('Fine fibroblastic cell process',[[tip-d*.025*sign,tip+d*.045*sign+n*.016,tip+d*.105*sign+n*.028]],.009,cell,1)
 # Nucleus fully enclosed by cytoplasm at all cell sizes, including CEP.
 sphere('Intracellular nucleus',p+Vector((0,-ry*.16,0)),(rx*(.43 if mode=="af" else .49),ry*.53,rz*.55),nuc,rot=rot,noise=.025)
 if progenitor:
  # A subset only, receptor symbols intentionally enlarged for teaching.
  stems=[]
  for j in range(14):
   a=2*pi*j/14; q=p+Vector((rx*cos(a),ry*sin(a),rz*.16));end=q+Vector((.10*cos(a),.10*sin(a),.045));stems.append([q,end]);sphere('Tie2 receptor head',end,(.036,.036,.040),tie,noise=0)
  paths('Tie2 receptor stems',stems,.016,tie)
 return p
labels={};flows={};secretors=[];cep_stats={}
def lab(id,p):labels[id]=tuple(p)
def flow(id,points):flows.setdefault(id,[]).append([tuple(p) for p in points])
def pg_mesh(points,seed=0):
 random.seed(seed);cores=[];branches=[]
 # 1 unit ~20 um (NP/AF); HA aggregates are micrometre-scale, individual
 # aggrecan contour ~0.4 um. Render many fine aggregates, not giant molecules.
 for p in points:
  p=Vector(p);d=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1))).normalized();n=d.cross(Vector((0,0,1)))
  if n.length<.1:n=d.cross(Vector((0,1,0)))
  n.normalize();m=d.cross(n);length=random.uniform(.045,.15)
  cores.append([p-d*length/2,p+d*length/2])
  for k in range(7):
   q=p+d*((k/6-.5)*length);ang=k*2.4;v=cos(ang)*n+sin(ang)*m
   for sign in (-1,1):branches.append([q,q+v*sign*.012,q+v*sign*.020+d*.004])
 paths('Hyaluronan aggregate axis',cores,.003,pgcore,1);paths('Aggrecan aggregate branches',branches,.0018,pg,1)
# Aggrecan is itself a bottlebrush, while the aggregate is a second-order
# bottlebrush on a single, unbranched HA backbone. Structural references:
# https://pmc.ncbi.nlm.nih.gov/articles/PMC7567978/ (single-molecule HA/aggrecan mechanics)
# https://pmc.ncbi.nlm.nih.gov/articles/PMC2576360/ (G1/G2/G3 and GAG domains).
# This scene represents fragments/segments of heterogeneous aggregates, with
# selected molecular dimensions enlarged for tissue-scale visibility.
def np_pg_mesh(points,seed=0,anchor=None):
 r=random.Random(seed);ha=[];core=[];cs=[];ks=[];domains=[];links=[]
 def orthogonal(d):
  n=d.cross(Vector((0,0,1)))
  if n.length<.1:n=d.cross(Vector((0,1,0)))
  n.normalize()
  return n,d.cross(n).normalized()
 for i,point in enumerate(points):
  p=Vector(point);focal=anchor is not None and (p-Vector(anchor)).length<1e-5
  # The labelled segment is a little larger and favourably oriented; all
  # other aggregate segments have independent directions and conformations.
  d=Vector((1,.12,.31)).normalized() if focal else Vector((r.uniform(-1,1),r.uniform(-1,1),r.uniform(-1,1))).normalized()
  n,m=orthogonal(d);phase=r.random()*2*pi;phase2=r.random()*2*pi
  length=r.uniform(.19,.39)*(1-.22*deg)
  if focal:length=.53
  scale=2.6 if focal else r.uniform(.86,1.17)
  amplitude=r.uniform(.012,.047)*(1-.25*deg)
  def axis(u):
   return p+d*((u-.5)*length)+n*(amplitude*(sin(u*pi*2+phase)-sin(pi+phase)))+m*(amplitude*.62*(sin(u*pi*2.7+phase2)-sin(pi*1.35+phase2)))
  ha.append([axis(k/20) for k in range(21)])
  # Truncated segments, not molecular counts: reduced HA occupancy and
  # shorter remaining cores illustrate progressive matrix fragmentation.
  count=max(5,round(length*r.uniform(57,76)*(1-.40*deg)))
  if focal:count=24
  for k in range(count):
   u=(k+.5+r.uniform(-.23,.23))/count
   if grade>=2 and not focal and r.random()<.10+.13*deg:continue
   q=axis(u);tangent=(axis(min(1,u+.01))-axis(max(0,u-.01))).normalized()
   p1,p2=orthogonal(tangent)
   angle=k*2.399963+phase+r.uniform(-.30,.30)
   v=(cos(angle)*p1+sin(angle)*p2+tangent*r.uniform(-.22,.22)).normalized()
   normal,side=orthogonal(v)
   # The G1 domain binds HA via link protein. G2 follows an un-glycosylated
   # interglobular region, the KS-rich region precedes the longer CS brush,
   # and G3 caps the C terminus. Distal domains may be lost by cleavage.
   l=r.uniform(.020,.031)*scale*(1-.23*deg)
   if grade>=2 and not focal and r.random()<.22+.18*deg:l*=r.uniform(.48,.82)
   curve=r.uniform(-.16,.16)
   def protein(t):return q+v*(l*t)+normal*(curve*l*sin(pi*t))
   core.append([protein(j/7) for j in range(8)])
   domains.extend([(protein(.055),.0027*scale),(protein(.25),.0023*scale)])
   links.append((q+side*.0025*scale,.0021*scale))
   if l/scale>.017:domains.append((protein(.96),.0019*scale))
   # Sparse shorter KS chains near the N end, then denser longer CS chains
   # on the extended region. Curved GAGs radiate in 3D; none branch off HA.
   count_ks=10 if pg_detail else 2
   for j in range(count_ks):
    w=protein(.31+.12*(j+.5)/count_ks if pg_detail else .31+j*.065);a=angle+j*2.43
    radial=cos(a)*normal+sin(a)*side
    L=r.uniform(.0032,.0050)*scale
    ks.append([w,w+radial*L*.52+v*L*.12,w+radial*L+v*L*.28])
   count_cs=60 if pg_detail else 9 if focal else 7
   for j in range(count_cs):
    z=.43+(.47*(j+.5)/count_cs)
    w=protein(z);a=j*2.399963+angle
    radial=cos(a)*normal+sin(a)*side;cross=v.cross(radial)
    L=r.uniform(.0052,.0085)*scale*(.83+.17*sin(pi*(j+.5)/count_cs))
    cs.append([w,w+radial*L*.48+v*L*.09,w+radial*L*.80+v*L*.25+cross*L*.07,w+radial*L+v*L*.34+cross*L*.16])
 # Protein globular domains are small rounded 3D beads, all batched in one
 # mesh per material instead of thousands of Blender objects.
 def beads(name,items,material):
  if not items:return
  import bmesh
  bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2 if pg_detail else 1,radius=1)
  bm.verts.ensure_lookup_table();template=[v.co.copy() for v in bm.verts]
  bm.verts.index_update();faces=[tuple(v.index for v in f.verts) for f in bm.faces];bm.free()
  verts=[];polys=[]
  for p,radius in items:
   offset=len(verts);verts.extend(p+v*radius for v in template);polys.extend(tuple(offset+j for j in f) for f in faces)
  mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],polys);mesh.update()
  o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);mesh.materials.append(material);smooth(o)
 # Muted fuchsia and coral tones remain distinguishable from pale type-II
 # fibrils and golden type-I collagen. Soft highlights rather than neon pink.
 ha_mat=mat('HA aggregate backbone',(.70,.40,.24) if pg_detail else (.82,.08,.25),.43,.045)
 core_mat=mat('Aggrecan core protein',(.28,.055,.28) if pg_detail else (.65,.05,.22),.46,.04)
 domain_mat=mat('Aggrecan globular domains',(.72,.22,.37) if pg_detail else (.86,.19,.34),.39,.04)
 link_mat=mat('HA link protein',(.85,.54,.12) if pg_detail else (.91,.35,.46),.46,.025)
 cs_mat=mat('Chondroitin sulfate chains',(.92,.18,.38) if pg_detail else (.96,.14,.45),.52,.035)
 ks_mat=mat('Keratan sulfate chains',(.20,.37,.73) if pg_detail else (.64,.18,.49),.52,.035)
 paths('Hyaluronan filaments',ha,.0018 if pg_detail else .0030,ha_mat,1)
 paths('Aggrecan protein cores',core,.0014 if pg_detail else .00215,core_mat,1)
 paths('Aggrecan GAG chondroitin sulfate',cs,.00070 if pg_detail else .00165,cs_mat,0)
 paths('Aggrecan GAG keratan sulfate',ks,.00065 if pg_detail else .00135,ks_mat,0)
 beads('Aggrecan globular domains G1 G2 G3',domains,domain_mat)
 beads('Aggrecan link proteins',links,link_mat)
 return {'haSegments':len(ha),'aggrecanCores':len(core),'csChains':len(cs),'ksChains':len(ks),
         'globularDomains':len(domains),'linkProteins':len(links),
         'focalAnchor':anchor is not None}

np_pg_stats={}
np_fissure_stats={"separations":0,"branches":0,"bridges":0,"maxOpening":0,"depth":0}
def np_scene():
 centers=[(-1.68,-.55,.12),(.03,.35,.35),(1.50,-.35,-.02),(-.65,1.0,-.70),(1.52,1.03,-.75),(-1.2,-.5,-.93)]
 centers=centers[:[6,6,5,4,3][grade]]
 if grade>=2:centers[1]=(.46,.03,.30)
 # A rounded excised tissue block rather than a free-floating ellipsoid.
 # This is a section of the NP matrix, not the gross shape of the entire NP.
 halfz=1.22-.19*deg
 matrix=slab('Hydrated translucent extracellular matrix',(0,.15,-.16),(5.72,2.78,2*halfz),gel,bevel=.23-.06*deg)
 bpy.context.view_layer.objects.active=matrix
 bpy.ops.object.modifier_apply(modifier='Rounded tissue edge')
 bpy.ops.object.modifier_apply(modifier='Smooth normal')
 # Keep fine ECM within the cut specimen, including the ends of each fibril and
 # bottlebrush. A small inset avoids dangling strands off the rounded corners.
 def inside_np(p,margin=.09):
  x,y,z=abs(p.x),abs(p.y-.15),abs(p.z+.16)
  a,b,c=2.86-margin,1.39-margin,halfz-margin
  if x>a or y>b or z>c:return False
  r=.23
  return sum(max(0,q-(h-r))**2 for q,h in ((x,a),(y,b),(z,c)))<=r*r
 # A slightly less transparent matrix reveals the planar faces of this section.
 np_matrix_surface(gel)
 # A physiological cleft is an irregular, gently tapering matrix separation,
 # not a rectangular excision. Opposing lips differ, residual bridges remain,
 # depth varies, and the defect ends within the tissue (no missing slab).
 if grade>=2:
  import bmesh
  matrix.data.materials.append(cleft_inner)
  def fissure(x0,x1,base,slope,seed,width,depth):
   rng=random.Random(seed);count=25
   verts=[];rim=[]
   for i in range(count):
    t=i/(count-1);x=x0+(x1-x0)*t
    taper=max(.035,sin(pi*t)**.72)
    center=base+slope*(t-.5)+.052*sin(t*9+seed*.2)+.021*sin(t*26+seed)
    upper=center+width*taper*(.77+.22*sin(t*18+.7)+rng.uniform(-.13,.13))
    lower=center-width*taper*(.61+.25*cos(t*23+.1)+rng.uniform(-.13,.13))
    back=-1.24+depth*taper*(.74+.22*sin(t*12+seed))
    # The front ring intersects the cut face; the internal ring narrows and
    # changes direction independently, avoiding a prismatic saw-cut silhouette.
    verts.extend([(x,-1.31,lower),(x,-1.31,upper),(x,back,center+width*taper*.22),(x,back,center-width*taper*.16)])
    rim.append((x,-1.243,center))
   faces=[(3,2,1,0),tuple(range((count-1)*4,count*4))]
   for i in range(count-1):
    for j in range(4):faces.append((i*4+j,i*4+(j+1)%4,(i+1)*4+(j+1)%4,(i+1)*4+j))
   mesh=bpy.data.meshes.new('Tapered remodelling fissure');mesh.from_pydata(verts,[],faces);mesh.update()
   bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(mesh);bm.free()
   obj=bpy.data.objects.new('Focal fissure volume',mesh);bpy.context.collection.objects.link(obj);obj.data.materials.append(cleft_inner)
   bpy.context.view_layer.objects.active=matrix
   mod=matrix.modifiers.new('Irregular matrix separation','BOOLEAN');mod.operation='DIFFERENCE';mod.object=obj;mod.solver='EXACT';mod.material_mode='TRANSFER'
   bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(obj,do_unlink=True)
   return rim
  width=.025+.022*(grade-2);depth=.15+.055*(grade-2)
  # Separate adjacent fissures leave true intact tissue bridges; their tips
  # vary in orientation and width instead of matching a puzzle-piece edge.
  spans=[(-1.45,-.12,-.51,.10)] if grade==2 else [(-1.65,-.42,-.52,.10),(-.32,.79,-.49,-.14)]
  if grade==4:spans.append((.85,1.35,-.55,.19))
  rims=[fissure(*span,812+i*73,width*(.85+.1*i),depth) for i,span in enumerate(spans)]
  if grade>=3:rims.append(fissure(-.91,-.48,-.39,.24,291,width*.54,depth*.71))
  lab('cleft',rims[0][len(rims[0])//2])
  # Very fine remodelling fibres near the lips; the tissue bridges above are
  # geometry, not an illustrative line painted across an empty cavity.
  fine=[]
  for rim in rims:
   for k in range(3,len(rim)-3,5):
    x,y,z=rim[k];fine.append(wave((x-.055,y+.015,z-width*.92),(x+.08,y+.012,z+width*.88),.009,k,9))
  paths('Hydrated translucent extracellular fissure fibrils',fine,.0048,fibrotic,1)
  np_fissure_stats.update(separations=len(spans),branches=int(grade>=3),bridges=max(0,len(spans)-1),maxOpening=round(2*width,3),depth=round(depth,3))
 # In degenerate human discs, clusters coexist with fewer healthy isolated cells.
 # The illustrated cluster is a small local example, not a stage-specific cell count.
 if grade>=2:
  center=Vector((.36,-.57,.42-.065*deg))
  sphere('Cluster pericellular matrix sheath',center,(.50,.30,.33),scar_pcm,noise=.10)
  for k,offset in enumerate([(-.23,-.08,.04),(.20,-.08,.08),(.025,.02,-.17)][:2 if grade==2 else 3]):
   p=center+Vector(offset);cellbody(p,(.17,.135,.155),halo=False)
  lab('cluster',center+Vector((0,-.18,.065)))
 for i,p in enumerate(centers):
  size=(.48 if i in (0,2) else .34)*(1-.06*deg);is_tie=i==0 and grade<2
  cellbody(p,(size,size*.83,size*(.9-.13*deg)),progenitor=is_tie)
  if is_tie:lab('tie2',Vector(p)+Vector((0,-size*.42,size*.26)))
  if i==2:lab('cell',Vector(p)+Vector((0,-size*.43,size*.18)))
  if i<3:
   secretors.append({'center':p,'edgeX':tuple(Vector(p)+Vector((size,0,0))),'edgeZ':tuple(Vector(p)+Vector((0,0,size*(.9-.13*deg)))),'tie':is_tie})
   for k in range(8):
    a=2*pi*k/8;p0=Vector(p)+Vector((cos(a)*size,sin(a)*size*.84,.12));p1=p0+Vector((cos(a)*.20,sin(a)*.19,.05*sin(a*2)))
    paths('Cell matrix attachment',[wave(p0,p1,.009)],.004,elastic)
 fibers=[];scar=[]
 for i in range(235+grade*42):
  a=Vector((random.uniform(-2.65,2.65),random.uniform(-1.12,1.31),random.uniform(-halfz+.02,halfz-.30)))
  b=a+Vector((random.uniform(-.60,.60)*(1+.42*deg),random.uniform(-.46,.46),random.uniform(-.38,.38)))
  if inside_np(a) and inside_np(b) and all((a-Vector(c)).length>.55 and (b-Vector(c)).length>.5 for c in centers) and not (grade>=2 and abs(a.x+.33)<1.35 and a.y<.2 and abs(a.z+.56)<.15):
   (scar if i%8 < grade else fibers).append(wave(a,b,.025+.035*deg,random.random()*6,20))
 # One visible, accurately anchored collagen bundle in the foreground.
 anchor_fiber=wave((-2.30,-.91,-.39),(-1.73,-.98,-.70),.034,1.5,28)
 (scar if grade>=2 else fibers).append(anchor_fiber)
 lab('collagen',anchor_fiber[len(anchor_fiber)//2])
 paths('Fine collagen II bundle network',fibers,.004,coll2,1);paths('Fibrotic type I bundles',scar,.007+.005*deg,fibrotic,1)
 points=[]
 # Much denser HA–aggrecan aggregates, most in the matrix volume;
 # reduce abundance and hydration along the degeneration continuum.
 for i in range([1100,830,505,265,110][grade]):
  p=Vector((random.uniform(-2.65,2.65),random.uniform(-1.14,1.23),random.uniform(-halfz+.02,halfz-.30)))
  if i<[650,490,290,140,55][grade] and all((p-Vector(c)).length>.57 for c in centers) and inside_np(p,.28) and not (grade>=2 and (p.x+.6)**2+(p.z+.42)**2<.16+.35*deg):points.append(p)
 # Place a visible real HA aggregate close to the front surface for the label,
 # using its actual 3D center rather than an arbitrary anatomical coordinate.
 pg_anchor=(.74,-1.00,-.69)
 if grade<=2:
  points.append(Vector(pg_anchor));lab('aggrecan',pg_anchor)
 np_pg_stats.update(np_pg_mesh(points,109,pg_anchor if grade<=2 else None))
 # Many independently phased fluid trajectories; reduced recruitment with IDD.
 for i in range([48,37,25,14,6][grade]):
  a=i*2*pi/[48,37,25,14,6][grade]+random.uniform(-.065,.065)
  v=Vector((cos(a)*2.22,sin(a)*1.04,random.uniform(-.64,.48)))
  flow('water',[v*.64,v*.83,v*1.02])
def af_scene():
 # A magnified radial cutaway of the curved lamellar wall. Rear layers are
 # inner AF; the stepped front cut exposes the outer AF and adjacent interfaces.
 # The radial, circumferential and cellular scales are intentionally illustrative.
 rng=random.Random(450)
 basecolors=[(.34,.39,.34),(.40,.37,.28),(.49,.36,.24),(.55,.39,.26),(.60,.43,.29)]
 slabmat=[];bundlemat=[];fine=[]
 for i,base in enumerate(basecolors):
  c=tuple(v*(1-.12*deg) for v in base)
  m=mat('AF hydrated lamellar matrix '+str(i),c,.42+.14*deg,.08,.23-.13*deg,.18+.15*deg)
  heterogeneity(m,c,.19+.12*deg,6);slabmat.append(m)
  c2=tuple(min(1,v*1.32+.08) for v in base)
  bundlemat.append(mat('Aligned fascicle '+str(i),c2,.40,.05,0,.10))
  fine.append(mat('Fine fibrillar detail '+str(i),tuple(min(1,v*1.12) for v in c2),.46,.04,0,.12))
 ilm=mat('Hydrated proteoglycan-rich interlamellar matrix',(.28,.46,.38),.42,.07,.39-.13*deg,.12)
 ilm_fib=mat('Elastin and collagen VI bridges',(.25,.55,.40),.44,.04,0,.10)
 sparse=mat('Proteoglycan-rich interlamellar aggregates',(.62,.22,.40),.48,.05)
 neuro=mat('Focal nerve fascicle',(.87,.62,.18),.45,.03)
 centers=[];layer_shifts=[]
 for i in range(5):
  before=set(bpy.context.scene.objects)
  cy=1.00-i*.49;cx=(i-2)*.36;ww=5.50-i*.51;hh=3.12-i*.13
  if grade>=2 and i%2:cy-=.15*deg
  # Continuous curvature around the NP plus subtly irregular tissue surface.
  def point(x,z,depth=0):
   u=(x-cx)/(ww*.5);v=z/(hh*.5)
   zz=z+.055*sin(u*3.4+i*.7)+(.025+.065*deg)*sin(u*11+v*5+i)
   xx=x-.13*u*(abs(v)**5)+(.015+.045*deg)*sin(v*9+i)*abs(u)**5
   yy=cy+.21*(u*u-.36)+.045*sin(u*3+v*2+i*.5)+depth
   if grade>=2:yy+=.10*deg*sin(u*5+v*5+i)
   return Vector((xx,yy,zz))
  # Jagged fissure through selected lamellae; the healthy surface is manifold.
  crack_center=.32+.15*sin(i*1.6)
  def crack(z):return crack_center+.09*sin(z*5.6+i*.65)+.045*sin(z*13+i)
  crackwidth=(.035+.085*deg) if grade==2 else (.10+.12*deg)
  torn=grade>=3 and i>=2
  def bounds(z,side):
   l=cx-ww*.5+.06*sin(z*3+i);r=cx+ww*.5+.06*sin(z*3+i+.9)
   if side<0:r=min(r,crack(z)-crackwidth)
   elif side>0:l=max(l,crack(z)+crackwidth)
   return l,r
  def sheet(name,side,dep,thick,ma):
   nx,nz=34,25;verts=[];faces=[]
   for direction in (-1,1):
    for j in range(nz):
     z=(j/(nz-1)-.5)*hh
     l,r=bounds(z,side)
     for k in range(nx):
      x=l+(r-l)*k/(nx-1);verts.append(point(x,z,dep+direction*thick*.5))
   count=nx*nz
   for j in range(nz-1):
    for k in range(nx-1):
     q=j*nx+k
     faces.append((q,q+nx,q+nx+1,q+1));faces.append((q+count,q+count+1,q+nx+1+count,q+nx+count))
   edge=[*range(nx),*[j*nx+nx-1 for j in range(1,nz)],*range(count-2,count-nx-1,-1),*[j*nx for j in range(nz-2,0,-1)]]
   for a,b in zip(edge,edge[1:]+edge[:1]):faces.append((a,b,b+count,a+count))
   mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);mesh.materials.append(ma)
   smooth(o);bevel=o.modifiers.new('Soft irregular cut edge','BEVEL');bevel.width=.018;bevel.segments=2
   bevel.limit_method='ANGLE';return o
  for side in ([-1,1] if torn else [0]):sheet('Fissured curved lamella' if torn else 'Curved collagen lamella',side,0,.22,slabmat[i])
  # Slightly steeper angle towards the NP (inner AF); angle-ply sign alternates.
  angle=(1 if i%2==0 else -1)*math.radians(43-i*3.75)
  d=Vector((cos(angle),0,sin(angle)));n=Vector((-sin(angle),0,cos(angle)))
  # Parallel fascicles at several depths, with subordinate paired fibrils.
  def damaged(x,z):
   return grade>=2 and i>=2 and abs(x-crack(z))<crackwidth and (torn or abs(z)<.52+.28*deg)
  primary=[];secondary=[];short=[]
  spacing=.067
  for j in range(-65,66):
   off=j*spacing;phase=rng.uniform(0,6.28);pts=[];tails=[[],[]];track=[];segments=[]
   for k in range(112):
    t=-4.6+9.2*k/111
    p=Vector((cx,0,0))+n*off+d*t
    xx,zz=p.x,p.z
    l,r=bounds(zz,0)
    valid=l+.035<xx<r-.035 and abs(zz)<hh*.5-.035 and not damaged(xx,zz)
    if valid:
     # Spatially correlated healthy crimp; heterogeneous distortion with degeneration.
     amp=.013+.016*deg+(.035*deg if (j//5+i)%3==0 else 0)
     # Tensile recruitment straightens collagen crimp. Remaining low-frequency
     # distortion in degenerated matrix is not presumed to be reversible.
     def recruited(load):
      w=amp*(1-load*(.92-.43*deg))*sin(t*14+phase)+(.018*(1-.85*load)+.050*deg*(1-.15*load))*sin(t*3+j*.12)
      return p+n*w
     depth=-.115-.007*sin(t*11+phase)
     if i==4 and j in (-17,-9,0,9,17):
      a,b=recruited(0),recruited(1)
      track.append((point(a.x,a.z,depth),point(b.x,b.z,depth)))
     p=recruited(af_load);pt=point(p.x,p.z,depth)
     pts.append(pt)
     for ri,shift in enumerate((-.018,.018)):
      q=p+n*shift;tails[ri].append(point(q.x,q.z,-.122+.004*sin(t*7+phase)))
    else:
     if len(pts)>2:primary.append(pts);secondary.extend([a for a in tails if len(a)>2])
     if len(track)>8:segments.append(track)
     pts=[];tails=[[],[]];track=[]
   if len(pts)>2:primary.append(pts);secondary.extend([a for a in tails if len(a)>2])
   if len(track)>8:segments.append(track)
   if segments and i==4:
    seg=max(segments,key=len);af_tracks.append(seg[::2]+([seg[-1]] if len(seg)%2==0 else []))
  paths('Crimped collagen fascicles '+str(i),primary,.014+.002*deg,bundlemat[i],1)
  paths('Fine parallel fibrils '+str(i),secondary,.0045,fine[i],1)
  # Short disorganized fibers near a lesion, rather than uniformly wavy strands.
  if grade>=2 and i>=2:
   for j in range(22+grade*8):
    z=rng.uniform(-hh*.40,hh*.40);x=crack(z)+rng.choice((-1,1))*rng.uniform(crackwidth+.04,crackwidth+.29)
    a=point(x,z,-.15);b=point(x+rng.uniform(-.11,.11),z+rng.uniform(-.12,.12),-.15)
    short.append(wave(a,b,.02,rng.random()*6,7))
   paths('Frayed collagen ends '+str(i),short,.009,bundlemat[i],1)
  # Elongated outer AF cells versus more rounded fibrocartilage cells in inner AF.
  for j in range(3 if grade<3 else 2):
   z=-hh*.31+j*hh*.29
   x=cx-ww*.40+(j*ww*.25 if i==4 else .05*sin(j+i))
   p=point(x,z,-.15)
   spindle=i>=2
   sc=(.25,.072,.083) if spindle else (.16,.105,.139)
   cellbody(p,sc,angle,halo=not spindle,af_spindle=spindle)
   if i==4 and j==1:lab('cells',p)
   if i==0 and j==1:lab('innercell',p)
   flow('matrix',[p,p+d*.29,p+d*.55]);flow('signal',[p,p+n*.18,p+n*.34])
  # Interlamellar matrix is a separate, partly hydrated interface; actual
  # cross-bridges connect adjacent radial layers along the exposed left/top edge.
  if i<4:
   xleft=cx-ww*.5
   matrix=[];bridges=[];agg=[]
   for j in range(16-grade*2):
    z=-hh*.43+j*hh*.85/max(1,15-grade*2)
    a=point(xleft+.43,z,-.11);b=point(xleft+.66,z+.06,-.38)
    # Fine elastic / type VI collagen crossing the hydrated gap.
    bridges.append(wave(a,b,.024+.01*deg,j,11))
    for dz in (-.025,.03):
     matrix.append(wave(a+Vector((0,.01,dz)),b+Vector((-.04,.02,dz)),.016,j*.75,8))
    for q in range(3 if i<2 else 2):
     p=a.lerp(b,rng.uniform(.20,.85))+Vector((rng.uniform(-.06,.06),-.005,rng.uniform(-.055,.055)))
     agg.append([p,p+Vector((.030,-.012,.033)),p+Vector((.045,-.02,.013))])
   paths('Interlamellar hydrated ECM network '+str(i),matrix,.010,ilm,1)
   paths('Elastin and collagen VI cross bridges '+str(i),bridges,.013,ilm_fib,2)
   paths('Interlamellar proteoglycans '+str(i),agg,.009,sparse,1)
   if i==2:
    lab('bridges',bridges[len(bridges)//2][5]);lab('matrix',matrix[2][4])
  if i==4:
   lab('fibers',point(cx+.31,.63,-.13))
   if grade>=2:lab('fissure',point(crack(.04),.04,-.125))
   if grade>=3:
    center=point(crack(-.19)+crackwidth+.20,-.19,-.19)
    for off in [(-.105,0,.07),(.13,0,-.09)]:
     cellbody(center+Vector(off),(.125,.105,.115),angle,halo=True,af_spindle=False)
    lab('cluster',center)
    # Focal neovascularization / adjacent sensory nerve only in a damaged
    # outer-annular fissure. This is not a universal feature of advanced IDD.
    seq=[point(crack(z)+.018*sin(z*8),z,-.16) for z in [hh*.48,1.05,.78,.46,.12,-.10]]
    branch=[seq[3],point(crack(.32)-.09,.32,-.18),point(crack(.07)-.065,.07,-.18)]
    paths('Illustrative focal capillary ingrowth',[seq,branch],.019 if grade==3 else .025,artery,2)
    nervepath=[q+Vector((.05,-.018,.018*sin(k))) for k,q in enumerate(seq[:-1])]
    paths('Adjacent fine sensory nerve',[nervepath],.010,neuro,1)
    lab('ingrowth',seq[3])
  if i==0:lab('lamella',point(cx-1.66,.62,-.13))
  shift=Vector(((i-2)*.73,-(i-2)*.25,-(i-2)*.13)) if exploded else Vector((0,0,0))
  if exploded:
   for obj in set(bpy.context.scene.objects)-before:obj.location+=shift
   for key,layer in [('lamella',0),('innercell',0),('bridges',2),('matrix',2),('fibers',4),('cells',4),('fissure',4),('cluster',4),('ingrowth',4)]:
    if i==layer and key in labels:labels[key]=tuple(Vector(labels[key])+shift)
def irregular_cep(holes):
 # Continuous plate at early grades, jagged fibrotic segments separated by
 # focal full-thickness fissures at late grades. Vascular loops pass only through defects.
 if not grade:
  slab('Continuous healthy cartilage',(0,.16,.42),(5.55,2.28,.42),plate,.055)
  return
 cuts=[(-2.775,2.775)]
 for x,w in holes:
  next_cuts=[]
  for low,high in cuts:
   if low<x-w<high:
    next_cuts.extend([(low,x-w),(x+w,high)])
   else:next_cuts.append((low,high))
  cuts=next_cuts
 for j,(low,high) in enumerate(cuts):
  vertices=[];faces=[];nx=max(8,int(20*(high-low)/5.55));ny=8
  for i in range(nx+1):
   x=low+(high-low)*i/nx
   for k in range(ny+1):
    y=-.985+2.29*k/ny
    wi=.026*grade*sin(x*5.4+y*2.8)+.014*grade*cos(x*11-y*3.1)
    edge=.014*grade*sin(x*7+y*5)
    bottom=.21+wi*.50
    top=.63-.028*grade+wi
    vertices.extend([(x,y+edge,bottom),(x,y+edge,top)])
  def ix(i,k,v):return (i*(ny+1)+k)*2+v
  for i in range(nx):
   for k in range(ny):
    faces.extend([(ix(i,k,0),ix(i,k+1,0),ix(i+1,k+1,0),ix(i+1,k,0)),(ix(i,k,1),ix(i+1,k,1),ix(i+1,k+1,1),ix(i,k+1,1))])
  for i in range(nx):
   for k in (0,ny):faces.append((ix(i,k,0),ix(i+1,k,0),ix(i+1,k,1),ix(i,k,1)))
  for i in (0,nx):
   for k in range(ny):faces.append((ix(i,k,0),ix(i,k+1,0),ix(i,k+1,1),ix(i,k,1)))
  mesh=bpy.data.meshes.new('Irregular cartilage segment');mesh.from_pydata(vertices,[],faces);mesh.update();o=bpy.data.objects.new('Fibrotic, irregular endplate segment',mesh);bpy.context.collection.objects.link(o);o.data.materials.append(plate)
  bevel=o.modifiers.new('Soft irregular edges','BEVEL');bevel.width=.018;bevel.segments=2
  o.modifiers.new('Surface normals','WEIGHTED_NORMAL')

def tapered_vessel(name,points,radii,material):
 # Smooth Catmull-Rom segments with varying calibre, rendered as round
 # continuous vessel surfaces. Return samples along the same geometry.
 pts=[Vector(p) for p in points];sampled=[];rs=[]
 for i in range(len(pts)-1):
  a=pts[max(0,i-1)];b=pts[i];c=pts[i+1];d=pts[min(len(pts)-1,i+2)]
  for j in range(5):
   t=j/5
   sampled.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
   rs.append(radii[i]+(radii[i+1]-radii[i])*t)
 sampled.append(pts[-1]);rs.append(radii[-1])
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=1;cu.bevel_resolution=4;cu.use_fill_caps=True
 sp=cu.splines.new('POLY');sp.points.add(len(sampled)-1)
 for bp,q,r in zip(sp.points,sampled,rs):bp.co=(*q,1);bp.radius=r
 ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);cu.materials.append(material)
 return sampled

def ep_scene():
 # Reuse the original NP/CEP/bone orientation. Changes represent a plausible
 # sequence, not required histological findings in every patient.
 slab('NP hydrated matrix',(0,.20,1.03-.13*deg),(5.55,2.25,.80-.25*deg),gel,.15)
 for j,p in enumerate([(-1.65,-.63,1.15),(.02,-.46,1.15),(1.62,-.52,1.08),(-.7,.55,1.22),(.7,.62,1.29)][:5-grade//2]):cellbody((p[0],p[1],p[2]-.17*deg),(.20,.17,.19))
 pg_mesh([(random.uniform(-2.5,2.5),random.uniform(-.86,1.24),random.uniform(.78,1.43)) for _ in range(320-grade*60)],141)
 fibers=[wave((random.uniform(-2.5,1.6),random.uniform(-.9,1.15),random.uniform(.82,1.39)),(random.uniform(-1.5,2.5),random.uniform(-.9,1.15),random.uniform(.82,1.39)),.05,random.random()*6,20) for _ in range(34)]
 paths('NP collagen network',fibers,.005+.005*deg,coll2 if grade<2 else fibrotic)
 holes=[] if grade<3 else [(.20,.13 if grade==3 else .18)] if grade==3 else [(.20,.18),(1.38,.16)]
 irregular_cep(holes)
 if holes:lab('defect',(holes[0][0],-1.02,.43))
 if grade:
  for j in range(grade*12):
   x=-2.55+random.random()*5.1;y=(-.995 if j%2==0 else -1+random.random()*2.0);z=.28+random.random()*.24
   if not any(abs(x-c)<w+.04 for c,w in holes):
    sphere('Focal calcified cartilage',(x,y,z),(.05+.11*deg,.05+.08*deg,.035+.06*deg),mineral,noise=.25)
    if j%2==0 and 'mineral' not in labels:lab('mineral',(x,y,z))
 # Declining representative chondrocytes; distribute remaining cells throughout
 # the field rather than simply removing the rightmost column.
 count=[16,13,9,6,3][grade]
 locs=[(-2.38+j*.67+(row%2)*.13,-.985,.32+row*.19) for row in range(2) for j in range(8)]
 locs=[p for p in locs if not any(abs(p[0]-x)<w+.12 for x,w in holes)]
 selected=[locs[round(i*(len(locs)-1)/max(1,count-1))] for i in range(count)]
 for p in selected:
  if grade:p=(p[0],p[1]-.02,p[2]-.025*grade+sin(p[0]*5)*.018*grade)
  sphere('Chondrocyte lacuna',p,(.16,.075,.095),lacuna)
  cellbody((p[0],p[1]-.045,p[2]),(.103,.062,.066),halo=False)
 # Collagen becomes irregular, thickened, and fibrotic.
 cartilage_fibers=[]
 for i in range(5+grade*3):
  if grade<2:
   cartilage_fibers.append(wave((-2.65,-1.01,.27+i*.055),(2.65,-1.01,.27+i*.055),.012+.006*grade,i,55))
  else:
   x=random.uniform(-2.5,2.1);length=random.uniform(.35,1.10);z=random.uniform(.24,.53)
   cartilage_fibers.append(wave((x,-1.025,z),(min(2.65,x+length),-1.035,z+random.uniform(-.10,.07)),.025+.009*grade,i,22))
 paths('Cartilage collagen bundles',cartilage_fibers,.011+.003*deg,coll2 if grade<2 else fibrotic,1)
 # The bony endplate thickens and becomes less porous with degeneration.
 paths('Sclerosing subchondral plate struts',[wave((-2.70,-.95+j*.26,.13),(2.70,-.95+j*.26,.13),.028,j,55) for j in range(9)],.082+.050*deg,bone)
 nodes={}
 for i in range(8):
  for j in range(4):
   for k in range(3):
    nodes[i,j,k]=Vector((-2.55+i*.71+random.uniform(-.13,.13),-.85+j*.63+random.uniform(-.14,.14),-1.55+k*.77+random.uniform(-.10,.10)))
 struts=[]
 for key,p in nodes.items():
  i,j,k=key
  for q in [(i+1,j,k),(i,j+1,k),(i,j,k+1),(i+1,j,k+1),(i,j+1,k+1)]:
   if q in nodes and random.random()<(.85 if q[2]>k else .53):struts.append(wave(p,nodes[q],.055,random.random()*6,8))
 paths('Trabecular bone lattice',struts,.095+.020*deg,bone,2)
 foreground=[v for v in struts if v[len(v)//2].x>1.15 and v[len(v)//2].y<-.55 and v[len(v)//2].z<-.45]
 lab('bone',foreground[0][len(foreground[0])//2] if foreground else struts[0][len(struts[0])//2])
 # Distinct inflow and drainage trunks with smaller branching vessels.
 # Capillary buds terminate on the bone side of adult cartilage. Their
 # reduced coverage is an illustrative progression, not a measured grade map.
 normal_x=[[-2,-1,0,1,2],[-2,-.67,.67,2],[-1.9,0,1.9],[-1.8,2.05],[-1.75]][grade]
 radius=[.065,.055,.046,.037,.029][grade]
 artery_ep=mat('Warm arteriolar vessel wall',(.39,.038,.045),.39,.13,0,.045)
 vein_ep=mat('Dark venular vessel wall',(.24,.025,.044),.42,.10,0,.05)
 cap_ep=mat('Fine capillary wall',(.43,.065,.065),.42,.10,0,.04)
 def trunk(x,venous=False):
  return (x,-1.045+.075*sin(x*1.7+.8*venous)+.10*venous,-1.31-.22*venous+.055*sin(x*2.1+.6*venous))
 def connect_trunk(venous):
  xs=sorted(set([-2.68+i*(5.36/24) for i in range(25)]+[x+(.23 if venous else -.25) for x in normal_x]+[x+(.26 if venous else -.18) for x,w in holes]))
  radii=[radius*(1.10+.14*cos(x*1.9)+.16*venous) for x in xs]
  tapered_vessel('Marrow vessels '+('drainage' if venous else 'supply'),[trunk(x,venous) for x in xs],radii,vein_ep if venous else artery_ep)
 connect_trunk(False);connect_trunk(True)
 buds=0
 for j,x in enumerate(normal_x):
  y=-1.085+.035*sin(j*2.6);offset=.055*sin(j*3.1+grade)
  # Meandering feeders lead to two short vascular buds instead of identical
  # large hairpins. All roots and terminal junctions share exact coordinates.
  a=Vector((x-.14+offset,y,-.47+.035*cos(j*2.1)));v=Vector((x+.16+offset,y+.045,-.46+.04*sin(j*2.2)))
  ain=[trunk(x-.25),(x-.29,y-.025,-.91),(x-.18+offset,y+.035,-.69),a]
  vout=[v,(x+.26,y+.01,-.73),(x+.19,y+.025,-1.0),trunk(x+.23,True)]
  afeed=tapered_vessel('Terminal nutritive capillary arteriolar feeder',ain,[radius*.85,radius*.74,radius*.60,radius*.51],artery_ep)
  vfeed=tapered_vessel('Terminal nutritive capillary venular return',vout,[radius*.55,radius*.61,radius*.73,radius*.86],vein_ep)
  for k in range(2 if grade<3 else 1):
   shift=(-.12 if k==0 else .12);dx=x+offset+shift
   peak=.025-.027*grade-.012*(j%3)-.025*k
   tip=Vector((dx+.018,y-.018+.035*k,peak))
   inc=[a,(dx-.093,y-.035,-.30),(dx-.055,y-.032,peak-.095),tip]
   out=[tip,(dx+.079,y+.015,peak-.10),(dx+.105,y+.04,-.31),v]
   inflow=tapered_vessel('Terminal nutritive capillary arterial bud',inc,[radius*.39,radius*.34,radius*.29,radius*.25],cap_ep)
   outflow=tapered_vessel('Terminal nutritive capillary venous bud',out,[radius*.25,radius*.29,radius*.36,radius*.42],cap_ep)
   buds+=1
   # One educational flow pair per vascular bed; both paths follow the actual
   # vessel centreline and connect at the capillary tip.
   if k==0:
    flow('bloodIn',afeed+inflow[1:]);flow('bloodOut',outflow+vfeed[1:])
    if j==0:lab('capillary',tip)
  for k in range([4,3,2,1,1][grade]):
   xx=x+(k-1)*.12
   flow('nutrient',[(xx,y-.04,.085),(xx+.06,y-.10,.31),(xx-.03,y-.12,.58),(xx+.13,y-.13,1.17-.13*deg)])
   flow('waste',[(xx+.25,y-.14,1.10-.13*deg),(xx+.16,y-.12,.60),(xx+.20,y-.10,.29),(xx+.09,y-.06,.09)])
   flow('water',[(xx+.18,y-.12,1.15-.12*deg),(xx+.12,y-.11,.76),(xx+.08,y-.09,.49),(xx+.06,y-.05,.10)])
 cep_stats.update(chondrocytes=len(selected),normalCapillaries=len(normal_x),terminalBuds=buds,radius=radius,ingrownVessels=len(holes),immuneCells=len(holes)*(2 if grade==3 else 3),marrowTrunks=2)
 if grade>=3:
  immat=mat('Macrophage-like immune cell',(.91,.39,.09),.35,.08,.55,.12)
  imnuc=mat('Immune cell nucleus',(.29,.13,.38),.40,.10)
  for j,(x,w) in enumerate(holes):
   y=-1.16
   # Narrow, tortuous vessel grows through a discrete fissure into the NP;
   # a returning limb connects to the marrow, not to the ordinary transport paths.
   top=.91 if grade==3 else 1.03-.05*j
   inpath=[trunk(x-.18),(x-.17,y,-.70),(x-.09,y,-.15),(x-.055,y,.19),(x-.04,y+.01,.44),(x-.045,y,.62),(x-.03,y,top-.16),(x+.06,y+.02,top)]
   outpath=[inpath[-1],(x+.13,y,top-.12),(x+.07,y,.64),(x+.045,y,.44),(x+.065,y,.19),(x+.15,y,-.15),(x+.23,y,-.75),trunk(x+.26,True)]
   if exploded:
    # Disconnected vessel sections remain attached to the separated tissue.
    for idx,(a,b) in enumerate([(0,4),(3,6),(5,8)]):
     first=inpath[a:b];second=list(reversed(outpath))[a:b]
     tapered_vessel('Exploded pathological vessel '+str(idx),first,[radius*.62]*len(first),artery_ep)
     tapered_vessel('Exploded pathological vessel '+str(idx),second,[radius*.58]*len(second),vein_ep)
   else:
    inpath=tapered_vessel('Focal pathological vessel ingrowth supply',inpath,[radius*(.80-.40*i/7) for i in range(8)],artery_ep)
    outpath=tapered_vessel('Focal pathological vessel ingrowth drainage',outpath,[radius*(.40+.40*i/7) for i in range(8)],vein_ep)
   flow('bloodIn',inpath);flow('bloodOut',outpath)
   if j==0:lab('ingrowth',inpath[-1])
   # Macrophage-like cells (orange, larger than molecular transport dots)
   # appear next to the focal vascular defect, with animated emigrating cells.
   for k in range(2 if grade==3 else 3):
    pp=Vector((x+(-.23 if k%2==0 else .37)+.07*k,y-.02,top+.04-.12*(k%2)))
    sphere('Infiltrating macrophage-like cell',pp,(.115,.083,.10),immat,noise=.22)
    sphere('Macrophage nucleus',pp+Vector((-.008,-.013,.006)),(.052,.046,.045),imnuc,noise=.12)
    if j==0 and k==0:lab('immune',pp)
   flow('immune',[inpath[-3],inpath[-1],(x-.12,y-.04,top+.04),(x-.43,y-.05,top+.10)])
 lab('np',(1.6,-.62,1.20-.13*deg));lab('cep',(1.95,-.99,.43-.035*grade))
if pg_detail:
 np_pg_stats.update(np_pg_mesh([(0,0,0)],109,(0,0,0)))
else:{'np':np_scene,'af':af_scene,'ep':ep_scene}[mode]()
if exploded and mode!='af':
 from mathutils import Matrix
 def offset_object(o,scale,shift):
  o.matrix_world=Matrix.Translation(Vector(shift)) @ Matrix.Diagonal((*scale,1)) @ o.matrix_world
 def offset_point(p,scale,shift):return tuple(v*k+b for v,k,b in zip(p,scale,shift))
 if mode=='np':
  cellscale=(.82,.82,.82);cellshift=(0,0,1.85)
  collscale=(.85,.85,.42);collshift=(0,0,-1.85)
  pgscale=(.85,.85,.39);pgshift=(0,0,0)
  bpy.context.view_layer.update()
  for o in list(S.objects):
   if o.name.startswith(('Fine collagen','Fibrotic type')):offset_object(o,collscale,collshift)
   elif o.name.startswith(('Hydrated translucent extracellular','Hyaluronan filaments','Aggrecan protein','Aggrecan GAG','Aggrecan globular','Aggrecan link')):offset_object(o,pgscale,pgshift)
   else:offset_object(o,cellscale,cellshift)
  for key in labels:
   sc,sh=(collscale,collshift) if key=='collagen' else (pgscale,pgshift) if key in ('aggrecan','cleft') else (cellscale,cellshift)
   labels[key]=offset_point(labels[key],sc,sh)
 elif mode=='ep':
  bpy.context.view_layer.update()
  for o in list(S.objects):
   name=o.name
   if name.startswith(('NP hydrated','NP collagen','Hyaluronan aggregate','Aggrecan aggregate','Infiltrating macrophage','Macrophage nucleus','Pericellular matrix sheath')):z=1.05
   elif name.startswith(('Cell membrane','Intracellular nucleus')):z=1.05 if o.location.z>.65 else 0
   elif name.startswith(('Sclerosing','Trabecular','Terminal nutritive','Marrow vessels')):z=-.78
   elif name.startswith('Exploded pathological vessel'):z={'0':-.78,'1':0,'2':1.05}[name.split()[3].split('.')[0]]
   else:z=0
   o.location.z+=z
  for key in labels:
   z=1.05 if key in ('np','ingrowth','immune') else -.78 if key in ('bone','capillary') else 0
   labels[key]=offset_point(labels[key],(1,1,1),(0,0,z))

def light(name,loc,energy,color,size,target=(0,0,0)):
 d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.color=color;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
light('Large softbox',(-3.8,-5,6.5),950,(1,.89,.76),5)
light('Cyan rim',(3.7,2.8,5),1000,(.44,.8,1),4)
light('Frontal fill',(2,-7,1.8),420,(.81,.92,1),4)
light('Lower rim',(-3,2,-4),500,(.47,.71,.9),3)
camd=bpy.data.cameras.new('Tissue camera');cam=bpy.data.objects.new('Tissue camera',camd);bpy.context.collection.objects.link(cam);S.camera=cam
cam.location=(-4.0,-11,4.5) if mode=='af' else ((2.6,-12,3.0) if mode=='ep' else (2.5,-11,5.0))
target=Vector((0,.05,-.04));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camd.type='ORTHO';camd.ortho_scale=(10.9 if mode=='af' else 9.5 if mode=='ep' else 8.7) if exploded else (7.65 if mode=='af' else 7.25)
if pg_detail:
 cam.location=(.24,-1.8,.46);cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler();camd.ortho_scale=.78
bpy.context.view_layer.update()
def project(p):
 q=world_to_camera_view(S,cam,Vector(p));return [round(q.x*800,2),round((1-q.y)*600,2)]
metadata={'labels':{k:project(p) for k,p in labels.items()},'flows':{} if exploded else {k:[[project(p) for p in line] for line in v] for k,v in flows.items()}}
# Project the actual intracelluar ellipsoid axes for a subtle nucleus
# contrast pass in the canvas (the 3D nuclei are also in the render).
metadata['nuclei']=[]
for o in S.objects:
 if not (o.name.startswith('Intracellular nucleus') or o.name.startswith('Macrophage nucleus')):continue
 center=Vector(o.matrix_world.translation);c=project(center);axes=[]
 for i in range(3):
  v=Vector((0,0,0));v[i]=1;q=project(o.matrix_world@v);axes.append((q[0]-c[0],q[1]-c[1]))
 xx=sum(x*x for x,y in axes);yy=sum(y*y for x,y in axes);xy=sum(x*y for x,y in axes)
 delta=math.sqrt((xx-yy)**2+4*xy*xy)
 metadata['nuclei'].append([*c,round(math.sqrt((xx+yy+delta)/2),2),round(math.sqrt(max(.01,(xx+yy-delta)/2)),2),round(.5*math.atan2(2*xy,xx-yy),4)])
if mode=='ep':metadata['cepStats']=cep_stats
if mode=='np':
 metadata['npFissure']=np_fissure_stats
 metadata['npPGStats']=np_pg_stats
if mode=='af' and not exploded:
 metadata['afTracks']=[{'rest':[project(a) for a,b in row],'loaded':[project(b) for a,b in row]} for row in af_tracks]
if mode=='np' and not exploded:
 metadata['secretors']=[{'center':project(v['center']),'edgeX':project(v['edgeX']),'edgeZ':project(v['edgeZ']),'tie':v['tie']} for v in secretors]
stem='np-aggrecan-detail' if pg_detail else mode+'-'+str(grade)
with open(os.path.join(out,stem+'.json'),'w') as f:json.dump(metadata,f,separators=(',',':'))
if not os.environ.get('MICRO_METADATA_ONLY'):
 S.render.filepath=os.path.join(out,stem+'.png');bpy.ops.render.render(write_still=True)
