# Interactive anatomical turntable

The homepage embeds an original, stylized 3D lumbar disc motion-segment model rendered in Blender. This is a conceptual anatomical illustration, not a segmentation from patient imaging or a biomechanical simulation. The superior and inferior vertebral bodies are cropped, not complete vertebrae. The nucleus, annular lamellae, cartilaginous endplates and vertebral stumps are modelled independently, with procedural tissue materials. The full NP cavity contains a closed, transmissive hydrogel-like matrix with rounded cells modeled throughout its interior. The annular cells align along alternating lamellar directions, and chondrocyte-like profiles occupy lacunae in the cartilage. Each vertebral body has a separate dense lateral cortical shell encircling a trabecular core. Sectioned marrow vessel paths branch into fine capillary loops at the vertebral-endplate boundary, with their geometry terminating in the bone rather than entering the avascular NP or cartilage. The exposed vascular networks are illustrative cross-sectional projections, not a vascular cast. Cells and vessels are intentionally enlarged for visibility; the model is not quantitatively accurate, patient-derived, or a biomechanical simulation. The cellular and marrow vascular detail appears in the cutaway and exploded views, not the intact view.

Anatomical references: [Contribution of the endplates to disc degeneration](https://pmc.ncbi.nlm.nih.gov/articles/PMC6287619/) and [Cartilaginous endplates: A comprehensive review on a neglected structure in intervertebral disc research](https://pmc.ncbi.nlm.nih.gov/articles/PMC10751983/).

- Cutaway: 36 azimuth views.
- Intact and exploded: 24 views each.
- An 18-frame assembly sequence starts in the exploded configuration and smoothly brings each layer together once the stage enters the viewport. It plays once, with immediate cancellation on interaction and reduced-motion support.
- The Canvas 2D turntable uses pre-rendered images and does not require WebGL. Visitors can drag, change views, zoom, reset or pause rotation; arrow keys rotate discrete angles. The camera elevation is fixed.
- Atlas dimensions are 1800 x 900, six 600 x 450 frames, three columns and two rows. The cutaway frame 0 is the static cover. Atlases for alternate views load only when selected.
- The renderer pauses outside the viewport, supports reduced-motion preferences, and shows the cover if JavaScript/render assets are unavailable.

To regenerate, install Blender 4.3+ and Pillow, then run at repository root:

```sh
blender -b -t 8 --python scripts/disc/render_disc_model.py -- validate
blender -b -t 8 --python scripts/disc/render_disc_model.py -- cutaway 36
blender -b -t 8 --python scripts/disc/render_disc_model.py -- intact 24
blender -b -t 8 --python scripts/disc/render_disc_model.py -- exploded 24
blender -b -t 8 --python scripts/disc/render_disc_model.py -- assemble 18
python scripts/disc/pack_disc_frames.py
node --test tests/disc-experience.test.cjs
```

The intermediate PNGs are written to `disc-render-frames/`, or the directory in `DISC_RENDER_DIR`. Do not commit the intermediate frames. The generated WebP atlases belong in `assets/home/disc-model-vascular/`.

## High-detail interior views

The visible frontal cutaway angles (0 through +50 and -50 degrees) and frontal exploded angles (0 through +30 and -30 degrees) have independent 1200 x 900 WebP images. They contain four times as many source pixels as the standard frames. Canvas backs its CSS size at up to 2x device pixel ratio. The original lower-resolution atlases remain the immediate preview for all angles and the one-time assembly. On larger displays the corresponding high-detail image replaces the preview when decoded; on smaller displays it loads on demand when the displayed frame needs it. Zoom pauses automatic rotation for closer inspection. No different-angle image is substituted, and the original image remains available if a detailed image fails to load.

The detailed Cycles renders use additional samples, a bounded indirect-light contribution, and spatial non-local-means denoising in full-resolution chroma. Alpha is preserved. These settings reduce stochastic noise in the gel while retaining the trabecular and cellular structures.

Regenerate the high-detail frames independently with Blender, FFmpeg and Pillow:

```sh
export DISC_RENDER_DIR=disc-detail-frames DISC_RENDER_WIDTH=1200 DISC_RENDER_SAMPLES=28 DISC_RENDER_DETAIL=1 DISC_RENDER_NOISE=.05
blender -b -t 8 --python scripts/disc/render_disc_model.py -- cutaway 36 0 36 '0,1,35,2,34,3,33,4,32,5,31'
blender -b -t 8 --python scripts/disc/render_disc_model.py -- exploded 24 0 24 '0,1,23,2,22'
python scripts/disc/pack_disc_detail.py disc-detail-frames assets/home/disc-model-detail
node --test tests/*.cjs
```


## Interactive degeneration and NP microenvironment

The always-visible degeneration slider replaces the former Degeneration button.
The five stages are illustrative, not Pfirrmann grades or any validated grading
system. Healthy uses the original 36-frame cutaway; each of the four degeneration
levels has a 24-frame, full 360-degree cutaway turntable using matched Blender
geometry. The current angle and zoom are preserved on severity changes. The
cutaway remains at the selected severity; Exploded switches to Healthy. Disc height, NP cellularity and optical material,
annular irregularity, focal endplate disruption, and illustrative late
vascular ingrowth vary with severity. Ingrowth is a possible feature, not
a universal finding. Existing cutaway, exploded, assembly and HD assets
are unchanged.

Click the visible NP in a frontal cutaway, or choose the Nucleus pulposus
floating callout, to enter a Canvas 2D conceptual tissue magnification. The
animated cells have surrounding pericellular matrix and membrane attachment
points, within type II collagen fibrils and aggrecan-like proteoglycan units.
Moving particles illustrate molecular secretion, diffusion and matrix
production; they are not measured trajectories or true spatial scales.
Close with Back to anatomy or Escape. If entered from a degeneration stage,
the previous severity is preserved. Pause/resume and reduced-motion are
supported, and animation stops outside the viewport.

The three selectable anatomical callouts use the same camera projection as the
rendered frame. Leader endpoints follow the landmarks through rotation, zoom,
assembly, and severity-related disc compression. Dashed leaders identify
landmarks that may be hidden behind tissue. Labels are hidden in microscopy. Hover or focus a label, or hover over the
visible tissue itself, for basic anatomical information. Tissue hover uses an
approximate orthographic ray hit test of the cutaway geometry, accounting for
compression and occluding bone; the precise border of irregular tissue may
differ from the estimated hit region.

Regenerate the comparison sequence (requires Blender, FFmpeg and Pillow):

```sh
mkdir -p assets/home/disc-model-idd
for grade in 0 1 2 3 4; do
  DISC_IDD_GRADE=$grade DISC_RENDER_DIR=disc-idd-frames DISC_RENDER_WIDTH=960 DISC_RENDER_THREADS=8 DISC_RENDER_SAMPLES=16 DISC_RENDER_DETAIL=1 blender -b -t 8 --python scripts/disc/render_disc_model.py -- cutaway 1
  python scripts/disc/pack_disc_idd.py disc-idd-frames/cutaway-00.png assets/home/disc-model-idd/grade-$grade.webp
done
# Render non-front angles for each severity, then pack 4 six-frame atlases per level.
for grade in 1 2 3 4; do
  DISC_IDD_GRADE=$grade DISC_RENDER_DIR=disc-idd-turntable/$grade DISC_RENDER_WIDTH=600 DISC_RENDER_SAMPLES=10 DISC_RENDER_DETAIL=1 blender -b -t 8 --python scripts/disc/render_disc_model.py -- cutaway 24 1 24
done
python scripts/disc/pack_disc_idd_turntable.py disc-idd-turntable assets/home/disc-model-idd
node --test tests/disc-experience.test.cjs tests/assembly-runtime.test.cjs tests/disc-tissue.test.cjs
```

### Tissue-level microscopy (NP, AF, CEP)
Click any tissue label or visible tissue to magnify a healthy conceptual reference. The prior IDD stage is retained when returning. Each 1200 × 900 transparent render is original Blender geometry, with projected labels and moving particles sharing camera coordinates. Matrix renewal/signaling and nutrient/waste gradients are illustrative, not quantitative or a molecular dynamics simulation. The NP includes a Tie2-positive progenitor subset; the unwrapped outer AF has alternating approximately ±30° collagen lamellae, flattened cells and interlamellar bridges; the CEP has NP on top, avascular cartilage, and capillaries ending below it in vertebral bone.

Sources: [Sakai et al., Tie2 progenitors](https://www.nature.com/articles/ncomms2226); [NP progenitor review](https://pmc.ncbi.nlm.nih.gov/articles/PMC12952123/); [NP ECM](https://pmc.ncbi.nlm.nih.gov/articles/PMC4023659/); [AF organization](https://pmc.ncbi.nlm.nih.gov/articles/PMC6417974/); [AF cellular morphology](https://pmc.ncbi.nlm.nih.gov/articles/PMC1571197/); [CEP review](https://pmc.ncbi.nlm.nih.gov/articles/PMC10751983/).

Regenerate: \`MICRO_RENDER_DIR=/tmp/disc-micro blender -b --python scripts/disc/render_disc_micro.py -- np\` (repeat for af and ep), convert resulting PNGs to WebP with alpha (quality 87), replace assets/home/disc-micro-3d/{np,af,ep}.webp and update MICRO_GEOMETRY in assets/js/disc-tissue.js with generated JSON. Assets load on demand, pause off-screen, and honor reduced motion.

### Stage-specific tissue mechanics
Each tissue now has five independently rendered 3D reference stages, with projected labels and flow paths for every stage. The IDD slider changes the selected microenvironment directly and preserves its grade on return. A 10-second conceptual loading cycle deforms NP and AF tissue (AF circumference expands under axial compression), while in CEP mode the superior NP compresses and the vertebral bone remains fixed. Blue fluid markers reverse during unloading; blood particles are red on the incoming limb and blue on the returning limb (illustrative convention, not literal blood color). Nutrient and waste exchange decreases at advanced grades. The green Tie2+ cell has enhanced secretion markers for visibility, not a quantitative or established secretion-rate claim. The healthy and early NP uses fine micrometre-scale aggrecan aggregates rather than cell-sized individual molecules. Collagen is represented by fine bundles, not individually resolved nanometre fibrils. NP/AF approximate scene scale is 20 µm/unit; the CEP is a multiscale anatomical schematic.

Research: [aggrecan dimensions](https://pmc.ncbi.nlm.nih.gov/articles/PMC1783866/), [disc cell and matrix biology](https://pmc.ncbi.nlm.nih.gov/articles/PMC4139773/), [AF architecture and tension](https://pmc.ncbi.nlm.nih.gov/articles/PMC2899476/), [AF mechanical damage](https://pmc.ncbi.nlm.nih.gov/articles/PMC7212828/), [CEP mineralization and transport](https://pmc.ncbi.nlm.nih.gov/articles/PMC10751983/).

Generate each stage with `MICRO_RENDER_DIR=/tmp/disc-micro-progress MICRO_WIDTH=840 MICRO_SAMPLES=15 blender -b --python scripts/disc/render_disc_micro.py -- np 0` (repeat np/af/ep and grades 0–4). Pack PNGs into matching part-grade WebP assets and merge camera JSON into MICRO_GEOMETRY. The grading illustrations are conceptual, not clinical histology classifications or a poroelastic simulation.

### NP refinement
NP geometry now models two levels of bottlebrush morphology: many individual aggrecan cores along curved HA filaments, each bearing fine GAG bristles. A dense, pink-magenta aggregate network is progressively depleted at higher grades. The collagen and aggregate label coordinates come from actual rendered geometry and the NP cell marker is centered on the non-Tie2 cell. Tie2-positive cell, receptor symbols, label and distinct secretion cloud are only shown in grades 0–1 (illustrative educational cutoff, not a clinical assertion). Individual spherical secretion markers use independently phased angular diffusion, and 48/37/25/14/6 water paths progressively decrease across the five grades. The NP-specific viewport is shortened while retaining proportional geometry. Stage 3 is named Severe across the viewer.

Reference: [Essentials of Glycobiology, aggrecan aggregate architecture](https://www.ncbi.nlm.nih.gov/books/NBK579913/figure/CSHLP5087CH16F4/), [Structure and Properties of Cartilage Proteoglycans](https://pmc.ncbi.nlm.nih.gov/articles/PMC5931741/), [molecular dimensions](https://pmc.ncbi.nlm.nih.gov/articles/PMC3392687/). Molecular widths and GAG bristles are visually enlarged; this is an illustrative, not molecular-resolution, model.

### CEP pathophysiology and loading-dependent exchange
The five CEP renders depict a declining normal capillary bed (5/4/3/2/1 illustrated loops) and narrower lumens, increasing bony sclerosis, irregular fibrotic cartilage and mineralization, and fewer representative chondrocytes (16/13/9/6/3). Severe and advanced models show focal full-thickness defects with pathological vascular ingrowth and macrophage-like cell recruitment, separate from the diminishing normal exchange bed. These are illustrative examples, not obligatory changes or measured cell/vessel counts. Nutrient markers predominate during recovery and expansion, waste markers during compression; blue water moves into the disc during unloading and out during compression. Small-solute diffusion continues at lower intensity during both phases, and the stage-specific transport capacity declines with grade. Blood flow continues throughout the loading cycle. The colored blood particles depict direction, not literal blood color.

Scientific references: [Human CEP histopathology](https://pmc.ncbi.nlm.nih.gov/articles/PMC7812127/), [dynamic loading and CEP transport](https://pmc.ncbi.nlm.nih.gov/articles/PMC6326858/), [endplate remodeling, vascularity and transport](https://pmc.ncbi.nlm.nih.gov/articles/PMC8207249/), [macrophage infiltration and NP microangiogenesis](https://pmc.ncbi.nlm.nih.gov/articles/PMC12117970/).

### Cell morphology and visual encoding
Aggrecan/HA and GAG structures use a saturated pink-magenta palette, distinct from warm type I collagen and cool type II collagen. Silver secretion markers increase in the healthy and mild NP/AF and move with the mechanical deformation; the Tie2+ cell retains green highlights and more markers. The cells in NP, AF and CEP scenes have semitransparent cytoplasm and enclosed darker nuclei, including macrophage-like cells. Outer AF cells have tapered spindle shapes and bipolar processes aligned with their local lamellar fibers, consistent with [human outer AF histology](https://pmc.ncbi.nlm.nih.gov/articles/PMC5987834/). Colors, cell silhouettes and secretion densities are schematic.

The optional anatomy loading cycle uses a 12-second smooth projected deformation of the existing rotatable render frames, with translation of the vertebral blocks, axial compression and radial annular expansion. Projected cell interiors and callout targets move with the tissue; hit testing inverts the same deformation. The cycle can be paused separately from rotation, is disabled in the exploded view, and respects reduced motion. This is a conceptual deformation of 3D-rendered frames rather than a biomechanical simulation.

### Separated anatomy and force indications
Assembled and exploded anatomy retain the same IDD grade with an independent 24-angle exploded turntable for each pathological grade. Tissue close-ups toggle between assembled and separated renders at every stage: NP cells, hydrated proteoglycan matrix and collagen; five AF lamellae; NP, cartilage and vascularized bone for CEP. Separated views pause deformation and transport. Amber arrows indicate axial compression in NP and CEP, supporting bone reaction in CEP, and circumferential hoop tension in AF. Compression uses non-overlapping integer-device-pixel bands to eliminate alpha blending seams. These are illustrative models, not measured loads.
Regenerate anatomy with `DISC_IDD_GRADE=1 DISC_RENDER_DIR=/tmp/idd-exploded/1 blender -b -P scripts/disc/render_disc_model.py -- exploded 24 0 24` for grades 1–4 then run `scripts/disc/pack_disc_exploded.py`. Generate separated close-ups with `MICRO_EXPLODED=1 MICRO_RENDER_DIR=/tmp/disc-exploded-micro blender -b -P scripts/disc/render_disc_micro.py -- np 0`, repeat all tissues and grades, convert PNGs to WebP and update EXPLODED_GEOMETRY.

### Whole-disc NP optical and cellular refinement
The turntable now refines the pre-rendered NP interior with a cached, anatomically masked optical composite. The legacy baked cell profiles are suppressed before adding a stable, depth-sorted population of nucleated cells. Ordinary NPCs and the illustrative green Tie2+ subset use the same enlarged radius range, rounded-to-ovoid morphology, translucent cytoplasm, membrane shading and enclosed eccentric nuclei. Cell centres remain fixed in world coordinates; projection shares the assembled/exploded camera and grade-specific axial compression. The conceptual NPC/Tie2+ counts are 28/6, 19/2, 11/0, 5/0 and 0/0, before occlusion; these are visualization choices, not measured cell counts or an assertion of complete cell loss in clinical advanced degeneration. NP matrix scattering progressively increases from cool hydrated gel to a warmer, less transparent fibrotic matrix, preserving tissue shading and alpha rather than replacing the anatomical shape. The optical treatment is a projected approximation over the original renders rather than a physically calibrated material simulation. The close-up render geometry remains unchanged.

### Whole-disc anatomical finishing
All assembled, intact, exploded and assembly-animation frames receive a cached material-aware optical finishing pass. It uses the same approximate anatomical projection as the tissue hit-testing, with edge-preserving chroma cleanup, subtle directional lamellar relief, differentiated hydrated cartilage and mineralized bone shading, and protected red vessel detail. The existing NP cell and matrix composite remains intact. Four additional 960 × 720 frontal exploded renders (grades 1–4) use the original Blender mesh and camera, 48 Cycles samples, transparent alpha and edge-preserving offline denoising; the lower-resolution turntable remains a fallback for other angles. Materials are artistic, schematic representations, not calibrated histology. The geometry, rotation, grade selection, loading deformation, and tissue interactions are unchanged.

### Full-resolution pathological turntables
The four IDD grades use 32 finished transparent WebP atlases, six 1200 × 900 frame slots per atlas, covering all 24 angles in both cutaway and exploded views. All views retain the existing anatomy and camera. Native higher-resolution Blender renders replace the principal frontal frames; other angles are edge-preserving denoised and resampled from the original 600 × 450 atlas slots. The precleaned NP/cell and material composite is baked offline at output resolution with reduced detail amplification. No lower-resolution pathological fallback is selected on mobile or during rotation. Only nearby decoded atlases are retained in memory; the healthy model continues using the original pipeline.

For reproducibility, use `DISC_RENDER_LOW_NOISE=1 DISC_RENDER_DENOISE=0 DISC_RENDER_WIDTH=1200 DISC_RENDER_SAMPLES=32 DISC_IDD_GRADE=1 DISC_RENDER_DIR=/tmp/idd-native/1 blender -b -P scripts/disc/render_disc_model.py -- cutaway 24 0 1` (repeat for all grades and both cutaway/exploded). For the other frontal angles use native 1080 px renders, 14 samples, and explicit index list `-- cutaway 24 0 24 1,2,22,23` or `-- exploded 24 0 24 1,23`. Denoising can be enabled on Blender builds supporting it. Then with Node, sharp and FFmpeg installed, run `node scripts/disc/pack_disc_quality.cjs assets/home/disc-model-idd /tmp/idd-native assets/home/disc-model-idd-hd`. Original assets are retained as regeneration sources, not used by the live pathological viewer.

### Interactive performance tuning

The original atlas assets and geometry are retained as regeneration sources. All healthy cutaway, intact, exploded and assembly frames now use an offline optical finish, including material-aware denoising, stable nucleated NPCs and Tie2+ cells, more natural matrix coloration and subtle lamellar relief. Native frontal detail frames are also finished offline; the corresponding motion slots are downsampled from exactly those detailed images to keep the anatomy consistent. Regenerate all 33 assets using `node scripts/disc/pack_disc_healthy.cjs` (requires Node and sharp). The browser only decodes and draws finished WebP frames, with no runtime ray marching, cell compositing or pixel denoising in the macroscopic viewer. High-resolution detail is requested after rotation settles. A static fallback remains visible until the first finished frame is drawn. Passive compression and microscopy use a 30 fps frame budget and at most 76 whole-disc deformation strips; drag and stage transitions remain responsive to input. Tissue-plate pixel finishing runs in a worker on supporting browsers, with the original plate available as a nonblocking fallback. Low-power devices skip the introductory assembly sequence, while retaining view controls and all tissue modes. The rendered materials remain illustrative rather than quantitative anatomy.

### Continuous-looking motion and matrix detail
The interactive macroscopic viewer uses 46 motion WebP atlases, each containing 18 600 × 450 slots. Bidirectional optical-flow interpolation adds two in-between images per original angle, giving 108 healthy cutaway positions and 72 positions in each pathological turntable. Drag input follows a critically damped-style exponential response, with adjacent interpolated frames blended on capable devices. Lower-power devices draw one interpolated frame at a time. Near-camera detail upgrades only when the exact native angle is settled; 24 native detail frames have the new matrix treatment. Remaining original pathological HD angles are retained as optional stationary detail. Grade changes use an 800 ms eased blend aligned to projected axial height changes, including reversal from the displayed composite. Rotation and deformation are still projected approximation rather than real-time mesh rendering or a calibrated biomechanical model.

The offline enhancement adds low-contrast hydrated matrix-density detail and fine fibrils inside the NP, and directionally alternating collagen striations in the AF, using anatomy-aware masks to retain cell profiles, vascular detail and alpha. Regenerate with `node scripts/disc/prepare_disc_motion.cjs` (Node and sharp), then `python scripts/disc/pack_disc_motion.py` (NumPy, SciPy and Pillow). All optical flow and tissue texture processing occurs before deployment; the browser keeps a bounded nearby atlas cache and does no runtime pixel processing for the macroscopic view.

### Evidence-based degeneration teaching atlas

The five stages describe an illustrative continuum rather than a calibrated clinical grading or mandatory temporal sequence. The close-up plates are generated from Blender geometry: patchy NP proteoglycan depletion, increasing fibrosis, matrix clefts, residual cells and focal clusters; AF fiber disorganization, delamination, fissures and cell clustering; CEP heterogeneity, focal mineralization and defects alongside existing transport and vascular illustrations. Amber NP signaling is a schematic of inflammatory/catabolic activity, not a measured cytokine level or identification of senescent cells. Tie2-positive cell frequency is illustrated qualitatively and no universal grade cutoff is implied. The clinical and histological scales are not interchangeable; tissues may deteriorate independently. Color, scale, cell counts, transport and the sequence of individual findings are not quantitative.

Key sources: Le Maitre et al. (2021), human ORS histopathology scoring, doi:10.1002/jsp2.1167; Oichi et al. (2020), doi:10.1002/jsp2.1076; Roberts et al. (2006), doi:10.2106/JBJS.F.00019; Risbud and Shapiro (2014), doi:10.1038/nrrheum.2013.160; Lama et al. (2018), doi:10.1111/joa.12817; Fields et al. (2018), doi:10.1007/s40610-018-0105-y; Sakai et al. (2012), doi:10.1038/ncomms2226; Schol et al. (2026), doi:10.1186/s12929-026-01220-7; Pfirrmann et al. (2001), doi:10.1097/00007632-200109010-00011.

Generate assembled scenes using `MICRO_RENDER_DIR=/tmp/idd-edu-render/assembled MICRO_WIDTH=960 MICRO_SAMPLES=16 MICRO_THREADS=2 MICRO_DENOISE=0 blender -b -P scripts/disc/render_disc_micro.py -- np 0` (repeat for np, af and ep, grades 0–4). For separated views, use `MICRO_EXPLODED=1` with `MICRO_RENDER_DIR=/tmp/idd-edu-render/exploded`. Then run `python scripts/disc/pack_disc_education.py /tmp/idd-edu-render` and `python scripts/disc/integrate_disc_education.py /tmp/idd-edu-render` (the input directory must contain assembled/ and exploded/). Only complete plate pairs are selected with their matching projected labels and nuclei. The finished WebP assets bypass the online pixel-finishing worker and preserve the existing eased stage transition and animation budget. The macroscopic rotation and deformation assets are unchanged in this revision.

### Refined annulus fibrosus microarchitecture

The AF close-up now represents a magnified radial cutaway through five curved and stepped lamellae. Inner layers have a steeper representative angle-ply inclination, a more hydrated matrix and rounded fibrocartilage cells; the outer layers have shallower alternating fascicles and spindle-shaped cells aligned to the collagen axis. Fine paired fibrils follow the fascicles' crimp, and a separate proteoglycan-rich interlamellar mesh and elastin/type VI collagen cross-bridges illustrate connectivity. Localized fissures, fraying, cell clusters and focal peripheral neurovascular ingrowth are visible in the illustrative higher stages. These features are variable, not mandatory stage thresholds. The cell, fiber and lamellar scales are independently exaggerated and no numerical AF scale bar is shown. The actual absolute constituent dimensions and count are not inferred from the illustration. Sources: AF phenotypes (10.1111/nyas.13964), AF repair and structural organization (10.1002/jsp2.1133), human histopathology (10.1002/jsp2.1167), Fournier et al. (10.1002/jsp2.1123).

Generate all ten AF plates by running the existing Blender renderer for AF grades 0–4, assembled and exploded, then packaging and integrating the paired render projections. The integration script preserves previously active NP and CEP plates when only AF is regenerated. No additional browser scene geometry or live particle simulation is required; loading deformation and the 800 ms severity crossfade remain intact.

### AF tensile recruitment and recoil

The assembled AF view now uses five motion states per severity: a resting plate, a Blender-rendered recruited collagen geometry, and three offline optical-flow intermediates. Projected circumferential stretching and axial compression accompany progressive straightening of collagen crimp; irreversible disorder and reduced recruitment are retained in the pathological examples. Selected surviving fascicles have aligned tensile-direction markers, with no markers bridging a rendered fissure. This depicts recruitment and hoop tension qualitatively, rather than measuring tensile strength, stiffness, failure or local stress. Human AF fiber reorientation decreases with degeneration (Guerin & Elliott, 2006, doi:10.1016/j.jbiomech.2005.04.007). NP matrix clefts are a recognized but non-obligatory human histological feature (Le Maitre et al., 2021, doi:10.1002/jsp2.1167), not an MRI grade criterion.

For each grade 0–4, render the loaded endpoint using `MICRO_AF_LOAD=1 MICRO_RENDER_DIR=/tmp/af-load/peak MICRO_WIDTH=960 MICRO_SAMPLES=20 MICRO_THREADS=2 blender -b -P scripts/disc/render_disc_micro.py -- af 0` (replace the final zero with the grade). Then run `python scripts/disc/pack_af_loading.py /tmp/af-load/peak`. The 3-by-2 atlas is loaded on demand for the current grade only; the existing static plate remains the immediate fallback. Each animation frame requires no more than two atlas draws, and no runtime mesh simulation.

### Studio teaching lenses and matched comparisons

Anatomy retains the existing finished 3D-rendered atlases with unified lighting, material contrast and camera arrival transitions. Biomechanics overlays a categorical, tissue-clipped load-role map: NP pressure, AF tension and CEP load transfer; brightness follows the existing illustrative phase. This is not finite-element analysis or a numerical stress map. Biology emphasizes anatomical landmarks while the existing microenvironment animation provides molecular and cellular detail. It is not an assay. The viewer can pause hidden animation when an alternative mode is active.

Sections are interactive analytical outlines of a simplified disc volume, with an adjustable axial or sagittal plane and representative geometry. T2-inspired sagittal contrast illustrates decreased signal, height and NP-AF differentiation with degeneration (Pfirrmann et al., 2001, doi:10.1097/00007632-200109010-00011), not actual MR images or equivalent MRI grades. The matrix-stain lens uses a Safranin O / fast green inspired qualitative palette of proteoglycan-rich versus collagen-rich regions and schematic tissue fields for NP, AF and CEP (Le Maitre et al., 2021, doi:10.1002/jsp2.1167). The drawings and stain intensities represent neither real specimens nor measured concentrations. The virtual sections are not direct intersections of the Blender mesh, and the section depth is normalized, not measured in millimeters.

Matched comparisons load only two existing high-resolution front plates at a time, one healthy and one selected severity. The comparison shares one loading phase, with a reduced band budget and no new particle simulation; detailed collagen recruitment and transport remain in the single-tissue viewer. The comparison runs only when explicitly played, visible and selected, with a 20 fps cap; the main animation retains its previous 30 fps budget. Presentation mode suppresses labels and controls, keeps navigation available, and supports full screen where the browser permits. Reduced-motion users retain access to all manual scrubbing functionality. No added third-party libraries or external asset downloads are required.

Section styling uses curved cortical and endplate profiles, nonuniform matrix signal, softened NP/AF contrast and a small plane locator. It deliberately does not depict clinical MRI artifacts or a real scan. The synthetic T2 and matrix-stain sections are redrawn only on user interaction or responsive resize, not continuously.

### Simplified live viewer

The experimental teaching lenses and presentation toggle were withdrawn from the public interface in favor of the original anatomical navigation and existing labels/full-screen buttons. The experimental studio module remains in the repository as an inactive prototype; the homepage does not load it. Lighting, camera transitions, anatomy assets, tissue-level loading, evidence and severity controls are retained.

### Connected vertebral vascular networks

The sectioned vertebral beds now have continuous intraosseous arterial supply and venular return trunks, with exact shared junction coordinates at the original three branch roots per cut surface. Fine interbed capillary anastomoses connect the adjacent vascular buds; healthy loops remain entirely on the marrow side of the cartilage. The advanced illustrative geometry has fewer interbed links and separate focal feeders connecting pathological ingrowth to the nearest bone-side capillary. The latter are intentionally not bridged across gaps in exploded views. This does not claim standardized vascular density or an inevitable pattern for each IDD severity. Vascular anatomy references: [Gullbrand et al., motion segment review](https://pmc.ncbi.nlm.nih.gov/articles/PMC8607668/), [Fournier et al.](https://doi.org/10.1002/jsp2.1123), [endplate vascular remodeling and transport](https://pmc.ncbi.nlm.nih.gov/articles/PMC8207249/).

The Blender model contains the new 3D vessel curves. For the current baked turntables, the same sampled 3D curves are projected at the matching camera angle, culled on hidden section faces and transformed with the existing load and severity warps. This preserves the original high-resolution atlases, avoids a complete re-render or a new mesh download, and batches the connections into at most 16 Canvas strokes per frame. To reproduce: run `DISC_IDD_GRADE=0 DISC_RENDER_DIR=/tmp/vascular-data blender -b -P scripts/disc/render_disc_model.py -- vascular-links` for each grade 0–4, then `python scripts/disc/export_vascular_links.py /tmp/vascular-data`. If all anatomical atlases are later regenerated from Blender with the connectors baked in, remove the runtime connector projection to avoid double drawing.

Normal marrow feeders and trunks use an illustrative 18% calibre reduction by grade 4; fine terminal and capillary branches use 30% (plus the interbed link-specific taper). These are artistic parameters, not measured human grade-specific values. Pathological ingrowth remains independent. The live atlas uses narrowed projected connecting curves; a complete future atlas re-render is needed to incorporate calibre changes to the pre-existing baked terminal branches.

Vessel visibility is precomputed from ray casts against the exact original anatomical mesh surfaces at 3-degree angle intervals, for both assembled and exploded geometry. During the intro, five separation poses are sampled. Adjacent masks are intersected conservatively, and all visibility values are run-length encoded. The browser clips obscured curve segments without per-pixel readback, dynamic depth buffers, or new atlas images.

The NP microscopy view is a rounded rectangular section of hydrated tissue, not a representation of the gross shape of the entire nucleus. All five grades and separated views share the specimen geometry; collagen and HA-aggrecan are sampled inside the matrix, cell nuclei and labels retain exact projected coordinates, and the illustrated fibrosis and focal clefts remain stage dependent.

### Fissure and capillary-bed refinement

The moderate-to-advanced NP plates illustrate focal, tapering matrix separations with independently irregular lips, variable recess depth and intact tissue bridges rather than a large excision. The separation is a possible human IDD finding, not a fixed clinical grade feature (ORS Spine Section histopathology scoring initiative, https://doi.org/10.1002/jsp2.1167).

The CEP close-up uses smoothly tapered, curved feeding arterioles and draining venules connected to distinct intraosseous trunks, with finer terminal capillary buds adjoining the osseous endplate. Native vessel coverage decreases in this illustrative progression, while focal pathological ingrowth can occur in disrupted regions. Animated flow points follow the exported vessel centreline; inflow and return colors are explanatory rather than literal blood colors. The healthy adult cartilage remains avascular (https://doi.org/10.1002/jsp2.1123; https://pmc.ncbi.nlm.nih.gov/articles/PMC8607668/).

### NP hydrated matrix texture

The magnified NP tissue uses a multiscale procedural material rendered offline: irregular density mottling, nonlamellar matrix relief, microscopic grain, spatially varying clarity and roughness, and soft wet-surface highlights. With increasing illustrative severity, opacity and roughness increase while the colors transition toward fibrotic tan. This material is distinct from the aligned type I collagen fascicles of the AF and does not imply literal pores, measured matrix composition or a histological stain. Cell geometry, HA–aggrecan assemblies, fissures, tissue bridges and projected annotations are unchanged. All ten assembled and exploded NP plates use the same existing WebP animation and deformation pipeline.
