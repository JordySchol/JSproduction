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
out=os.environ.get('MICRO_RENDER_DIR','micro-render-frames')
os.makedirs(out,exist_ok=True); random.seed({'np':44,'af':45,'ep':46}[mode])
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.samples=int(os.environ.get('MICRO_SAMPLES','24'));S.cycles.use_denoising=False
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
cell=mat('Violet cytoplasm',(.48,.13,.35),.36,.12,.40 if mode=="af" else .22,.12)
progen=mat('Emerald Tie2+ cytoplasm',(.04,.62,.31),.30,.14,.13,.08)
nuc=mat('Deep violet nucleus',(.17,.045,.25),.35,.08,0,.16)
pcm=mat('Hydrated pericellular matrix',(.13,.66,.53),.21,.03,.82,.10)
tie=mat('Illustrative Tie2 surface receptors',(.10,.86,.54),.28,.02,0,0,.08)
coll2=mat('Collagen II fibrils',(.24,.58,.71),.49,.05,0,.14)
pg=mat('Proteoglycan GAG chains',(.40,.72,.65),.47,.02)
pgcore=mat('Proteoglycan core protein',(.83,.57,.19),.38,.02)
col1=[mat('Type I collagen bundle '+str(j),c,.38,.05,0,.13) for j,c in enumerate([(.66,.43,.23),(.82,.61,.34),(.59,.36,.22),(.73,.48,.26)])]
elastic=mat('Interlamellar elastic fibers',(.43,.69,.51),.45,.03)
plate=mat('Hyaline cartilage',(.16+.28*deg,.42+.08*deg,.41-.17*deg),.37+.15*deg,.12,.22,.28+.1*deg)
lacuna=mat('Chondrocyte lacuna matrix',(.19,.69,.57),.28,.06,.45,.13)
bone=mat('Mineralized trabecular bone',(.72,.58,.39),.57,.08,0,.48)
artery=mat('Capillary blood lumen',(.63,.065,.08),.28,.08,0,.08)
vein=mat('Marrow venous vessel',(.31,.045,.16),.35,.05)
gel=mat('Water-rich ECM',(.08+.42*deg,.38-.13*deg,.40-.30*deg),.24+.25*deg,.03,.83-.24*deg,.06+.18*deg)
fibrotic=mat('Fibrotic collagen I',(.60,.36,.16),.51,.04,0,.16)
mineral=mat('Focal CEP mineralization',(.70,.65,.47),.58,.03,0,.4)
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
def cellbody(p,sc=(.4,.34,.35),ang=0,progenitor=False,halo=True):
 p=Vector(p);rx,ry,rz=sc
 if halo:sphere('Pericellular matrix sheath',p,(rx*1.22,ry*1.23,rz*1.22),pcm,rot=(0,0,ang))
 sphere('Cell membrane and cytoplasm',p,sc,progen if progenitor else cell,rot=(0,-ang,0) if mode=="af" else (0,0,ang),noise=.07)
 sphere('Nucleus',p+Vector((.04,-ry*.20,rz*.14)),(rx*.52,ry*.48,rz*.56),nuc,rot=(0,-ang,0) if mode=="af" else (0,0,ang),noise=.02)
 if progenitor:
  # A subset only, receptor symbols intentionally enlarged for teaching.
  stems=[]
  for j in range(14):
   a=2*pi*j/14; q=p+Vector((rx*cos(a),ry*sin(a),rz*.16));end=q+Vector((.10*cos(a),.10*sin(a),.045));stems.append([q,end]);sphere('Tie2 receptor head',end,(.036,.036,.040),tie,noise=0)
  paths('Tie2 receptor stems',stems,.016,tie)
 return p
labels={};flows={}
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
def np_scene():
 centers=[(-1.68,-.55,.12),(.03,.35,.35),(1.50,-.35,-.02),(-.65,1.0,-.70),(1.52,1.03,-.75),(-1.2,-.5,-.93)]
 # Lower hydration with progressing fibrosis; retain an illustrative small subset at early grades.
 centers=centers[:[6,6,5,4,3][grade]]
 if grade>=2:centers[1]=(.46,.03,.30)
 sphere('Hydrated translucent extracellular matrix',(0,.18,-.21),(2.85,1.36,1.23-.28*deg),gel,noise=.045+.06*deg)
 for i,p in enumerate(centers):
  size=(.48 if i in (0,2) else .34)*(1-.06*deg);is_tie=i==0 and grade<4
  cellbody(p,(size,size*.83,size*(.9-.13*deg)),progenitor=is_tie)
  if i<3:
   for k in range(8):
    a=2*pi*k/8;p0=Vector(p)+Vector((cos(a)*size,sin(a)*size*.84,.12));p1=p0+Vector((cos(a)*.30,sin(a)*.25,.07*sin(a*2)));p2=p1+Vector((cos(a)*.24,sin(a)*.22,.04))
    paths('Cell matrix attachment',[wave(p0,p1,.009)],.004,elastic)
    if k%2==0:flow('matrix',[p0,p1,p2])
   for k in range(8 if is_tie else 3):
    a=k*2*pi/(8 if is_tie else 3);v=Vector((cos(a),sin(a),.20));flow('tieSignal' if is_tie else 'signal',[Vector(p)+v*size,Vector(p)+v*(size+.28),Vector(p)+v*(size+.62)])
 fibers=[];scar=[]
 for i in range(230+grade*38):
  a=Vector((random.uniform(-2.7,2.7),random.uniform(-1.2,1.45),random.uniform(-1.12,.95)))
  b=a+Vector((random.uniform(-.65,.65)*(1+.42*deg),random.uniform(-.50,.50),random.uniform(-.42,.42)))
  if all((a-Vector(c)).length>.55 and (b-Vector(c)).length>.5 for c in centers):
   (scar if i%8 < 1+grade else fibers).append(wave(a,b,.025+.035*deg,random.random()*6,20))
 paths('Fine collagen II bundle network',fibers,.004,coll2,1);paths('Fibrotic type I bundles',scar,.007+.005*deg,fibrotic,1)
 points=[]
 for i in range(int(1150*(1-.76*deg))):
  p=Vector((random.uniform(-2.65,2.65),random.uniform(-1.14,1.23),random.uniform(-1.1,.92)))
  if all((p-Vector(c)).length>.57 for c in centers):points.append(p)
 pg_mesh(points,109)
 for i in range(12):
  a=i*2*pi/12;v=Vector((cos(a)*2.15,sin(a)*.9,-.15));flow('water',[v*.62,v*.92,v*1.28])
 lab('tie2',(-1.68,-.66,.46));lab('pcm',(1.72,-.68,.36));lab('collagen',(-2.24,.5,-.58));lab('aggrecan',(.67,-1.05,-.89))
def af_scene():
 # Unwrapped outer AF: lamellae stacked radially (y), fiber orientations alternate
 # in circumferential/axial x-z plane. Exposed cut edges reveal neighboring layers.
 slabmat=[mat('Lamellar matrix '+str(i),(.30+.055*i,.17+.033*i,.08+.02*i),.52,.06,.53,.20) for i in range(5)]
 for i in range(5):
  cy=.9-i*.39;cx=(i-2)*.38;ww=5.4-i*.56;hh=2.34-i*.12
  if i%2 and grade>=2:cy-=.12*deg
  if grade>=3 and i>=2:
   gap=.10+.09*deg;cut=.56;left=cx-ww/2;right=cx+ww/2
   for j,(a,b) in enumerate([(left,cut-gap),(cut+gap,right)]):
    if b>a:slab('Fissured lamella '+str(i+1),( (a+b)/2,cy,0),(b-a,.22,hh),slabmat[i],.045)
  else:slab('Lamella '+str(i+1),(cx,cy,0),(ww,.22,hh),slabmat[i],.055)
  angle=(1 if i%2==0 else -1)*pi/6;d=Vector((cos(angle),0,sin(angle)));n=Vector((-sin(angle),0,cos(angle)))
  bundles=[]
  for j in range(-48,49):
   offset=j*.047;pts=[];phase=random.random()*6
   for k in range(116):
    t=-4+8*k/115;p=Vector((cx,cy-.135,0))+n*offset+d*t
    if abs(p.x-cx)<ww/2-.035 and abs(p.z)<hh/2-.035:
     # progressive disrupted, wavering fibers; discrete radial fissure in advanced stages
     if grade>=2 and i>=2 and abs(p.x-.55-.13*sin(p.z*5))<.04+deg*.10 and (abs(p.z)<deg*.9 or grade>=3):
      if len(pts)>2:bundles.append(pts)
      pts=[];continue
     pts.append(p+n*((.010+.052*deg)*sin(t*9+phase)) +Vector((0,.009*sin(t*13+j*.29),0)))
   if len(pts)>2:bundles.append(pts)
  paths('Aligned crimped collagen bundles '+str(i),bundles,.010+.004*deg,col1[i%4],1)
  for j in range(3 if grade<3 else 2):
   p=(cx-ww*.43+(j*ww*.28 if i==4 else 0),cy-.16,-hh*.31+j*hh*.29)
   cellbody(p,(.24,.045,.065),angle,halo=False)
   a=Vector(p);flow('matrix',[a,a+d*.33,a+d*.62]);flow('signal',[a,a+n*.20,a+n*.38])
  if i<4:
   bridges=[]
   for j in range(14-grade*2):
    x=cx-ww*.40+j*ww*.75/max(1,14-grade*2);p=Vector((x,cy-.17,-hh*.40));q=p+Vector((.12,-.37,.04));bridges.append(wave(p,q,.018+.02*deg,j,10))
   paths('Elastic interlamellar bridges',bridges,.006,elastic,1)
 lab('fibers',(-.40,-.72,.62));lab('cells',(-.75,-.82,-.62));lab('lamella',(-2.40,.5,.42));lab('bridges',(-1.4,-.35,-.90))
def ep_scene():
 # Healthy CEP: nucleus above, continuous cartilage middle, vertebral bone below.
 slab('NP hydrated matrix',(0,.20,1.03-.13*deg),(5.55,2.25,.80-.25*deg),gel,.15)
 for j,p in enumerate([(-1.65,-.63,1.15),(.02,-.46,1.15),(1.62,-.52,1.08),(-.7,.55,1.22),(.7,.62,1.29)][:5-grade//2]):cellbody((p[0],p[1],p[2]-.17*deg),(.20,.17,.19))
 pg_mesh([(random.uniform(-2.5,2.5),random.uniform(-.86,1.24),random.uniform(.78,1.43)) for _ in range(320-grade*60)],141)
 fibers=[wave((random.uniform(-2.5,1.6),random.uniform(-.9,1.15),random.uniform(.82,1.39)),(random.uniform(-1.5,2.5),random.uniform(-.9,1.15),random.uniform(.82,1.39)),.05,random.random()*6,20) for _ in range(34)]
 paths('NP collagen network',fibers,.005+.005*deg,coll2 if grade<2 else fibrotic)
 slab('Cartilaginous endplate',(0,.16,.42),(5.55,2.28,.42),plate,.055)
 if grade:
  for j in range(grade*9):
   x=-2.55+random.random()*5.1;y=(-.995 if j%2==0 else -1+random.random()*2.0);z=.30+random.random()*.23
   sphere('Focal calcified cartilage',(x,y,z),(.06+.09*deg,.06+.07*deg,.04+.045*deg),mineral,noise=.25)
 if grade>=3:
  for j in range(grade-2):
   x=.60+j*.72;slab('Focal damaged endplate cleft',(x,-.985,.43),(.10+.07*deg,.10,.42),fibrotic,.02)
 # Lacunae in the exposed CEP cross section, rounded flattened chondrocytes.
 for row in range(2):
  for j in range(8-grade//2):
   p=(-2.38+j*.67+(row%2)*.13,-.985,.32+row*.19)
   sphere('Chondrocyte lacuna',p,(.16,.075,.095),lacuna)
   cellbody((p[0],p[1]-.045,p[2]),(.103,.062,.066),halo=False)
 paths('Cartilage collagen parallel to interface',[wave((-2.65,-.991,.27+i*.076),(2.65,-.991,.27+i*.076),.016,i,55) for i in range(5)],.013,coll2)
 # Bony endplate: mineralized struts immediately below cartilage, open pores.
 paths('Subchondral plate struts',[wave((-2.70,-.95+j*.26,.13),(2.70,-.95+j*.26,.13),.032,j,55) for j in range(9)],.085,bone)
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
 paths('Trabecular bone lattice',struts,.095,bone,2)
 for j in range(5):
  x=-2.0+j; y=-.97
  # Loops end just below cartilage, with return limb; no intrachondral vessel.
  loop=[(x-.20,y,-1.43),(x-.23,y,-.78),(x-.17,y,-.32),(x-.11,y+.02,.02),(x+.03,y+.02,.08),(x+.17,y+.02,.01),(x+.21,y,-.38),(x+.26,y,-.94),(x+.30,y,-1.43)]
  paths('Capillary loop stops at BEP',[loop],.065,artery,3)
  flow('bloodIn',loop[:5]);flow('bloodOut',loop[4:])
  for k in range(max(1,3-grade//2)):
   xx=x+(k-1)*.14
   flow('nutrient',[(xx,y-.05,.085),(xx+.06,y-.10,.31),(xx-.03,y-.12,.58),(xx+.13,y-.13,1.17-.13*deg)])
   flow('waste',[(xx+.25,y-.14,1.10-.13*deg),(xx+.16,y-.12,.60),(xx+.20,y-.10,.29),(xx+.09,y-.06,.09)])
   flow('water',[(x+.18,y-.12,1.15-.12*deg),(x+.12,y-.11,.76),(x+.08,y-.09,.49),(x+.06,y-.05,.10)])
 paths('Marrow vessels',[wave((-2.6,-.98,-1.37),(2.6,-.98,-1.37),.12,0,40)],.10,vein)
 lab('np',(1.6,-.62,1.20));lab('cep',(1.95,-.99,.43));lab('bone',(2.25,-.62,-.83));lab('capillary',(-1.05,-.96,.065))
{'np':np_scene,'af':af_scene,'ep':ep_scene}[mode]()
def light(name,loc,energy,color,size,target=(0,0,0)):
 d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.color=color;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
light('Large softbox',(-3.8,-5,6.5),950,(1,.89,.76),5)
light('Cyan rim',(3.7,2.8,5),1000,(.44,.8,1),4)
light('Frontal fill',(2,-7,1.8),420,(.81,.92,1),4)
light('Lower rim',(-3,2,-4),500,(.47,.71,.9),3)
camd=bpy.data.cameras.new('Tissue camera');cam=bpy.data.objects.new('Tissue camera',camd);bpy.context.collection.objects.link(cam);S.camera=cam
cam.location=(-3.8,-11,3.8) if mode=='af' else ((2.6,-12,3.0) if mode=='ep' else (2.5,-11,5.0))
target=Vector((0,.05,-.04));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camd.type='ORTHO';camd.ortho_scale=7.65 if mode=='af' else 7.25
bpy.context.view_layer.update()
def project(p):
 q=world_to_camera_view(S,cam,Vector(p));return [round(q.x*800,2),round((1-q.y)*600,2)]
with open(os.path.join(out,mode+'-'+str(grade)+'.json'),'w') as f:json.dump({'labels':{k:project(p) for k,p in labels.items()},'flows':{k:[[project(p) for p in line] for line in v] for k,v in flows.items()}},f,separators=(',',':'))
S.render.filepath=os.path.join(out,mode+'-'+str(grade)+'.png');bpy.ops.render.render(write_still=True)
