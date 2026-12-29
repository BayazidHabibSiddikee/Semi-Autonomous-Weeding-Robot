# Farm art

The lightweight farm uses locally generated isometric building illustrations.
The barn and four structures are stored as transparent WebP files in
`src/assets/`. They were generated for AgriFarma and cropped from the source
images; no remote image service is needed at runtime.

| Asset | Source dimensions after export | Map use |
| --- | --- | --- |
| `farm-barn.webp` | 448 × 407 | Farm landmark |
| `building-irrigation.webp` | 254 × 320 | Irrigation station |
| `building-harvest.webp` | 320 × 265 | Harvest shed |
| `building-silo.webp` | 178 × 320 | Grain silo |
| `building-workshop.webp` | 320 × 283 | Produce workshop |

The map draws these at small sizes. Building finishes use a color filter;
installed modules remain separate overlays. The Godot farm retains its own
meshes and materials for the interactive 3D view.

## Vegetation and surfaces

`flora-*.webp` contains local illustrations for trees, shrubs, ripe tomato,
beans, rice and meadow flowers. The map reuses these images at small sizes;
young crops remain simple vector sprites. `farm-meadow-texture.webp` is a
generated grass surface. The loam and gravel WebP tiles are resized from the
existing Godot textures in `godot-farm/assets/`. All are loaded locally.
