"""
AETHER - every asset, modelled, lit and baked from code.

    npm run assets            everything
    npm run assets glb        sculpture, objects, paper (with vertex AO)
    npm run assets room       architectural room + two baked lightmaps
    npm run assets maps       matcaps + contact shadow
    npm run assets stills     the no-WebGL fallback images

Coordinates are written in three.js space (Y up, +Z toward viewer); B() converts.
The site draws everything unlit: what Blender computes here IS the lighting.
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "public", "models")
TEX = os.path.join(ROOT, "public", "tex")
STILLS = os.path.join(ROOT, "public", "stills")
TAU = math.tau


def B(v):
    return Vector((v[0], -v[2], v[1]))


def lin(hex_color):
    """sRGB hex -> linear RGB for Blender material inputs."""
    out = []
    for i in (1, 3, 5):
        c = int(hex_color[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


IVORY, CHALK, STONE = "#F5F2EB", "#FAF9F5", "#D9D3C7"
LAVENDER, SAGE, PEACH, CHARCOAL = "#B9AFCD", "#B3BEA6", "#E8C2AA", "#3A3835"


# ------------------------------------------------------------------ plumbing
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def use_gpu():
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = True
            bpy.context.scene.cycles.device = "GPU"
            return


def cycles(samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    use_gpu()
    s.view_settings.view_transform = "Standard"
    s.view_settings.exposure = 0


def mat(name, color, rough=0.55, metal=0.0, **extra):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*(lin(color) if isinstance(color, str) else color), 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    for key, value in extra.items():
        bsdf.inputs[key.replace("_", " ")].default_value = value
    return m


def world(color, strength):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*lin(color), 1)
    bg.inputs["Strength"].default_value = strength
    return w


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def activate(*obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def make(name, verts, faces, material=None, smooth=True, angle=40, recalc=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    if recalc:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    if material:
        me.materials.append(material)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(angle))
    return link(bpy.data.objects.new(name, me))


def bevel(ob, width, segments=2):
    activate(ob)
    m = ob.modifiers.new("b", "BEVEL")
    m.width, m.segments, m.limit_method = width, segments, "ANGLE"
    bpy.ops.object.modifier_apply(modifier=m.name)
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.set_sharp_from_angle(angle=math.radians(50))
    return ob


def join(obs, name):
    activate(*obs)
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob


def box(name, size, at, material, bev=0.0, rot=None):
    h = [s / 2 for s in size]
    verts = []
    for x in (-h[0], h[0]):
        for y in (-h[1], h[1]):
            for z in (-h[2], h[2]):
                p = Vector((x, y, z))
                if rot:
                    p = rot @ p
                verts.append(B(p + Vector(at)))
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    ob = make(name, verts, faces, material, smooth=False)
    return bevel(ob, bev) if bev else ob


def ry(a):
    return Matrix.Rotation(a, 3, "Y")


def cylinder(name, radius, height, at, material, seg=48, bev=0.04):
    verts, faces = [], []
    for y in (0, height):
        for i in range(seg):
            a = TAU * i / seg
            verts.append(B((at[0] + math.cos(a) * radius, at[1] + y, at[2] + math.sin(a) * radius)))
    for i in range(seg):
        j = (i + 1) % seg
        faces.append((i, j, j + seg, i + seg))
    faces += [tuple(range(seg)), tuple(range(seg, 2 * seg))]
    ob = make(name, verts, faces, material, angle=35)
    return bevel(ob, bev) if bev else ob


def sphere(name, radius, at, material, sub=4):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=radius)
    bmesh.ops.translate(bm, verts=bm.verts, vec=B(at))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(material)
    return link(bpy.data.objects.new(name, me))


# ------------------------------------------------------------------ sweeping
def superellipse(a, w, h, n):
    c, s = math.cos(a), math.sin(a)
    return math.copysign(abs(c) ** (2 / n), c) * w / 2, math.copysign(abs(s) ** (2 / n), s) * h / 2


def sweep_points(path, section, samples, sides):
    """Ring vertices of a closed sweep using parallel transport (no flipping)."""
    pts = [Vector(path(i / samples)) for i in range(samples)]
    tan = [(pts[(i + 1) % samples] - pts[i - 1]).normalized() for i in range(samples)]
    up = Vector((0, 0, 1)) if abs(tan[0].z) < 0.9 else Vector((0, 1, 0))
    normals = [(up - tan[0] * up.dot(tan[0])).normalized()]
    for i in range(1, samples):
        n = tan[i - 1].rotation_difference(tan[i]) @ normals[-1]
        normals.append((n - tan[i] * n.dot(tan[i])).normalized())
    end = tan[-1].rotation_difference(tan[0]) @ normals[-1]
    fix = math.atan2(end.cross(normals[0]).dot(tan[0]), end.dot(normals[0]))
    verts = []
    for i in range(samples):
        u = i / samples
        n = Matrix.Rotation(fix * u, 3, tan[i]) @ normals[i]
        bi = tan[i].cross(n).normalized()
        for j in range(sides):
            x, y = section(u, j / sides * TAU)
            verts.append(B(pts[i] + n * x + bi * y))
    return verts


def grid_faces(rings, sides):
    return [
        (i * sides + j, ((i + 1) % rings) * sides + j, ((i + 1) % rings) * sides + (j + 1) % sides, i * sides + (j + 1) % sides)
        for i in range(rings)
        for j in range(sides)
    ]


def twisted(width, height, half_turns, n=2.6):
    def section(u, a):
        w = width(u) if callable(width) else width
        h = height(u) if callable(height) else height
        x, y = superellipse(a, w, h, n)
        r = half_turns * math.pi * u
        return x * math.cos(r) - y * math.sin(r), x * math.sin(r) + y * math.cos(r)

    return section


def sweep(name, path, section, samples, sides, material):
    return make(name, sweep_points(path, section, samples, sides), grid_faces(samples, sides), material)


def bake_ao(obs, lift=0.42, distance=1.4, samples=96):
    """Ambient occlusion into vertex colours."""
    scene = bpy.context.scene
    cycles(samples)
    if not scene.world:
        world(CHALK, 1)
    scene.world.light_settings.distance = distance
    scene.render.bake.target = "VERTEX_COLORS"
    for ob in obs:
        attr = ob.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        ob.data.color_attributes.active_color = attr
        activate(ob)
        bpy.ops.object.bake(type="AO")
        for d in attr.data:
            v = lift + (1 - lift) * min(1.0, d.color[0])
            d.color = (v, v, v, 1)


def export(filename, obs, morphs=False):
    os.makedirs(MODELS, exist_ok=True)
    activate(*obs)
    path = os.path.join(MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=not morphs,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_image_format="NONE",
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_morph=morphs,
        export_morph_normal=morphs,
        export_animations=False,
        export_draco_mesh_compression_enable=not morphs,  # Draco cannot hold morph targets
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_color_quantization=8,
    )
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in obs)
    print(f"EXPORTED {filename}: {tris} tris, {os.path.getsize(path) // 1024} KB")


# ------------------------------------------------------------------ 1. ribbon sculpture
def morph_sweep(name, knot, knot_section, ring_radius, ring_section, samples, sides, material):
    """One topology, two shapes: the knot can unwind into a ring the camera flies through."""
    faces = grid_faces(samples, sides)
    ob = make(name, sweep_points(knot, knot_section, samples, sides), faces, material)

    def ring(u):
        return (ring_radius * math.cos(u * TAU), ring_radius * math.sin(u * TAU), 0)

    target = sweep_points(ring, ring_section, samples, sides)
    return ob, target


def add_open_key(ob, target):
    ob.shape_key_add(name="Basis", from_mix=False)
    key = ob.shape_key_add(name="open", from_mix=False)
    for i, v in enumerate(target):
        key.data[i].co = v


def build_ribbon(with_keys=True):
    porcelain = mat("porcelain", "#F1EDE4", 0.32)

    def knot_a(u):
        t = u * TAU
        r = 1.0 + 0.24 * math.cos(3 * t)
        return (1.95 * r * math.cos(t), 2.15 * r * math.sin(t), 0.95 * math.sin(3 * t))

    def knot_b(u):
        t = u * TAU
        p = Vector((1.55 * math.cos(t), 2.0 * math.sin(t), 0.7 * math.sin(2 * t)))
        return Matrix.Rotation(1.1, 3, "Y") @ Matrix.Rotation(0.45, 3, "Z") @ p

    a, ta = morph_sweep("band", knot_a, twisted(lambda u: 0.55 + 0.95 * math.sin(u * TAU * 1.5 + 0.7) ** 2, 0.2, 2),
                        2.75, lambda u, x: superellipse(x, 0.3, 0.72, 2.6), 300, 24, porcelain)
    b, tb = morph_sweep("loop", knot_b, twisted(0.3, 0.3, 2, 2.0),
                        3.35, lambda u, x: superellipse(x, 0.1, 0.1, 2.0), 240, 14, porcelain)
    bake_ao([a, b], lift=0.38)
    if with_keys:
        add_open_key(a, ta)
        add_open_key(b, tb)
    return [a, b]


# ------------------------------------------------------------------ 2. small porcelain objects, stair, frames
def stair_parts(material, count=22, radius=3.2, rise=0.34, turn=0.23, at=(0, 0, 0)):
    out = []
    for i in range(count):
        a = i * turn
        out.append(box(f"tread{i}", (2.3, 0.16, 0.78),
                       (at[0] + math.cos(a) * radius, at[1] + i * rise, at[2] + math.sin(a) * radius),
                       material, bev=0.035, rot=ry(-a)))
    return out


def rect_frame(name, w, h, t, depth, material, at=(0, 0, 0), rot=None, bev=0.03):
    parts = []
    for dx, dy, sx, sy in ((0, h / 2 - t / 2, w, t), (0, -h / 2 + t / 2, w, t),
                           (-w / 2 + t / 2, 0, t, h - 2 * t), (w / 2 - t / 2, 0, t, h - 2 * t)):
        off = Vector((dx, dy, 0))
        if rot:
            off = rot @ off
        parts.append(box(name + "p", (sx, sy, depth), Vector(at) + off, material, bev=bev, rot=rot))
    return join(parts, name)


def build_objects():
    porcelain = mat("porcelain", "#F1EDE4", 0.32)
    out = []
    out.append(join(stair_parts(porcelain, at=(0, -3.6, 0), radius=2.4), "stair"))
    out.append(rect_frame("frame", 8.0, 5.6, 0.34, 0.45, porcelain))

    def knot(u):
        t = u * TAU
        return (0.34 * (math.sin(t) + 2 * math.sin(2 * t)), 0.34 * (math.cos(t) - 2 * math.cos(2 * t)), -0.45 * math.sin(3 * t))

    out.append(sweep("knot", knot, twisted(0.42, 0.42, 2, 3.0), 200, 16, porcelain))
    out.append(sweep("torus", lambda u: (math.cos(u * TAU), math.sin(u * TAU), 0),
                     lambda u, a: superellipse(a, 0.46, 0.46, 2.0), 72, 20, porcelain))

    rings = [cylinder(f"v{i}", 0.34 + 0.62 * math.sin(math.pi * (0.08 + i / 15 * 0.84)) ** 2, 0.1,
                      (0, -1.2 + i * 0.16, 0), porcelain, seg=48, bev=0.025) for i in range(16)]
    out.append(join(rings, "stack"))

    pts = [(-1.3, -1.4), (-1.3, 0.1)]
    pts += [(-math.cos(math.pi * i / 20) * 1.3, 0.1 + math.sin(math.pi * i / 20) * 1.3) for i in range(1, 20)]
    pts += [(1.3, 0.1), (1.3, -1.4), (0.65, -1.4), (0.65, 0.1)]
    pts += [(math.cos(math.pi * i / 20) * 0.65, 0.1 + math.sin(math.pi * i / 20) * 0.65) for i in range(1, 20)]
    pts += [(-0.65, 0.1), (-0.65, -1.4)]
    n = len(pts)
    verts = [B((x, y, 0.32)) for x, y in pts] + [B((x, y, -0.32)) for x, y in pts]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    out.append(bevel(make("arch", verts, faces, porcelain, smooth=False), 0.07, 3))

    out.append(sphere("ball", 1.0, (0, 0, 0), porcelain, sub=4))
    pebble = sphere("pebble", 1.0, (0, 0, 0), porcelain, sub=4)
    for v in pebble.data.vertices:
        d = v.co.normalized()
        v.co = d * (1 + 0.2 * math.sin(d.x * 2.4 + 1) * math.cos(d.y * 2.1) + 0.12 * math.sin(d.z * 3.2))
        v.co.z *= 0.72
    out.append(pebble)

    plinth = cylinder("plinth", 1.0, 1.0, (0, 0, 0), porcelain, seg=64, bev=0.035)
    out.append(plinth)
    for o in out:  # bake each alone so neighbours at the origin do not shade it
        for other in out:
            other.hide_render = other is not o
        bake_ao([o], lift=0.45, distance=0.9, samples=64)
    for o in out:
        o.hide_render = False
    return out


# ------------------------------------------------------------------ 3. paper
def build_paper():
    """Curved sheets with two poses each. three.js blends between them as you scroll."""
    paper = mat("paper", "#F4F0E6", 0.9)
    nx, ny, w, h = 28, 40, 3.2, 4.4
    out = []
    for k, (radius, pleats) in enumerate(((0.62, 4), (0.9, 3), (1.25, 5))):
        flat, curl, fold = [], [], []
        for j in range(ny + 1):
            for i in range(nx + 1):
                u, v = i / nx - 0.5, j / ny
                x, y = u * w, (v - 0.5) * h
                flat.append(B((x, y, 0.1 * math.sin(u * 3.1 + k) * math.sin(v * 2.6))))
                # the upper part rolls toward the viewer
                s = max(0.0, y + h * 0.05)
                if s > 0:
                    a = s / radius
                    curl.append(B((x + u * s * 0.12, -h * 0.05 + radius * math.sin(a), radius * (1 - math.cos(a)))))
                else:
                    curl.append(B((x, y, 0)))
                # accordion fold, pulled shorter as it closes
                p = v * pleats
                tri = abs((p % 2) - 1)
                fold.append(B((x * (1 - 0.06 * tri), y * 0.55, tri * 0.75 - 0.35)))
        faces = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i)
                 for j in range(ny) for i in range(nx)]
        ob = make(f"sheet{k}", flat, faces, paper, angle=50, recalc=False)
        ob.shape_key_add(name="Basis", from_mix=False)
        for name, verts in (("curl", curl), ("fold", fold)):
            key = ob.shape_key_add(name=name, from_mix=False)
            for i, co in enumerate(verts):
                key.data[i].co = co
        out.append(ob)
    return out


def glb():
    reset()
    export("ribbon.glb", build_ribbon(), morphs=True)
    reset()
    export("objects.glb", build_objects())
    reset()
    export("paper.glb", build_paper(), morphs=True)


# ------------------------------------------------------------------ 4. the impossible room (baked)
def build_room():
    plaster = mat("plaster", "#EFEBE2", 0.85)
    floor = mat("floor", "#DDD7CB", 0.8)
    lav, sage, peach = mat("lav", LAVENDER, 0.7), mat("sage", SAGE, 0.7), mat("peach", PEACH, 0.7)
    porcelain = mat("porcelain", "#F1EDE4", 0.32)
    out = [make("floor", [B((-15, 0, -26)), B((15, 0, -26)), B((15, 0, 24)), B((-15, 0, 24))], [(0, 3, 2, 1)], floor, smooth=False, recalc=False)]

    # left wall: tall slots are the "invisible windows" the sun comes through
    z = -24.0
    for i in range(9):
        out.append(box(f"l{i}", (0.6, 13, 3.3), (-14, 7.5, z + 1.65), plaster))
        z += 5.2
    out.append(box("lintel", (0.6, 3, 48), (-14, 15.51, 0), plaster))
    out.append(box("sill", (0.6, 1.0, 48), (-14, 0.5, 0), plaster))
    out.append(box("right", (0.6, 17, 48), (14, 8.5, 0), plaster))
    # back wall with a tall doorway to nowhere
    out.append(box("backl", (10, 17, 0.6), (-9.5, 8.5, -24), plaster))
    out.append(box("backr", (13, 17, 0.6), (8, 8.5, -24), plaster))
    out.append(box("backt", (6, 6, 0.6), (-1.5, 14, -24), plaster))
    out.append(box("beyond", (6, 11, 0.2), (-1.5, 5.5, -27), peach))

    # the floating staircase: a spiral that starts and ends in the air
    out += stair_parts(porcelain, count=30, radius=4.6, rise=0.36, turn=0.21, at=(3.5, 1.4, -12))
    out += [box(f"fs{i}", (3.6, 0.22, 0.9), (-13.2 + 1.8, 6 + i * 0.42, 6 - i * 0.95), plaster, bev=0.04) for i in range(12)]

    out.append(rect_frame("f1", 9, 12, 0.45, 0.5, porcelain, at=(-4.5, 7.2, -8), rot=ry(0.5) @ Matrix.Rotation(0.09, 3, "Z")))
    out.append(rect_frame("f2", 5, 5, 0.3, 0.35, lav, at=(7.5, 10.5, -5), rot=ry(-0.6) @ Matrix.Rotation(-0.24, 3, "Z")))
    out.append(rect_frame("f3", 6, 8, 0.3, 0.35, porcelain, at=(9.8, 4.6, 4), rot=ry(-1.0)))

    out.append(cylinder("p1", 1.15, 17, (-8.5, 0, -16), plaster, seg=48))
    out.append(cylinder("p2", 0.75, 9, (10.5, 0, -15), sage, seg=40))
    out.append(cylinder("plinth", 2.2, 0.8, (-6.5, 0, -1), sage, seg=64, bev=0.06))
    out.append(sphere("orb", 1.7, (-6.5, 2.5, -1), porcelain))
    out.append(cylinder("p3", 0.55, 4.2, (7.2, 0, 7), peach, seg=40))
    out.append(sphere("orb2", 0.8, (7.2, 5.0, 7), lav))
    out.append(sphere("orb3", 1.2, (2.2, 9.5, -17), peach))

    pts = [(-3.4, 0), (-3.4, 5)]
    pts += [(-math.cos(math.pi * i / 24) * 3.4, 5 + math.sin(math.pi * i / 24) * 3.4) for i in range(1, 24)]
    pts += [(3.4, 5), (3.4, 0), (2.4, 0), (2.4, 5)]
    pts += [(math.cos(math.pi * i / 24) * 2.4, 5 + math.sin(math.pi * i / 24) * 2.4) for i in range(1, 24)]
    pts += [(-2.4, 5), (-2.4, 0)]
    n = len(pts)
    verts = [B((x + 7.5, y, -19 + 0.5)) for x, y in pts] + [B((x + 7.5, y, -19 - 0.5)) for x, y in pts]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    out.append(bevel(make("arch", verts, faces, plaster, smooth=False), 0.08))
    return out


def sun(direction_from, color, energy, angle=0.035):
    light = bpy.data.lights.new("sun", "SUN")
    light.energy, light.color, light.angle = energy, color, angle
    ob = link(bpy.data.objects.new("sun", light))
    ob.rotation_euler = B(direction_from).to_track_quat("Z", "Y").to_euler()
    return ob


def bake_room():
    reset()
    os.makedirs(TEX, exist_ok=True)
    cycles(384)
    scene = bpy.context.scene
    world(CHALK, 0.55)
    room = join(build_room(), "room")
    activate(room)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0025)
    bpy.ops.object.mode_set(mode="OBJECT")

    image = bpy.data.images.new("lightmap", 2048, 2048, float_buffer=True)
    for m in room.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        m.node_tree.nodes.active = node
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = 6

    settings = scene.render.image_settings
    for name, direction, color, energy in (
        ("room_am", (-0.82, 0.55, 0.16), (1.0, 0.92, 0.8), 2.5),
        ("room_pm", (-0.62, 0.42, -0.66), (1.0, 0.72, 0.52), 2.3),
    ):
        lamp = sun(direction, color, energy)
        activate(room)
        bpy.ops.object.bake(type="COMBINED")
        settings.file_format, settings.quality = "WEBP", 86
        scene.view_settings.exposure = -0.12
        image.save_render(os.path.join(TEX, name + ".webp"))
        bpy.data.objects.remove(lamp)
        print("BAKED", name, os.path.getsize(os.path.join(TEX, name + ".webp")) // 1024, "KB")
    export("room.glb", [room])


# ------------------------------------------------------------------ matcaps + contact shadow
def softbox(at, size, color, strength):
    m = bpy.data.materials.new("em")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out, em = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs[0], out.inputs[0])
    p = B(at)
    q = (-p).to_track_quat("Z", "Y")
    w, h = size[0] / 2, size[1] / 2
    ob = make("softbox", [p + q @ Vector((x, y, 0)) for x, y in ((-w, -h), (w, -h), (w, h), (-w, h))], [(0, 1, 2, 3)], m, smooth=False, recalc=False)
    ob.visible_camera = False
    return ob


def studio(fill=1.05):
    """Window light from the upper left, warm bounce from below right."""
    world("#D9D4CA", fill)
    softbox((-6, 6, 6), (7, 7), (1.0, 0.97, 0.92), 3.4)
    softbox((7, 1, 2), (2, 9), (0.88, 0.9, 1.0), 0.7)
    softbox((2, -7, 3), (8, 4), (1.0, 0.86, 0.74), 0.5)
    softbox((-3, 3, -7), (5, 2), (1.0, 1.0, 1.0), 1.4)


def camera(at, target, ortho=None, lens=50):
    data = bpy.data.cameras.new("c")
    if ortho:
        data.type, data.ortho_scale = "ORTHO", ortho
    data.lens = lens
    ob = link(bpy.data.objects.new("c", data))
    ob.location = B(at)
    ob.rotation_euler = (B(target) - B(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = ob


def render(path, w, h, fmt="WEBP", quality=86):
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.image_settings.file_format = fmt
    s.render.image_settings.quality = quality
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("RENDERED", os.path.basename(path), os.path.getsize(path) // 1024, "KB")


def maps():
    os.makedirs(TEX, exist_ok=True)
    for name, args in (
        ("porcelain", dict(color="#EEEAE1", rough=0.3, Coat_Weight=0.4)),
        ("satin", dict(color="#E6E2DC", rough=0.52)),
        ("stone", dict(color="#D6D0C4", rough=0.92)),
        ("paper", dict(color="#F3EFE5", rough=1.0)),
        ("metal", dict(color="#D8CBB8", rough=0.26, metal=1.0)),
    ):
        reset()
        cycles(128)
        studio()
        if name == "metal":
            softbox((0, 8, 0), (10, 4), (1, 1, 1), 1.6)
            softbox((-9, 0, -1), (1.2, 10), (1, 0.95, 0.9), 2.0)
        sphere("s", 1.0, (0, 0, 0), mat(name, **args), sub=6)
        camera((0, 0, 8), (0, 0, 0), ortho=2.0)
        render(os.path.join(TEX, f"mc_{name}.webp"), 512, 512, quality=92)

    # the soft shadow the sculpture leaves on the studio floor
    reset()
    cycles(256)
    world("#FFFFFF", 0.55)
    for o in build_ribbon(with_keys=False):
        o.location.z += 3.2
        o.visible_camera = False
    sun((-0.18, 1.0, 0.22), (1, 1, 1), 2.0, angle=0.9)
    make("ground", [B((-6, -0.01, -6)), B((6, -0.01, -6)), B((6, -0.01, 6)), B((-6, -0.01, 6))], [(0, 3, 2, 1)],
         mat("white", (0.8, 0.8, 0.8), 1.0), smooth=False, recalc=False)
    camera((0, 12, 0.001), (0, 0, 0), ortho=12)
    bpy.context.scene.view_settings.exposure = 0.12
    render(os.path.join(TEX, "shadow.webp"), 512, 512, quality=90)


# ------------------------------------------------------------------ fallback stills
def stills():
    os.makedirs(STILLS, exist_ok=True)

    def stage():
        reset()
        cycles(96)
        bpy.context.scene.cycles.use_denoising = True
        studio(0.6)
        bpy.context.scene.render.film_transparent = False

    def backdrop(color=IVORY):
        """A seamless paper sweep, so every still sits in the same ivory studio."""
        m = mat("sweep" + color, color, 0.95)
        profile = [(14, -4.0), (-5, -4.0)]
        profile += [(-5 - 5 * math.sin(math.pi / 2 * i / 16), 1 - 5 * math.cos(math.pi / 2 * i / 16)) for i in range(1, 17)]
        profile.append((-10, 24))
        verts = []
        for z, y in profile:
            verts += [B((-40, y, z)), B((40, y, z))]
        make("sweep", verts, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(profile) - 1)], m, recalc=False)

    def place(o, at, scale=1.0, rot=None):
        c = link(o.copy())
        c.location = B(at)
        c.scale = (scale,) * 3
        if rot:
            c.rotation_euler = rot
        c.hide_render = False
        return c

    def shoot(name, pos=(0, 0.5, 15), target=(0, 0, 0), lens=60):
        camera(pos, target, lens=lens)
        render(os.path.join(STILLS, name + ".webp"), 1600, 1000, quality=82)

    stage(); backdrop(); build_ribbon(with_keys=False)
    shoot("object", target=(-1.6, 0, 0))

    stage(); world(CHALK, 0.62); build_room(); sun((-0.82, 0.55, 0.16), (1.0, 0.93, 0.82), 3.0)
    for o in list(bpy.context.scene.collection.objects):
        if o.name == "softbox":
            bpy.data.objects.remove(o)
    shoot("room", (1.0, 5.5, 19), (-1, 5.5, -10), 24)

    def parts():
        objs = {o.name: o for o in build_objects()}
        for o in objs.values():
            o.hide_render = True
        return objs

    stage(); o = parts(); backdrop()
    glass = mat("glass", "#F4F4F8", 0.12, Transmission_Weight=1.0)
    rng = random.Random(4)
    for i, (x, y, z, s) in enumerate(((-4.5, 1.2, 0, 1.2), (-1.8, -1.0, 1.5, 0.8), (1.2, 1.6, -1, 1.5), (4.2, -0.6, 0.5, 1.0), (0.2, -2.2, 2, 0.55), (5.0, 2.4, -2, 0.7))):
        c = place(o["ball"], (x, y, z), s)
        c.data = c.data.copy()
        c.data.materials[0] = [glass, mat("lv", LAVENDER, 0.4), glass, mat("pc", PEACH, 0.5), mat("sg", SAGE, 0.5), glass][i]
    place(o["knot"], (-2.2, 2.0, -1), 0.9)
    place(o["pebble"], (2.6, -1.9, 1), 0.9)
    shoot("garden")

    stage(); backdrop("#E9E3DA")
    for i, sheet in enumerate(build_paper()):
        sheet.data.shape_keys.key_blocks["curl" if i != 1 else "fold"].value = 0.8
        sheet.location = B(((i - 1) * 4.2, 0.2 * i, -i * 0.6))
        sheet.rotation_euler = (0.05 * i, 0, 0.12 * (i - 1))
    shoot("paper")

    stage(); o = parts(); backdrop("#E4E0E9")
    for i in range(6):
        place(o["frame"], (0, 0, -i * 1.7 + 3), 1.0 - i * 0.02, (0, 0.05 * i, 0))
    place(o["knot"], (0, 0, -4), 1.1)
    shoot("frames", (3.5, 1, 17))

    stage(); o = parts(); backdrop();
    for ob in build_ribbon(with_keys=False):
        ob.location = B((0, 0.6, -0.5))
        ob.scale = (0.75,) * 3
    place(o["plinth"], (0, -4, -0.5), 1.0).scale = (1.7, 1.7, 2.1)
    place(o["frame"], (0, 0.4, -3), 1.05)
    place(o["stair"], (-6, -0.4, -2), 0.7)
    place(o["arch"], (5.2, -2.4, 0), 1.2)
    place(o["ball"], (3.2, -3.2, 2), 0.8)
    place(o["stack"], (6.8, -2.7, -2), 1.1)
    shoot("final", (0, 0.8, 19), (0, -0.4, 0))


if __name__ == "__main__":
    what = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "all"
    steps = {"glb": glb, "room": bake_room, "maps": maps, "stills": stills}
    for name, step in steps.items():
        if what in ("all", name):
            step()
