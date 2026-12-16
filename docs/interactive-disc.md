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
blender -b -t 8 --python scripts/render_disc_model.py -- validate
blender -b -t 8 --python scripts/render_disc_model.py -- cutaway 36
blender -b -t 8 --python scripts/render_disc_model.py -- intact 24
blender -b -t 8 --python scripts/render_disc_model.py -- exploded 24
blender -b -t 8 --python scripts/render_disc_model.py -- assemble 18
python scripts/pack_disc_frames.py
node --test tests/disc-experience.test.cjs
```

The intermediate PNGs are written to `disc-render-frames/`, or the directory in `DISC_RENDER_DIR`. Do not commit the intermediate frames. The generated WebP atlases belong in `assets/home/disc-model-vascular/`.
