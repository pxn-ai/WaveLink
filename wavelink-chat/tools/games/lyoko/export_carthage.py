"""Run with Blender 5.3 --background --factory-startup --disable-autoexec --python tools/games/lyoko/export_carthage.py.
Only reads the two approved source files. The generated .blend is a separate working copy.
"""
import json
import math
import struct
from collections import defaultdict
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
BLENDER = ROOT / "assets/games/lyoko/blender"
SOURCE = BLENDER / "source"
EXPORTS = BLENDER / "exports"
EXPORTS.mkdir(parents=True, exist_ok=True)
OUT = ROOT / "wavelink/web/static/models/lyoko/carthage"
OUT.mkdir(exist_ok=True)
UP = Matrix.Rotation(-math.pi/2, 4, "X")


def rounded(v, digits=5):
    return [round(float(x), digits) for x in v]


def camera(o):
    m = UP @ o.matrix_world
    q = m.to_quaternion()
    return rounded(m.translation) + rounded([q.x, q.y, q.z, q.w, o.data.angle_x], 7)


def export_tour():
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE / "carthage_sector5_flythrough.blend"), use_scripts=False)
    scene = bpy.context.scene
    frames = []
    for n in range(1, 481):
        scene.frame_set(n)
        frames.append(camera(bpy.data.objects['Cam_Flythrough']))
    (OUT/"tour.json").write_text(json.dumps(frames, separators=(',', ':')))


def export_grade(scene):
    """Sample the master's own OCIO transform, look and exposure, including super-white emitters."""
    n = 48
    img = bpy.data.images.new("Carthage display transform", width=n*n, height=n, float_buffer=True)
    g, b, r = np.indices((n, n, n), dtype=np.float32)
    values = np.exp2(np.stack((r, g, b), axis=-1) * (16/(n-1))) / 1024 - 1/1024
    rgba = np.ones((n, n, n, 4), np.float32)
    rgba[:,:,:,:3] = values
    img.pixels.foreach_set(rgba.ravel())
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = '8'
    scene.render.image_settings.color_mode = "RGB"
    img.save_render(str(OUT/"agx.png"), scene=scene)


def export_masks(scene):
    """Isolate the original UV-only node branches. Evaluate Blender's actual white noise
    and colour ramp, keeping the Mapping, viewing-angle terms and emission live in WebGL.
    """
    for collection in list(scene.collection.children):
        scene.collection.children.unlink(collection)
    plane = bpy.data.meshes.new("UV field")
    plane.from_pydata([(-1,-1,0),(1,-1,0),(1,1,0),(-1,1,0)], [], [(0,1,2,3)])
    uv = plane.uv_layers.new()
    for loop, value in zip(uv.data, [(0,0),(1,0),(1,1),(0,1)]):
        loop.uv = value
    obj = bpy.data.objects.new("Texture sample", plane)
    scene.collection.objects.link(obj)
    cam = bpy.data.objects.new("Mask", bpy.data.cameras.new("Mask"))
    scene.collection.objects.link(cam)
    cam.location = (0,0,5)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 2
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.render.use_compositing = scene.render.use_border = False
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'BW'
    scene.render.image_settings.color_depth = '8'
    scene.view_settings.look = "None"
    scene.view_settings.view_transform = "Raw"
    scene.view_settings.exposure = 0
    scene.render.dither_intensity = 0
    for prefix, filename, w, h in [('Transit |', 'packets', 3072, 720), ('Interface |', 'hologram', 1792, 1024)]:
        mat = next(m for m in bpy.data.materials if m.name.startswith(prefix)).copy()
        tree = mat.node_tree
        mix = next(n for n in tree.nodes if n.type == 'MIX_SHADER')
        field = mix.inputs[0].links[0].from_node
        if filename == 'packets':
            # Walk from the final transparency mix back past bias, rear attenuation and rim.
            for op in ('ADD','MULTIPLY','ADD'):
                assert field.operation == op
                field = field.inputs[0].links[0].from_node
        emit = tree.nodes.new("ShaderNodeEmission")
        tree.links.new(field.outputs[0], emit.inputs[0])
        out = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
        tree.links.new(emit.outputs[0], out.inputs[0])
        plane.materials.clear()
        plane.materials.append(mat)
        obj.scale.y = h/w
        scene.render.resolution_x, scene.render.resolution_y = w, h
        scene.render.filepath = str(OUT/(filename+".png"))
        bpy.ops.render.render(write_still=True)


def export_sky(scene):
    # Sample the original procedural shader at full dome radius in scene-linear space.
    # Some original visibility flags are driven by the cutaway control. Unlink the
    # other collections in this unsaved bake scene so their drivers cannot re-enable them.
    for collection in list(scene.collection.children):
        if collection.name != "01_Celestial_Dome":
            scene.collection.children.unlink(collection)
    cam = bpy.data.objects.new("Panorama", bpy.data.cameras.new("Panorama"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.location = (0, 0, 0)
    cam.rotation_mode = 'XYZ'
    cam.rotation_euler = (math.pi/2, 0, 0)
    for c in cam.constraints:
        c.mute = True
    scene.render.engine = "CYCLES"
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.render.use_compositing = False
    scene.render.use_border = False
    scene.render.resolution_x, scene.render.resolution_y = 3072, 1536
    scene.render.resolution_percentage = 100
    scene.view_settings.look = 'None'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 97
    scene.render.filepath = str(OUT/"dome.jpg")
    bpy.ops.render.render(write_still=True)


def master():
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE / "carthage_sector5_final.blend"), use_scripts=False)
    scene = bpy.context.scene
    scene.frame_set(1)
    return scene


def attr(seq, field, size, dtype=np.float32):
    out = np.empty(len(seq)*size, dtype)
    seq.foreach_get(field, out)
    return out.reshape(-1, size)


def surface(mat):
    data = {"name": mat.name}
    for n in mat.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            data.update(base=rounded(n.inputs['Base Color'].default_value[:3]),
                        metal=round(n.inputs['Metallic'].default_value, 3),
                        rough=round(n.inputs['Roughness'].default_value, 3))
        if n.type == 'EMISSION':
            data.update(emit=rounded(n.inputs[0].default_value[:3]), power=round(n.inputs[1].default_value, 3))
    return data


def motion(o):
    fc = o.animation_data.action.layers[0].strips[0].channelbags[0].fcurves[0]
    axis = [0, 2, 1][fc.array_index]
    corners = np.array([UP @ o.matrix_world @ Vector(v) for v in o.bound_box])
    delta = [(fc.evaluate(1+i) - fc.evaluate(1)) * (-1 if axis == 2 else 1) for i in range(120)]
    return dict(axis=axis, offsets=rounded(delta, 4), lo=rounded(corners.min(0)), hi=rounded(corners.max(0)))


class GLB:
    """Batch by material and moving part. Positions stay at millimetre precision or better."""
    def __init__(self):
        self.groups = defaultdict(list)
        self.blob = bytearray()
        self.doc = dict(asset=dict(version="2.0", generator="WaveLink Sector 5"),
                        scenes=[dict(nodes=[])], scene=0, nodes=[], meshes=[], accessors=[],
                        bufferViews=[], materials=[], extensionsUsed=["KHR_mesh_quantization"],
                        extensionsRequired=["KHR_mesh_quantization"])

    def add(self, o, graph, tag, meta):
        ev = o.evaluated_get(graph)
        m = ev.to_mesh()
        if m is None or not len(m.polygons):
            ev.to_mesh_clear()
            return
        m.calc_loop_triangles()
        transform = np.array(UP @ ev.matrix_world, np.float32)
        pos = attr(m.vertices, 'co', 3) @ transform[:3, :3].T + transform[:3, 3]
        norm = attr(m.corner_normals, 'vector', 3) @ np.linalg.inv(transform[:3, :3])
        norm /= np.maximum(1e-7, np.linalg.norm(norm, axis=1, keepdims=True))
        idx = attr(m.loop_triangles, 'loops', 3, np.int32)
        if np.linalg.det(transform[:3,:3]) < 0:
            idx = idx[:, ::-1]
        v = attr(m.loops, 'vertex_index', 1, np.int32).ravel()
        mats = attr(m.loop_triangles, 'material_index', 1, np.int32).ravel()
        for slot in np.unique(mats):
            mat = m.materials[int(slot)]
            meta["materials"].setdefault(mat.name, surface(mat))
            use_uv = mat.name.startswith(('Interface |', 'Tower |', 'Transit |', 'Launch |'))
            loops = idx[mats == slot].ravel()
            rows = [pos[v[loops]], norm[loops]]
            if use_uv:
                rows.append(attr(m.uv_layers.active.data, 'uv', 2)[loops])
            self.groups[tag, mat.name].append(np.column_stack(rows))
        ev.to_mesh_clear()

    def buffer(self, arr, kind, bounds=False):
        buf = arr.tobytes()
        view = dict(buffer=0, byteOffset=len(self.blob), byteLength=len(buf))
        self.blob.extend(buf)
        self.blob.extend(bytes(-len(buf) % 4))
        a = dict(bufferView=len(self.doc["bufferViews"]), count=len(arr), type=kind,
                 componentType={'f':5126, 'H':5123, 'I':5125, 'b':5120}[arr.dtype.char])
        if arr.dtype == np.int8:
            view['byteStride'] = 4
            a['normalized'] = True
        if bounds:
            a.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
        self.doc["bufferViews"].append(view)
        self.doc["accessors"].append(a)
        return len(self.doc["accessors"])-1

    def save(self, name, meta):
        d = self.doc
        for (tag, key), parts in self.groups.items():
            a = np.concatenate(parts)
            # Position integers in a local, uniform scale preserve all sharp bevel normals.
            origin = a[:,:3].min(0)
            scale = max(.0001, float((a[:,:3]-origin).max())/65535)
            # Large groups (especially the shell) need full float coordinates to avoid seams.
            small = scale < .0006
            if small:
                a[:,:3] = np.rint((a[:,:3]-origin)/scale)
            a[:,3:6] = np.rint(a[:,3:6]*127)
            _, first, indices = np.unique(a.view(np.dtype((np.void, a.strides[0]))).ravel(),
                                         return_index=True, return_inverse=True)
            a = a[first]
            node = dict(name=tag or key, mesh=len(d['meshes']), extras={'part':tag})
            if small:
                node.update(translation=origin.tolist(), scale=[scale]*3)
            attrs = dict(POSITION=self.buffer(a[:,:3].astype(np.uint16 if small else np.float32), 'VEC3', True),
                         NORMAL=self.buffer(np.pad(a[:,3:6].astype('b'), ((0,0),(0,1))), 'VEC3'))
            if a.shape[1] == 8:
                attrs["TEXCOORD_0"] = self.buffer(a[:,6:].astype('f'), 'VEC2')
            ids = self.buffer(indices.ravel().astype('H' if len(a)<65535 else 'I'), 'SCALAR')
            d['meshes'].append(dict(primitives=[dict(attributes=attrs, indices=ids, material=len(d['materials']))]))
            p = meta["materials"][key]
            d["materials"].append(dict(name=key, pbrMetallicRoughness=dict(baseColorFactor=p.get("base",p.get("emit",[1]*3))+[1],
                                      roughnessFactor=p.get("rough",.5), metallicFactor=p.get("metal",0))))
            d['scenes'][0]['nodes'].append(len(d['nodes']))
            d['nodes'].append(node)
        d['buffers'] = [dict(byteLength=len(self.blob))]
        j = json.dumps(d, separators=(',', ':')).encode()
        j += b' ' * (-len(j)%4)
        with (OUT/(name+'.glb')).open('wb') as f:
            f.write(struct.pack('<4sIII4s', b'glTF', 2, 28+len(j)+len(self.blob), len(j), b'JSON'))
            f.write(j)
            f.write(struct.pack('<I4s', len(self.blob), b'BIN\0'))
            f.write(self.blob)
        print(name, len(d["meshes"]), len(self.blob), flush=True)


def replaced_tower(name):
    # The playable tower (including the aura and solid roots) is shared by all sectors.
    return name.startswith("03 / Digital Tower") or (
        name.startswith("03 / Tower • ") and name.split(" • ")[1].startswith((
            "Induction bed", "Base light", "Converter", "Ion seal", "Crown", "Cap", "Signal band")))


def lift_car(name):
    return name.startswith("Lift | ") and name[7:].startswith((
        "Undercarriage", "Cushion", "Platform", "Tread", "Concentric marker", "Thresholds",
        "Lower induction plate", "Lower housing", "Beacon", "Keel lights"))


def stair_solid(pos):
    # Replace the tiny vertical risers with a continuous wedge. The walk surface is
    # slightly higher, allowing the rounded foot of the capsule to clear the slope.
    lo, hi = pos.min(0), pos.max(0)
    axis = 0 if hi[0]-lo[0] > hi[2]-lo[2] else 2
    high_end = pos[pos[:,1] > hi[1]-.01, axis].mean() > (lo[axis]+hi[axis])/2
    corners = []
    for x, z in ((lo[0],lo[2]),(hi[0],lo[2]),(hi[0],hi[2]),(lo[0],hi[2])):
        high = ((x,0,z)[axis] == hi[axis]) == high_end
        corners.append([x, hi[1]-.12 if high else lo[1]-.03, z])
    vertices = np.array(corners + [[x,y-.26,z] for x,y,z in corners])
    faces = [(0,1,2),(2,3,0),(4,5,6),(6,7,4)]
    for a in range(4):
        b = (a+1)%4
        faces.extend([(a,b,b+4),(a,b+4,a+4)])
    return vertices[np.array(faces)]


def export_collision(scene):
    # All static structural meshes before beveling, in the GLB coordinate system.
    # Traps and the lift have moving solids. The shield has an analytic sphere.
    graph = bpy.context.evaluated_depsgraph_get()
    faces = []
    for c in scene.collection.children:
        if not c.name.startswith(tuple(f"{i:02}_" for i in range(2,10))):
            continue
        for o in c.all_objects:
            name = o.name
            if o.hide_render or replaced_tower(name) or lift_car(name):
                continue
            curve = o.type == 'CURVE' and o.data.bevel_depth >= .08
            if o.type != "MESH" and not curve:
                continue
            if name.startswith(("Trap ", "03 / Core of Lyoko", "04 / Sector map", "05 / Lyoko |",
                                "05 / Floor •", "06 / Eye •", "08 / Corridor • Threshold")):
                continue
            if name.startswith("Stair ") and not name.endswith(("• Treads", "• Stringer", "• Stringer.001")):
                continue
            if name.startswith("Deck ") and not name.endswith(("• Tread", "• Spine", "• Coping")):
                continue
            if any(tag in name for tag in ("Concentric routing", "Socket | Coupling lights",
                    "Socket | Induction coils", "Socket | Status inlays", "Balcony • Tactile strips",
                    "Balcony • Guide lights", "Balcony • Expansion joints", "Terrace • Deck reveals",
                    "Terrace • Index bars", "Landing light", "Sector 5 Key • Pupil button")):
                continue
            evaluated = o.evaluated_get(graph) if curve else None
            m = evaluated.to_mesh() if curve else o.data
            mat = np.array(UP @ o.matrix_world)
            pos = attr(m.vertices, "co", 3) @ mat[:3,:3].T + mat[:3,3]
            if name.startswith("Stair ") and name.endswith("• Treads"):
                tri = stair_solid(pos)
            else:
                m.calc_loop_triangles()
                tri = pos[attr(m.loop_triangles, "vertices", 3, np.int32)]
            faces.append(tri)
            if curve:
                evaluated.to_mesh_clear()
    # Span the narrow recessed Eye channels without putting seams under the feet.
    angles = np.arange(129)*math.pi/64
    for y in (5.695, 6):
        rim = np.column_stack((22*np.cos(angles), np.full(129,y), 22*np.sin(angles)))
        faces.append(np.stack((np.tile([0,y,0],(128,1)),rim[:-1],rim[1:]),axis=1))
    triangles = np.rint(np.concatenate(faces)*100).astype('<i2')
    np.ascontiguousarray(triangles).tofile(OUT/'walls.collision')


def export_game(scene, write_copy=True):
    export_collision(scene)
    zones = ('dome', 'shell', 'tunnels', 'arena', 'core', 'zone', 'lift', 'interface', 'hangar')
    meta = dict(zones=zones[1:], lights=defaultdict(list), materials={}, cameras={}, traps={}, decks=[])
    for o in scene.objects:
        if o.type == 'CAMERA' and 'Cutaway' not in o.name:
            meta["cameras"][o.name] = camera(o)
        if o.type == 'CURVE':
            o.data.bevel_resolution = min(1, o.data.bevel_resolution)
        for mod in o.modifiers:
            if mod.type == 'BEVEL':
                mod.segments = 1
    scene.camera = bpy.data.objects["Cam_Hero_Exterior"]
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.preferences.filepaths.file_preview_type = "NONE"
    if write_copy:
        bpy.ops.wm.save_as_mainfile(filepath=str(EXPORTS / "carthage_sector5_game.blend"), compress=True, copy=True)
    graph = bpy.context.evaluated_depsgraph_get()
    for c in scene.collection.children:
        if c.name.startswith('10_'):
            continue
        name = zones[int(c.name[:2])-1]
        batch = GLB()
        for o in c.all_objects:
            if o.hide_render or replaced_tower(o.name):
                continue
            if o.type == 'LIGHT':
                light = o.data
                mat = UP @ o.matrix_world
                area = light.type == 'AREA'
                meta['lights'][name].append(dict(pos=rounded(mat.translation), dir=rounded(-mat.col[2].xyz),
                    rgb=rounded(np.array(light.color)*light.energy, 3), size=light.size if area else light.shadow_soft_size,
                    area=area))
            elif name != 'dome' and o.type in ('CURVE','MESH','FONT'):
                tag = ''
                if lift_car(o.name):
                    tag = 'liftCar'
                if 'Sector 5 Key • Pupil button' in o.name:
                    tag = 'keyButton'
                if name == "zone" and o.name.startswith(("08 / Corridor", "01 / Entry", "Stair 00")):
                    tag = "entry"
                if o.name.startswith('Trap '):
                    tag = o.name[:7]
                    meta['traps'][tag] = motion(o)
                if o.name.startswith('04 / Sector map'):
                    tag = 'grid'
                if o.name.startswith('Deck ') and o.name.endswith('• Tread'):
                    verts = np.array([UP @ o.matrix_world @ Vector(v) for v in o.bound_box])
                    lo, hi = verts.min(0), verts.max(0)
                    meta["decks"].append(rounded([lo[0],hi[0],lo[2],hi[2],hi[1]], 3))
                batch.add(o, graph, tag, meta)
        if batch.groups:
            batch.save(name, meta)
    (OUT/'scene.json').write_text(json.dumps(meta, separators=(',', ':')))


if __name__ == "__main__":
    export_tour()
    export_game(master())
    export_grade(bpy.context.scene)
    export_sky(bpy.context.scene)
    export_masks(bpy.context.scene)
