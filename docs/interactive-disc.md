# Interactive anatomical turntable

The homepage embeds an original, stylized 3D lumbar disc motion-segment model rendered in Blender. This is a conceptual anatomical illustration, not a segmentation from patient imaging or a biomechanical simulation. The superior and inferior vertebral bodies are cropped, not complete vertebrae. The nucleus, annular lamellae, cartilaginous endplates and vertebral stumps are modelled independently, with procedural tissue materials. The exposed anatomy now includes explicitly modeled, tissue-associated cellular profiles: rounded nucleus pulposus cells with eccentric nuclei and pericellular matrix, elongated annular cells aligned along alternating lamellar directions, and chondrocyte-like profiles in the cartilage. These are schematic and intentionally enlarged for visibility, not a quantitative representation of cell size, density, distribution, viability or histology. Internal cells are visible in the cutaway and exploded views, not the intact view. The model is not a patient-derived reconstruction.

- Cutaway: 36 azimuth views.
- Intact and exploded: 24 views each.
- The Canvas 2D turntable uses pre-rendered images and does not require WebGL. Visitors can drag, change views, zoom, reset or pause rotation; arrow keys rotate discrete angles. The camera elevation is fixed.
- Atlas dimensions are 1800 x 900, six 600 x 450 frames, three columns and two rows. The cutaway frame 0 is the static cover. Atlases for alternate views load only when selected.
- The renderer pauses outside the viewport, supports reduced-motion preferences, and shows the cover if JavaScript/render assets are unavailable.

To regenerate, install Blender 4.3+ and Pillow, then run at repository root:

```sh
blender -b -t 8 --python scripts/render_disc_model.py -- cutaway 36
blender -b -t 8 --python scripts/render_disc_model.py -- intact 24
blender -b -t 8 --python scripts/render_disc_model.py -- exploded 24
python scripts/pack_disc_frames.py
node --test tests/disc-experience.test.cjs
```

The intermediate PNGs are written to `disc-render-frames/`, or the directory in `DISC_RENDER_DIR`. Do not commit the intermediate frames. The generated WebP atlases belong in `assets/home/disc-model-biological/`.
