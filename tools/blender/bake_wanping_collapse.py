"""
Genera y bakea en Blender 5.3 una escena cinemática de derrumbe de almenas
de la muralla de Wanping con física RigidBody convertida a keyframes.

Salida:
  assets/gflow/scenes/wanping_collapse.glb (Y-Up, keyframes bakeados)

Uso:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python tools/blender/bake_wanping_collapse.py -- --output assets/gflow/scenes/wanping_collapse.glb
"""

import argparse
import os
import random
import sys

import bpy


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Bake RigidBody derrumbe de Wanping")
    p.add_argument("--output", default="assets/gflow/scenes/wanping_collapse.glb")
    p.add_argument("--frame-end", type=int, default=110)
    return p.parse_args(argv)


def make_mat(name, rgba, rough=0.88, metal=0.05):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
    return m


def add_rb(obj, rb_type="ACTIVE", mass=45.0, friction=0.72, bounce=0.12):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.rigidbody.object_add(type=rb_type)
    rb = obj.rigid_body
    rb.mass = mass
    rb.friction = friction
    rb.restitution = bounce
    rb.collision_shape = "BOX"
    rb.linear_damping = 0.08
    rb.angular_damping = 0.14


def main():
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = args.frame_end
    scene.render.fps = 24
    bpy.ops.rigidbody.world_add()
    scene.rigidbody_world.substeps_per_frame = 12
    scene.rigidbody_world.solver_iterations = 12

    stone_mat = make_mat("WanpingStone", (0.28, 0.27, 0.25, 1.0), 0.92, 0.02)
    parapet_mat = make_mat("WanpingBrick", (0.33, 0.30, 0.27, 1.0), 0.89, 0.03)
    timber_mat = make_mat("WanpingTimber", (0.24, 0.16, 0.10, 1.0), 0.84, 0.04)

    # Suelo pasivo en Z=0
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, -0.25))
    floor = bpy.context.view_layer.objects.active
    floor.name = "GroundFloor"
    floor.scale = (14.0, 14.0, 0.5)
    bpy.ops.object.transform_apply(scale=True)
    floor.data.materials.append(stone_mat)
    add_rb(floor, "PASSIVE", mass=1.0, friction=0.85, bounce=0.05)

    rng = random.Random(1937)
    active_blocks = []

    # 3 filas de sillares de piedra + almenas superiores
    for row in range(3):
        z = 0.38 + row * 0.76
        cols = 5 if row < 2 else 4
        offset = 0.35 if row == 1 else 0.0
        for col in range(cols):
            x = (col - (cols - 1) * 0.5) * 1.15 + offset
            y = rng.uniform(-0.08, 0.08)
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z))
            blk = bpy.context.view_layer.objects.active
            blk.name = f"MasonryBlock_{row}_{col}"
            blk.scale = (1.08, 0.88, 0.72)
            bpy.ops.object.transform_apply(scale=True)
            blk.data.materials.append(parapet_mat if row == 2 else stone_mat)
            add_rb(blk, "ACTIVE", mass=55.0 - row * 10.0)
            active_blocks.append(blk)

    # Vigas de madera rotas sobre el parapeto
    for i, bx in enumerate([-1.4, 1.3]):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(bx, 0.15, 2.55))
        beam = bpy.context.view_layer.objects.active
        beam.name = f"TimberBeam_{i}"
        beam.scale = (2.2, 0.32, 0.28)
        bpy.ops.object.transform_apply(scale=True)
        beam.data.materials.append(timber_mat)
        add_rb(beam, "ACTIVE", mass=28.0)
        active_blocks.append(beam)

    # Campo de fuerza explosivo simulando impacto de obús de 75mm en el frame 8-14
    bpy.ops.object.effector_add(type="FORCE", location=(-0.3, -0.6, 1.4))
    ff = bpy.context.view_layer.objects.active
    ff.name = "ShellBlastForce"
    ff.field.shape = "POINT"
    ff.field.falloff_type = "SPHERE"
    ff.field.distance_max = 6.0

    ff.field.strength = 0.0
    ff.field.keyframe_insert(data_path="strength", frame=1)
    ff.field.keyframe_insert(data_path="strength", frame=7)
    ff.field.strength = 1850.0
    ff.field.keyframe_insert(data_path="strength", frame=9)
    ff.field.strength = 0.0
    ff.field.keyframe_insert(data_path="strength", frame=15)

    # Simular física RigidBody en headless sin depender de contexto de Viewport
    scene.frame_set(1)
    bpy.ops.ptcache.bake_all(bake=True)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    samples = {obj.name: [] for obj in active_blocks}
    for f in range(1, args.frame_end + 1):
        scene.frame_set(f)
        depsgraph.update()
        for obj in active_blocks:
            ev = obj.evaluated_get(depsgraph)
            loc, rot_q, _ = ev.matrix_world.decompose()
            samples[obj.name].append((f, loc.copy(), rot_q.to_euler("XYZ")))

    # Quitar física RigidBody para que los keyframes manden al exportar
    for obj in active_blocks:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.rigidbody.object_remove()
        obj.rotation_mode = "XYZ"
        for f, loc, rot_e in samples[obj.name]:
            obj.location = loc
            obj.rotation_euler = rot_e
            obj.keyframe_insert(data_path="location", frame=f)
            obj.keyframe_insert(data_path="rotation_euler", frame=f)

    # Desplazar toda la escena frente a la puerta de Wanping para que luzca en cámara ch1
    for obj in active_blocks:
        # Ya está centrada alrededor de (0,0,0) con +Y arriba en glTF; la cinemática la posiciona en el mundo
        pass

    # Quitar el objeto invisible de fuerza y el suelo plano innecesario tras el bakeo
    bpy.data.objects.remove(ff, do_unlink=True)
    bpy.data.objects.remove(floor, do_unlink=True)

    # Seleccionar todos los bloques bakeados y exportar GLB animado
    bpy.ops.object.select_all(action="DESELECT")
    for obj in active_blocks:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = active_blocks[0]

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(args.output),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=True,
        export_materials="EXPORT",
    )
    print(f"[bake_wanping] Exportado GLB RigidBody ({len(active_blocks)} bloques): {args.output}")


if __name__ == "__main__":
    main()
