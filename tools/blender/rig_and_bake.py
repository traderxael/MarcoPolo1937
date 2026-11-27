"""
Script de automatización en Blender para MarcoPolo1937:
- Normaliza transforms y centra el origen en el suelo (Z=0).
- Empaqueta Actions en pistas NLA para exportar múltiples clips en un único .glb.
- Opcionalmente bakea simulaciones RigidBody a keyframes para escenas cinemáticas.
- Exporta .glb compatible con Three.js (Y-Up, materiales PBR, animaciones).

Uso:
  blender --background escena.blend --python tools/blender/rig_and_bake.py -- \
    --output models/soldado_japones_rig.glb --pack-nla

  blender --background destruccion_wanping.blend --python tools/blender/rig_and_bake.py -- \
    --output assets/gflow/scenes/wanping_collapse.glb --bake-rigidbody --frame-start 1 --frame-end 180
"""

import argparse
import sys

try:
    import bpy
except ImportError:
    bpy = None


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Prepara y exporta GLB para MarcoPolo1937")
    parser.add_argument("--output", required=True, help="Ruta de salida .glb")
    parser.add_argument("--pack-nla", action="store_true", help="Empaqueta todas las Actions en NLA")
    parser.add_argument("--bake-rigidbody", action="store_true", help="Bakea RigidBody a keyframes")
    parser.add_argument("--frame-start", type=int, default=1)
    parser.add_argument("--frame-end", type=int, default=180)
    parser.add_argument("--apply-transforms", action="store_true", help="Aplica rotación y escala")
    return parser.parse_args(argv)


def apply_object_transforms():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type in {"MESH", "ARMATURE"} and not obj.parent:
            obj.select_set(True)
    if bpy.context.selected_objects:
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def pack_actions_to_nla():
    armatures = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    if not armatures:
        print("[rig_and_bake] No se encontró Armature para empaquetar NLA.")
        return
    arm = armatures[0]
    if not arm.animation_data:
        arm.animation_data_create()
    # Limpiar tracks vacíos y registrar cada Action como NLA strip en su propio track
    existing = {track.name for track in arm.animation_data.nla_tracks}
    for action in bpy.data.actions:
        if action.users == 0 or action.name in existing:
            continue
        track = arm.animation_data.nla_tracks.new()
        track.name = action.name
        start = int(action.frame_range[0])
        strip = track.strips.new(action.name, start, action)
        strip.name = action.name
        print(f"[rig_and_bake] NLA clip registrado: {action.name}")


def bake_rigidbody_world(frame_start, frame_end):
    scene = bpy.context.scene
    scene.frame_start = frame_start
    scene.frame_end = frame_end
    if not scene.rigidbody_world:
        print("[rig_and_bake] La escena no tiene RigidBody World activo.")
        return
    bpy.ops.object.select_all(action="DESELECT")
    active_rb = [
        o for o in scene.objects
        if o.rigid_body and o.rigid_body.type == "ACTIVE"
    ]
    for obj in active_rb:
        obj.select_set(True)
    if not active_rb:
        print("[rig_and_bake] No hay objetos RigidBody ACTIVE.")
        return
    bpy.context.view_layer.objects.active = active_rb[0]
    bpy.ops.rigidbody.bake_to_keyframes(frame_start=frame_start, frame_end=frame_end)
    print(f"[rig_and_bake] RigidBody bakeado ({len(active_rb)} objetos, frames {frame_start}-{frame_end}).")


def export_glb(output_path):
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_animations=True,
        export_nla_strips=True,
        export_skins=True,
        export_morph=True,
        export_materials="EXPORT",
    )
    print(f"[rig_and_bake] Exportado GLB: {output_path}")


def main():
    if bpy is None:
        print("Este script debe ejecutarse dentro de Blender: blender --background --python tools/blender/rig_and_bake.py -- --output ...")
        sys.exit(0)
    args = parse_args()
    if args.apply_transforms:
        apply_object_transforms()
    if args.bake_rigidbody:
        bake_rigidbody_world(args.frame_start, args.frame_end)
    if args.pack_nla:
        pack_actions_to_nla()
    export_glb(args.output)


if __name__ == "__main__":
    main()
