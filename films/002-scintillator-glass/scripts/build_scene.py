# -*- coding: utf-8 -*-
"""
build_scene.py  --  Glass scintillator 60 s science animation (Blender 4.2.0, Cycles)

Headless usage:
    blender --factory-startup -b -P build_scene.py
    blender --factory-startup -b -P build_scene.py -- --output /path/to/scintillator_60s.blend

Everything (geometry, materials, volumes, animation) is generated procedurally.
No external / downloadable assets are used.

Timeline (24 fps, 1440 frames = 60 s):
    Part 1   frame    1 -  480  (0-20 s)   generic scintillator principle, single crystal vs glass
    Part 2   frame  481 -  960  (20-40 s)  1:1:1 melt-quench -> UV 365 nm excitation ->
                                          fluorescence -> UV off, room-temperature phosphorescence
    Part 3   frame  961 - 1440  (40-60 s)  push-in to the hydrogen-bond network, f/2.8 DOF
"""

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix, Euler

# =============================================================================
#  GLOBAL CONFIGURATION
# =============================================================================
RES_X, RES_Y = 1920, 1080
FPS = 24
FRAME_START, FRAME_END = 1, 1440

# Six core key frames (one per core shot)
KEYFRAMES = [240, 560, 672, 780, 900, 1320]

KEYFRAME_INFO = {
    240:  "KF1_Part1_Principle: X/gamma rays excite single crystal vs glass -> visible scintillation",
    560:  "KF2_Part2_MeltQuench: -COOH + -OH + ZnCl2 (1:1:1) molten state -> transparent glass",
    672:  "KF3_Part2_UV365_On: collimated 365 nm head fires violet volumetric beam onto glass",
    780:  "KF4_Part2_Fluorescence: steady cyan-green fluorescence + 3D photons emitted outward",
    900:  "KF5_Part2_Phosphorescence: UV off, emerald room-temperature afterglow",
    1320: "KF6_Part3_HBondNetwork: inside the glass, -COOH/-OH/ZnCl2 clusters + glowing H-bonds, f/2.8",
}

OUTPUT_BLEND = "scintillator_60s.blend"

# ---- colours (linear RGB) ----------------------------------------------------
C_FLUO = (0.10, 1.00, 0.62)     # cyan-green fluorescence
C_PHOS = (0.18, 1.00, 0.22)     # emerald phosphorescence
C_UV = (0.42, 0.10, 1.00)       # 365 nm visualised as deep violet
C_XRAY = (0.72, 0.86, 1.00)
C_CRYSTAL = (0.25, 0.45, 1.00)  # blue emission of the inorganic single crystal
C_AMBER = (1.00, 0.42, 0.05)
C_HBOND = (0.20, 0.90, 1.00)

# ---- layout ------------------------------------------------------------------
GLASS_CENTER = Vector((0.0, 0.0, 0.6))
GLASS_DIMS = (2.0, 1.4, 0.9)          # glass block: z 0.15 .. 1.05, front face y = -0.7
CRYSTAL_CENTER = Vector((-2.6, 0.9, 0.55))
LAMP_FRONT = Vector((1.6, -3.2, 0.9))  # front of the quartz lens of the UV head
XRAY_OFFSET = Vector((-0.7, 1.5, 3.9))  # X-ray source position relative to each target

# ---- camera path: (frame, location, look-at target, focal length mm) ---------
CAM_KEYS = [
    (1,    (-1.50, -7.60, 3.00), (-1.25, 0.35, 0.62), 38.0),
    (240,  (-1.00, -6.60, 2.60), (-1.25, 0.40, 0.60), 40.0),   # KF1
    (460,  (-0.70, -5.60, 2.30), (-0.60, 0.20, 0.80), 40.0),
    (560,  (-0.60, -4.80, 1.90), (0.00, 0.00, 1.05), 40.0),    # KF2
    (612,  (-2.60, -4.40, 2.20), (0.40, -0.80, 0.85), 36.0),
    (672,  (-4.60, -2.20, 2.30), (0.85, -1.60, 0.72), 35.0),   # KF3
    (780,  (-4.00, -1.40, 1.90), (0.50, -1.00, 0.68), 38.0),   # KF4
    (850,  (-3.00, -2.60, 1.80), (0.15, -0.30, 0.62), 45.0),
    (900,  (-2.40, -3.40, 1.70), (0.05, -0.10, 0.62), 50.0),   # KF5
    (960,  (-1.20, -3.00, 1.30), (0.00, 0.00, 0.62), 50.0),
    (1060, (-0.10, -1.35, 0.72), (0.05, 0.20, 0.62), 40.0),
    (1110, (0.00, -0.88, 0.68), (0.08, 0.20, 0.62), 38.0),
    (1180, (0.05, -0.50, 0.66), (0.12, 0.20, 0.61), 35.0),
    (1320, (0.12, -0.20, 0.66), (0.18, 0.18, 0.60), 35.0),     # KF6
    (1440, (0.30, -0.12, 0.74), (0.10, 0.22, 0.58), 35.0),
]
FSTOP_KEYS = [(1, 5.6), (950, 5.6), (1000, 2.8), (1440, 2.8)]

EPS_SCALE = 1e-4


# =============================================================================
#  GENERIC HELPERS
# =============================================================================
def reset_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in list(bpy.data.collections):
        bpy.data.collections.remove(coll)
    for datablocks in (bpy.data.meshes, bpy.data.materials, bpy.data.lights,
                       bpy.data.cameras, bpy.data.curves, bpy.data.actions):
        for b in list(datablocks):
            if b.users == 0:
                datablocks.remove(b)


def new_collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def new_empty(name, coll, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, size=0.2):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = 'PLAIN_AXES'
    ob.empty_display_size = size
    coll.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    ob.location = loc
    ob.rotation_euler = rot
    return ob


def key(owner, prop, seq):
    """Insert keyframes on owner.prop for a list of (frame, value)."""
    for f, v in seq:
        if isinstance(v, (tuple, list, Vector)):
            v = tuple(v)
            cur = getattr(owner, prop)
            try:
                n = len(cur)
            except TypeError:
                n = len(v)
            if n == 4 and len(v) == 3:
                v = v + (1.0,)
        setattr(owner, prop, v)
        owner.keyframe_insert(prop, frame=f)


def gate_scale(obj, seq):
    """Visibility gate by uniform scale keys: seq = [(frame, s)]."""
    for f, s in seq:
        s = max(float(s), EPS_SCALE)
        obj.scale = (s, s, s)
        obj.keyframe_insert("scale", frame=f)


def set_interp(idblock, substr, mode='LINEAR'):
    ad = getattr(idblock, "animation_data", None)
    if ad is None or ad.action is None:
        return
    for fc in ad.action.fcurves:
        if substr in fc.data_path:
            for kp in fc.keyframe_points:
                kp.interpolation = mode


def make_cyclic_linear(obj):
    ad = obj.animation_data
    if ad is None or ad.action is None:
        return
    for fc in ad.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
        m = fc.modifiers.new(type='CYCLES')
        m.mode_before = 'REPEAT'
        m.mode_after = 'REPEAT'


def look_rot(src, dst, track='-Z', up='Y'):
    d = Vector(dst) - Vector(src)
    return d.to_track_quat(track, up).to_euler()


def dist_point_segment(p, a, b):
    ab = b - a
    L2 = ab.length_squared
    if L2 < 1e-12:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / L2))
    return (p - (a + ab * t)).length


# =============================================================================
#  BMESH GEOMETRY HELPERS
# =============================================================================
def bm_box(bm, center, dims):
    M = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((dims[0], dims[1], dims[2], 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=M)


def bm_cyl(bm, r, h, center=(0, 0, 0), segs=48, r2=None, rot=None):
    M = Matrix.Translation(Vector(center))
    if rot is not None:
        M = M @ rot.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=r, radius2=(r if r2 is None else r2), depth=h, matrix=M)


def bm_sphere(bm, r, center=(0, 0, 0), u=24, v=12, scale=(1, 1, 1), rot=None):
    M = Matrix.Translation(Vector(center))
    if rot is not None:
        M = M @ rot.to_4x4()
    M = M @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r, matrix=M)


def bm_segment(bm, p0, p1, r, segs=12, r2=None):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    L = d.length
    if L < 1e-6:
        return
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    M = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=r, radius2=(r if r2 is None else r2), depth=L, matrix=M)


def bm_tube(bm, r_out, r_in, z0, z1, segs=64, matrix=None):
    M = matrix if matrix is not None else Matrix()

    def ring(r, z):
        return [bm.verts.new(M @ Vector((r * math.cos(2 * math.pi * k / segs),
                                         r * math.sin(2 * math.pi * k / segs), z)))
                for k in range(segs)]
    o0, o1, i0, i1 = ring(r_out, z0), ring(r_out, z1), ring(r_in, z0), ring(r_in, z1)
    for k in range(segs):
        n = (k + 1) % segs
        bm.faces.new((o0[k], o0[n], o1[n], o1[k]))
        bm.faces.new((i0[k], i1[k], i1[n], i0[n]))
        bm.faces.new((o1[k], o1[n], i1[n], i1[k]))
        bm.faces.new((o0[k], i0[k], i0[n], o0[n]))


def bm_torus(bm, R, r, nu=64, nv=16, matrix=None):
    M = matrix if matrix is not None else Matrix()
    rings = []
    for i in range(nu):
        a = 2 * math.pi * i / nu
        ring = []
        for j in range(nv):
            b = 2 * math.pi * j / nv
            p = Vector(((R + r * math.cos(b)) * math.cos(a),
                        (R + r * math.cos(b)) * math.sin(a),
                        r * math.sin(b)))
            ring.append(bm.verts.new(M @ p))
        rings.append(ring)
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((rings[i][j], rings[(i + 1) % nu][j],
                          rings[(i + 1) % nu][(j + 1) % nv], rings[i][(j + 1) % nv]))


def finish(name, bm, coll, mat=None, smooth=True, sharp_angle=35.0,
           loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces:
        f.smooth = smooth
    if smooth and sharp_angle:
        lim = math.radians(sharp_angle)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > lim:
                e.smooth = False
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if mat is not None:
        me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    ob.location = loc
    ob.rotation_euler = rot
    return ob


def add_bevel(ob, width, segments=3, angle=30.0, harden=True):
    m = ob.modifiers.new("Bevel", 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.harden_normals = harden
    try:
        m.miter_outer = 'MITER_ARC'
    except Exception:
        pass
    return m


# =============================================================================
#  SHADER NODE HELPERS
# =============================================================================
def _feed(nt, sock, v):
    if v is None:
        return
    if isinstance(v, bpy.types.NodeSocket):
        nt.links.new(v, sock)
        return
    dv = sock.default_value
    if hasattr(dv, "__len__") and isinstance(v, (tuple, list, Vector)):
        v = tuple(v)
        if len(dv) == 4 and len(v) == 3:
            v = v + (1.0,)
    sock.default_value = v


def pset(nt, node, values):
    for k, v in values.items():
        s = node.inputs.get(k)
        if s is not None:
            _feed(nt, s, v)


def M_(nt, op, a, b=None, clamp=False):
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = op
    n.use_clamp = clamp
    _feed(nt, n.inputs[0], a)
    if b is not None:
        _feed(nt, n.inputs[1], b)
    return n.outputs[0]


def MR(nt, v, fmin, fmax, tmin, tmax, clamp=True):
    n = nt.nodes.new('ShaderNodeMapRange')
    n.data_type = 'FLOAT'
    n.interpolation_type = 'LINEAR'
    n.clamp = clamp
    _feed(nt, n.inputs[0], v)
    _feed(nt, n.inputs[1], fmin)
    _feed(nt, n.inputs[2], fmax)
    _feed(nt, n.inputs[3], tmin)
    _feed(nt, n.inputs[4], tmax)
    return n.outputs[0]


def mix_rgb(nt, fac, a, b):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    n.blend_type = 'MIX'
    n.clamp_factor = True
    fs = [s for s in n.inputs if s.name == 'Factor' and s.type == 'VALUE'][0]
    sa = [s for s in n.inputs if s.name == 'A' and s.type == 'RGBA'][0]
    sb = [s for s in n.inputs if s.name == 'B' and s.type == 'RGBA'][0]
    _feed(nt, fs, fac)
    _feed(nt, sa, a)
    _feed(nt, sb, b)
    return [s for s in n.outputs if s.type == 'RGBA'][0]


def value_node(nt, name, v):
    n = nt.nodes.new('ShaderNodeValue')
    n.name = name
    n.label = name
    n.outputs[0].default_value = v
    return n


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return m, nt, out


def mat_flags(m, homogeneous=None, no_emission_sampling=False):
    try:
        if homogeneous is not None:
            m.cycles.homogeneous_volume = homogeneous
    except Exception:
        pass
    if no_emission_sampling:
        try:
            m.cycles.emission_sampling = 'NONE'
        except Exception:
            pass


# =============================================================================
#  MATERIALS
# =============================================================================
def mat_principled(name, color, metallic=0.0, rough=0.4, extra=None):
    m, nt, out = new_mat(name)
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    vals = {"Base Color": color, "Metallic": metallic, "Roughness": rough}
    if extra:
        vals.update(extra)
    pset(nt, b, vals)
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    return m


def mat_emit(name, color, strength):
    m, nt, out = new_mat(name)
    em = nt.nodes.new('ShaderNodeEmission')
    pset(nt, em, {"Color": color, "Strength": strength})
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    mat_flags(m, no_emission_sampling=True)
    return m, em


def mat_vol_emit(name, color, strength, scatter_density=None, scatter_color=(1, 1, 1), aniso=0.55):
    m, nt, out = new_mat(name)
    em = nt.nodes.new('ShaderNodeEmission')
    pset(nt, em, {"Color": color, "Strength": strength})
    shader = em.outputs[0]
    sc = None
    if scatter_density is not None:
        sc = nt.nodes.new('ShaderNodeVolumeScatter')
        pset(nt, sc, {"Color": scatter_color, "Density": scatter_density, "Anisotropy": aniso})
        add = nt.nodes.new('ShaderNodeAddShader')
        nt.links.new(em.outputs[0], add.inputs[0])
        nt.links.new(sc.outputs[0], add.inputs[1])
        shader = add.outputs[0]
    nt.links.new(shader, out.inputs['Volume'])
    mat_flags(m, homogeneous=True, no_emission_sampling=True)
    return m, em, sc


def mat_steel(name, color=(0.62, 0.62, 0.60), base_rough=0.15):
    """Brushed stainless steel with anisotropic streaks."""
    m, nt, out = new_mat(name)
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0, 90.0, 90.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nz = nt.nodes.new('ShaderNodeTexNoise')
    pset(nt, nz, {"Scale": 4.0, "Detail": 3.0, "Roughness": 0.55})
    nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    r = MR(nt, nz.outputs['Fac'], 0.3, 0.7, base_rough, base_rough + 0.10)
    pset(nt, b, {"Base Color": color, "Metallic": 1.0, "Roughness": r,
                 "Anisotropic": 0.55})
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    return m


def mat_brass_knurl(name, knob_radius=0.13, n_teeth=36):
    """Brass with procedural diamond knurling on the cylindrical side (axis = local Z)."""
    m, nt, out = new_mat(name)
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    x, y, z = sep.outputs['X'], sep.outputs['Y'], sep.outputs['Z']
    theta = M_(nt, 'ARCTAN2', y, x)
    k = n_teeth / knob_radius
    nth = M_(nt, 'MULTIPLY', theta, float(n_teeth))
    kz = M_(nt, 'MULTIPLY', z, k)
    a = M_(nt, 'ABSOLUTE', M_(nt, 'SINE', M_(nt, 'ADD', nth, kz)))
    c = M_(nt, 'ABSOLUTE', M_(nt, 'SINE', M_(nt, 'SUBTRACT', nth, kz)))
    h = M_(nt, 'MULTIPLY', a, c)
    rad = M_(nt, 'SQRT', M_(nt, 'ADD', M_(nt, 'MULTIPLY', x, x), M_(nt, 'MULTIPLY', y, y)))
    side = MR(nt, rad, knob_radius * 0.86, knob_radius * 0.96, 0.0, 1.0)
    hm = M_(nt, 'MULTIPLY', h, side)
    bump = nt.nodes.new('ShaderNodeBump')
    pset(nt, bump, {"Strength": 0.75, "Distance": 0.004, "Height": hm})
    rough = MR(nt, hm, 0.0, 1.0, 0.24, 0.36)
    pset(nt, b, {"Base Color": (0.80, 0.58, 0.26), "Metallic": 1.0,
                 "Roughness": rough, "Normal": bump.outputs[0]})
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    return m


def mat_breadboard(name, pitch=0.5, r_hole=0.06, r_csk=0.095):
    """Black anodised aluminium breadboard with procedural countersunk M6 thread holes."""
    m, nt, out = new_mat(name)
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])

    def centred(c):
        f = M_(nt, 'FRACT', M_(nt, 'ADD', M_(nt, 'DIVIDE', c, pitch), 0.5))
        return M_(nt, 'MULTIPLY', M_(nt, 'SUBTRACT', f, 0.5), pitch)
    dx, dy = centred(sep.outputs['X']), centred(sep.outputs['Y'])
    r = M_(nt, 'SQRT', M_(nt, 'ADD', M_(nt, 'MULTIPLY', dx, dx), M_(nt, 'MULTIPLY', dy, dy)))

    # only on the top face
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    nsep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['Normal'], nsep.inputs[0])
    top = MR(nt, nsep.outputs['Z'], 0.5, 0.9, 0.0, 1.0)

    hole = M_(nt, 'MULTIPLY', MR(nt, r, r_hole + 0.003, r_hole - 0.003, 0.0, 1.0), top)
    disc = M_(nt, 'MULTIPLY', MR(nt, r, r_csk + 0.003, r_csk - 0.003, 0.0, 1.0), top)
    csk_ring = M_(nt, 'MAXIMUM', M_(nt, 'SUBTRACT', disc, hole), 0.0)
    cone = M_(nt, 'MULTIPLY', MR(nt, r, r_hole, r_csk, -1.0, 0.0), top)
    threads = M_(nt, 'MULTIPLY', M_(nt, 'SINE', M_(nt, 'MULTIPLY', r, 2 * math.pi / 0.0065)), 0.08)
    height = M_(nt, 'ADD', M_(nt, 'MULTIPLY', cone, 0.5),
                M_(nt, 'MULTIPLY', hole, M_(nt, 'SUBTRACT', threads, 0.6)))

    bump = nt.nodes.new('ShaderNodeBump')
    pset(nt, bump, {"Strength": 0.9, "Distance": 0.03, "Height": height})

    # subtle large scale smudges
    nz = nt.nodes.new('ShaderNodeTexNoise')
    pset(nt, nz, {"Scale": 1.6, "Detail": 6.0, "Roughness": 0.6})
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    base_rough = MR(nt, nz.outputs['Fac'], 0.3, 0.7, 0.32, 0.46)

    col = mix_rgb(nt, csk_ring, (0.011, 0.011, 0.013), (0.06, 0.06, 0.065))
    col = mix_rgb(nt, hole, col, (0.0012, 0.0012, 0.0014))
    rough = M_(nt, 'ADD', M_(nt, 'MULTIPLY', base_rough, M_(nt, 'SUBTRACT', 1.0, csk_ring)),
               M_(nt, 'MULTIPLY', csk_ring, 0.22))
    rough = M_(nt, 'ADD', rough, M_(nt, 'MULTIPLY', hole, 0.5), clamp=True)
    metal = M_(nt, 'MULTIPLY', csk_ring, 0.85)
    pset(nt, b, {"Base Color": col, "Roughness": rough, "Metallic": metal,
                 "Coat Weight": 0.25, "Coat Roughness": 0.35,
                 "Normal": bump.outputs[0]})
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    return m


def mat_glass():
    """Optical glass block: IOR 1.54, noisy micro roughness, volume absorption/scatter/emission."""
    m, nt, out = new_mat("M_ScintGlass")
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord')

    n1 = nt.nodes.new('ShaderNodeTexNoise')
    pset(nt, n1, {"Scale": 18.0, "Detail": 6.0, "Roughness": 0.55})
    nt.links.new(tc.outputs['Object'], n1.inputs['Vector'])
    rough_extra = value_node(nt, "RoughExtra", 0.0)
    rough = M_(nt, 'ADD', MR(nt, n1.outputs['Fac'], 0.3, 0.7, 0.012, 0.05),
               rough_extra.outputs[0], clamp=True)

    n2 = nt.nodes.new('ShaderNodeTexNoise')
    pset(nt, n2, {"Scale": 220.0, "Detail": 3.0, "Roughness": 0.5})
    nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    bump = nt.nodes.new('ShaderNodeBump')
    pset(nt, bump, {"Strength": 0.03, "Distance": 0.002, "Height": n2.outputs['Fac']})

    pset(nt, b, {"Base Color": (1, 1, 1), "Metallic": 0.0, "Roughness": rough,
                 "IOR": 1.54, "Transmission Weight": 1.0, "Specular IOR Level": 0.5,
                 "Normal": bump.outputs[0]})
    nt.links.new(b.outputs[0], out.inputs['Surface'])

    ab = nt.nodes.new('ShaderNodeVolumeAbsorption')
    pset(nt, ab, {"Color": (0.93, 1.0, 0.97), "Density": 0.12})
    sc = nt.nodes.new('ShaderNodeVolumeScatter')
    sc.name = "GlassScatter"
    pset(nt, sc, {"Color": (0.92, 1.0, 0.96), "Density": 0.03, "Anisotropy": 0.3})
    em = nt.nodes.new('ShaderNodeEmission')
    em.name = "GlassEmission"
    pset(nt, em, {"Color": C_FLUO, "Strength": 0.0})
    a1 = nt.nodes.new('ShaderNodeAddShader')
    a2 = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(ab.outputs[0], a1.inputs[0])
    nt.links.new(sc.outputs[0], a1.inputs[1])
    nt.links.new(a1.outputs[0], a2.inputs[0])
    nt.links.new(em.outputs[0], a2.inputs[1])
    nt.links.new(a2.outputs[0], out.inputs['Volume'])
    mat_flags(m, homogeneous=True)
    return m, {"rough_extra": rough_extra.outputs[0],
               "scatter_density": sc.inputs['Density'],
               "em_color": em.inputs['Color'],
               "em_strength": em.inputs['Strength']}


def mat_molten():
    """Heterogeneous molten core: 4D noise + blackbody colour (only during melt phase)."""
    m, nt, out = new_mat("M_MoltenCore")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.name = "MeltNoise"
    nz.noise_dimensions = '4D'
    pset(nt, nz, {"Scale": 2.6, "Detail": 5.0, "Roughness": 0.6, "W": 0.0})
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.32
    ramp.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    strength = value_node(nt, "MoltenStrength", 0.0)
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(M_(nt, 'MULTIPLY', ramp.outputs['Color'], strength.outputs[0]), em.inputs['Strength'])
    bb = nt.nodes.new('ShaderNodeBlackbody')
    bb.inputs['Temperature'].default_value = 1500.0
    nt.links.new(bb.outputs[0], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Volume'])
    mat_flags(m, homogeneous=False, no_emission_sampling=True)
    return m, {"w": nz.inputs['W'], "strength": strength.outputs[0],
               "temperature": bb.inputs['Temperature']}


def mat_crystal():
    m, nt, out = new_mat("M_SingleCrystal")
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    pset(nt, b, {"Base Color": (0.97, 0.98, 1.0), "Roughness": 0.0, "IOR": 1.82,
                 "Transmission Weight": 1.0})
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    ab = nt.nodes.new('ShaderNodeVolumeAbsorption')
    pset(nt, ab, {"Color": (0.9, 0.94, 1.0), "Density": 0.1})
    em = nt.nodes.new('ShaderNodeEmission')
    pset(nt, em, {"Color": C_CRYSTAL, "Strength": 0.0})
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(ab.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Volume'])
    mat_flags(m, homogeneous=True)
    return m, em.inputs['Strength']


def mat_hbond():
    m, nt, out = new_mat("M_HBond")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    wv = nt.nodes.new('ShaderNodeTexWave')
    wv.name = "HBondWave"
    wv.wave_type = 'BANDS'
    wv.bands_direction = 'X'
    wv.wave_profile = 'SIN'
    pset(nt, wv, {"Scale": 2.2, "Distortion": 1.5, "Detail": 1.0, "Phase Offset": 0.0})
    nt.links.new(tc.outputs['Object'], wv.inputs['Vector'])
    gain = value_node(nt, "HBondGain", 0.0)
    s = M_(nt, 'MULTIPLY', M_(nt, 'ADD', 0.35, M_(nt, 'MULTIPLY', wv.outputs['Fac'], 0.65)),
           gain.outputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    pset(nt, em, {"Color": C_HBOND, "Strength": s})
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    mat_flags(m, no_emission_sampling=True)
    return m, {"phase": wv.inputs['Phase Offset'], "gain": gain.outputs[0]}


def build_materials():
    M = {}
    M["board"] = mat_breadboard("M_Breadboard")
    M["steel"] = mat_steel("M_Steel")
    M["steel_dark"] = mat_steel("M_SteelDark", color=(0.30, 0.30, 0.31), base_rough=0.25)
    M["black_oxide"] = mat_principled("M_BlackOxide", (0.01, 0.01, 0.01), 0.8, 0.45)
    M["brass"] = mat_brass_knurl("M_BrassKnurl", 0.13)
    M["brass_collar"] = mat_brass_knurl("M_BrassKnurlCollar", 0.14)
    M["anodized"] = mat_principled("M_AnodizedDark", (0.018, 0.019, 0.024), 0.4, 0.38,
                                   {"Coat Weight": 0.2, "Coat Roughness": 0.3})
    M["fins"] = mat_principled("M_HeatsinkFins", (0.02, 0.02, 0.022), 0.5, 0.45)
    M["alu"] = mat_steel("M_BrushedAlu", color=(0.80, 0.80, 0.82), base_rough=0.2)
    M["quartz"] = mat_principled("M_QuartzLens", (0.98, 0.98, 1.0), 0.0, 0.0,
                                 {"IOR": 1.458, "Transmission Weight": 1.0})
    M["cable"] = mat_principled("M_Cable", (0.012, 0.012, 0.012), 0.0, 0.55)
    M["print"] = mat_principled("M_Print", (0.85, 0.85, 0.85), 0.0, 0.5,
                                {"Emission Color": (1, 1, 1), "Emission Strength": 0.15})
    M["glass"], M["glass_s"] = mat_glass()
    M["molten"], M["molten_s"] = mat_molten()
    M["crystal"], M["crystal_em"] = mat_crystal()
    M["led"], M["led_em"] = mat_emit("M_UV_LED", C_UV, 0.0)
    M["indicator"], M["indicator_em"] = mat_emit("M_IndicatorRing", C_AMBER, 1.5)
    M["uvbeam"], M["uvbeam_em"], M["uvbeam_sc"] = mat_vol_emit(
        "M_UVBeam", C_UV, 0.0, scatter_density=0.0, scatter_color=(0.75, 0.6, 1.0))
    M["uvbeam_in"], M["uvbeam_in_em"], _ = mat_vol_emit("M_UVBeamInternal", C_UV, 0.0)
    M["xray"], M["xray_em"], _ = mat_vol_emit("M_XRayBeam", C_XRAY, 0.0)
    M["xray_packet"], _ = mat_emit("M_XRayPacket", (0.85, 0.93, 1.0), 60.0)
    M["ph_crystal"], _ = mat_emit("M_PhotonCrystal", C_CRYSTAL, 30.0)
    M["ph_glass1"], _ = mat_emit("M_PhotonGlassP1", C_FLUO, 30.0)
    M["ph_fluo"], _ = mat_emit("M_PhotonFluo", C_FLUO, 35.0)
    M["ph_phos"], M["ph_phos_em"] = mat_emit("M_PhotonPhos", C_PHOS, 30.0)
    M["label"], _ = mat_emit("M_Label", (0.85, 0.95, 1.0), 1.8)
    M["hbond"], M["hbond_s"] = mat_hbond()
    atom_cols = {"C": (0.22, 0.22, 0.24), "O": (0.85, 0.08, 0.06), "H": (0.92, 0.92, 0.95),
                 "Zn": (0.45, 0.52, 0.66), "Cl": (0.35, 0.85, 0.20)}
    for el, col in atom_cols.items():
        M["atom_" + el] = mat_principled(
            "M_Atom_" + el, col, 0.5 if el == "Zn" else 0.0, 0.32,
            {"Coat Weight": 0.5, "Coat Roughness": 0.08,
             "Emission Color": col, "Emission Strength": 0.25})
    M["bond"] = mat_principled("M_CovalentBond", (0.62, 0.64, 0.68), 0.3, 0.3,
                               {"Emission Color": (0.6, 0.65, 0.7), "Emission Strength": 0.1})
    return M


# =============================================================================
#  RENDER / WORLD
# =============================================================================
def try_enable_gpu(scene):
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for backend in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type == backend]
                if devs:
                    for d in prefs.devices:
                        d.use = True
                    scene.cycles.device = 'GPU'
                    return backend
            except Exception:
                continue
    except Exception:
        pass
    scene.cycles.device = 'CPU'
    return 'CPU'


def setup_render(scene):
    r = scene.render
    r.engine = 'CYCLES'
    r.resolution_x, r.resolution_y = RES_X, RES_Y
    r.resolution_percentage = 100
    r.fps = FPS
    r.fps_base = 1.0
    scene.frame_start = FRAME_START
    scene.frame_end = FRAME_END
    r.film_transparent = False
    r.use_persistent_data = True
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGB'
    r.image_settings.color_depth = '8'
    r.filepath = "//render/scintillator_####"

    c = scene.cycles
    try_enable_gpu(scene)
    c.samples = 64
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.025
    c.adaptive_min_samples = 0
    c.max_bounces = 8
    c.diffuse_bounces = 3
    c.glossy_bounces = 4
    c.transmission_bounces = 6
    c.volume_bounces = 0
    c.transparent_max_bounces = 8
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.blur_glossy = 1.0
    c.sample_clamp_indirect = 8.0
    c.use_animated_seed = True
    c.volume_step_rate = 2.0
    c.volume_max_steps = 256
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    try:
        c.denoising_prefilter = 'ACCURATE'
    except Exception:
        pass
    try:
        c.use_light_tree = True
    except Exception:
        pass

    vs = scene.view_settings
    scene.display_settings.display_device = 'sRGB'
    vs.view_transform = 'AgX'
    try:
        vs.look = 'AgX - Medium High Contrast'
    except TypeError:
        vs.look = 'Medium High Contrast'
    vs.exposure = 0.0
    vs.gamma = 1.0


def build_world(scene):
    w = scene.world or bpy.data.worlds.new("World")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    fac = MR(nt, sep.outputs['Z'], -0.1, 0.9, 0.0, 1.0)
    col = mix_rgb(nt, fac, (0.0025, 0.0027, 0.0030), (0.016, 0.019, 0.024))
    nt.links.new(col, bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    nt.links.new(bg.outputs[0], out.inputs['Surface'])


# =============================================================================
#  LAB: BREADBOARD + BACKGROUND (no ring mounts behind the glass)
# =============================================================================
def build_lab(coll, M):
    bm = bmesh.new()
    bm_box(bm, (0, 0, 0), (12.0, 8.0, 0.25))
    board = finish("OpticalBreadboard", bm, coll, M["board"], smooth=False, loc=(0, 0, -0.125))
    add_bevel(board, 0.015, 2, harden=False)

    # rectangular rail and square posts far in the back (no circular mounts)
    bm = bmesh.new()
    bm_box(bm, (0, 0, 0), (7.0, 0.35, 0.28))
    finish("Back_Rail", bm, coll, M["anodized"], smooth=False, loc=(0, 3.3, 0.14))
    for i, x in enumerate((-4.6, 4.4)):
        bm = bmesh.new()
        bm_box(bm, (0, 0, 0), (0.18, 0.18, 1.4))
        bm_box(bm, (0, 0, 0.75), (0.32, 0.32, 0.1))
        finish("Back_SquarePost_%d" % i, bm, coll, M["steel_dark"], smooth=False, loc=(x, 3.3, 0.7))
    return board


# =============================================================================
#  SAMPLE HOLDER (stainless jaws + brass knurled thumbscrews)
# =============================================================================
def build_holder(coll, M):
    bm = bmesh.new()
    bm_box(bm, (0, 0, 0), (3.6, 1.3, 0.15))
    ob = finish("Holder_BasePlate", bm, coll, M["steel"], smooth=False, loc=(0, 0, 0.075))
    add_bevel(ob, 0.01, 2, harden=False)

    for side in (-1, 1):
        s = "L" if side < 0 else "R"
        bm = bmesh.new()
        bm_box(bm, (0, 0, 0), (0.2, 0.6, 0.6))
        ob = finish("Holder_Jaw_" + s, bm, coll, M["steel"], smooth=False, loc=(side * 1.105, 0, 0.45))
        add_bevel(ob, 0.012, 2, harden=False)

        bm = bmesh.new()
        bm_box(bm, (0, 0, 0), (0.2, 0.6, 0.7))
        ob = finish("Holder_EndBlock_" + s, bm, coll, M["steel"], smooth=False, loc=(side * 1.65, 0, 0.5))
        add_bevel(ob, 0.012, 2, harden=False)

        roty = Euler((0, math.radians(90), 0))
        for gy in (-0.2, 0.2):
            bm = bmesh.new()
            bm_cyl(bm, 0.035, 0.345, segs=32)
            finish("Holder_GuideRod_%s_%+.1f" % (s, gy), bm, coll, M["steel"],
                   loc=(side * 1.3775, gy, 0.35), rot=roty)
        bm = bmesh.new()
        bm_cyl(bm, 0.04, 0.745, segs=32)
        finish("Holder_ScrewShaft_" + s, bm, coll, M["steel"], loc=(side * 1.5775, 0, 0.55), rot=roty)

        bm = bmesh.new()
        bm_cyl(bm, 0.13, 0.18, segs=96)
        bm_cyl(bm, 0.11, 0.03, center=(0, 0, 0.1), segs=96)
        finish("Holder_KnurledKnob_" + s, bm, coll, M["brass"], loc=(side * 1.86, 0, 0.55), rot=roty)

    for sx in (-1.65, 1.65):
        for sy in (-0.5, 0.5):
            bm = bmesh.new()
            bm_cyl(bm, 0.05, 0.055, segs=32)
            finish("CapScrew_%+.2f_%+.1f" % (sx, sy), bm, coll, M["steel_dark"],
                   loc=(sx, sy, 0.1775))
            bm = bmesh.new()
            bm_cyl(bm, 0.022, 0.012, segs=6)
            finish("CapScrew_Hex_%+.2f_%+.1f" % (sx, sy), bm, coll, M["black_oxide"],
                   smooth=False, loc=(sx, sy, 0.2035))


# =============================================================================
#  GLASS BLOCK + MOLTEN CORE
# =============================================================================
def build_glass(coll, M):
    bm = bmesh.new()
    bm_box(bm, (0, 0, 0), GLASS_DIMS)
    glass = finish("ScintillatorGlass", bm, coll, M["glass"], smooth=True, sharp_angle=None,
                   loc=GLASS_CENTER)
    add_bevel(glass, 0.045, 4, angle=30.0, harden=True)
    glass.visible_shadow = False   # lets lights reach the internal clusters / photons

    bm = bmesh.new()
    bm_box(bm, (0, 0, 0), (1.88, 1.28, 0.78))
    core = finish("MoltenCore", bm, coll, M["molten"], smooth=False, loc=GLASS_CENTER)
    core.visible_shadow = False
    return glass, core


# =============================================================================
#  INORGANIC SINGLE CRYSTAL (Part 1 comparison)
# =============================================================================
def build_crystal(coll, M):
    bm = bmesh.new()
    bm_cyl(bm, 0.42, 0.8, segs=6)
    crystal = finish("InorganicSingleCrystal", bm, coll, M["crystal"], smooth=False,
                     loc=CRYSTAL_CENTER)
    add_bevel(crystal, 0.008, 2, angle=20.0, harden=False)
    crystal.visible_shadow = False

    base = Vector((CRYSTAL_CENTER.x, CRYSTAL_CENTER.y, 0.0))
    bm = bmesh.new()
    bm_cyl(bm, 0.3, 0.04, center=(0, 0, 0.02), segs=64)
    bm_cyl(bm, 0.1, 0.11, center=(0, 0, 0.095), segs=48)
    bm_cyl(bm, 0.34, 0.02, center=(0, 0, 0.14), segs=64)
    finish("Crystal_Stand", bm, coll, M["steel"], loc=base)
    bm = bmesh.new()
    bm_cyl(bm, 0.14, 0.05, segs=96)
    finish("Crystal_KnurledCollar", bm, coll, M["brass_collar"], loc=base + Vector((0, 0, 0.08)))
    return crystal


# =============================================================================
#  365 nm COLLIMATED UV HEAD
# =============================================================================
def build_uv_lamp(coll, M):
    target = GLASS_CENTER.copy()
    d = (target - LAMP_FRONT).normalized()
    q = d.to_track_quat('Z', 'Y')
    rig = new_empty("UVLamp_Rig", coll, loc=LAMP_FRONT, rot=q.to_euler(), size=0.4)
    W = Matrix.Translation(LAMP_FRONT) @ q.to_matrix().to_4x4()

    # bezel (hollow tube) + front chamfer ring
    bm = bmesh.new()
    bm_tube(bm, 0.30, 0.255, -0.22, 0.0, segs=96)
    bm_tube(bm, 0.30, 0.255, 0.0, 0.03, segs=96)
    finish("UVLamp_Bezel", bm, coll, M["alu"], parent=rig)

    # quartz plano-convex lens
    bm = bmesh.new()
    bm_sphere(bm, 0.24, (0, 0, 0), u=64, v=32, scale=(1, 1, 0.32))
    lens = finish("UVLamp_QuartzLens", bm, coll, M["quartz"], sharp_angle=None, parent=rig)
    lens.visible_shadow = False

    # LED die (emitter) at the back of the cavity
    bm = bmesh.new()
    bm_cyl(bm, 0.11, 0.01, center=(0, 0, -0.2135), segs=48)
    finish("UVLamp_LED_Die", bm, coll, M["led"], parent=rig)

    # body
    bm = bmesh.new()
    bm_cyl(bm, 0.27, 0.88, center=(0, 0, -0.66), segs=96)
    finish("UVLamp_Body", bm, coll, M["anodized"], parent=rig)

    # heat-sink fins
    bm = bmesh.new()
    z = -0.6
    while z >= -1.051:
        bm_cyl(bm, 0.40, 0.022, center=(0, 0, z), segs=96)
        z -= 0.05
    finish("UVLamp_HeatsinkFins", bm, coll, M["fins"], parent=rig)

    # rear cap + cable gland
    bm = bmesh.new()
    bm_cyl(bm, 0.2, 0.12, center=(0, 0, -1.16), segs=64)
    bm_cyl(bm, 0.06, 0.1, center=(0, 0, -1.27), segs=32)
    finish("UVLamp_RearCap", bm, coll, M["steel_dark"], parent=rig)

    # indicator light ring
    bm = bmesh.new()
    bm_torus(bm, 0.305, 0.018, nu=96, nv=16, matrix=Matrix.Translation((0, 0, -0.16)))
    finish("UVLamp_IndicatorRing", bm, coll, M["indicator"], sharp_angle=None, parent=rig)

    # clamp ring
    bm = bmesh.new()
    bm_tube(bm, 0.33, 0.268, -0.56, -0.48, segs=96)
    finish("UVLamp_ClampRing", bm, coll, M["steel"], parent=rig)

    # printed "365 nm" on top of the body (reads along the optical axis)
    cu = bpy.data.curves.new("UVLamp_Print", 'FONT')
    cu.body = "UV 365 nm"
    cu.size = 0.055
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.extrude = 0.001
    cu.materials.append(M["print"])
    txt = bpy.data.objects.new("UVLamp_Print", cu)
    coll.objects.link(txt)
    txt.parent = rig
    txt.location = (0, 0.2715, -0.36)
    rm = Matrix(((0, 1, 0), (0, 0, 1), (1, 0, 0)))  # columns: X'=(0,0,1) Y'=(1,0,0) Z'=(0,1,0)
    txt.rotation_euler = rm.to_euler()

    # world-space mount: foot block, post, post holder, base
    C = W @ Vector((0, 0, -0.52))
    bm = bmesh.new()
    bm_box(bm, (0, 0, 0), (0.14, 0.14, 0.12))
    finish("UVLamp_ClampFoot", bm, coll, M["steel"], smooth=False, loc=(C.x, C.y, C.z - 0.36))
    post_top = C.z - 0.40
    bm = bmesh.new()
    bm_cyl(bm, 0.06, post_top - 0.04, center=(0, 0, (post_top + 0.04) / 2), segs=48)
    finish("UVLamp_Post", bm, coll, M["steel"], loc=(C.x, C.y, 0))
    bm = bmesh.new()
    bm_cyl(bm, 0.09, 0.38, center=(0, 0, 0.23), segs=48)
    finish("UVLamp_PostHolder", bm, coll, M["anodized"], loc=(C.x, C.y, 0))
    bm = bmesh.new()
    bm_cyl(bm, 0.26, 0.04, center=(0, 0, 0.02), segs=64)
    finish("UVLamp_PostBase", bm, coll, M["steel"], loc=(C.x, C.y, 0))

    # power cable
    R = W @ Vector((0, 0, -1.32))
    back = -d
    pts = [R,
           R + back * 0.35 + Vector((0, 0, -0.15)),
           Vector(((R + back * 0.8).x, (R + back * 0.8).y, 0.03)),
           Vector((R.x + 0.8, R.y - 2.0, 0.03))]
    cu = bpy.data.curves.new("UVLamp_Cable", 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 0.028
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = 'AUTO'
        bp.handle_right_type = 'AUTO'
    cu.materials.append(M["cable"])
    cable = bpy.data.objects.new("UVLamp_Cable", cu)
    coll.objects.link(cable)

    # ---- volumetric beam: from lens to the glass front face (y = -0.705) -----
    S = LAMP_FRONT + d * 0.09
    t_hit = (-0.705 - LAMP_FRONT.y) / d.y
    H = LAMP_FRONT + d * t_hit
    bm = bmesh.new()
    bm_segment(bm, S, H, 0.20, segs=64, r2=0.26)
    beam = finish("UV_Beam_Volume", bm, coll, M["uvbeam"], sharp_angle=None)
    beam.visible_shadow = False
    bm = bmesh.new()
    bm_segment(bm, H + d * 0.01, H + d * 0.75, 0.25, segs=64, r2=0.05)
    beam_in = finish("UV_Beam_InsideGlass", bm, coll, M["uvbeam_in"], sharp_angle=None)
    beam_in.visible_shadow = False

    return {"rig": rig, "dir": d, "hit": H}


# =============================================================================
#  X-RAY BEAMS, PACKETS, PHOTON EMITTERS
# =============================================================================
def streak_mesh(name, mat, r=0.016, stretch=3.2):
    bm = bmesh.new()
    bm_sphere(bm, r, (0, 0, 0), u=12, v=8, scale=(1, 1, stretch))
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    return me


def build_xray(coll, M):
    roots = []
    for tag, tgt in (("Crystal", CRYSTAL_CENTER), ("Glass", GLASS_CENTER)):
        src = tgt + XRAY_OFFSET
        bm = bmesh.new()
        bm_segment(bm, src, tgt, 0.045, segs=32)
        ob = finish("XRay_Beam_" + tag, bm, coll, M["xray"], sharp_angle=None)
        ob.visible_shadow = False

        root = new_empty("XRay_Packets_" + tag, coll, loc=src)
        me = streak_mesh("XRayPacketMesh_" + tag, M["xray_packet"], r=0.03, stretch=4.0)
        vec = tgt - src
        rot = vec.to_track_quat('Z', 'Y').to_euler()
        life = 28.0
        for i in range(5):
            p = bpy.data.objects.new("XRay_Packet_%s_%d" % (tag, i), me)
            coll.objects.link(p)
            p.parent = root
            p.rotation_euler = rot
            f0 = 1.0 + i * life / 5.0
            key(p, "location", [(f0, (0, 0, 0)), (f0 + life, tuple(vec))])
            key(p, "scale", [(f0, (0.3, 0.3, 0.3)), (f0 + 3, (1, 1, 1)),
                             (f0 + life - 2, (1, 1, 1)), (f0 + life, (0.2, 0.2, 0.2))])
            make_cyclic_linear(p)
        roots.append(root)
    return roots


def build_photon_emitter(name, coll, center, half, count, dist_range, life, mat, seed):
    rng = random.Random(seed)
    root = new_empty(name, coll, loc=center)
    me = streak_mesh(name + "_Mesh", mat)
    for i in range(count):
        p0 = Vector((rng.uniform(-half[0], half[0]),
                     rng.uniform(-half[1], half[1]),
                     rng.uniform(-half[2], half[2])))
        d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))
        if d.length < 1e-6:
            d = Vector((0, 0, 1))
        d.normalize()
        if p0.length > 1e-4:
            d = (d + p0.normalized() * 0.6).normalized()
        p1 = p0 + d * rng.uniform(*dist_range)
        ob = bpy.data.objects.new("%s_%03d" % (name, i), me)
        coll.objects.link(ob)
        ob.parent = root
        ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        f0 = 1.0 + rng.uniform(0.0, life)
        key(ob, "location", [(f0, tuple(p0)), (f0 + life, tuple(p1))])
        key(ob, "scale", [(f0, (0, 0, 0)), (f0 + 0.15 * life, (1, 1, 1)),
                          (f0 + 0.75 * life, (1, 1, 1)), (f0 + life, (0, 0, 0))])
        make_cyclic_linear(ob)
    return root


# =============================================================================
#  TEXT LABELS
# =============================================================================
def make_text(name, body, size, mat, coll, parent=None, loc=(0, 0, 0), rot=(0, 0, 0),
              align_x='CENTER', align_y='CENTER', extrude=0.004):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.size = size
    cu.align_x = align_x
    cu.align_y = align_y
    cu.extrude = extrude
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu)
    coll.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    ob.location = loc
    ob.rotation_euler = rot
    return ob


def make_formula(name, parts, size, mat, coll, loc, rot):
    """parts = [(text, is_subscript), ...]  e.g. [("ZnCl", False), ("2", True)]"""
    root = new_empty(name, coll, loc=loc, rot=rot)
    objs = []
    x = 0.0
    for i, (txt, sub) in enumerate(parts):
        s = size * 0.62 if sub else size
        ob = make_text("%s_%d" % (name, i), txt, s, mat, coll, parent=root,
                       align_x='LEFT', align_y='TOP_BASELINE')
        ob.location = (x, -size * 0.28 if sub else 0.0, 0.0)
        bpy.context.view_layer.update()
        w = ob.dimensions.x
        if w <= 1e-6:
            w = len(txt) * s * 0.6
        x += w + size * 0.03
        objs.append(ob)
    for ob in objs:
        ob.location.x -= x * 0.5
        ob.location.y -= size * 0.35
    return root


# =============================================================================
#  MOLECULES (ball-and-stick) + HYDROGEN-BOND NETWORK
# =============================================================================
ATOM_R = {"C": 0.028, "O": 0.026, "H": 0.017, "Zn": 0.034, "Cl": 0.036}


def molecule_template(kind):
    if kind == "COOH":
        o2 = Vector((0.038, -0.064, 0.0))
        h = o2 + Vector((1.0, -0.4, 0.0)).normalized() * 0.05
        atoms = [("C", Vector((-0.078, 0.0, 0.0))), ("C", Vector((0.0, 0.0, 0.0))),
                 ("O", Vector((0.038, 0.064, 0.0))), ("O", o2), ("H", h)]
        bonds = [(0, 1, 1), (1, 2, 2), (1, 3, 1), (3, 4, 1)]
        return atoms, bonds, [4], [2, 3]
    if kind == "OH":
        atoms = [("C", Vector((-0.072, 0.0, 0.0))), ("O", Vector((0.0, 0.0, 0.0))),
                 ("H", Vector((0.03, 0.04, 0.0)))]
        bonds = [(0, 1, 1), (1, 2, 1)]
        return atoms, bonds, [2], [1]
    a = math.radians(15.0)
    atoms = [("Zn", Vector((0.0, 0.0, 0.0))),
             ("Cl", Vector((-0.092 * math.cos(a), -0.092 * math.sin(a), 0.0))),
             ("Cl", Vector((0.092 * math.cos(a), -0.092 * math.sin(a), 0.0)))]
    bonds = [(0, 1, 1), (0, 2, 1)]
    return atoms, bonds, [], [1, 2]


def new_builders():
    return {k: bmesh.new() for k in ("C", "O", "H", "Zn", "Cl", "bond")}


def add_molecule(B, kind, origin, R, s=1.0, useg=20, vseg=12):
    atoms, bonds, don, acc = molecule_template(kind)
    world = [origin + R @ (p * s) for _, p in atoms]
    for (el, _), p in zip(atoms, world):
        bm_sphere(B[el], ATOM_R[el] * s, p, u=useg, v=vseg)
    for i, j, order in bonds:
        a, b = world[i], world[j]
        if order == 1:
            bm_segment(B["bond"], a, b, 0.0085 * s, segs=12)
        else:
            t = atoms[j][1] - atoms[i][1]
            perp = Vector((-t.y, t.x, 0.0)).normalized()
            off = R @ (perp * 0.011 * s)
            bm_segment(B["bond"], a + off, b + off, 0.0065 * s, segs=12)
            bm_segment(B["bond"], a - off, b - off, 0.0065 * s, segs=12)
    donors = [world[k] for k in don]
    acceptors = [(world[k], atoms[k][0]) for k in acc]
    return donors, acceptors


def finish_builders(B, prefix, coll, M, parent):
    objs = []
    for k, bm in B.items():
        if len(bm.verts) == 0:
            bm.free()
            continue
        mat = M["bond"] if k == "bond" else M["atom_" + k]
        objs.append(finish("%s_%s" % (prefix, k), bm, coll, mat, sharp_angle=40.0, parent=parent))
    return objs


def build_precursors(coll, M):
    """Three 1:1:1 precursor groups hovering above the melt, with formula labels."""
    specs = [("COOH", -0.75), ("OH", 0.0), ("ZnCl2", 0.75)]
    roots = []
    Rface = Euler((math.radians(90), 0, 0)).to_matrix()
    for kind, x in specs:
        root = new_empty("Precursor_" + kind, coll, loc=(x, 0.0, 1.45))
        B = new_builders()
        tilt = Euler((0.0, math.radians(12.0), math.radians(-8.0))).to_matrix()
        add_molecule(B, kind, Vector((0, 0, 0)), tilt @ Rface, s=2.6, useg=32, vseg=16)
        finish_builders(B, "Precursor_" + kind, coll, M, root)
        roots.append((root, x))

    labels = []
    # 3D floating text removed so Neon 2D scientific overlays remain unobstructed
    return roots, labels


def build_part1_labels(coll, M):
    # 3D floating text removed so Neon 2D scientific overlays remain unobstructed
    return []


def build_network(coll, M):
    """Hydrogen-bond network inside the glass (Part 3)."""
    root = new_empty("HBondNetwork_Root", coll, loc=GLASS_CENTER, size=0.1)
    rng = random.Random(1337)

    # camera path inside / near the glass, in root-local coordinates
    cam_pts = [Vector(loc) - GLASS_CENTER for f, loc, tgt, lens in CAM_KEYS if f >= 1060]
    hero = Vector((0.18, 0.18, 0.0))

    nodes = []
    xs = [-0.54, -0.18, 0.18, 0.54]
    zs = [-0.28, 0.0, 0.28]
    for x in xs:
        for y in (0.18, 0.44):
            for z in zs:
                nodes.append(Vector((x, y, z)))
    for x in (-0.54, 0.54):
        for z in zs:
            nodes.append(Vector((x, -0.08, z)))

    kinds_cycle = ["COOH", "OH", "ZnCl2"]
    B = new_builders()
    donors_all, acceptors_all = [], []
    cid = 0
    for i, p in enumerate(nodes):
        is_hero = (p - hero).length < 1e-6
        if not is_hero:
            p = p + Vector((rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03)))
        if abs(p.x) > 0.85 or abs(p.y) > 0.58 or abs(p.z) > 0.36:
            continue
        near_cam = any(dist_point_segment(p, cam_pts[k], cam_pts[k + 1]) < 0.17
                       for k in range(len(cam_pts) - 1))
        if near_cam and not is_hero:
            continue
        kind = "COOH" if is_hero else kinds_cycle[i % 3]
        R = Euler((rng.uniform(0, 2 * math.pi), rng.uniform(0, 2 * math.pi),
                   rng.uniform(0, 2 * math.pi))).to_matrix()
        dons, accs = add_molecule(B, kind, p, R, s=1.0)
        donors_all += [(d, cid) for d in dons]
        acceptors_all += [(a, el, cid) for a, el in accs]
        cid += 1
    finish_builders(B, "Net", coll, M, root)

    # dashed, glowing hydrogen bonds D-H...A
    hb = bmesh.new()
    pairs = set()
    for dpos, dc in donors_all:
        cands = []
        for k, (apos, el, ac) in enumerate(acceptors_all):
            if ac == dc:
                continue
            dist = (apos - dpos).length
            cands.append((dist, k))
        cands.sort()
        chosen = [c for c in cands if 0.09 < c[0] < 0.36][:2]
        if len(chosen) == 2 and chosen[1][0] > 0.28:
            chosen = chosen[:1]
        if not chosen and cands and cands[0][0] < 0.5:
            chosen = [cands[0]]
        for dist, k in chosen:
            pk = (round(dpos.x, 4), round(dpos.y, 4), round(dpos.z, 4), k)
            if pk in pairs:
                continue
            pairs.add(pk)
            apos, el, _ = acceptors_all[k]
            dvec = (apos - dpos).normalized()
            a = dpos + dvec * (ATOM_R["H"] + 0.008)
            b = apos - dvec * (ATOM_R[el] + 0.008)
            L = (b - a).length
            if L < 0.02:
                continue
            n = max(3, int(L / 0.024))
            step = L / n
            for j in range(n):
                c = a + dvec * (step * (j + 0.5))
                h = step * 0.275
                bm_segment(hb, c - dvec * h, c + dvec * h, 0.0045, segs=8)
    if len(hb.verts):
        finish("Net_HydrogenBonds", hb, coll, M["hbond"], sharp_angle=None, parent=root)
    else:
        hb.free()
    return root


# =============================================================================
#  LIGHTS
# =============================================================================
def make_light(name, ltype, loc, coll, energy, color=(1, 1, 1), target=None, size=None,
               spot_size=None, blend=0.3, shape='DISK'):
    ld = bpy.data.lights.new(name, ltype)
    ld.energy = energy
    ld.color = color
    if ltype == 'AREA':
        ld.shape = shape
        ld.size = size if size else 1.0
        if shape in ('ELLIPSE', 'RECTANGLE'):
            ld.size_y = ld.size
    elif ltype in ('POINT', 'SPOT'):
        ld.shadow_soft_size = size if size else 0.1
    if ltype == 'SPOT':
        ld.spot_size = spot_size if spot_size else math.radians(30)
        ld.spot_blend = blend
    ob = bpy.data.objects.new(name, ld)
    coll.objects.link(ob)
    ob.location = loc
    if target is not None:
        ob.rotation_euler = look_rot(loc, target)
    ob.visible_camera = False
    if ltype == 'POINT':
        ob.visible_glossy = False
        ob.visible_transmission = False
        ob.visible_volume_scatter = False
        ld.specular_factor = 0.0
    return ob


def build_lights(coll, uv):
    L = {}
    # Top soft light: round, and invisible to glossy rays -> no dead-white rectangle on the glass top
    top = make_light("Light_TopSoft", 'AREA', (0.0, -0.5, 4.5), coll, 320.0, (1.0, 0.96, 0.92),
                     target=(0.0, -0.2, 0.0), size=3.0, shape='DISK')
    top.visible_glossy = False
    L["top"] = top
    L["key"] = make_light("Light_Key", 'AREA', (-3.5, -3.0, 3.0), coll, 220.0, (0.92, 0.96, 1.0),
                          target=GLASS_CENTER, size=1.4, shape='DISK')
    L["rim"] = make_light("Light_RimSpot", 'SPOT', (2.5, 4.0, 2.5), coll, 650.0, (0.6, 0.75, 1.0),
                          target=GLASS_CENTER, size=0.25, spot_size=math.radians(35), blend=0.5)
    L["rim2"] = make_light("Light_BackRim", 'AREA', (-3.0, 4.0, 1.5), coll, 90.0, (0.7, 0.85, 1.0),
                           target=GLASS_CENTER, size=0.8, shape='DISK')
    d = uv["dir"]
    L["uv"] = make_light("Light_UV365_Spot", 'SPOT', LAMP_FRONT + d * 0.05, coll, 0.0, C_UV,
                         target=LAMP_FRONT + d * 3.0, size=0.15,
                         spot_size=math.radians(14), blend=0.4)
    L["glass_glow"] = make_light("Light_GlassGlow", 'POINT', GLASS_CENTER, coll, 0.0, C_FLUO, size=0.45)
    L["crystal_glow"] = make_light("Light_CrystalGlow", 'POINT', CRYSTAL_CENTER, coll, 0.0, C_CRYSTAL,
                                   size=0.25)
    L["melt"] = make_light("Light_MeltGlow", 'POINT', GLASS_CENTER, coll, 0.0, (1.0, 0.45, 0.12), size=0.5)
    L["int_fill"] = make_light("Light_InteriorFill", 'POINT', (0.10, -0.15, 0.85), coll, 0.0,
                               (0.85, 0.95, 1.0), size=0.08)
    L["int_cyan"] = make_light("Light_InteriorCyan", 'POINT', (-0.35, 0.5, 0.45), coll, 0.0,
                               (0.3, 0.9, 1.0), size=0.08)
    return L


# =============================================================================
#  CAMERA
# =============================================================================
def build_camera(coll, scene):
    tgt = new_empty("Cam_Target", coll, loc=CAM_KEYS[0][2], size=0.1)
    cd = bpy.data.cameras.new("Camera")
    cd.sensor_width = 36.0
    cd.clip_start = 0.005
    cd.clip_end = 100.0
    cd.dof.use_dof = True
    cd.dof.focus_object = tgt
    cd.dof.aperture_fstop = FSTOP_KEYS[0][1]
    cd.dof.aperture_blades = 9
    cam = bpy.data.objects.new("Camera", cd)
    coll.objects.link(cam)
    con = cam.constraints.new('TRACK_TO')
    con.target = tgt
    con.track_axis = 'TRACK_NEGATIVE_Z'
    con.up_axis = 'UP_Y'
    scene.camera = cam

    key(cam, "location", [(f, loc) for f, loc, t, l in CAM_KEYS])
    key(tgt, "location", [(f, t) for f, loc, t, l in CAM_KEYS])
    key(cd, "lens", [(f, l) for f, loc, t, l in CAM_KEYS])
    for f, v in FSTOP_KEYS:
        cd.dof.aperture_fstop = v
        cd.dof.keyframe_insert("aperture_fstop", frame=f)
    return cam, tgt


# =============================================================================
#  ANIMATION (materials, volumes, lights, gates)
# =============================================================================
def pulses(base_seq, centres, base, peak, rise=3, decay=12):
    d = dict(base_seq)
    for c in centres:
        d[c - rise] = base
        d[c] = peak
        d[c + decay] = base
    return sorted(d.items())


def animate_all(M, L, objs):
    gs = M["glass_s"]

    # ---------- glass volume emission: Part1 scintillation, fluorescence, phosphorescence ----------
    glass_seq = [(1, 0.0), (40, 0.0), (52, 1.4), (462, 1.4), (474, 0.0),
                 (658, 0.0), (662, 0.6), (672, 1.6), (700, 3.2), (780, 3.2), (838, 3.2),
                 (844, 2.2), (870, 1.7), (900, 1.3), (930, 0.95), (960, 0.7),
                 (1000, 0.4), (1320, 0.32), (1440, 0.3)]
    glass_seq = pulses(glass_seq, [96, 168, 240, 312, 384, 444], 1.4, 4.0, rise=3, decay=12)
    key(gs["em_strength"], "default_value", glass_seq)
    color_seq = [(1, C_FLUO), (474, C_FLUO), (838, C_FLUO), (852, C_PHOS), (1440, C_PHOS)]
    key(gs["em_color"], "default_value", color_seq)
    key(L["glass_glow"].data, "energy", [(f, 22.0 * v) for f, v in glass_seq])
    key(L["glass_glow"].data, "color", color_seq)

    # ---------- melt -> quench (Part 2 front) ----------
    key(gs["rough_extra"], "default_value",
        [(1, 0.0), (478, 0.0), (480, 0.28), (540, 0.25), (560, 0.18), (610, 0.02), (630, 0.0)])
    key(gs["scatter_density"], "default_value",
        [(1, 0.03), (478, 0.03), (480, 0.9), (540, 0.8), (560, 0.55), (620, 0.03), (1440, 0.03)])

    ms = M["molten_s"]
    key(ms["w"], "default_value", [(480, 0.0), (640, 8.0)])
    set_interp(M["molten"].node_tree, "MeltNoise", 'LINEAR')
    key(ms["strength"], "default_value",
        [(1, 0.0), (478, 0.0), (480, 7.0), (530, 7.0), (560, 4.5), (600, 1.2), (632, 0.0)])
    key(ms["temperature"], "default_value",
        [(480, 1700.0), (540, 1500.0), (560, 1250.0), (600, 950.0), (632, 750.0)])
    gate_scale(objs["core"], [(1, 0), (478, 0), (480, 1), (640, 1), (644, 0)])
    key(L["melt"].data, "energy",
        [(1, 0.0), (478, 0.0), (482, 160.0), (530, 160.0), (560, 100.0), (600, 25.0), (632, 0.0)])
    key(L["melt"].data, "color", [(480, (1.0, 0.45, 0.12)), (600, (1.0, 0.3, 0.08))])

    # precursors descend into the melt and dissolve
    for root, x in objs["precursors"]:
        key(root, "location", [(1, (x, 0.0, 1.45)), (520, (x, 0.0, 1.45)),
                               (580, (x * 0.2, 0.0, GLASS_CENTER.z))])
        key(root, "rotation_euler", [(472, (0.0, 0.0, 0.0)), (580, (0.0, 0.0, math.radians(200)))])
        gate_scale(root, [(1, 0), (472, 0), (486, 1), (530, 1), (580, 0)])
    for lab in objs["precursor_labels"]:
        gate_scale(lab, [(1, 0), (474, 0), (488, 1), (590, 1), (604, 0)])

    # ---------- Part 1 ----------
    key(M["xray_em"].inputs["Strength"], "default_value",
        [(1, 0.0), (30, 0.0), (40, 25.0), (458, 25.0), (468, 0.0)])
    for r in objs["xray_roots"]:
        gate_scale(r, [(1, 0), (36, 0), (42, 1), (460, 1), (466, 0)])
    for r in objs["p1_emitters"]:
        gate_scale(r, [(1, 0), (44, 0), (50, 1), (460, 1), (468, 0)])
    for lab in objs["p1_labels"]:
        gate_scale(lab, [(1, 1), (462, 1), (474, 0)])
    crystal_seq = pulses([(1, 0.0), (40, 0.0), (52, 2.0), (462, 2.0), (474, 0.0)],
                         [84, 160, 240, 316, 392, 446], 2.0, 7.0, rise=2, decay=6)
    key(M["crystal_em"], "default_value", crystal_seq)
    key(L["crystal_glow"].data, "energy", [(f, 14.0 * v) for f, v in crystal_seq])

    # ---------- UV head / beam ----------
    key(M["led_em"].inputs["Strength"], "default_value",
        [(1, 0.0), (657, 0.0), (660, 45.0), (838, 45.0), (842, 0.0)])
    key(M["indicator_em"].inputs["Color"], "default_value",
        [(1, C_AMBER), (620, C_AMBER), (632, (0.55, 0.2, 1.0)), (838, (0.55, 0.2, 1.0)), (846, C_AMBER)])
    key(M["indicator_em"].inputs["Strength"], "default_value",
        [(1, 1.5), (620, 1.5), (632, 8.0), (838, 8.0), (846, 1.5)])
    key(M["uvbeam_em"].inputs["Strength"], "default_value",
        [(1, 0.0), (658, 0.0), (661, 2.6), (668, 1.3), (672, 1.3), (838, 1.3), (842, 0.0)])
    key(M["uvbeam_sc"].inputs["Density"], "default_value",
        [(1, 0.0), (658, 0.0), (661, 0.5), (668, 0.25), (838, 0.25), (842, 0.0)])
    key(M["uvbeam_in_em"].inputs["Strength"], "default_value",
        [(1, 0.0), (658, 0.0), (662, 2.0), (672, 1.6), (838, 1.6), (842, 0.0)])
    key(L["uv"].data, "energy",
        [(1, 0.0), (658, 0.0), (661, 600.0), (668, 350.0), (838, 350.0), (842, 0.0)])

    # ---------- photons (fluorescence / phosphorescence) ----------
    gate_scale(objs["fluo_emitter"], [(1, 0), (662, 0), (668, 1), (838, 1), (844, 0)])
    gate_scale(objs["phos_emitter"], [(1, 0), (842, 0), (848, 1), (985, 1), (1000, 0)])
    key(M["ph_phos_em"].inputs["Strength"], "default_value",
        [(1, 30.0), (846, 30.0), (900, 18.0), (960, 8.0), (995, 3.0)])

    # ---------- Part 3: network, H-bond glow, interior lights ----------
    gate_scale(objs["network"], [(1, 0), (975, 0), (1012, 1)])
    hs = M["hbond_s"]
    key(hs["phase"], "default_value", [(960, 0.0), (1440, 48.0)])
    set_interp(M["hbond"].node_tree, "HBondWave", 'LINEAR')
    key(hs["gain"], "default_value", [(1, 0.0), (990, 0.0), (1040, 7.0), (1320, 8.5), (1440, 8.5)])
    key(L["int_fill"].data, "energy", [(1, 0.0), (975, 0.0), (1020, 5.0), (1320, 5.0), (1440, 5.0)])
    key(L["int_cyan"].data, "energy", [(1, 0.0), (975, 0.0), (1020, 3.0), (1320, 3.0), (1440, 3.0)])


# =============================================================================
#  MAIN
# =============================================================================
def output_path():
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1:]
        if "--output" in extra:
            i = extra.index("--output")
            if i + 1 < len(extra):
                return os.path.abspath(extra[i + 1])
    try:
        base = os.path.dirname(os.path.abspath(__file__))
    except NameError:
        base = os.getcwd()
    if not base or not os.path.isdir(base):
        base = os.getcwd()
    return os.path.join(base, OUTPUT_BLEND)


def main():
    reset_scene()
    scene = bpy.context.scene
    setup_render(scene)
    build_world(scene)

    c_lab = new_collection("Lab_Bench")
    c_spec = new_collection("Specimens")
    c_lamp = new_collection("UV365_Head")
    c_fx = new_collection("FX_Beams_Photons")
    c_mol = new_collection("Molecules")
    c_lab_txt = new_collection("Labels")
    c_lights = new_collection("Lights")
    c_cam = new_collection("Camera")

    M = build_materials()

    build_lab(c_lab, M)
    build_holder(c_lab, M)
    glass, core = build_glass(c_spec, M)
    build_crystal(c_spec, M)
    uv = build_uv_lamp(c_lamp, M)

    xray_roots = build_xray(c_fx, M)
    p1_crys = build_photon_emitter("Photons_P1_Crystal", c_fx, CRYSTAL_CENTER, (0.3, 0.3, 0.35),
                                   30, (0.8, 1.6), 22.0, M["ph_crystal"], 11)
    p1_glass = build_photon_emitter("Photons_P1_Glass", c_fx, GLASS_CENTER, (0.9, 0.6, 0.4),
                                    30, (0.9, 1.8), 24.0, M["ph_glass1"], 12)
    fluo = build_photon_emitter("Photons_Fluorescence", c_fx, GLASS_CENTER, (0.9, 0.6, 0.4),
                                80, (1.0, 2.2), 26.0, M["ph_fluo"], 13)
    phos = build_photon_emitter("Photons_Phosphorescence", c_fx, GLASS_CENTER, (0.9, 0.6, 0.4),
                                45, (0.7, 1.5), 46.0, M["ph_phos"], 14)

    precursors, precursor_labels = build_precursors(c_mol, M)
    for lab in precursor_labels:
        for ch in [lab] + list(lab.children):
            for cl in list(ch.users_collection):
                cl.objects.unlink(ch)
            c_lab_txt.objects.link(ch)
    p1_labels = build_part1_labels(c_lab_txt, M)
    network = build_network(c_mol, M)

    L = build_lights(c_lights, uv)
    build_camera(c_cam, scene)

    objs = {"core": core, "precursors": precursors, "precursor_labels": precursor_labels,
            "xray_roots": xray_roots, "p1_emitters": [p1_crys, p1_glass], "p1_labels": p1_labels,
            "fluo_emitter": fluo, "phos_emitter": phos, "network": network}
    animate_all(M, L, objs)

    # markers + metadata for the six core frames
    scene.timeline_markers.clear()
    for i, f in enumerate(KEYFRAMES):
        scene.timeline_markers.new("KF%d_%d" % (i + 1, f), frame=f)
    scene["KEYFRAMES"] = KEYFRAMES
    txt = bpy.data.texts.new("KEYFRAMES_README")
    txt.write("KEYFRAMES = %r\n\n" % (KEYFRAMES,))
    for f in KEYFRAMES:
        txt.write("%5d : %s\n" % (f, KEYFRAME_INFO[f]))

    scene.frame_set(KEYFRAMES[0])
    path = output_path()
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    print("[build_scene] saved:", path)
    print("[build_scene] KEYFRAMES =", KEYFRAMES)


if __name__ == "__main__":
    main()
