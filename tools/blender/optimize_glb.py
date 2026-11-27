"""
Optimiza modelos 3D crudos (.glb) en Blender 5.3:
- Decima geometria de alta densidad manteniendo forma/UVs (< 25k triangulos).
- Reescala texturas embebidas a max 1024px (o 512px).
- Exporta .glb optimizado (WebP/JPEG) Y-Up compatible con Three.js sin depender de npm.
"""
import argparse
import os
import sys
import bpy


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--output", required=True)
    p.add_argument("--ratio", type=float, default=0.22)
    p.add_argument("--max-tex", type=int, default=1024)
    return p.parse_args(argv)


def main():
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.input))

    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w > args.max_tex or h > args.max_tex:
            scale = args.max_tex / max(w, h)
            img.scale(max(64, int(w * scale)), max(64, int(h * scale)))

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for obj in meshes:
        if len(obj.data.polygons) > 6000:
            mod = obj.modifiers.new(name="DecimateOpt", type="DECIMATE")
            mod.ratio = args.ratio
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=mod.name)

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(args.output),
        export_format="GLB",
        export_yup=True,
        export_image_format="WEBP",
        export_image_quality=80,
        export_materials="EXPORT",
    )
    sz = os.path.getsize(args.output) // 1024
    print(f"[optimize_glb] {args.output} ({sz} KB)")


if __name__ == "__main__":
    main()
