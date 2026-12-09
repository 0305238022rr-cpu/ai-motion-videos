"""Programmatic Blender 4.2.0 Photorealistic Cycles Phase 1 Opening Scene Builder.

Builds the 216-frame (1920x1080 @ 24 fps) 3D scene for Phase 1 Opening, reusing
the proven v3 dark optics lab environment, M6 breadboard, stainless/brass clamps,
optical glass block, 365nm UV lamp head, and all v3 studio lighting & ray visibility rules.

Timeline:
  - Shot 1 (Frames 1-132, 5.5s): General Scintillator Principle Hook
      * Camera dollies/orbits from (3.4, -4.6, 2.25) -> (1.8, -3.9, 1.95)
      * Frames 1-36: Collimated electric blue-violet high-energy X-ray / gamma-ray
        volumetric pulse beam + fast traveling wave rings & packets shoot from the
        upper-left optical emitter into the clear scintillator block.
      * Frames 36-132: Impact excitation cascades across the crystal volume into
        vibrant cyan-blue/emerald scintillation while 48 soft-aura visible photons
        (radius=0.036) radiate outward and bathe the breadboard/clamps in cyan light.
      * Internal molecular H-bond network remains scaled to (0,0,0) and hidden.

  - Hard Cut at Frame 132 -> 133 (CONSTANT interpolation, zero cross-shot glide).

  - Shot 3B (Frames 133-216, 3.5s): Project Hero Teaser Reveal
      * Medium close-up orbit (2.55, -4.35, 2.12) -> (1.95, -4.05, 1.98), 44mm, f/2.8 DOF.
      * Unveils the 3D internal molecular & rigid H-bond network (-COOH, -OH,
        tetrahedral ZnCl2, dashed glowing cyan H-bonds r=0.0085) inside clear glass.
      * Frames 133-165: 365nm UV collimated lamp head powers on (violet LED indicator
        ring + tight purple volumetric beam strikes the glass).
      * Frames 165-216: Lush crystal-clear emerald-cyan fluorescence blooms (matching v3
        Frame 96 clarity & refraction), ending on an iconic hero hold for Part 2.

Output:
  ../build/phase1_3d.blend
"""

import math
import os
import random
import bmesh
import bpy
from mathutils import Vector


OUTPUT_BLEND = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "build",
    "phase1_3d.blend",
)

FPS = 24
FRAME_START = 1
FRAME_END = 216
SHOT_CUT_FRAME = 132
RES_X = 1920
RES_Y = 1080

BLOCK_DIMS = (2.80, 1.96, 1.56)  # X, Y, Z
BLOCK_CENTER = Vector((0.0, 0.0, 1.06))  # Sits at Z = 0.28 on precision cradle

UV_LAMP_POS = Vector((-3.30, 0.28, 2.24))
UV_AIM_TARGET = Vector((-0.25, -0.04, 1.08))


def srgb_to_linear(hex_str):
    """Convert #RRGGBB sRGB hex color to Blender linear RGB tuple."""
    hex_str = hex_str.lstrip("#")
    vals = [int(hex_str[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in vals
    )


def rgba(hex_str, alpha=1.0):
    """Convert #RRGGBB hex string to linear RGBA tuple."""
    r, g, b = srgb_to_linear(hex_str)
    return (r, g, b, alpha)


def apply_shot_fcurves(fcurves, data_path=None, cut_frame=SHOT_CUT_FRAME):
    """Configure smooth AUTO_CLAMPED Bezier curves with clean CONSTANT hard cuts.

    Any keyframe at `cut_frame` uses CONSTANT interpolation and flat FREE handles
    so Shot 1 never bleeds into Shot 3B (and vice versa) across the hard cut.
    """
    for fc in fcurves:
        if data_path is not None and fc.data_path != data_path:
            continue
        kps = fc.keyframe_points
        n_kps = len(kps)
        for idx, kp in enumerate(kps):
            x = kp.co.x
            if abs(x - cut_frame) < 1e-3:
                kp.interpolation = "CONSTANT"
                kp.handle_left_type = "FREE"
                kp.handle_right_type = "FREE"
                kp.handle_left = (x - 1.5, kp.co.y)
                kp.handle_right = (x + 0.5, kp.co.y)
            elif abs(x - (cut_frame + 1)) < 1e-3:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "FREE"
                kp.handle_right_type = "FREE"
                kp.handle_left = (x - 0.5, kp.co.y)
                if idx + 1 < n_kps:
                    dx = max(0.5, (kps[idx + 1].co.x - x) * 0.25)
                    kp.handle_right = (x + dx, kp.co.y)
                else:
                    kp.handle_right = (x + 1.5, kp.co.y)
            else:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"


def set_constant_fcurves(fcurves, data_path=None):
    """Force all keyframes on matching F-curves to CONSTANT interpolation."""
    for fc in fcurves:
        if data_path is not None and fc.data_path != data_path:
            continue
        for kp in fc.keyframe_points:
            kp.interpolation = "CONSTANT"


def keyframe_socket(socket, values_by_frame, cut_frame=SHOT_CUT_FRAME):
    """Animate a shader node input socket across (frame, value) pairs."""
    for frame, val in values_by_frame:
        socket.default_value = val
        socket.keyframe_insert(data_path="default_value", frame=frame)
    nt = socket.id_data
    if nt.animation_data and nt.animation_data.action:
        apply_shot_fcurves(nt.animation_data.action.fcurves, cut_frame=cut_frame)


def keyframe_hide_render(obj, visible_ranges):
    """Keyframe obj.hide_render with CONSTANT interpolation outside visible frame spans.

    `visible_ranges` is a list of inclusive (start_frame, end_frame) tuples.
    """
    frames = {FRAME_START, FRAME_END}
    for s_f, e_f in visible_ranges:
        if s_f > FRAME_START:
            frames.add(s_f - 1)
        frames.add(s_f)
        if e_f < FRAME_END:
            frames.add(e_f + 1)
    for f in sorted(frames):
        is_vis = any(s_f <= f <= e_f for s_f, e_f in visible_ranges)
        obj.hide_render = not is_vis
        obj.keyframe_insert(data_path="hide_render", frame=f)
    if obj.animation_data and obj.animation_data.action:
        set_constant_fcurves(obj.animation_data.action.fcurves, data_path="hide_render")


def get_or_create_collection(name, parent=None):
    """Create and link a scene collection."""
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, collection):
    """Link object exclusively into the given collection."""
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    collection.objects.link(obj)


def setup_scene():
    """Configure Cycles animation-optimized settings, AgX, OIDN, dark lab world, and Fog Glow."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    scene.render.engine = "CYCLES"
    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.frame_start = FRAME_START
    scene.frame_end = FRAME_END
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = False
    scene.render.use_persistent_data = True

    # Animation-Optimized Photorealistic Cycles Settings (~15s/frame on Colab L4)
    cycles = scene.cycles
    cycles.samples = 48
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = 0.03
    cycles.use_denoising = True
    cycles.denoiser = "OPENIMAGEDENOISE"
    cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    cycles.denoising_prefilter = "ACCURATE"
    cycles.denoising_quality = "HIGH"

    cycles.max_bounces = 8
    cycles.diffuse_bounces = 3
    cycles.glossy_bounces = 4
    cycles.transmission_bounces = 6
    cycles.volume_bounces = 0
    cycles.transparent_max_bounces = 12
    cycles.volume_step_rate = 1.2
    cycles.volume_max_steps = 512
    cycles.sample_clamp_direct = 18.0
    cycles.sample_clamp_indirect = 8.0
    cycles.blur_glossy = 0.6

    # Color Management: Blender 4.2 AgX + Medium High Contrast
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.25

    # Dark Procedural Lab World (clean dark backdrop, restrained grazing reflection gradient)
    world = bpy.data.worlds.new("Dark_Optics_Lab_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    w_out = nt.nodes.new("ShaderNodeOutputWorld")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix_cam = nt.nodes.new("ShaderNodeMixShader")

    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = rgba("#02040A")
    bg_cam.inputs["Strength"].default_value = 0.28

    bg_refl = nt.nodes.new("ShaderNodeBackground")
    bg_refl.inputs["Strength"].default_value = 0.55

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])

    ramp_z = nt.nodes.new("ShaderNodeValToRGB")
    ramp_z.color_ramp.interpolation = "B_SPLINE"
    elts = ramp_z.color_ramp.elements
    elts[0].position = 0.0
    elts[0].color = rgba("#02040A")
    elts[1].position = 0.50
    elts[1].color = rgba("#070E1C")
    e2 = ramp_z.color_ramp.elements.new(0.66)
    e2.color = rgba("#152740")
    e3 = ramp_z.color_ramp.elements.new(0.78)
    e3.color = rgba("#0A1424")
    e4 = ramp_z.color_ramp.elements.new(0.90)
    e4.color = rgba("#112138")
    e5 = ramp_z.color_ramp.elements.new(0.98)
    e5.color = rgba("#050912")

    nt.links.new(sep.outputs["Z"], ramp_z.inputs["Fac"])
    nt.links.new(ramp_z.outputs["Color"], bg_refl.inputs["Color"])

    nt.links.new(lp.outputs["Is Camera Ray"], mix_cam.inputs["Fac"])
    nt.links.new(bg_refl.outputs["Background"], mix_cam.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix_cam.inputs[2])
    nt.links.new(mix_cam.outputs["Shader"], w_out.inputs["Surface"])

    # Compositor optical Fog Glow
    scene.use_nodes = True
    cnt = scene.node_tree
    cnt.nodes.clear()
    rl = cnt.nodes.new("CompositorNodeRLayers")
    glare = cnt.nodes.new("CompositorNodeGlare")
    glare.glare_type = "FOG_GLOW"
    glare.quality = "HIGH"
    glare.threshold = 1.05
    glare.size = 7
    glare.mix = -0.18
    comp = cnt.nodes.new("CompositorNodeComposite")
    cnt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    cnt.links.new(glare.outputs["Image"], comp.inputs["Image"])

    return scene


def make_anodized_material(name, hex_color="#0A0E17", roughness=0.28, metallic=0.88, brushed=True):
    """Create brushed black/dark anodized aluminum material."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba(hex_color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Anisotropic"].default_value = 0.35 if brushed else 0.0

    if brushed:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (10.0, 95.0, 10.0)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 1.6
        noise.inputs["Detail"].default_value = 5.0
        noise.inputs["Roughness"].default_value = 0.65

        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.25
        mr.inputs["From Max"].default_value = 0.75
        mr.inputs["To Min"].default_value = max(0.08, roughness - 0.05)
        mr.inputs["To Max"].default_value = min(0.85, roughness + 0.05)

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.025
        bump.inputs["Distance"].default_value = 0.004

        nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_stainless_material(name="Stainless_Steel_Mat", roughness=0.20, hex_color="#C5CED8"):
    """Create precision brushed stainless steel or brass material."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba(hex_color)
    bsdf.inputs["Metallic"].default_value = 0.96
    bsdf.inputs["Anisotropic"].default_value = 0.45

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (14.0, 70.0, 14.0)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.0
    noise.inputs["Detail"].default_value = 4.0

    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.25
    mr.inputs["From Max"].default_value = 0.75
    mr.inputs["To Min"].default_value = max(0.06, roughness - 0.04)
    mr.inputs["To Max"].default_value = min(0.60, roughness + 0.05)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.018
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def create_breadboard_tile_mesh(pitch=0.50, bore_r=0.068, chamfer_r=0.092):
    """Create one precision 3D anodized optical breadboard tile with countersunk M6 bore."""
    bm = bmesh.new()
    half = pitch * 0.5
    groove = 0.006
    inner = half - groove
    n_seg = 24

    outer_btm = [
        bm.verts.new((-half, -half, -0.008)),
        bm.verts.new((half, -half, -0.008)),
        bm.verts.new((half, half, -0.008)),
        bm.verts.new((-half, half, -0.008)),
    ]
    outer_top = [
        bm.verts.new((-inner, -inner, 0.0)),
        bm.verts.new((inner, -inner, 0.0)),
        bm.verts.new((inner, inner, 0.0)),
        bm.verts.new((-inner, inner, 0.0)),
    ]

    ring_chamfer = []
    ring_bore_top = []
    ring_thread_1 = []
    ring_thread_2 = []
    ring_bore_btm = []

    for i in range(n_seg):
        ang = (2.0 * math.pi * i) / n_seg + (math.pi / n_seg)
        ca, sa = math.cos(ang), math.sin(ang)
        ring_chamfer.append(bm.verts.new((chamfer_r * ca, chamfer_r * sa, 0.0)))
        ring_bore_top.append(bm.verts.new((bore_r * ca, bore_r * sa, -0.024)))
        ring_thread_1.append(bm.verts.new((bore_r * 0.94 * ca, bore_r * 0.94 * sa, -0.055)))
        ring_thread_2.append(bm.verts.new((bore_r * ca, bore_r * sa, -0.090)))
        ring_bore_btm.append(bm.verts.new((bore_r * 0.92 * ca, bore_r * 0.92 * sa, -0.155)))

    for k in range(4):
        kn = (k + 1) % 4
        f = bm.faces.new((outer_btm[k], outer_btm[kn], outer_top[kn], outer_top[k]))
        f.material_index = 0
        f.smooth = False

    def nearest_corner_idx(vx, vy):
        if vx >= 0 and vy < 0:
            return 1
        if vx >= 0 and vy >= 0:
            return 2
        if vx < 0 and vy >= 0:
            return 3
        return 0

    for i in range(n_seg):
        i_next = (i + 1) % n_seg
        v0 = ring_chamfer[i]
        v1 = ring_chamfer[i_next]
        c0 = nearest_corner_idx(v0.co.x, v0.co.y)
        c1 = nearest_corner_idx(v1.co.x, v1.co.y)
        if c0 == c1:
            f = bm.faces.new((outer_top[c0], v1, v0))
            f.material_index = 0
            f.smooth = False
        else:
            f1 = bm.faces.new((outer_top[c0], outer_top[c1], v1, v0))
            f1.material_index = 0
            f1.smooth = False

    for i in range(n_seg):
        inext = (i + 1) % n_seg
        f = bm.faces.new((ring_chamfer[i], ring_chamfer[inext], ring_bore_top[inext], ring_bore_top[i]))
        f.material_index = 0
        f.smooth = True

    rings = [ring_bore_top, ring_thread_1, ring_thread_2, ring_bore_btm]
    for r_idx in range(len(rings) - 1):
        r_a = rings[r_idx]
        r_b = rings[r_idx + 1]
        for i in range(n_seg):
            inext = (i + 1) % n_seg
            f = bm.faces.new((r_a[i], r_a[inext], r_b[inext], r_b[i]))
            f.material_index = 1
            f.smooth = True

    f_cap = bm.faces.new(list(reversed(ring_bore_btm)))
    f_cap.material_index = 1
    f_cap.smooth = False

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Optical_Breadboard_Tile_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def add_hex_cap_screw(name, pos, radius, height, mat, col):
    """Create a realistic M6 socket-head cap screw with hexagonal recess."""
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24, radius=radius, depth=height, location=(pos[0], pos[1], pos[2] + height * 0.5)
    )
    bolt = bpy.context.active_object
    bolt.name = name
    link_obj(bolt, col)
    bev = bolt.modifiers.new("Bevel", "BEVEL")
    bev.width = radius * 0.14
    bev.segments = 2
    bpy.ops.object.shade_smooth()
    bolt.data.materials.append(mat)

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=6,
        radius=radius * 0.52,
        depth=height * 0.25,
        location=(pos[0], pos[1], pos[2] + height * 0.90),
    )
    hex_plug = bpy.context.active_object
    hex_plug.name = f"{name}_HexSocket"
    link_obj(hex_plug, col)
    dark_mat = bpy.data.materials.get("Bore_Dark_Mat")
    if dark_mat:
        hex_plug.data.materials.append(dark_mat)
    return bolt


def build_lab_environment(col):
    """Build v3 anodized M6 optical breadboard, pedestal, stainless/brass clamps, and clean distant bench."""
    breadboard_mat = make_anodized_material(
        "Optical_Breadboard_Mat", hex_color="#090D15", roughness=0.28, metallic=0.88, brushed=True
    )
    bore_mat = make_anodized_material(
        "Bore_Dark_Mat", hex_color="#04060A", roughness=0.52, metallic=0.72, brushed=False
    )
    ped_anodized_mat = make_anodized_material(
        "Pedestal_Anodized_Mat", hex_color="#0E1420", roughness=0.26, metallic=0.86, brushed=True
    )
    cradle_pad_mat = make_anodized_material(
        "Optical_Velvet_Well_Mat", hex_color="#05070C", roughness=0.68, metallic=0.15, brushed=False
    )
    stainless_mat = make_stainless_material("Stainless_Steel_Mat", roughness=0.20, hex_color="#CBD5E1")
    brass_knurl_mat = make_stainless_material("Brass_Accent_Mat", roughness=0.24, hex_color="#D4AF6A")

    pitch = 0.50
    nx, ny = 34, 28
    tile_mesh = create_breadboard_tile_mesh(pitch=pitch)
    tile_obj = bpy.data.objects.new("Optical_Breadboard_Table", tile_mesh)
    link_obj(tile_obj, col)
    tile_obj.location = (-(nx - 1) * pitch * 0.5, -(ny - 1) * pitch * 0.5 + 0.5, 0.0)
    tile_obj.data.materials.append(breadboard_mat)
    tile_obj.data.materials.append(bore_mat)

    arr_x = tile_obj.modifiers.new("ArrayX", "ARRAY")
    arr_x.count = nx
    arr_x.use_relative_offset = False
    arr_x.use_constant_offset = True
    arr_x.constant_offset_displace = (pitch, 0.0, 0.0)
    arr_x.use_merge_vertices = True
    arr_x.merge_threshold = 0.001

    arr_y = tile_obj.modifiers.new("ArrayY", "ARRAY")
    arr_y.count = ny
    arr_y.use_relative_offset = False
    arr_y.use_constant_offset = True
    arr_y.constant_offset_displace = (0.0, pitch, 0.0)
    arr_y.use_merge_vertices = True
    arr_y.merge_threshold = 0.001

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.5, -0.45))
    sub_slab = bpy.context.active_object
    sub_slab.name = "Breadboard_Core_Slab"
    link_obj(sub_slab, col)
    sub_slab.scale = (nx * pitch + 0.4, ny * pitch + 0.4, 0.58)
    bpy.ops.object.transform_apply(scale=True)
    sub_slab.data.materials.append(bore_mat)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.07))
    base_plate = bpy.context.active_object
    base_plate.name = "Sample_Pedestal_Base"
    link_obj(base_plate, col)
    base_plate.scale = (3.64, 2.64, 0.14)
    bpy.ops.object.transform_apply(scale=True)
    bev = base_plate.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.022
    bev.segments = 3
    wn = base_plate.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    bpy.ops.object.shade_smooth()
    base_plate.data.materials.append(ped_anodized_mat)

    for idx, (bx, by) in enumerate([(-1.55, -1.05), (1.55, -1.05), (-1.55, 1.05), (1.55, 1.05)]):
        add_hex_cap_screw(f"Pedestal_M6_Bolt_{idx}", (bx, by, 0.14), 0.055, 0.042, stainless_mat, col)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.21))
    cradle = bpy.context.active_object
    cradle.name = "Sample_Cradle_Stage"
    link_obj(cradle, col)
    cradle.scale = (3.06, 2.20, 0.14)
    bpy.ops.object.transform_apply(scale=True)
    bev_c = cradle.modifiers.new("Bevel", "BEVEL")
    bev_c.width = 0.018
    bev_c.segments = 3
    wn_c = cradle.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn_c.keep_sharp = False
    bpy.ops.object.shade_smooth()
    cradle.data.materials.append(ped_anodized_mat)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.278))
    well = bpy.context.active_object
    well.name = "Sample_Optical_Well"
    link_obj(well, col)
    well.scale = (2.56, 1.72, 0.014)
    bpy.ops.object.transform_apply(scale=True)
    well.data.materials.append(cradle_pad_mat)

    for ry, rname in [(-0.86, "Front"), (0.86, "Back")]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, ry, 0.269))
        rail = bpy.context.active_object
        rail.name = f"Stainless_Support_Rail_{rname}"
        link_obj(rail, col)
        rail.scale = (2.68, 0.08, 0.020)
        bpy.ops.object.transform_apply(scale=True)
        bev_r = rail.modifiers.new("Bevel", "BEVEL")
        bev_r.width = 0.005
        bev_r.segments = 2
        bpy.ops.object.shade_smooth()
        rail.data.materials.append(stainless_mat)

    clamp_specs = [
        (-1.05, -0.982, -1.0),
        (1.05, -0.982, -1.0),
        (-1.05, 0.982, 1.0),
        (1.05, 0.982, 1.0),
    ]
    for idx, (cx, cy, sy) in enumerate(clamp_specs):
        bpy.ops.mesh.primitive_cube_add(
            size=1.0, location=(cx, cy + 0.085 * sy, 0.36)
        )
        tower = bpy.context.active_object
        tower.name = f"Clamp_Tower_{idx}"
        link_obj(tower, col)
        tower.scale = (0.18, 0.16, 0.44)
        bpy.ops.object.transform_apply(scale=True)
        bev_t = tower.modifiers.new("Bevel", "BEVEL")
        bev_t.width = 0.012
        bev_t.segments = 3
        wn_t = tower.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
        wn_t.keep_sharp = False
        bpy.ops.object.shade_smooth()
        tower.data.materials.append(stainless_mat)

        bpy.ops.mesh.primitive_cube_add(
            size=1.0, location=(cx, cy + 0.025 * sy, 0.54)
        )
        finger = bpy.context.active_object
        finger.name = f"Clamp_Finger_{idx}"
        link_obj(finger, col)
        finger.scale = (0.20, 0.048, 0.08)
        bpy.ops.object.transform_apply(scale=True)
        bev_f = finger.modifiers.new("Bevel", "BEVEL")
        bev_f.width = 0.008
        bev_f.segments = 2
        bpy.ops.object.shade_smooth()
        finger.data.materials.append(ped_anodized_mat)

        knob_pos = Vector((cx, cy + 0.21 * sy, 0.44))
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24, radius=0.045, depth=0.09, location=knob_pos
        )
        knob = bpy.context.active_object
        knob.name = f"Clamp_Thumbscrew_{idx}"
        knob.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
        link_obj(knob, col)
        bev_k = knob.modifiers.new("Bevel", "BEVEL")
        bev_k.width = 0.008
        bev_k.segments = 2
        bpy.ops.object.shade_smooth()
        knob.data.materials.append(brass_knurl_mat if idx % 2 == 0 else stainless_mat)

    # Low-profile distant bench hardware kept completely clear of the glass silhouette
    distant_hardware = [
        ("Bg_Micrometer_Block_Right", (4.55, 2.95, 0.16), (0.85, 0.65, 0.32)),
        ("Bg_Optical_Rail_BackRight", (3.85, 4.10, 0.08), (1.80, 0.42, 0.16)),
        ("Bg_Anodized_Block_Left", (-4.80, 2.75, 0.22), (0.72, 0.72, 0.44)),
    ]
    for name, loc, dims in distant_hardware:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        blk = bpy.context.active_object
        blk.name = name
        link_obj(blk, col)
        blk.scale = dims
        bpy.ops.object.transform_apply(scale=True)
        bev_bg = blk.modifiers.new("Bevel", "BEVEL")
        bev_bg.width = 0.018
        bev_bg.segments = 2
        bpy.ops.object.shade_smooth()
        blk.data.materials.append(ped_anodized_mat)


def make_soft_aura_material(name, core_hex, edge_hex, strength=12.0, power=2.6):
    """Create a soft-aura glowing shader (no hard rim, zero shadow casting)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    lp = nt.nodes.new("ShaderNodeLightPath")
    smix = nt.nodes.new("ShaderNodeMixShader")
    mix = nt.nodes.new("ShaderNodeMixShader")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Strength"].default_value = strength

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.50
    inv = nt.nodes.new("ShaderNodeMath")
    inv.operation = "SUBTRACT"
    inv.inputs[0].default_value = 1.0
    pw = nt.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = power

    col_ramp = nt.nodes.new("ShaderNodeValToRGB")
    col_ramp.color_ramp.elements[0].position = 0.0
    col_ramp.color_ramp.elements[0].color = rgba(edge_hex)
    col_ramp.color_ramp.elements[1].position = 1.0
    col_ramp.color_ramp.elements[1].color = rgba(core_hex)

    nt.links.new(lw.outputs["Facing"], inv.inputs[1])
    nt.links.new(inv.outputs["Value"], pw.inputs[0])
    nt.links.new(pw.outputs["Value"], col_ramp.inputs["Fac"])
    nt.links.new(col_ramp.outputs["Color"], emis.inputs["Color"])
    nt.links.new(pw.outputs["Value"], mix.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix.inputs[2])

    nt.links.new(lp.outputs["Is Shadow Ray"], smix.inputs["Fac"])
    nt.links.new(mix.outputs["Shader"], smix.inputs[1])
    nt.links.new(transp.outputs["BSDF"], smix.inputs[2])
    nt.links.new(smix.outputs["Shader"], out.inputs["Surface"])
    return mat


def build_emitter_and_beams(col):
    """Build v3 machined optical emitter head plus Shot 1 X-ray pulse & Shot 3B 365nm UV beam."""
    lamp_dark_mat = make_anodized_material(
        "UV_Lamp_Body_Mat", hex_color="#111827", roughness=0.25, metallic=0.88, brushed=True
    )
    stainless_mat = bpy.data.materials.get("Stainless_Steel_Mat") or make_stainless_material()
    bore_mat = bpy.data.materials.get("Bore_Dark_Mat") or make_anodized_material(
        "UV_Baffle_Mat", hex_color="#05070B", roughness=0.65, metallic=0.20, brushed=False
    )

    # Quartz fused-silica front lens (IOR = 1.47)
    quartz_mat = bpy.data.materials.new("UV_Quartz_Lens_Mat")
    quartz_mat.use_nodes = True
    q_nt = quartz_mat.node_tree
    q_nt.nodes.clear()
    q_out = q_nt.nodes.new("ShaderNodeOutputMaterial")
    q_lp = q_nt.nodes.new("ShaderNodeLightPath")
    q_smix = q_nt.nodes.new("ShaderNodeMixShader")
    q_transp = q_nt.nodes.new("ShaderNodeBsdfTransparent")
    q_transp.inputs["Color"].default_value = (0.97, 0.96, 1.0, 1.0)
    q_bsdf = q_nt.nodes.new("ShaderNodeBsdfPrincipled")
    q_bsdf.inputs["Base Color"].default_value = (0.97, 0.96, 1.0, 1.0)
    q_bsdf.inputs["Transmission Weight"].default_value = 1.0
    q_bsdf.inputs["IOR"].default_value = 1.47
    q_bsdf.inputs["Roughness"].default_value = 0.015
    q_bsdf.inputs["Coat Weight"].default_value = 0.22
    q_nt.links.new(q_lp.outputs["Is Shadow Ray"], q_smix.inputs["Fac"])
    q_nt.links.new(q_bsdf.outputs["BSDF"], q_smix.inputs[1])
    q_nt.links.new(q_transp.outputs["BSDF"], q_smix.inputs[2])
    q_nt.links.new(q_smix.outputs["Shader"], q_out.inputs["Surface"])

    # Dual-mode LED Indicator Ring (Electric Blue-Violet in Shot 1 pulse -> 365nm Violet in Shot 3B)
    ind_mat = bpy.data.materials.new("UV_Indicator_Ring_Mat")
    ind_mat.use_nodes = True
    ind_bsdf = ind_mat.node_tree.nodes["Principled BSDF"]
    ind_bsdf.inputs["Base Color"].default_value = rgba("#A855F7")
    ind_bsdf.inputs["Roughness"].default_value = 0.15
    keyframe_socket(
        ind_bsdf.inputs["Emission Color"],
        [
            (1, rgba("#60A5FA")),
            (46, rgba("#818CF8")),
            (132, rgba("#60A5FA")),
            (133, rgba("#A855F7")),
            (216, rgba("#A855F7")),
        ],
    )
    keyframe_socket(
        ind_bsdf.inputs["Emission Strength"],
        [
            (1, 0.0),
            (4, 12.0),
            (36, 12.0),
            (48, 0.0),
            (132, 0.0),
            (133, 0.0),
            (136, 0.0),
            (152, 9.5),
            (216, 9.5),
        ],
    )

    # Dual-mode Internal Diode Core
    diode_mat = bpy.data.materials.new("UV_Diode_Core_Mat")
    diode_mat.use_nodes = True
    d_bsdf = diode_mat.node_tree.nodes["Principled BSDF"]
    d_bsdf.inputs["Base Color"].default_value = rgba("#E9D5FF")
    keyframe_socket(
        d_bsdf.inputs["Emission Color"],
        [
            (1, rgba("#93C5FD")),
            (46, rgba("#818CF8")),
            (132, rgba("#93C5FD")),
            (133, rgba("#C084FC")),
            (216, rgba("#C084FC")),
        ],
    )
    keyframe_socket(
        d_bsdf.inputs["Emission Strength"],
        [
            (1, 0.0),
            (4, 28.0),
            (36, 28.0),
            (48, 0.0),
            (132, 0.0),
            (133, 0.0),
            (136, 0.0),
            (152, 24.0),
            (216, 24.0),
        ],
    )

    # Emitter assembly oriented along beam direction (+Z points to UV_AIM_TARGET)
    beam_vec = UV_AIM_TARGET - UV_LAMP_POS
    beam_dir = beam_vec.normalized()
    beam_rot = beam_vec.to_track_quat("Z", "Y").to_euler()
    rot_mat = beam_rot.to_matrix().to_4x4()

    lamp_root = bpy.data.objects.new("UV_Lamp_Head_Root", None)
    lamp_root.empty_display_type = "ARROWS"
    lamp_root.location = UV_LAMP_POS
    lamp_root.rotation_euler = beam_rot
    link_obj(lamp_root, col)

    def attach_local(obj):
        link_obj(obj, col)
        obj.parent = lamp_root

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.26, depth=0.68, location=(0.0, 0.0, -0.20))
    barrel = bpy.context.active_object
    barrel.name = "UV_Lamp_Barrel"
    bev = barrel.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.015
    bev.segments = 3
    bpy.ops.object.shade_smooth()
    barrel.data.materials.append(lamp_dark_mat)
    attach_local(barrel)

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.22, depth=0.08, location=(0.0, 0.0, -0.56))
    rear_cap = bpy.context.active_object
    rear_cap.name = "UV_Lamp_Rear_Cap"
    bev_rc = rear_cap.modifiers.new("Bevel", "BEVEL")
    bev_rc.width = 0.012
    bev_rc.segments = 2
    bpy.ops.object.shade_smooth()
    rear_cap.data.materials.append(stainless_mat)
    attach_local(rear_cap)

    for f_idx in range(7):
        z_pos = -0.45 + f_idx * 0.068
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.33, depth=0.028, location=(0.0, 0.0, z_pos))
        fin = bpy.context.active_object
        fin.name = f"UV_Lamp_Cooling_Fin_{f_idx}"
        bev_f = fin.modifiers.new("Bevel", "BEVEL")
        bev_f.width = 0.006
        bev_f.segments = 2
        bpy.ops.object.shade_smooth()
        fin.data.materials.append(lamp_dark_mat)
        attach_local(fin)

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.262,
        minor_radius=0.013,
        major_segments=48,
        minor_segments=14,
        location=(0.0, 0.0, 0.09),
    )
    ind_ring = bpy.context.active_object
    ind_ring.name = "UV_Lamp_Indicator_Ring"
    bpy.ops.object.shade_smooth()
    ind_ring.data.materials.append(ind_mat)
    attach_local(ind_ring)

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.235, depth=0.26, location=(0.0, 0.0, 0.25))
    collimator = bpy.context.active_object
    collimator.name = "UV_Lamp_Collimator_Nozzle"
    bev_col = collimator.modifiers.new("Bevel", "BEVEL")
    bev_col.width = 0.012
    bev_col.segments = 3
    bpy.ops.object.shade_smooth()
    collimator.data.materials.append(stainless_mat)
    attach_local(collimator)

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.195,
        minor_radius=0.032,
        major_segments=48,
        minor_segments=14,
        location=(0.0, 0.0, 0.375),
    )
    baffle = bpy.context.active_object
    baffle.name = "UV_Lamp_Aperture_Baffle"
    bpy.ops.object.shade_smooth()
    baffle.data.materials.append(bore_mat)
    attach_local(baffle)

    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=36, ring_count=18, radius=0.21, location=(0.0, 0.0, 0.32)
    )
    lens = bpy.context.active_object
    lens.name = "UV_Quartz_Front_Lens"
    lens.scale = (0.86, 0.86, 0.36)
    bpy.ops.object.shade_smooth()
    lens.data.materials.append(quartz_mat)
    attach_local(lens)

    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.10, depth=0.02, location=(0.0, 0.0, 0.23))
    diode = bpy.context.active_object
    diode.name = "UV_Diode_Emitter"
    bpy.ops.object.shade_smooth()
    diode.data.materials.append(diode_mat)
    attach_local(diode)

    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.295, depth=0.10, location=(0.0, 0.0, -0.02))
    yoke = bpy.context.active_object
    yoke.name = "UV_Lamp_Swivel_Collar"
    bev_y = yoke.modifiers.new("Bevel", "BEVEL")
    bev_y.width = 0.01
    bev_y.segments = 2
    bpy.ops.object.shade_smooth()
    yoke.data.materials.append(lamp_dark_mat)
    attach_local(yoke)

    post_len = UV_LAMP_POS.z - 0.26
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24,
        radius=0.068,
        depth=post_len,
        location=(UV_LAMP_POS.x, UV_LAMP_POS.y, 0.26 + post_len * 0.5),
    )
    uv_post = bpy.context.active_object
    uv_post.name = "UV_Lamp_Optical_Post"
    bpy.ops.object.shade_smooth()
    uv_post.data.materials.append(stainless_mat)
    link_obj(uv_post, col)

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=36,
        radius=0.19,
        depth=0.72,
        location=(UV_LAMP_POS.x, UV_LAMP_POS.y, 0.36),
    )
    post_holder = bpy.context.active_object
    post_holder.name = "UV_Lamp_Post_Holder"
    bev_ph = post_holder.modifiers.new("Bevel", "BEVEL")
    bev_ph.width = 0.015
    bev_ph.segments = 3
    bpy.ops.object.shade_smooth()
    post_holder.data.materials.append(lamp_dark_mat)
    link_obj(post_holder, col)

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=36,
        radius=0.32,
        depth=0.08,
        location=(UV_LAMP_POS.x, UV_LAMP_POS.y, 0.04),
    )
    flange = bpy.context.active_object
    flange.name = "UV_Lamp_Base_Flange"
    bev_fl = flange.modifiers.new("Bevel", "BEVEL")
    bev_fl.width = 0.012
    bev_fl.segments = 2
    bpy.ops.object.shade_smooth()
    flange.data.materials.append(lamp_dark_mat)
    link_obj(flange, col)

    curve_data = bpy.data.curves.new("UV_Power_Cable_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.032
    curve_data.bevel_resolution = 6
    spline = curve_data.splines.new("BEZIER")
    p0 = UV_LAMP_POS + (rot_mat @ Vector((0.0, 0.0, -0.56)))
    p1 = UV_LAMP_POS + Vector((-0.65, 0.35, -0.45))
    p2 = Vector((UV_LAMP_POS.x - 1.15, UV_LAMP_POS.y + 0.85, 0.14))
    p3 = Vector((UV_LAMP_POS.x - 1.65, UV_LAMP_POS.y + 1.45, 0.035))
    pts = [p0, p1, p2, p3]
    spline.bezier_points.add(len(pts) - 1)
    for i, pt in enumerate(pts):
        bp = spline.bezier_points[i]
        bp.co = pt
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    cable_obj = bpy.data.objects.new("UV_Lamp_Power_Cable", curve_data)
    cable_obj.data.materials.append(bore_mat)
    link_obj(cable_obj, col)

    # Common volumetric beam geometry span
    beam_start = UV_LAMP_POS + (rot_mat @ Vector((0.0, 0.0, 0.36)))
    beam_end = UV_AIM_TARGET + beam_dir * 0.25
    v_span = beam_end - beam_start
    v_len = v_span.length
    v_mid = (beam_start + beam_end) * 0.5

    # Exact distance from beam_start to left wall of glass block (x = -1.40)
    t_impact = (-1.40 - beam_start.x) / beam_dir.x

    # =========================================================================
    # A) SHOT 1: Collimated Electric Blue-Violet X-Ray / Gamma-Ray Pulse Beam
    # =========================================================================
    xr_r1, xr_r2 = 0.095, 0.185
    bpy.ops.mesh.primitive_cone_add(
        vertices=48,
        radius1=xr_r1,
        radius2=xr_r2,
        depth=v_len,
        end_fill_type="NGON",
        location=v_mid,
    )
    xr_beam = bpy.context.active_object
    xr_beam.name = "XRay_Pulse_Volumetric_Beam"
    xr_beam.rotation_euler = beam_rot
    bpy.ops.object.shade_smooth()
    link_obj(xr_beam, col)
    xr_beam.visible_shadow = False
    keyframe_hide_render(xr_beam, [(1, 52)])

    xr_mat = bpy.data.materials.new("XRay_Pulse_Volumetric_Mat")
    xr_mat.use_nodes = True
    xnt = xr_mat.node_tree
    xnt.nodes.clear()

    x_out = xnt.nodes.new("ShaderNodeOutputMaterial")
    x_pv = xnt.nodes.new("ShaderNodeVolumePrincipled")
    x_pv.inputs["Color"].default_value = rgba("#60A5FA")
    x_pv.inputs["Anisotropy"].default_value = 0.68

    xtc = xnt.nodes.new("ShaderNodeTexCoord")
    xsep = xnt.nodes.new("ShaderNodeSeparateXYZ")
    xnt.links.new(xtc.outputs["Object"], xsep.inputs["Vector"])

    xz_norm = xnt.nodes.new("ShaderNodeMapRange")
    xz_norm.inputs["From Min"].default_value = -v_len * 0.5
    xz_norm.inputs["From Max"].default_value = v_len * 0.5
    xz_norm.inputs["To Min"].default_value = 0.0
    xz_norm.inputs["To Max"].default_value = 1.0
    xnt.links.new(xsep.outputs["Z"], xz_norm.inputs["Value"])

    xr_map = xnt.nodes.new("ShaderNodeMapRange")
    xr_map.inputs["From Min"].default_value = 0.0
    xr_map.inputs["From Max"].default_value = 1.0
    xr_map.inputs["To Min"].default_value = xr_r1
    xr_map.inputs["To Max"].default_value = xr_r2
    xnt.links.new(xz_norm.outputs["Result"], xr_map.inputs["Value"])

    x_sqx = xnt.nodes.new("ShaderNodeMath")
    x_sqx.operation = "POWER"
    x_sqx.inputs[1].default_value = 2.0
    x_sqy = xnt.nodes.new("ShaderNodeMath")
    x_sqy.operation = "POWER"
    x_sqy.inputs[1].default_value = 2.0
    x_add = xnt.nodes.new("ShaderNodeMath")
    x_add.operation = "ADD"
    x_sqrt = xnt.nodes.new("ShaderNodeMath")
    x_sqrt.operation = "SQRT"
    x_divu = xnt.nodes.new("ShaderNodeMath")
    x_divu.operation = "DIVIDE"

    xnt.links.new(xsep.outputs["X"], x_sqx.inputs[0])
    xnt.links.new(xsep.outputs["Y"], x_sqy.inputs[0])
    xnt.links.new(x_sqx.outputs["Value"], x_add.inputs[0])
    xnt.links.new(x_sqy.outputs["Value"], x_add.inputs[1])
    xnt.links.new(x_add.outputs["Value"], x_sqrt.inputs[0])
    xnt.links.new(x_sqrt.outputs["Value"], x_divu.inputs[0])
    xnt.links.new(xr_map.outputs["Result"], x_divu.inputs[1])

    # Tight electric laser core + smooth violet sheath fading to 0 at u_r = 0.86
    xr_ramp = xnt.nodes.new("ShaderNodeValToRGB")
    xr_ramp.color_ramp.interpolation = "B_SPLINE"
    xre = xr_ramp.color_ramp.elements
    xre[0].position = 0.0
    xre[0].color = (1.0, 1.0, 1.0, 1.0)
    xre[1].position = 0.86
    xre[1].color = (0.0, 0.0, 0.0, 1.0)
    xre_core = xr_ramp.color_ramp.elements.new(0.24)
    xre_core.color = (0.52, 0.52, 0.52, 1.0)
    xnt.links.new(x_divu.outputs["Value"], xr_ramp.inputs["Fac"])

    xcol_ramp = xnt.nodes.new("ShaderNodeValToRGB")
    xcol_ramp.color_ramp.interpolation = "B_SPLINE"
    xce = xcol_ramp.color_ramp.elements
    xce[0].position = 0.0
    xce[0].color = rgba("#E0F2FE")
    xce[1].position = 0.72
    xce[1].color = rgba("#7C3AED")
    xce_mid = xcol_ramp.color_ramp.elements.new(0.26)
    xce_mid.color = rgba("#60A5FA")
    xnt.links.new(x_divu.outputs["Value"], xcol_ramp.inputs["Fac"])
    xnt.links.new(xcol_ramp.outputs["Color"], x_pv.inputs["Emission Color"])

    # Static axial absorption envelope (fades cleanly at emitter exit and inside crystal)
    xz_ramp = xnt.nodes.new("ShaderNodeValToRGB")
    xz_ramp.color_ramp.interpolation = "EASE"
    xze = xz_ramp.color_ramp.elements
    xze[0].position = 0.0
    xze[0].color = (0.0, 0.0, 0.0, 1.0)
    xze[1].position = 0.90
    xze[1].color = (0.0, 0.0, 0.0, 1.0)
    xze_in = xz_ramp.color_ramp.elements.new(0.03)
    xze_in.color = (1.0, 1.0, 1.0, 1.0)
    xze_hit = xz_ramp.color_ramp.elements.new(0.55)
    xze_hit.color = (0.92, 0.92, 0.92, 1.0)
    xnt.links.new(xz_norm.outputs["Result"], xz_ramp.inputs["Fac"])

    # Animated traveling pulse front & tail so the X-ray pulse physically shoots into the glass
    val_front = xnt.nodes.new("ShaderNodeValue")
    val_tail = xnt.nodes.new("ShaderNodeValue")
    keyframe_socket(
        val_front.outputs[0],
        [(1, 0.0), (4, 0.02), (16, 1.05), (52, 1.05), (132, 1.05), (133, 0.0), (216, 0.0)],
    )
    keyframe_socket(
        val_tail.outputs[0],
        [(1, -0.15), (34, -0.15), (48, 1.08), (132, 1.08), (133, 1.08), (216, 1.08)],
    )

    sub_front = xnt.nodes.new("ShaderNodeMath")
    sub_front.operation = "SUBTRACT"
    xnt.links.new(val_front.outputs[0], sub_front.inputs[0])
    xnt.links.new(xz_norm.outputs["Result"], sub_front.inputs[1])
    map_front = xnt.nodes.new("ShaderNodeMapRange")
    map_front.clamp = True
    map_front.inputs["From Min"].default_value = 0.0
    map_front.inputs["From Max"].default_value = 0.14
    map_front.inputs["To Min"].default_value = 0.0
    map_front.inputs["To Max"].default_value = 1.0
    xnt.links.new(sub_front.outputs["Value"], map_front.inputs["Value"])

    sub_tail = xnt.nodes.new("ShaderNodeMath")
    sub_tail.operation = "SUBTRACT"
    xnt.links.new(xz_norm.outputs["Result"], sub_tail.inputs[0])
    xnt.links.new(val_tail.outputs[0], sub_tail.inputs[1])
    map_tail = xnt.nodes.new("ShaderNodeMapRange")
    map_tail.clamp = True
    map_tail.inputs["From Min"].default_value = 0.0
    map_tail.inputs["From Max"].default_value = 0.16
    map_tail.inputs["To Min"].default_value = 0.0
    map_tail.inputs["To Max"].default_value = 1.0
    xnt.links.new(sub_tail.outputs["Value"], map_tail.inputs["Value"])

    mul_ft = xnt.nodes.new("ShaderNodeMath")
    mul_ft.operation = "MULTIPLY"
    xnt.links.new(map_front.outputs["Result"], mul_ft.inputs[0])
    xnt.links.new(map_tail.outputs["Result"], mul_ft.inputs[1])

    # Rapidly streaming high-energy volumetric wave ripples along beam axis
    x_map = xnt.nodes.new("ShaderNodeMapping")
    x_map.inputs["Scale"].default_value = (1.0, 1.0, 4.5)
    xnt.links.new(xtc.outputs["Object"], x_map.inputs["Vector"])
    keyframe_socket(
        x_map.inputs["Location"],
        [(1, (0.0, 0.0, 0.0)), (52, (0.0, 0.0, -24.0)), (132, (0.0, 0.0, -24.0)), (133, (0.0, 0.0, 0.0))],
    )
    x_noise = xnt.nodes.new("ShaderNodeTexNoise")
    x_noise.inputs["Scale"].default_value = 2.8
    x_noise.inputs["Detail"].default_value = 2.0
    xnt.links.new(x_map.outputs["Vector"], x_noise.inputs["Vector"])
    xn_mr = xnt.nodes.new("ShaderNodeMapRange")
    xn_mr.inputs["From Min"].default_value = 0.25
    xn_mr.inputs["From Max"].default_value = 0.75
    xn_mr.inputs["To Min"].default_value = 0.65
    xn_mr.inputs["To Max"].default_value = 1.45
    xnt.links.new(x_noise.outputs["Fac"], xn_mr.inputs["Value"])

    x_m1 = xnt.nodes.new("ShaderNodeMath")
    x_m1.operation = "MULTIPLY"
    xnt.links.new(xr_ramp.outputs["Color"], x_m1.inputs[0])
    xnt.links.new(xz_ramp.outputs["Color"], x_m1.inputs[1])

    x_m2 = xnt.nodes.new("ShaderNodeMath")
    x_m2.operation = "MULTIPLY"
    xnt.links.new(x_m1.outputs["Value"], x_m2.inputs[0])
    xnt.links.new(mul_ft.outputs["Value"], x_m2.inputs[1])

    x_m3 = xnt.nodes.new("ShaderNodeMath")
    x_m3.operation = "MULTIPLY"
    xnt.links.new(x_m2.outputs["Value"], x_m3.inputs[0])
    xnt.links.new(xn_mr.outputs["Result"], x_m3.inputs[1])

    x_mul_d = xnt.nodes.new("ShaderNodeMath")
    x_mul_d.operation = "MULTIPLY"
    xnt.links.new(x_m3.outputs["Value"], x_mul_d.inputs[0])
    xnt.links.new(x_mul_d.outputs["Value"], x_pv.inputs["Density"])

    x_mul_e = xnt.nodes.new("ShaderNodeMath")
    x_mul_e.operation = "MULTIPLY"
    xnt.links.new(x_m3.outputs["Value"], x_mul_e.inputs[0])
    xnt.links.new(x_mul_e.outputs["Value"], x_pv.inputs["Emission Strength"])

    xnt.links.new(x_pv.outputs["Volume"], x_out.inputs["Volume"])
    xr_beam.data.materials.append(xr_mat)

    keyframe_socket(
        x_mul_d.inputs[1],
        [(1, 0.0), (4, 0.24), (36, 0.24), (48, 0.0), (132, 0.0), (133, 0.0), (216, 0.0)],
    )
    keyframe_socket(
        x_mul_e.inputs[1],
        [(1, 0.0), (4, 8.2), (36, 8.2), (48, 0.0), (132, 0.0), (133, 0.0), (216, 0.0)],
    )

    # Physical Shot 1 X-Ray Beam Spotlight
    xr_spot_data = bpy.data.lights.new("XRay_Pulse_SpotLight", type="SPOT")
    xr_spot_data.color = srgb_to_linear("#60A5FA")
    xr_spot_data.spot_size = math.radians(12.0)
    xr_spot_data.spot_blend = 0.55
    xr_spot_data.shadow_soft_size = 0.10
    xr_spot_obj = bpy.data.objects.new("XRay_Pulse_SpotLight", xr_spot_data)
    link_obj(xr_spot_obj, col)
    xr_spot_obj.location = UV_LAMP_POS + (rot_mat @ Vector((0.0, 0.0, 0.42)))
    xr_spot_obj.rotation_euler = beam_vec.to_track_quat("-Z", "Y").to_euler()
    for frame, energy in [(1, 0.0), (6, 620.0), (36, 620.0), (48, 0.0), (132, 0.0), (133, 0.0), (216, 0.0)]:
        xr_spot_data.energy = energy
        xr_spot_data.keyframe_insert(data_path="energy", frame=frame)
    apply_shot_fcurves(xr_spot_data.animation_data.action.fcurves)

    # Fast Traveling High-Energy Wave Rings along beam axis (nozzle -> crystal entry)
    ring_mat = make_soft_aura_material(
        "XRay_Wave_Ring_Mat", "#E0F2FE", "#7C3AED", strength=16.0, power=1.8
    )
    packet_mat = make_soft_aura_material(
        "XRay_Energy_Packet_Mat", "#FFFFFF", "#60A5FA", strength=22.0, power=2.2
    )

    n_rings = 6
    for idx in range(n_rings):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.095,
            minor_radius=0.015,
            major_segments=36,
            minor_segments=14,
            location=beam_start,
        )
        ring = bpy.context.active_object
        ring.name = f"XRay_Wave_Ring_{idx:02d}"
        ring.rotation_euler = beam_rot
        ring.visible_shadow = False
        bpy.ops.object.shade_smooth()
        link_obj(ring, col)
        ring.data.materials.append(ring_mat)

        t_launch = 5.0 + idx * 4.8
        dur = 11.5
        s_f = max(1, int(math.floor(t_launch)))
        e_f = min(52, int(math.ceil(t_launch + dur)) + 1)
        keyframe_hide_render(ring, [(s_f, e_f)])

        for f in range(1, 56):
            dt = f - t_launch
            if 0.0 <= dt <= dur:
                u = dt / dur
                ring.location = beam_start + beam_dir * (0.04 + (t_impact - 0.06) * u)
                rad_scale = 0.70 + 0.65 * u
                env = min(1.0, u / 0.14) * min(1.0, (1.0 - u) / 0.16)
                ring.scale = (rad_scale * env, rad_scale * env, env)
            else:
                ring.location = beam_start
                ring.scale = (0.0, 0.0, 0.0)
            ring.keyframe_insert(data_path="location", frame=f)
            ring.keyframe_insert(data_path="scale", frame=f)

        # Ensure clean zero hold across cut & Shot 3B
        for f in (SHOT_CUT_FRAME, SHOT_CUT_FRAME + 1, FRAME_END):
            ring.location = beam_start
            ring.scale = (0.0, 0.0, 0.0)
            ring.keyframe_insert(data_path="location", frame=f)
            ring.keyframe_insert(data_path="scale", frame=f)
        set_constant_fcurves(ring.animation_data.action.fcurves)

    # 4 Fast Traveling Collimated High-Energy Pulse Packets along beam core
    for idx in range(4):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=1.0, location=beam_start)
        pkt = bpy.context.active_object
        pkt.name = f"XRay_Energy_Packet_{idx:02d}"
        pkt.rotation_euler = beam_rot
        pkt.visible_shadow = False
        bpy.ops.object.shade_smooth()
        link_obj(pkt, col)
        pkt.data.materials.append(packet_mat)

        t_launch = 7.0 + idx * 7.2
        dur = 10.0
        s_f = max(1, int(math.floor(t_launch)))
        e_f = min(52, int(math.ceil(t_launch + dur)) + 1)
        keyframe_hide_render(pkt, [(s_f, e_f)])

        for f in range(1, 56):
            dt = f - t_launch
            if 0.0 <= dt <= dur:
                u = dt / dur
                pkt.location = beam_start + beam_dir * (0.06 + (t_impact - 0.04) * u)
                env = min(1.0, u / 0.15) * min(1.0, (1.0 - u) / 0.15)
                pkt.scale = (0.030 * env, 0.030 * env, 0.22 * env)
            else:
                pkt.location = beam_start
                pkt.scale = (0.0, 0.0, 0.0)
            pkt.keyframe_insert(data_path="location", frame=f)
            pkt.keyframe_insert(data_path="scale", frame=f)

        for f in (SHOT_CUT_FRAME, SHOT_CUT_FRAME + 1, FRAME_END):
            pkt.location = beam_start
            pkt.scale = (0.0, 0.0, 0.0)
            pkt.keyframe_insert(data_path="location", frame=f)
            pkt.keyframe_insert(data_path="scale", frame=f)
        set_constant_fcurves(pkt.animation_data.action.fcurves)

    # =========================================================================
    # B) SHOT 3B: Machined 365nm UV Collimated Purple Volumetric Beam
    # =========================================================================
    uv_r1, uv_r2 = 0.15, 0.42
    bpy.ops.mesh.primitive_cone_add(
        vertices=48,
        radius1=uv_r1,
        radius2=uv_r2,
        depth=v_len,
        end_fill_type="NGON",
        location=v_mid,
    )
    uv_beam = bpy.context.active_object
    uv_beam.name = "UV_365nm_Volumetric_Beam"
    uv_beam.rotation_euler = beam_rot
    bpy.ops.object.shade_smooth()
    link_obj(uv_beam, col)
    uv_beam.visible_shadow = False
    keyframe_hide_render(uv_beam, [(133, FRAME_END)])

    vol_mat = bpy.data.materials.new("UV_365nm_Volumetric_Mat")
    vol_mat.use_nodes = True
    vnt = vol_mat.node_tree
    vnt.nodes.clear()

    v_out = vnt.nodes.new("ShaderNodeOutputMaterial")
    pv = vnt.nodes.new("ShaderNodeVolumePrincipled")
    pv.inputs["Color"].default_value = rgba("#8B5CF6")
    pv.inputs["Anisotropy"].default_value = 0.62

    tc = vnt.nodes.new("ShaderNodeTexCoord")
    sep = vnt.nodes.new("ShaderNodeSeparateXYZ")
    vnt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    z_norm = vnt.nodes.new("ShaderNodeMapRange")
    z_norm.inputs["From Min"].default_value = -v_len * 0.5
    z_norm.inputs["From Max"].default_value = v_len * 0.5
    z_norm.inputs["To Min"].default_value = 0.0
    z_norm.inputs["To Max"].default_value = 1.0
    vnt.links.new(sep.outputs["Z"], z_norm.inputs["Value"])

    r_cone_map = vnt.nodes.new("ShaderNodeMapRange")
    r_cone_map.inputs["From Min"].default_value = 0.0
    r_cone_map.inputs["From Max"].default_value = 1.0
    r_cone_map.inputs["To Min"].default_value = uv_r1
    r_cone_map.inputs["To Max"].default_value = uv_r2
    vnt.links.new(z_norm.outputs["Result"], r_cone_map.inputs["Value"])

    sq_x = vnt.nodes.new("ShaderNodeMath")
    sq_x.operation = "POWER"
    sq_x.inputs[1].default_value = 2.0
    sq_y = vnt.nodes.new("ShaderNodeMath")
    sq_y.operation = "POWER"
    sq_y.inputs[1].default_value = 2.0
    add_r2 = vnt.nodes.new("ShaderNodeMath")
    add_r2.operation = "ADD"
    sqrt_r = vnt.nodes.new("ShaderNodeMath")
    sqrt_r.operation = "SQRT"
    div_u = vnt.nodes.new("ShaderNodeMath")
    div_u.operation = "DIVIDE"

    vnt.links.new(sep.outputs["X"], sq_x.inputs[0])
    vnt.links.new(sep.outputs["Y"], sq_y.inputs[0])
    vnt.links.new(sq_x.outputs["Value"], add_r2.inputs[0])
    vnt.links.new(sq_y.outputs["Value"], add_r2.inputs[1])
    vnt.links.new(add_r2.outputs["Value"], sqrt_r.inputs[0])
    vnt.links.new(sqrt_r.outputs["Value"], div_u.inputs[0])
    vnt.links.new(r_cone_map.outputs["Result"], div_u.inputs[1])

    r_ramp = vnt.nodes.new("ShaderNodeValToRGB")
    r_ramp.color_ramp.interpolation = "B_SPLINE"
    re = r_ramp.color_ramp.elements
    re[0].position = 0.0
    re[0].color = (1.0, 1.0, 1.0, 1.0)
    re[1].position = 0.90
    re[1].color = (0.0, 0.0, 0.0, 1.0)
    re_mid = r_ramp.color_ramp.elements.new(0.28)
    re_mid.color = (0.38, 0.38, 0.38, 1.0)
    vnt.links.new(div_u.outputs["Value"], r_ramp.inputs["Fac"])

    col_ramp = vnt.nodes.new("ShaderNodeValToRGB")
    col_ramp.color_ramp.interpolation = "B_SPLINE"
    ce = col_ramp.color_ramp.elements
    ce[0].position = 0.0
    ce[0].color = rgba("#E9D5FF")
    ce[1].position = 0.72
    ce[1].color = rgba("#7C3AED")
    vnt.links.new(div_u.outputs["Value"], col_ramp.inputs["Fac"])
    vnt.links.new(col_ramp.outputs["Color"], pv.inputs["Emission Color"])

    z_ramp = vnt.nodes.new("ShaderNodeValToRGB")
    z_ramp.color_ramp.interpolation = "EASE"
    ze = z_ramp.color_ramp.elements
    ze[0].position = 0.0
    ze[0].color = (0.0, 0.0, 0.0, 1.0)
    ze[1].position = 0.92
    ze[1].color = (0.0, 0.0, 0.0, 1.0)
    ze_enter = z_ramp.color_ramp.elements.new(0.03)
    ze_enter.color = (0.95, 0.95, 0.95, 1.0)
    ze_hit = z_ramp.color_ramp.elements.new(0.56)
    ze_hit.color = (0.85, 0.85, 0.85, 1.0)
    vnt.links.new(z_norm.outputs["Result"], z_ramp.inputs["Fac"])

    noise = vnt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.2
    noise.inputs["Detail"].default_value = 2.0
    mapping = vnt.nodes.new("ShaderNodeMapping")
    vnt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    vnt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    keyframe_socket(
        mapping.inputs["Location"],
        [(1, (0.0, 0.0, 0.0)), (132, (0.0, 0.0, 0.0)), (133, (0.0, 0.0, 0.0)), (216, (0.0, 0.0, -3.5))],
    )

    n_map = vnt.nodes.new("ShaderNodeMapRange")
    n_map.inputs["From Min"].default_value = 0.2
    n_map.inputs["From Max"].default_value = 0.8
    n_map.inputs["To Min"].default_value = 0.72
    n_map.inputs["To Max"].default_value = 1.28
    vnt.links.new(noise.outputs["Fac"], n_map.inputs["Value"])

    mul_rz = vnt.nodes.new("ShaderNodeMath")
    mul_rz.operation = "MULTIPLY"
    vnt.links.new(r_ramp.outputs["Color"], mul_rz.inputs[0])
    vnt.links.new(z_ramp.outputs["Color"], mul_rz.inputs[1])

    mul_rzn = vnt.nodes.new("ShaderNodeMath")
    mul_rzn.operation = "MULTIPLY"
    vnt.links.new(mul_rz.outputs["Value"], mul_rzn.inputs[0])
    vnt.links.new(n_map.outputs["Result"], mul_rzn.inputs[1])

    mul_dens = vnt.nodes.new("ShaderNodeMath")
    mul_dens.operation = "MULTIPLY"
    vnt.links.new(mul_rzn.outputs["Value"], mul_dens.inputs[0])
    vnt.links.new(mul_dens.outputs["Value"], pv.inputs["Density"])

    mul_emis = vnt.nodes.new("ShaderNodeMath")
    mul_emis.operation = "MULTIPLY"
    vnt.links.new(mul_rzn.outputs["Value"], mul_emis.inputs[0])
    vnt.links.new(mul_emis.outputs["Value"], pv.inputs["Emission Strength"])

    vnt.links.new(pv.outputs["Volume"], v_out.inputs["Volume"])
    uv_beam.data.materials.append(vol_mat)

    # Shot 3B UV beam powers on across Frames 133-165, holds hero beam 165-216
    keyframe_socket(
        mul_dens.inputs[1],
        [(1, 0.0), (132, 0.0), (133, 0.0), (138, 0.0), (156, 0.30), (216, 0.30)],
    )
    keyframe_socket(
        mul_emis.inputs[1],
        [(1, 0.0), (132, 0.0), (133, 0.0), (138, 0.0), (156, 4.6), (216, 4.6)],
    )

    uv_spot_data = bpy.data.lights.new("UV_365nm_SpotLight", type="SPOT")
    uv_spot_data.color = srgb_to_linear("#8B5CF6")
    uv_spot_data.spot_size = math.radians(18.0)
    uv_spot_data.spot_blend = 0.65
    uv_spot_data.shadow_soft_size = 0.14
    uv_spot_obj = bpy.data.objects.new("UV_365nm_SpotLight", uv_spot_data)
    link_obj(uv_spot_obj, col)
    uv_spot_obj.location = UV_LAMP_POS + (rot_mat @ Vector((0.0, 0.0, 0.42)))
    uv_spot_obj.rotation_euler = beam_vec.to_track_quat("-Z", "Y").to_euler()
    for frame, energy in [(1, 0.0), (132, 0.0), (133, 0.0), (138, 0.0), (156, 520.0), (216, 520.0)]:
        uv_spot_data.energy = energy
        uv_spot_data.keyframe_insert(data_path="energy", frame=frame)
    apply_shot_fcurves(uv_spot_data.animation_data.action.fcurves)


def build_scintillator_glass_block(col):
    """Build v3 beveled optical glass block with Shot 1 impact cascade + Shot 3B fluorescence."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=BLOCK_CENTER)
    block = bpy.context.active_object
    block.name = "Scintillator_Glass_Block"
    link_obj(block, col)
    block.scale = BLOCK_DIMS
    bpy.ops.object.transform_apply(scale=True)

    bev = block.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.065
    bev.segments = 6
    bev.harden_normals = False
    wn = block.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    bpy.ops.object.shade_smooth()

    mat = bpy.data.materials.new("Scintillator_Glass_Mat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")

    lp = nt.nodes.new("ShaderNodeLightPath")
    shadow_mix = nt.nodes.new("ShaderNodeMixShader")
    shadow_transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    shadow_transp.inputs["Color"].default_value = (0.93, 0.98, 0.98, 1.0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.97, 0.995, 1.0, 1.0)
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1.54
    bsdf.inputs["Coat Weight"].default_value = 0.35
    bsdf.inputs["Coat Roughness"].default_value = 0.006
    bsdf.inputs["Coat IOR"].default_value = 1.54

    tc = nt.nodes.new("ShaderNodeTexCoord")
    r_noise = nt.nodes.new("ShaderNodeTexNoise")
    r_noise.inputs["Scale"].default_value = 54.0
    r_noise.inputs["Detail"].default_value = 4.0
    r_mr = nt.nodes.new("ShaderNodeMapRange")
    r_mr.inputs["From Min"].default_value = 0.25
    r_mr.inputs["From Max"].default_value = 0.75
    r_mr.inputs["To Min"].default_value = 0.008
    r_mr.inputs["To Max"].default_value = 0.018

    nt.links.new(tc.outputs["Object"], r_noise.inputs["Vector"])
    nt.links.new(r_noise.outputs["Fac"], r_mr.inputs["Value"])
    nt.links.new(r_mr.outputs["Result"], bsdf.inputs["Roughness"])

    nt.links.new(lp.outputs["Is Shadow Ray"], shadow_mix.inputs["Fac"])
    nt.links.new(bsdf.outputs["BSDF"], shadow_mix.inputs[1])
    nt.links.new(shadow_transp.outputs["BSDF"], shadow_mix.inputs[2])
    nt.links.new(shadow_mix.outputs["Shader"], out.inputs["Surface"])

    vol_abs = nt.nodes.new("ShaderNodeVolumeAbsorption")
    vol_scat = nt.nodes.new("ShaderNodeVolumeScatter")
    vol_scat.inputs["Anisotropy"].default_value = 0.35
    vol_emis = nt.nodes.new("ShaderNodeEmission")

    vec_len = nt.nodes.new("ShaderNodeVectorMath")
    vec_len.operation = "LENGTH"
    nt.links.new(tc.outputs["Object"], vec_len.inputs[0])

    core_ramp = nt.nodes.new("ShaderNodeMapRange")
    core_ramp.inputs["From Min"].default_value = 0.15
    core_ramp.inputs["From Max"].default_value = 1.55
    core_ramp.inputs["To Min"].default_value = 1.15
    core_ramp.inputs["To Max"].default_value = 0.58
    nt.links.new(vec_len.outputs["Value"], core_ramp.inputs["Value"])

    vol_noise = nt.nodes.new("ShaderNodeTexNoise")
    vol_noise.inputs["Scale"].default_value = 2.2
    vol_noise.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], vol_noise.inputs["Vector"])

    vn_mr = nt.nodes.new("ShaderNodeMapRange")
    vn_mr.inputs["From Min"].default_value = 0.25
    vn_mr.inputs["From Max"].default_value = 0.75
    vn_mr.inputs["To Min"].default_value = 0.85
    vn_mr.inputs["To Max"].default_value = 1.15
    nt.links.new(vol_noise.outputs["Fac"], vn_mr.inputs["Value"])

    # Impact cascade wavefront expanding from entry side (-1.40, 0.08, 0.46) in Object space
    vec_imp = nt.nodes.new("ShaderNodeVectorMath")
    vec_imp.operation = "DISTANCE"
    vec_imp.inputs[1].default_value = (-1.40, 0.08, 0.46)
    nt.links.new(tc.outputs["Object"], vec_imp.inputs[0])

    cascade_rad = nt.nodes.new("ShaderNodeValue")
    sub_cascade = nt.nodes.new("ShaderNodeMath")
    sub_cascade.operation = "SUBTRACT"
    nt.links.new(vec_imp.outputs["Value"], sub_cascade.inputs[0])
    nt.links.new(cascade_rad.outputs[0], sub_cascade.inputs[1])

    cascade_mask = nt.nodes.new("ShaderNodeMapRange")
    cascade_mask.clamp = True
    cascade_mask.inputs["From Min"].default_value = -0.55
    cascade_mask.inputs["From Max"].default_value = 0.25
    cascade_mask.inputs["To Min"].default_value = 1.0
    cascade_mask.inputs["To Max"].default_value = 0.0
    nt.links.new(sub_cascade.outputs["Value"], cascade_mask.inputs["Value"])

    mul_spatial = nt.nodes.new("ShaderNodeMath")
    mul_spatial.operation = "MULTIPLY"
    nt.links.new(core_ramp.outputs["Result"], mul_spatial.inputs[0])
    nt.links.new(vn_mr.outputs["Result"], mul_spatial.inputs[1])

    mul_cascade = nt.nodes.new("ShaderNodeMath")
    mul_cascade.operation = "MULTIPLY"
    nt.links.new(mul_spatial.outputs["Value"], mul_cascade.inputs[0])
    nt.links.new(cascade_mask.outputs["Result"], mul_cascade.inputs[1])

    mul_emis_str = nt.nodes.new("ShaderNodeMath")
    mul_emis_str.operation = "MULTIPLY"
    nt.links.new(mul_cascade.outputs["Value"], mul_emis_str.inputs[0])
    nt.links.new(mul_emis_str.outputs["Value"], vol_emis.inputs["Strength"])

    add_abs_scat = nt.nodes.new("ShaderNodeAddShader")
    add_vol_all = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(vol_abs.outputs["Volume"], add_abs_scat.inputs[0])
    nt.links.new(vol_scat.outputs["Volume"], add_abs_scat.inputs[1])
    nt.links.new(add_abs_scat.outputs["Shader"], add_vol_all.inputs[0])
    nt.links.new(vol_emis.outputs["Emission"], add_vol_all.inputs[1])
    nt.links.new(add_vol_all.outputs["Shader"], out.inputs["Volume"])

    # Keyframe Shot 1 (1..132) -> Hard Cut -> Shot 3B (133..216)
    keyframe_socket(
        cascade_rad.outputs[0],
        [(1, 0.0), (10, 0.0), (18, 0.45), (28, 1.25), (38, 2.35), (52, 4.20), (60, 10.0), (132, 10.0), (133, 10.0), (216, 10.0)],
    )
    keyframe_socket(
        vol_abs.inputs["Color"],
        [
            (1, rgba("#EFF6FF")),
            (22, rgba("#EFF6FF")),
            (46, rgba("#67E8F9")),
            (132, rgba("#5EEAD4")),
            (133, rgba("#EFF6FF")),
            (156, rgba("#E0E7FF")),
            (176, rgba("#5EEAD4")),
            (216, rgba("#5EEAD4")),
        ],
    )
    keyframe_socket(
        vol_abs.inputs["Density"],
        [
            (1, 0.025),
            (22, 0.028),
            (48, 0.095),
            (132, 0.090),
            (133, 0.030),
            (156, 0.045),
            (178, 0.095),
            (216, 0.095),
        ],
    )
    keyframe_socket(
        vol_scat.inputs["Color"],
        [
            (1, rgba("#60A5FA")),
            (26, rgba("#818CF8")),
            (48, rgba("#06B6D4")),
            (132, rgba("#14B8A6")),
            (133, rgba("#A855F7")),
            (158, rgba("#9333EA")),
            (178, rgba("#14B8A6")),
            (216, rgba("#14B8A6")),
        ],
    )
    keyframe_socket(
        vol_scat.inputs["Density"],
        [
            (1, 0.010),
            (24, 0.042),
            (48, 0.060),
            (132, 0.052),
            (133, 0.012),
            (148, 0.045),
            (164, 0.050),
            (180, 0.055),
            (216, 0.055),
        ],
    )
    keyframe_socket(
        vol_emis.inputs["Color"],
        [
            (1, rgba("#6366F1")),
            (28, rgba("#38BDF8")),
            (48, rgba("#00F5D4")),
            (96, rgba("#06B6D4")),
            (132, rgba("#00F5D4")),
            (133, rgba("#7C3AED")),
            (158, rgba("#A855F7")),
            (174, rgba("#00F5D4")),
            (216, rgba("#00F5D4")),
        ],
    )
    keyframe_socket(
        mul_emis_str.inputs[1],
        [
            (1, 0.00),
            (10, 0.00),
            (18, 0.08),
            (30, 0.26),
            (44, 0.46),
            (62, 0.50),
            (96, 0.46),
            (132, 0.36),
            (133, 0.00),
            (146, 0.02),
            (160, 0.12),
            (176, 0.38),
            (194, 0.44),
            (216, 0.42),
        ],
    )

    block.data.materials.append(mat)
    return block


def make_cylinder_between(name, p1, p2, radius, mat, col, segments=16, bevel_caps=False):
    """Create a smooth cylinder connecting two 3D points."""
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    dist = diff.length
    if dist < 1e-5:
        return None
    mid = (v1 + v2) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=segments, radius=radius, depth=dist, location=mid
    )
    cyl = bpy.context.active_object
    cyl.name = name
    cyl.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    if bevel_caps:
        bev = cyl.modifiers.new("Bevel", "BEVEL")
        bev.width = radius * 0.38
        bev.segments = 2
    bpy.ops.object.shade_smooth()
    link_obj(cyl, col)
    cyl.data.materials.append(mat)
    return cyl


def make_sphere(name, pos, radius, mat, col, segments=22, rings=14):
    """Create a smooth UV sphere at pos."""
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, radius=radius, location=pos
    )
    sph = bpy.context.active_object
    sph.name = name
    bpy.ops.object.shade_smooth()
    link_obj(sph, col)
    sph.data.materials.append(mat)
    return sph


def build_molecular_hb_network(col):
    """Build v3 3D -COOH / -OH / tetrahedral ZnCl2 + dashed H-bond framework.

    Scaled to (0,0,0) and hidden during Shot 1 (Frames 1-132), then unveiled cleanly
    at Frame 133 for Shot 3B via CONSTANT interpolation.
    """
    mol_root = bpy.data.objects.new("Molecular_Network_Root", None)
    mol_root.empty_display_type = "PLAIN_AXES"
    mol_root.location = BLOCK_CENTER
    link_obj(mol_root, col)

    mol_objects = []

    def reg(obj):
        if obj is not None:
            obj.parent = mol_root
            obj.location = obj.location - BLOCK_CENTER
            mol_objects.append(obj)
        return obj

    zn_mat = bpy.data.materials.new("Atom_Zn_Mat")
    zn_mat.use_nodes = True
    bsdf = zn_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba("#818CF8")
    bsdf.inputs["Metallic"].default_value = 0.82
    bsdf.inputs["Roughness"].default_value = 0.16
    bsdf.inputs["Coat Weight"].default_value = 0.25
    keyframe_socket(
        bsdf.inputs["Emission Color"],
        [(133, rgba("#818CF8")), (168, rgba("#38BDF8")), (216, rgba("#38BDF8"))],
    )
    keyframe_socket(
        bsdf.inputs["Emission Strength"],
        [(133, 0.05), (165, 0.25), (186, 0.45), (216, 0.45)],
    )

    cl_mat = bpy.data.materials.new("Atom_Cl_Mat")
    cl_mat.use_nodes = True
    bsdf = cl_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba("#34D399")
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["Roughness"].default_value = 0.20
    bsdf.inputs["Subsurface Weight"].default_value = 0.25
    bsdf.inputs["Coat Weight"].default_value = 0.30
    keyframe_socket(
        bsdf.inputs["Emission Color"],
        [(133, rgba("#34D399")), (168, rgba("#5EEAD4")), (216, rgba("#5EEAD4"))],
    )
    keyframe_socket(
        bsdf.inputs["Emission Strength"],
        [(133, 0.06), (165, 0.32), (186, 0.55), (216, 0.55)],
    )

    o_cooh_mat = bpy.data.materials.new("Atom_O_COOH_Mat")
    o_cooh_mat.use_nodes = True
    bsdf = o_cooh_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba("#FB7185")
    bsdf.inputs["Roughness"].default_value = 0.18
    bsdf.inputs["Subsurface Weight"].default_value = 0.25
    bsdf.inputs["Coat Weight"].default_value = 0.30
    bsdf.inputs["Emission Color"].default_value = rgba("#F43F5E")
    keyframe_socket(
        bsdf.inputs["Emission Strength"],
        [(133, 0.05), (165, 0.22), (186, 0.38), (216, 0.38)],
    )

    o_oh_mat = bpy.data.materials.new("Atom_O_OH_Mat")
    o_oh_mat.use_nodes = True
    bsdf = o_oh_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba("#38BDF8")
    bsdf.inputs["Roughness"].default_value = 0.18
    bsdf.inputs["Subsurface Weight"].default_value = 0.25
    bsdf.inputs["Coat Weight"].default_value = 0.30
    bsdf.inputs["Emission Color"].default_value = rgba("#0EA5E9")
    keyframe_socket(
        bsdf.inputs["Emission Strength"],
        [(133, 0.05), (165, 0.26), (186, 0.45), (216, 0.45)],
    )

    c_mat = bpy.data.materials.new("Atom_C_Mat")
    c_mat.use_nodes = True
    bsdf = c_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba("#475569")
    bsdf.inputs["Metallic"].default_value = 0.42
    bsdf.inputs["Roughness"].default_value = 0.26
    bsdf.inputs["Coat Weight"].default_value = 0.15

    h_mat = bpy.data.materials.new("Atom_H_Mat")
    h_mat.use_nodes = True
    bsdf = h_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba("#E0F2FE")
    bsdf.inputs["Roughness"].default_value = 0.16
    keyframe_socket(
        bsdf.inputs["Emission Color"],
        [(133, rgba("#BAE6FD")), (170, rgba("#A5F3FC")), (216, rgba("#A5F3FC"))],
    )
    keyframe_socket(
        bsdf.inputs["Emission Strength"],
        [(133, 0.40), (165, 0.95), (186, 1.55), (216, 1.55)],
    )

    cov_mat = bpy.data.materials.new("Covalent_Bond_Mat")
    cov_mat.use_nodes = True
    bsdf = cov_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba("#94A3B8")
    bsdf.inputs["Metallic"].default_value = 0.72
    bsdf.inputs["Roughness"].default_value = 0.22

    hb_mat = bpy.data.materials.new("Hydrogen_Bond_Glow_Mat")
    hb_mat.use_nodes = True
    hb_bsdf = hb_mat.node_tree.nodes["Principled BSDF"]
    hb_bsdf.inputs["Base Color"].default_value = rgba("#CFFAFE")
    hb_bsdf.inputs["Roughness"].default_value = 0.12
    hb_bsdf.inputs["Coat Weight"].default_value = 0.40
    keyframe_socket(
        hb_bsdf.inputs["Emission Color"],
        [
            (133, rgba("#67E8F9")),
            (156, rgba("#A5B4FC")),
            (174, rgba("#5EEAD4")),
            (194, rgba("#67E8F9")),
            (216, rgba("#67E8F9")),
        ],
    )
    keyframe_socket(
        hb_bsdf.inputs["Emission Strength"],
        [
            (133, 0.85),
            (156, 1.85),
            (174, 3.60),
            (194, 4.30),
            (216, 4.20),
        ],
    )

    zn_sites = [
        Vector((-0.80, -0.40, 0.78)),
        Vector((0.78, -0.36, 0.82)),
        Vector((-0.74, 0.42, 1.34)),
        Vector((0.80, 0.38, 1.32)),
        Vector((-0.02, -0.44, 1.38)),
        Vector((0.04, 0.40, 0.76)),
    ]

    cooh_sites = [
        Vector((-0.38, -0.18, 1.06)),
        Vector((0.38, -0.14, 1.08)),
        Vector((-0.34, 0.22, 0.94)),
        Vector((0.36, 0.24, 0.98)),
        Vector((-0.78, 0.00, 1.08)),
        Vector((0.78, 0.04, 1.06)),
    ]

    oh_sites = [
        Vector((0.00, 0.02, 1.22)),
        Vector((-0.02, -0.04, 0.88)),
        Vector((-0.44, -0.44, 1.08)),
        Vector((0.44, -0.40, 1.10)),
        Vector((-0.38, 0.44, 1.10)),
        Vector((0.40, 0.42, 1.08)),
    ]

    acceptors = []
    donors = []

    tet_dirs = [
        Vector((1.0, 1.0, 1.0)).normalized(),
        Vector((-1.0, -1.0, 1.0)).normalized(),
        Vector((-1.0, 1.0, -1.0)).normalized(),
        Vector((1.0, -1.0, -1.0)).normalized(),
    ]

    for i, zpos in enumerate(zn_sites):
        reg(make_sphere(f"Zn_{i}", zpos, 0.072, zn_mat, col))
        ang = i * 0.85
        ca, sa = math.cos(ang), math.sin(ang)
        for j, td in enumerate(tet_dirs):
            rtd = Vector((td.x * ca - td.y * sa, td.x * sa + td.y * ca, td.z))
            if j < 2:
                cpos = zpos + rtd * 0.24
                reg(make_sphere(f"Cl_{i}_{j}", cpos, 0.052, cl_mat, col))
                reg(make_cylinder_between(f"Bond_ZnCl_{i}_{j}", zpos, cpos, 0.015, cov_mat, col))
                acceptors.append(cpos)
            else:
                bpos = zpos + rtd * 0.20
                mat_arm = cl_mat if j == 2 else o_oh_mat
                rad_arm = 0.044 if j == 2 else 0.038
                reg(make_sphere(f"ZnLig_{i}_{j}", bpos, rad_arm, mat_arm, col))
                reg(make_cylinder_between(f"Bond_ZnLig_{i}_{j}", zpos, bpos, 0.013, cov_mat, col))
                acceptors.append(bpos)

    for i, cpos in enumerate(cooh_sites):
        angle = i * 1.05
        dir_vec = Vector((math.cos(angle), math.sin(angle), 0.22 if i % 2 == 0 else -0.22)).normalized()
        perp = dir_vec.cross(Vector((0, 0, 1))).normalized()
        if perp.length < 0.1:
            perp = Vector((1, 0, 0))
        o1_pos = cpos + (dir_vec * 0.11 + perp * 0.09)
        o2_pos = cpos + (dir_vec * 0.11 - perp * 0.09)
        h_pos = o2_pos + (dir_vec * 0.075 - perp * 0.05)

        reg(make_sphere(f"COOH_C_{i}", cpos, 0.042, c_mat, col))
        reg(make_sphere(f"COOH_O1_{i}", o1_pos, 0.048, o_cooh_mat, col))
        reg(make_sphere(f"COOH_O2_{i}", o2_pos, 0.048, o_cooh_mat, col))
        reg(make_sphere(f"COOH_H_{i}", h_pos, 0.029, h_mat, col))

        up_off = dir_vec.cross(perp).normalized() * 0.014
        reg(make_cylinder_between(f"Bond_CO1a_{i}", cpos + up_off, o1_pos + up_off, 0.008, cov_mat, col))
        reg(make_cylinder_between(f"Bond_CO1b_{i}", cpos - up_off, o1_pos - up_off, 0.008, cov_mat, col))
        reg(make_cylinder_between(f"Bond_CO2_{i}", cpos, o2_pos, 0.013, cov_mat, col))
        reg(make_cylinder_between(f"Bond_OH_{i}", o2_pos, h_pos, 0.011, cov_mat, col))

        acceptors.append(o1_pos)
        donors.append(h_pos)

    for i, opos in enumerate(oh_sites):
        sign = 1.0 if i % 2 == 0 else -1.0
        c_anchor = opos + Vector((0.09 * sign, 0.06, -0.05 * sign))
        h_pos = opos + Vector((-0.07 * sign, 0.05, 0.06 * sign))
        reg(make_sphere(f"OH_O_{i}", opos, 0.050, o_oh_mat, col))
        reg(make_sphere(f"OH_C_{i}", c_anchor, 0.038, c_mat, col))
        reg(make_sphere(f"OH_H_{i}", h_pos, 0.029, h_mat, col))
        reg(make_cylinder_between(f"Bond_OHC_{i}", opos, c_anchor, 0.013, cov_mat, col))
        reg(make_cylinder_between(f"Bond_OHH_{i}", opos, h_pos, 0.011, cov_mat, col))
        acceptors.append(opos)
        donors.append(h_pos)

    ring_centers = [
        (Vector((-0.20, 0.00, 1.08)), Vector((0.25, 0.85, 0.45)).normalized()),
        (Vector((0.22, 0.02, 1.04)), Vector((-0.25, 0.85, -0.45)).normalized()),
    ]
    for r_idx, (rc, normal) in enumerate(ring_centers):
        u_ax = normal.cross(Vector((0, 0, 1)))
        if u_ax.length < 0.1:
            u_ax = Vector((1, 0, 0))
        u_ax.normalize()
        v_ax = normal.cross(u_ax).normalized()
        ring_pts = []
        r_rad = 0.135
        for k in range(6):
            th = (2.0 * math.pi * k) / 6.0
            pt = rc + (u_ax * math.cos(th) + v_ax * math.sin(th)) * r_rad
            ring_pts.append(pt)
            reg(make_sphere(f"Ring{r_idx}_C_{k}", pt, 0.034, c_mat, col))
        for k in range(6):
            kn = (k + 1) % 6
            reg(make_cylinder_between(f"Ring{r_idx}_Bond_{k}", ring_pts[k], ring_pts[kn], 0.011, cov_mat, col))
        reg(make_cylinder_between(f"Ring{r_idx}_LinkA", ring_pts[0], cooh_sites[r_idx], 0.012, cov_mat, col))
        reg(make_cylinder_between(f"Ring{r_idx}_LinkB", ring_pts[3], cooh_sites[r_idx + 2], 0.012, cov_mat, col))
        reg(make_cylinder_between(f"Ring{r_idx}_LinkC", ring_pts[1], oh_sites[r_idx], 0.012, cov_mat, col))

    organic_links = [
        (cooh_sites[0], oh_sites[0]),
        (cooh_sites[1], oh_sites[0]),
        (cooh_sites[2], oh_sites[1]),
        (cooh_sites[3], oh_sites[1]),
        (cooh_sites[4], oh_sites[2]),
        (cooh_sites[5], oh_sites[3]),
        (oh_sites[2], oh_sites[4]),
        (oh_sites[3], oh_sites[5]),
    ]
    for idx, (p1, p2) in enumerate(organic_links):
        reg(make_cylinder_between(f"Organic_Linker_{idx}", p1, p2, 0.012, cov_mat, col))

    used_pairs = set()
    hb_count = 0
    for d_idx, d_pos in enumerate(donors):
        candidates = []
        for a_idx, a_pos in enumerate(acceptors):
            dist = (a_pos - d_pos).length
            if 0.22 <= dist <= 0.72:
                candidates.append((dist, a_idx, a_pos))
        candidates.sort(key=lambda t: t[0])
        for dist, a_idx, a_pos in candidates[:2]:
            key = (d_idx, a_idx)
            if key in used_pairs:
                continue
            used_pairs.add(key)
            n_dashes = 6
            vec = a_pos - d_pos
            for s in range(n_dashes):
                t0 = (s + 0.16) / n_dashes
                t1 = (s + 0.72) / n_dashes
                reg(
                    make_cylinder_between(
                        f"HBond_{hb_count}_seg_{s}",
                        d_pos + vec * t0,
                        d_pos + vec * t1,
                        0.0085,
                        hb_mat,
                        col,
                        segments=14,
                        bevel_caps=True,
                    )
                )
            hb_count += 1

    extra_bridges = [
        (zn_sites[0], cooh_sites[0]),
        (zn_sites[1], cooh_sites[1]),
        (zn_sites[2], cooh_sites[4]),
        (zn_sites[3], cooh_sites[5]),
        (zn_sites[4], oh_sites[0]),
        (zn_sites[5], oh_sites[1]),
    ]
    for b_idx, (p1, p2) in enumerate(extra_bridges):
        vec = p2 - p1
        n_dashes = 7
        for s in range(1, n_dashes - 1):
            t0 = (s + 0.18) / n_dashes
            t1 = (s + 0.70) / n_dashes
            reg(
                make_cylinder_between(
                    f"HBond_Cross_{b_idx}_seg_{s}",
                    p1 + vec * t0,
                    p1 + vec * t1,
                    0.0090,
                    hb_mat,
                    col,
                    segments=14,
                    bevel_caps=True,
                )
            )

    # Scale Molecular_Network_Root to (0,0,0) in Shot 1 (Frames 1-132), unveil at Frame 133
    for f, sc in [(1, (0.0, 0.0, 0.0)), (132, (0.0, 0.0, 0.0)), (133, (1.0, 1.0, 1.0)), (216, (1.0, 1.0, 1.0))]:
        mol_root.scale = sc
        mol_root.keyframe_insert(data_path="scale", frame=f)
    set_constant_fcurves(mol_root.animation_data.action.fcurves)

    # Also keyframe hide_render cleanly so Shot 1 raytracer skips molecular meshes completely
    for obj in mol_objects:
        keyframe_hide_render(obj, [(133, FRAME_END)])


def build_photon_spheres(col):
    """Build soft-aura radiating visible photons (radius 0.036) for Shot 1 and Shot 3B."""
    mat_cyan = make_soft_aura_material("Photon_Cyan_Aura_Mat", "#ECFEFF", "#00F5D4", strength=10.5, power=2.6)
    mat_mint = make_soft_aura_material("Photon_Mint_Aura_Mat", "#CCFBF1", "#22D3EE", strength=11.0, power=2.6)

    # 1. Shot 1 Scintillation Photons (48 spheres radiating across Frames 38-132, hard cut at 133)
    rng1 = random.Random(42)
    for idx in range(48):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=14, radius=0.036)
        ph = bpy.context.active_object
        ph.name = f"Shot1_Emitted_Photon_{idx:02d}"
        ph.visible_shadow = False
        bpy.ops.object.shade_smooth()
        link_obj(ph, col)
        ph.data.materials.append(mat_cyan if idx % 2 == 0 else mat_mint)
        keyframe_hide_render(ph, [(36, SHOT_CUT_FRAME)])

        start_pos = BLOCK_CENTER + Vector(
            (rng1.uniform(-0.92, 0.92), rng1.uniform(-0.56, 0.56), rng1.uniform(-0.42, 0.44))
        )
        theta = (idx * 2.39996) + rng1.uniform(-0.22, 0.22)
        vz = rng1.uniform(-0.05, 0.82)
        r_xy = math.sqrt(max(0.05, 1.0 - vz * vz))
        out_dir = Vector((r_xy * math.cos(theta), r_xy * math.sin(theta), vz)).normalized()
        travel_dist = rng1.uniform(1.65, 2.85)
        base_scale = rng1.uniform(0.82, 1.40)

        wave = idx // 16
        slot = idx % 16
        t_launch = 38.0 + wave * 24.0 + slot * 1.45
        dur = rng1.uniform(36.0, 48.0)

        shot1_frames = list(range(1, SHOT_CUT_FRAME + 1, 2))
        if SHOT_CUT_FRAME not in shot1_frames:
            shot1_frames.append(SHOT_CUT_FRAME)
        for frame in shot1_frames:
            dt = frame - t_launch
            if 0.0 <= dt <= dur and frame >= 36:
                u = dt / dur
                dist_u = 1.0 - (1.0 - u) ** 1.55
                buoyancy = Vector((0.0, 0.0, 0.25 * u * u))
                ph.location = start_pos + out_dir * (travel_dist * dist_u) + buoyancy
                fade_in = min(1.0, u / 0.14)
                fade_out = min(1.0, (1.0 - u) / 0.24)
                sc = base_scale * fade_in * fade_out
                ph.scale = (sc, sc, sc)
            else:
                ph.location = start_pos
                ph.scale = (0.0, 0.0, 0.0)
            ph.keyframe_insert(data_path="location", frame=frame)
            ph.keyframe_insert(data_path="scale", frame=frame)

        for frame in (SHOT_CUT_FRAME + 1, FRAME_END):
            ph.location = start_pos
            ph.scale = (0.0, 0.0, 0.0)
            ph.keyframe_insert(data_path="location", frame=frame)
            ph.keyframe_insert(data_path="scale", frame=frame)
        apply_shot_fcurves(ph.animation_data.action.fcurves)

    # 2. Shot 3B Fluorescence Photons (42 spheres radiating during Frames 165-216)
    rng2 = random.Random(137)
    for idx in range(42):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=14, radius=0.036)
        ph = bpy.context.active_object
        ph.name = f"Shot3B_Emitted_Photon_{idx:02d}"
        ph.visible_shadow = False
        bpy.ops.object.shade_smooth()
        link_obj(ph, col)
        ph.data.materials.append(mat_cyan if idx % 2 == 0 else mat_mint)
        keyframe_hide_render(ph, [(164, FRAME_END)])

        start_pos = BLOCK_CENTER + Vector(
            (rng2.uniform(-0.88, 0.88), rng2.uniform(-0.56, 0.56), rng2.uniform(-0.42, 0.44))
        )
        theta = (idx * 2.39996) + rng2.uniform(-0.20, 0.20)
        vz = rng2.uniform(-0.05, 0.82)
        r_xy = math.sqrt(max(0.05, 1.0 - vz * vz))
        out_dir = Vector((r_xy * math.cos(theta), r_xy * math.sin(theta), vz)).normalized()
        travel_dist = rng2.uniform(1.50, 2.55)
        base_scale = rng2.uniform(0.80, 1.38)

        wave = idx // 14
        slot = idx % 14
        t_launch = 165.0 + wave * 12.0 + slot * 0.95
        dur = rng2.uniform(32.0, 42.0)

        for frame in (1, SHOT_CUT_FRAME):
            ph.location = start_pos
            ph.scale = (0.0, 0.0, 0.0)
            ph.keyframe_insert(data_path="location", frame=frame)
            ph.keyframe_insert(data_path="scale", frame=frame)

        for frame in range(133, FRAME_END + 1, 2):
            dt = frame - t_launch
            if 0.0 <= dt <= dur:
                u = dt / dur
                dist_u = 1.0 - (1.0 - u) ** 1.55
                buoyancy = Vector((0.0, 0.0, 0.24 * u * u))
                ph.location = start_pos + out_dir * (travel_dist * dist_u) + buoyancy
                fade_in = min(1.0, u / 0.16)
                fade_out = min(1.0, (1.0 - u) / 0.22)
                sc = base_scale * fade_in * fade_out
                ph.scale = (sc, sc, sc)
            else:
                ph.location = start_pos
                ph.scale = (0.0, 0.0, 0.0)
            ph.keyframe_insert(data_path="location", frame=frame)
            ph.keyframe_insert(data_path="scale", frame=frame)

        # Ensure final hero frame 216 has explicit keyframe
        dt_end = FRAME_END - t_launch
        if 0.0 <= dt_end <= dur:
            u = dt_end / dur
            dist_u = 1.0 - (1.0 - u) ** 1.55
            buoyancy = Vector((0.0, 0.0, 0.24 * u * u))
            ph.location = start_pos + out_dir * (travel_dist * dist_u) + buoyancy
            sc = base_scale * min(1.0, u / 0.16) * min(1.0, (1.0 - u) / 0.22)
            ph.scale = (sc, sc, sc)
        else:
            ph.location = start_pos
            ph.scale = (0.0, 0.0, 0.0)
        ph.keyframe_insert(data_path="location", frame=FRAME_END)
        ph.keyframe_insert(data_path="scale", frame=FRAME_END)
        apply_shot_fcurves(ph.animation_data.action.fcurves)


def build_studio_lights(col):
    """Create v3 cinema grazing rim lights and strictly ray-invisible internal point lights."""
    light_specs = [
        ("Studio_Rim_Strip_Left", (-5.8, -0.6, 2.2), 115.0, 4.4, 0.35, "#A8CEFF", True, 80.0),
        ("Studio_Rim_Strip_Right", (5.8, 0.8, 2.1), 110.0, 4.4, 0.35, "#99F6E4", True, 80.0),
        ("Studio_Top_Diffuse_Fill", (0.0, -0.8, 6.8), 55.0, 6.5, 4.5, "#C7DCF5", False, 110.0),
        ("Studio_Back_Kicker", (0.0, 6.2, 1.35), 90.0, 5.2, 0.45, "#38BDF8", True, 75.0),
        ("Studio_Low_Bench_Skim", (4.8, -3.4, 1.25), 42.0, 2.6, 0.45, "#94B8E8", True, 85.0),
    ]
    for name, loc, energy, size_x, size_y, hex_col, vis_gloss, spread_deg in light_specs:
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = size_x
        ld.size_y = size_y
        ld.energy = energy
        ld.spread = math.radians(spread_deg)
        ld.color = srgb_to_linear(hex_col)
        lo = bpy.data.objects.new(name, ld)
        link_obj(lo, col)
        lo.location = loc
        direction = BLOCK_CENTER - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        lo.visible_camera = False
        lo.visible_glossy = vis_gloss
        lo.visible_transmission = vis_gloss

    # Internal POINT light for Shot 1 cyan scintillation luminescence on breadboard & clamps
    sc_data = bpy.data.lights.new("Scintillation_Internal_Light", type="POINT")
    sc_data.color = srgb_to_linear("#00F5D4")
    sc_data.shadow_soft_size = 0.55
    sc_data.specular_factor = 0.0
    sc_obj = bpy.data.objects.new("Scintillation_Internal_Light", sc_data)
    link_obj(sc_obj, col)
    sc_obj.location = (0.0, 0.0, 0.96)
    sc_obj.visible_camera = False
    sc_obj.visible_glossy = False
    sc_obj.visible_transmission = False
    sc_obj.visible_volume_scatter = False
    for frame, val in [
        (1, 0.0),
        (24, 0.0),
        (38, 180.0),
        (60, 340.0),
        (96, 330.0),
        (132, 260.0),
        (133, 0.0),
        (216, 0.0),
    ]:
        sc_data.energy = val
        sc_data.keyframe_insert(data_path="energy", frame=frame)
    apply_shot_fcurves(sc_data.animation_data.action.fcurves)

    # Internal POINT light for Shot 3B emerald-cyan fluorescence luminescence
    fl_data = bpy.data.lights.new("Fluorescence_Internal_Light", type="POINT")
    fl_data.color = srgb_to_linear("#00F5D4")
    fl_data.shadow_soft_size = 0.55
    fl_data.specular_factor = 0.0
    fl_obj = bpy.data.objects.new("Fluorescence_Internal_Light", fl_data)
    link_obj(fl_obj, col)
    fl_obj.location = (0.0, 0.0, 0.96)
    fl_obj.visible_camera = False
    fl_obj.visible_glossy = False
    fl_obj.visible_transmission = False
    fl_obj.visible_volume_scatter = False
    for frame, val in [
        (1, 0.0),
        (132, 0.0),
        (133, 0.0),
        (158, 45.0),
        (174, 240.0),
        (194, 320.0),
        (216, 310.0),
    ]:
        fl_data.energy = val
        fl_data.keyframe_insert(data_path="energy", frame=frame)
    apply_shot_fcurves(fl_data.animation_data.action.fcurves)


def build_camera_rig(col):
    """Build Shot 1 & Shot 3B camera rig with CONSTANT hard cut at Frame 132 -> 133 and f/2.8 DOF."""
    target = bpy.data.objects.new("Camera_Target", None)
    link_obj(target, col)
    target.empty_display_type = "PLAIN_AXES"
    target.location = (-0.22, 0.0, 1.08)

    target_waypoints = [
        (1, (-0.22, 0.0, 1.08)),
        (60, (-0.12, 0.0, 1.07)),
        (132, (0.0, 0.0, 1.06)),
        (133, (-0.28, 0.0, 1.08)),
        (180, (-0.28, 0.0, 1.08)),
        (216, (-0.26, 0.0, 1.08)),
    ]
    for frame, loc in target_waypoints:
        target.location = loc
        target.keyframe_insert(data_path="location", frame=frame)
    apply_shot_fcurves(target.animation_data.action.fcurves)

    cam_data = bpy.data.cameras.new("Main_Camera")
    cam_data.lens = 40.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = target
    cam_data.dof.aperture_fstop = 2.8

    cam_obj = bpy.data.objects.new("Main_Camera", cam_data)
    link_obj(cam_obj, col)
    bpy.context.scene.camera = cam_obj

    track = cam_obj.constraints.new(type="TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    # Shot 1 (1-132): Sleek hero dolly/orbit (3.4, -4.6, 2.25) -> (1.8, -3.9, 1.95)
    # Hard cut at Frame 132 -> 133 (CONSTANT interpolation)
    # Shot 3B (133-216): Medium close-up orbit (2.55, -4.35, 2.12) -> (1.95, -4.05, 1.98), 44mm
    cam_waypoints = [
        (1, (3.40, -4.60, 2.25), 40.0),
        (48, (2.75, -4.32, 2.14), 40.8),
        (132, (1.80, -3.90, 1.95), 42.0),
        (133, (2.55, -4.35, 2.12), 44.0),
        (178, (2.20, -4.18, 2.04), 44.0),
        (206, (1.95, -4.05, 1.98), 44.0),
        (216, (1.95, -4.05, 1.98), 44.0),
    ]
    for frame, loc, lens in cam_waypoints:
        cam_obj.location = loc
        cam_obj.keyframe_insert(data_path="location", frame=frame)
        cam_data.lens = lens
        cam_data.keyframe_insert(data_path="lens", frame=frame)

    apply_shot_fcurves(cam_obj.animation_data.action.fcurves)
    apply_shot_fcurves(cam_data.animation_data.action.fcurves)
    return cam_obj


def main():
    setup_scene()
    col_lab = get_or_create_collection("01_Dark_Lab_Breadboard_And_Clamps")
    col_glass = get_or_create_collection("02_Scintillator_Glass_Volume")
    col_mol = get_or_create_collection("03_Molecular_HBond_Network")
    col_emit = get_or_create_collection("04_Emitter_And_Beams")
    col_photons = get_or_create_collection("05_Emitted_Photons")
    col_cam = get_or_create_collection("06_Camera_And_Studio_Lights")

    build_lab_environment(col_lab)
    build_scintillator_glass_block(col_glass)
    build_molecular_hb_network(col_mol)
    build_emitter_and_beams(col_emit)
    build_photon_spheres(col_photons)
    build_studio_lights(col_cam)
    build_camera_rig(col_cam)

    try:
        bpy.ops.file.pack_all()
    except Exception as exc:
        print(f"[Info] pack_all skipped: {exc}")

    os.makedirs(os.path.dirname(OUTPUT_BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUTPUT_BLEND)
    print(f"Saved Phase 1 Opening Cycles .blend scene to: {OUTPUT_BLEND}")


if __name__ == "__main__":
    main()
