"""
Auto-rigging humanoide (compatible con Mixamo) y generación de 8 clips NLA
en Blender 5.3+ para MarcoPolo1937.

Genera esqueleto proporcional al bounding box del modelo, limpia mallas AI,
aplica pesos automáticos (con respaldo determinista por distancia inversa si
Bone Heat falla en geometría non-manifold) y exporta .glb Y-Up (+Z frente) con:
  Idle, Walk, Run, Aim, Fire, Reload, Hit, Death

Uso:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python tools/blender/autorig_soldiers.py -- \
    --input models/_originales/soldado_japones_tpose.glb \
    --output models/_originales/soldado_japones_rig.glb \
    --height 1.80
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Auto-rig Mixamo + 8 clips NLA para MarcoPolo1937")
    p.add_argument("--input", required=True, help="Ruta del .glb base en A/T-pose")
    p.add_argument("--output", required=True, help="Ruta de salida del .glb riggeado")
    p.add_argument("--height", type=float, default=1.80, help="Altura normalizada en metros")
    p.add_argument("--yaw-offset", type=float, default=0.0, help="Rotación Z previa en Blender si el modelo no mira +Y/-Y")
    p.add_argument("--decimate", type=float, default=0.22, help="Ratio de decimación previa para WebGL ligero")
    p.add_argument("--max-tex", type=int, default=1024, help="Tamaño máximo de textura en px")
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_and_normalize_mesh(filepath, target_height=1.80, yaw_offset=0.0, decimate_ratio=0.22, max_tex=1024):
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(filepath))
    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w > max_tex or h > max_tex:
            sc = max_tex / max(w, h)
            img.scale(max(64, int(w * sc)), max(64, int(h * sc)))

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No se encontraron mallas en {filepath}")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()

    mesh_obj = bpy.context.view_layer.objects.active
    mesh_obj.name = "SoldierMesh"

    if 0.05 < decimate_ratio < 0.99 and len(mesh_obj.data.polygons) > 8000:
        mod = mesh_obj.modifiers.new(name="DecimateRig", type="DECIMATE")
        mod.ratio = decimate_ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)

    # Aplicar transformaciones de importación (convierte glTF Y-up a Blender Z-up)
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Eliminar objetos auxiliares vacíos o cámaras
    for obj in list(bpy.context.scene.objects):
        if obj != mesh_obj:
            bpy.data.objects.remove(obj, do_unlink=True)

    if abs(yaw_offset) > 1e-4:
        mesh_obj.rotation_euler.z = yaw_offset
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    # Limpieza ligera de geometría AI (vértices duplicados y normales)
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(mesh_obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.update_edit_mesh(mesh_obj.data)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Normalizar altura y apoyar pies en Z=0, centrado en X=0, Y=0
    coords = [mesh_obj.matrix_world @ v.co for v in mesh_obj.data.vertices]
    min_x = min(c.x for c in coords)
    max_x = max(c.x for c in coords)
    min_y = min(c.y for c in coords)
    max_y = max(c.y for c in coords)
    min_z = min(c.z for c in coords)
    max_z = max(c.z for c in coords)
    h = max(0.01, max_z - min_z)
    scale = target_height / h
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5

    for v in mesh_obj.data.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - min_z) * scale

    mesh_obj.data.update()
    # Verificar orientación: glTF +Z corresponde a Blender -Y si miraba al frente (+Y exporta como -Z en glTF según ejes)
    # En export_scene.gltf(export_yup=True): Blender +X -> +X, +Z -> +Y, -Y -> +Z.
    # Si el modelo mira hacia -Y en Blender, en Three.js mirará hacia +Z.
    coords2 = [v.co for v in mesh_obj.data.vertices]
    span_x = max(c.x for c in coords2) - min(c.x for c in coords2)
    span_y = max(c.y for c in coords2) - min(c.y for c in coords2)
    print(f"[autorig] Mesh normalizada: verts={len(mesh_obj.data.vertices)}, spanX={span_x:.2f}, spanY={span_y:.2f}, H={target_height:.2f}")
    return mesh_obj, span_x, target_height


def detect_arm_spread(mesh_obj, H):
    """Estima si es T-pose (brazos altos) o A-pose y dónde terminan las manos."""
    upper_verts = [v.co for v in mesh_obj.data.vertices if H * 0.52 <= v.co.z <= H * 0.88]
    if not upper_verts:
        return H * 0.36, H * 0.62
    max_arm_x = max(abs(c.x) for c in upper_verts)
    outer_verts = [c for c in upper_verts if abs(c.x) > max_arm_x * 0.80]
    hand_z = sum(c.z for c in outer_verts) / max(1, len(outer_verts)) if outer_verts else H * 0.58
    return max(0.28, max_arm_x * 0.90), max(H * 0.44, min(H * 0.82, hand_z))


def build_humanoid_armature(mesh_obj, H):
    hand_x, hand_z = detect_arm_spread(mesh_obj, H)
    sh_x = min(hand_x * 0.34, H * 0.125)
    sh_z = H * 0.785
    elb_x = (sh_x + hand_x) * 0.50
    elb_z = (sh_z + hand_z) * 0.52
    hip_x = H * 0.065

    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm_obj = bpy.context.view_layer.objects.active
    arm_obj.name = "Armature"
    arm_data = arm_obj.data
    arm_data.name = "MixamoRig"

    # Limpiar hueso por defecto
    for b in list(arm_data.edit_bones):
        arm_data.edit_bones.remove(b)

    def add_bone(name, head, tail, parent=None, connect=False):
        b = arm_data.edit_bones.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = parent
            b.use_connect = connect
        return b

    # Columna y cabeza (Blender Z-up, personaje mirando -Y -> +Z en Three.js)
    hips = add_bone("mixamorig:Hips", (0, 0, H * 0.52), (0, 0, H * 0.58))
    spine = add_bone("mixamorig:Spine", (0, 0, H * 0.58), (0, 0, H * 0.68), hips, True)
    chest = add_bone("mixamorig:Spine2", (0, 0, H * 0.68), (0, 0, H * 0.81), spine, True)
    neck = add_bone("mixamorig:Neck", (0, 0, H * 0.81), (0, 0, H * 0.865), chest, True)
    add_bone("mixamorig:Head", (0, 0, H * 0.865), (0, 0, H * 0.99), neck, True)

    # Brazos bilaterales (+X izq del personaje mirando -Y, -X derecha)
    for side, sx in [("Left", 1.0), ("Right", -1.0)]:
        clav = add_bone(f"mixamorig:{side}Shoulder", (sx * 0.03, 0, sh_z), (sx * sh_x, 0, sh_z), chest, False)
        uarm = add_bone(f"mixamorig:{side}Arm", (sx * sh_x, 0, sh_z), (sx * elb_x, 0, elb_z), clav, True)
        farm = add_bone(f"mixamorig:{side}ForeArm", (sx * elb_x, 0, elb_z), (sx * hand_x * 0.88, 0, hand_z), uarm, True)
        add_bone(f"mixamorig:{side}Hand", (sx * hand_x * 0.88, 0, hand_z), (sx * hand_x, 0, hand_z - 0.02), farm, True)

    # Piernas bilaterales
    for side, sx in [("Left", 1.0), ("Right", -1.0)]:
        upleg = add_bone(f"mixamorig:{side}UpLeg", (sx * hip_x, 0, H * 0.50), (sx * hip_x, 0, H * 0.27), hips, False)
        shin = add_bone(f"mixamorig:{side}Leg", (sx * hip_x, 0, H * 0.27), (sx * hip_x, 0.01, H * 0.055), upleg, True)
        add_bone(f"mixamorig:{side}Foot", (sx * hip_x, 0.01, H * 0.055), (sx * hip_x, -0.14, 0.01), shin, True)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def point_segment_dist(p, a, b):
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    proj = a + ab * t
    return (p - proj).length


def bind_with_fallback(mesh_obj, arm_obj, H):
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    heat_ok = False
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
        heat_ok = True
    except Exception as ex:
        print(f"[autorig] ARMATURE_AUTO lanzó excepción ({ex}); usando respaldo geométrico.")

    # Verificar cuántos vértices quedaron con peso > 0
    if not mesh_obj.vertex_groups:
        bpy.ops.object.parent_set(type="ARMATURE_NAME")

    unweighted = [v.index for v in mesh_obj.data.vertices if len(v.groups) == 0]
    if heat_ok and len(unweighted) < len(mesh_obj.data.vertices) * 0.08:
        # Limpiar cualquier vértice huérfano pequeño asignándolo al hueso más cercano
        if unweighted:
            assign_distance_weights(mesh_obj, arm_obj, unweighted, H)
        print(f"[autorig] Bone Heat OK (huérfanos reparados: {len(unweighted)})")
        return

    print(f"[autorig] Aplicando pesos deterministas por distancia inversa (sin asignar: {len(unweighted)}/{len(mesh_obj.data.vertices)})")
    assign_distance_weights(mesh_obj, arm_obj, list(range(len(mesh_obj.data.vertices))), H)


def assign_distance_weights(mesh_obj, arm_obj, vert_indices, H):
    # Asegurar vertex groups para todos los huesos con separación anatómica estricta
    vg_by_name = {vg.name: vg for vg in mesh_obj.vertex_groups}
    bones_info = []
    for bone in arm_obj.data.bones:
        vg = vg_by_name.get(bone.name) or mesh_obj.vertex_groups.new(name=bone.name)
        vg_by_name[bone.name] = vg
        is_arm = any(k in bone.name for k in ("Shoulder", "Arm", "ForeArm", "Hand"))
        is_leg = any(k in bone.name for k in ("UpLeg", "Leg", "Foot"))
        side = 1 if "Left" in bone.name else (-1 if "Right" in bone.name else 0)
        bones_info.append((vg, bone.head_local.copy(), bone.tail_local.copy(), is_arm, is_leg, side))

    verts = mesh_obj.data.vertices
    for idx in vert_indices:
        co = verts[idx].co
        vx_side = 1 if co.x > 0.025 else (-1 if co.x < -0.025 else 0)
        dists = []
        for vg, a, b, is_arm, is_leg, side in bones_info:
            d = point_segment_dist(co, a, b)
            if side != 0 and vx_side != 0 and side != vx_side:
                d += 2.0
            # Proteger torso/faldón de ser jalados por huesos de brazos/manos
            if is_arm and (co.z < H * 0.48 or abs(co.x) < H * 0.125):
                d += 2.2
            # Proteger tronco superior de huesos de piernas
            if is_leg and co.z > H * 0.56:
                d += 2.0
            dists.append((d, vg))
        dists.sort(key=lambda item: item[0])
        top = dists[:3]
        weights = []
        for d, vg in top:
            w = 1.0 / ((max(0.02, d)) ** 2.6)
            weights.append((vg, w))
        total = sum(w for _, w in weights) or 1.0
        for vg, w in weights:
            vg.add([idx], w / total, "REPLACE")


def build_clip(arm_obj, name, frame_end, keyframe_fn):
    action = bpy.data.actions.new(name=name)
    if not arm_obj.animation_data:
        arm_obj.animation_data_create()
    arm_obj.animation_data.action = action
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = frame_end

    bpy.ops.object.mode_set(mode="POSE")
    p_bones = arm_obj.pose.bones
    rest3_cache = {}
    for pb in p_bones:
        pb.rotation_mode = "XYZ"
        rest3_cache[pb.name] = pb.bone.matrix_local.to_3x3()

    def reset_pose():
        for pb in p_bones:
            pb.location = Vector((0, 0, 0))
            pb.rotation_euler = Euler((0, 0, 0), "XYZ")

    def rot_world(bone_name, rx=0.0, ry=0.0, rz=0.0):
        """Aplica rotación en ejes del mundo Blender (+X izq, -Y frente, +Z arriba)."""
        pb = p_bones.get(bone_name)
        if not pb:
            return
        rest3 = rest3_cache[bone_name]
        delta_w = Euler((rx, ry, rz), "XYZ").to_matrix()
        delta_l = rest3.inverted() @ delta_w @ rest3
        pb.rotation_euler = delta_l.to_euler("XYZ")

    def loc_world(bone_name, lx=0.0, ly=0.0, lz=0.0):
        pb = p_bones.get(bone_name)
        if not pb:
            return
        rest3 = rest3_cache[bone_name]
        pb.location = rest3.inverted() @ Vector((lx, ly, lz))

    keyframe_fn(p_bones, reset_pose, rot_world, loc_world, frame_end)

    bpy.ops.object.mode_set(mode="OBJECT")
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.name = name
    arm_obj.animation_data.action = None
    return action


def key_all(p_bones, frame):
    for pb in p_bones:
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if pb.name == "mixamorig:Hips":
            pb.keyframe_insert(data_path="location", frame=frame)


def generate_all_combat_clips(arm_obj):
    # En mundo Blender (+X izq, -Y frente, +Z arriba):
    # Extremidades colgando (-Z): -rx balancea hacia el frente (-Y); +rx hacia atrás (+Y).
    # Torso hacia arriba (+Z): +rx inclina hacia el frente (-Y); -rx hacia atrás (+Y).
    # Brazo izq (+X) / der (-X): rz < 0 (izq) y rz > 0 (der) cierran hacia el frente (-Y).

    # 1. Idle (48f loop suave respetando A-pose natural)
    def clip_idle(pb, reset, rot, loc, end):
        for f, ph in [(1, 0.0), (13, 0.5), (25, 1.0), (37, 0.5), (end, 0.0)]:
            reset()
            loc("mixamorig:Hips", 0, 0, -0.012 * ph)
            rot("mixamorig:Spine", 0.025 * ph, 0, 0.02 * (ph - 0.5))
            rot("mixamorig:Spine2", -0.03 * ph, 0, 0)
            rot("mixamorig:Head", 0.025 * ph, 0, 0.05 * (ph - 0.5))
            rot("mixamorig:LeftArm", -0.08, 0, -0.10 - 0.02 * ph)
            rot("mixamorig:RightArm", -0.12, 0, 0.14 + 0.02 * ph)
            rot("mixamorig:LeftForeArm", -0.18, 0, -0.10)
            rot("mixamorig:RightForeArm", -0.22, 0, 0.10)
            key_all(pb, f)

    # 2. Walk (32f loop)
    def clip_walk(pb, reset, rot, loc, end):
        samples = [(1, 0), (9, math.pi * 0.5), (17, math.pi), (25, math.pi * 1.5), (end, math.pi * 2)]
        for f, a in samples:
            s = math.sin(a)
            bob = abs(math.cos(a)) * 0.03
            reset()
            loc("mixamorig:Hips", 0, 0, bob - 0.02)
            rot("mixamorig:Spine", 0.06, 0, -s * 0.07)
            rot("mixamorig:Spine2", 0.04, 0, s * 0.06)
            rot("mixamorig:LeftUpLeg", -s * 0.42, 0, 0)
            rot("mixamorig:LeftLeg", max(0.05, -s * 0.35 + 0.25), 0, 0)
            rot("mixamorig:RightUpLeg", s * 0.42, 0, 0)
            rot("mixamorig:RightLeg", max(0.05, s * 0.35 + 0.25), 0, 0)
            rot("mixamorig:LeftArm", s * 0.26 - 0.08, 0, -0.12)
            rot("mixamorig:RightArm", -s * 0.26 - 0.12, 0, 0.14)
            rot("mixamorig:LeftForeArm", -0.24, 0, -0.10)
            rot("mixamorig:RightForeArm", -0.28, 0, 0.10)
            key_all(pb, f)

    # 3. Run (20f loop)
    def clip_run(pb, reset, rot, loc, end):
        samples = [(1, 0), (6, math.pi * 0.5), (11, math.pi), (16, math.pi * 1.5), (end, math.pi * 2)]
        for f, a in samples:
            s = math.sin(a)
            bob = abs(math.cos(a)) * 0.055
            reset()
            loc("mixamorig:Hips", 0, 0, bob - 0.045)
            rot("mixamorig:Spine", 0.16, 0, -s * 0.10)
            rot("mixamorig:Spine2", 0.10, 0, s * 0.09)
            rot("mixamorig:Head", -0.12, 0, 0)
            rot("mixamorig:LeftUpLeg", -s * 0.64, 0, 0)
            rot("mixamorig:LeftLeg", max(0.10, -s * 0.48 + 0.42), 0, 0)
            rot("mixamorig:RightUpLeg", s * 0.64, 0, 0)
            rot("mixamorig:RightLeg", max(0.10, s * 0.48 + 0.42), 0, 0)
            rot("mixamorig:LeftArm", s * 0.45 - 0.14, 0, -0.18)
            rot("mixamorig:RightArm", -s * 0.45 - 0.16, 0, 0.18)
            rot("mixamorig:LeftForeArm", -0.48, 0, -0.14)
            rot("mixamorig:RightForeArm", -0.48, 0, 0.14)
            key_all(pb, f)

    # 4. Aim (24f loop: brazos al frente sujetando arma)
    def clip_aim(pb, reset, rot, loc, end):
        for f, b in [(1, 0.0), (13, 1.0), (end, 0.0)]:
            reset()
            loc("mixamorig:Hips", 0, 0, -0.04)
            rot("mixamorig:Spine", 0.06, 0, -0.12)
            rot("mixamorig:Spine2", 0.04 + 0.02 * b, 0, 0.08)
            rot("mixamorig:Head", -0.05, 0, 0.04)
            rot("mixamorig:LeftUpLeg", -0.12, 0, 0)
            rot("mixamorig:LeftLeg", 0.16, 0, 0)
            rot("mixamorig:RightUpLeg", 0.10, 0, 0)
            rot("mixamorig:LeftArm", -0.58, 0, -0.34)
            rot("mixamorig:LeftForeArm", -0.35, 0, -0.25)
            rot("mixamorig:RightArm", -0.66, 0, 0.28)
            rot("mixamorig:RightForeArm", -0.42, 0, 0.20)
            key_all(pb, f)

    # 5. Fire (12f retroceso limpio)
    def clip_fire(pb, reset, rot, loc, end):
        for f, kick in [(1, 0.0), (3, 1.0), (7, 0.35), (end, 0.0)]:
            reset()
            loc("mixamorig:Hips", 0, 0, -0.04)
            rot("mixamorig:Spine", 0.06 - kick * 0.10, 0, -0.12)
            rot("mixamorig:Spine2", 0.04 - kick * 0.14, 0, 0.08)
            rot("mixamorig:Head", -0.05 - kick * 0.08, 0, 0)
            rot("mixamorig:LeftArm", -0.58 - kick * 0.14, 0, -0.34)
            rot("mixamorig:LeftForeArm", -0.35, 0, -0.25)
            rot("mixamorig:RightArm", -0.66 - kick * 0.16, 0, 0.28)
            rot("mixamorig:RightForeArm", -0.42, 0, 0.20)
            key_all(pb, f)

    # 6. Reload (36f)
    def clip_reload(pb, reset, rot, loc, end):
        for f, t in [(1, 0.0), (12, 1.0), (24, 1.0), (end, 0.0)]:
            reset()
            loc("mixamorig:Hips", 0, 0, -0.03)
            rot("mixamorig:Spine", 0.08 * t, 0, -0.08)
            rot("mixamorig:Head", 0.12 * t, 0, -0.06 * t)
            rot("mixamorig:LeftArm", -0.52, 0, -0.32)
            rot("mixamorig:LeftForeArm", -0.35, 0, -0.20)
            rot("mixamorig:RightArm", -0.66 + 0.48 * t, 0, 0.28 - 0.12 * t)
            rot("mixamorig:RightForeArm", -0.40 - 0.25 * t, 0, 0.15)
            key_all(pb, f)

    # 7. Hit (14f retroceso de impacto)
    def clip_hit(pb, reset, rot, loc, end):
        for f, fl in [(1, 0.0), (4, 1.0), (9, 0.4), (end, 0.0)]:
            reset()
            rot("mixamorig:Spine", -0.22 * fl, 0, 0.12 * fl)
            rot("mixamorig:Spine2", -0.20 * fl, 0, -0.10 * fl)
            rot("mixamorig:Head", -0.24 * fl, 0, 0.15 * fl)
            rot("mixamorig:LeftArm", -0.08 - 0.18 * fl, 0, -0.12)
            rot("mixamorig:RightArm", -0.12 - 0.18 * fl, 0, 0.14)
            key_all(pb, f)

    # 8. Death (28f desplome al suelo)
    def clip_death(pb, reset, rot, loc, end):
        for f, p in [(1, 0.0), (8, 0.35), (17, 0.78), (end, 1.0)]:
            reset()
            loc("mixamorig:Hips", 0, -0.18 * p, -0.78 * p)
            rot("mixamorig:Hips", 1.32 * p, 0.15 * p, 0.20 * p)
            rot("mixamorig:Spine", 0.22 * p, 0, 0)
            rot("mixamorig:Head", -0.18 * p, 0, 0.20 * p)
            rot("mixamorig:LeftUpLeg", -0.40 * p, 0, 0.10 * p)
            rot("mixamorig:LeftLeg", 0.55 * p, 0, 0)
            rot("mixamorig:RightUpLeg", -0.25 * p, 0, -0.10 * p)
            rot("mixamorig:RightLeg", 0.30 * p, 0, 0)
            rot("mixamorig:LeftArm", -0.35 * p, 0, -0.25)
            rot("mixamorig:RightArm", -0.30 * p, 0, 0.25)
            key_all(pb, f)

    for cname, fend, fn in [
        ("Idle", 48, clip_idle),
        ("Walk", 32, clip_walk),
        ("Run", 20, clip_run),
        ("Aim", 24, clip_aim),
        ("Fire", 12, clip_fire),
        ("Reload", 36, clip_reload),
        ("Hit", 14, clip_hit),
        ("Death", 28, clip_death),
    ]:
        build_clip(arm_obj, cname, fend, fn)
        print(f"[autorig] NLA clip generado: {cname} (1-{fend})")


def main():
    args = parse_args()
    clear_scene()
    mesh_obj, _, H = import_and_normalize_mesh(args.input, args.height, args.yaw_offset, args.decimate, args.max_tex)
    arm_obj = build_humanoid_armature(mesh_obj, H)
    bind_with_fallback(mesh_obj, arm_obj, H)
    generate_all_combat_clips(arm_obj)

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(args.output),
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_nla_strips=True,
        export_skins=True,
        export_image_format="WEBP",
        export_image_quality=72,
        export_materials="EXPORT",
    )
    print(f"[autorig] Exportado exitosamente: {args.output}")


if __name__ == "__main__":
    main()
