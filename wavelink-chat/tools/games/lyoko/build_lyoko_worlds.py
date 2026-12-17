"""Prepare full supplied sectors and their walkable triangle surfaces. Run from the app root."""
import hashlib
import json
import struct
import subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt, label
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parents[3]
DEST = ROOT / "wavelink/web/static/models/lyoko"
SECTORS = [
    ("forest", "forest_sector", 10, .28, {0, 13, *range(71, 10000)}),
    ("desert", "desert_sector", 29, .9, {58, 74}),
    ("ice", "ice_sector_wip", 3, .85, {2, 23}),
    ("mountain", "lyoko_mountain_sector", 41, .95, {66, 67, 68, 69}),
]


def source(name):
    path = ROOT / "assets/games/lyoko/models" / (name + ".glb")
    data = path.read_bytes()
    if data.startswith(b"version https://git-lfs"):
        oid = data.split(b"sha256:")[1].split()[0].decode()
        git = subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", "--path-format=absolute", "--git-common-dir"], text=True).strip()
        data = (Path(git) / "lfs/objects" / oid[:2] / oid[2:4] / oid).read_bytes()
        assert hashlib.sha256(data).hexdigest() == oid
    return data


def decode(data):
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20+length]), data[28+length:]


def accessor(doc, buf, index):
    a = doc["accessors"][index]
    v = doc["bufferViews"][a["bufferView"]]
    size = {"SCALAR": 1, "VEC3": 3}[a["type"]]
    dtype = np.dtype({5126: "<f4", 5121: "u1", 5123: "<u2", 5125: "<u4"}[a["componentType"]])
    return np.ndarray((a["count"], size), dtype, buf, v.get("byteOffset", 0) + a.get("byteOffset", 0),
                      (v.get("byteStride", size*dtype.itemsize), dtype.itemsize))


def primitives(doc, buf):
    def visit(idx, parent):
        n = doc["nodes"][idx]
        mat = np.eye(4)
        mat[:3, :3] = Rotation.from_quat(n.get("rotation", [0, 0, 0, 1])).as_matrix() @ np.diag(n.get("scale", [1]*3))
        mat[:3, 3] = n.get("translation", [0]*3)
        mat = parent @ (np.reshape(n["matrix"], (4, 4)).T if "matrix" in n else mat)
        if "mesh" in n:
            for p in doc["meshes"][n["mesh"]]["primitives"]:
                xyz = accessor(doc, buf, p["attributes"]["POSITION"]) @ mat[:3, :3].T + mat[:3, 3]
                indices = accessor(doc, buf, p["indices"]).reshape(-1, 3)
                yield n["mesh"], xyz[indices if np.linalg.det(mat[:3, :3]) > 0 else indices[:, ::-1]]
        for child in n.get("children", []):
            yield from visit(child, mat)
    for root in doc["scenes"][doc.get("scene", 0)]["nodes"]:
        yield from visit(root, np.eye(4))


def raster(tris, spacing):
    low = np.floor(tris.min(axis=(0, 1))[[0, 2]] / spacing).astype(int)
    high = np.ceil(tris.max(axis=(0, 1))[[0, 2]] / spacing).astype(int)
    grid = np.full(tuple(high-low+1), -np.inf)
    for a, b, c in tris:
        pos = np.array([a, b, c])[:, [0, 2]] / spacing
        lo = np.ceil(pos.min(0)).astype(int)
        hi = np.floor(pos.max(0)).astype(int)
        if np.any(lo > hi):
            continue
        x, z = np.ogrid[lo[0]:hi[0]+1, lo[1]:hi[1]+1]
        dx, dz = x*spacing-a[0], z*spacing-a[2]
        u, v = b-a, c-a
        den = u[0]*v[2] - u[2]*v[0]
        s, t = (dx*v[2]-dz*v[0])/den, (u[0]*dz-u[2]*dx)/den
        patch = grid[lo[0]-low[0]:hi[0]-low[0]+1, lo[1]-low[1]:hi[1]-low[1]+1]
        np.maximum(patch, np.where((s >= 0) & (t >= 0) & (s+t <= 1), a[1]+s*u[1]+t*v[1], -np.inf), out=patch)
    return grid, low


def prepare(slug, name, site, scale, exclude):
    data = source(name)
    (DEST / f"{slug}-map.glb").write_bytes(data)
    by_mesh, solid = {}, []
    doc, buf = decode(data)
    for mesh, triangles in primitives(doc, buf):
        tree = slug=="forest" and mesh>=71 and doc["meshes"][mesh]["primitives"][0]["material"] in (2,18,19)
        if mesh not in exclude or tree:
            normal = np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0])
            steep = np.abs(normal[:,1]) < .68*np.linalg.norm(normal,axis=1)
            solid.extend(triangles[steep])
        if mesh in exclude:
            continue
        normal = np.cross(triangles[:, 1]-triangles[:, 0], triangles[:, 2]-triangles[:, 0])
        floor = triangles[normal[:, 1] > np.linalg.norm(normal, axis=1)*.65]
        if len(floor):
            by_mesh.setdefault(mesh, []).append(floor)
    grid, low = raster(np.concatenate(by_mesh[site]) * scale, 1)
    # Find a spot with clearance on every side for the tower and the squad.
    dist = distance_transform_edt(np.pad(np.isfinite(grid), 1))[1:-1, 1:-1]
    i, j = np.unravel_index(dist.argmax(), grid.shape)
    origin = np.array([i+low[0], grid[i,j], j+low[1]]) / scale
    all_tris = np.concatenate([t for prims in by_mesh.values() for t in prims])
    # A sector mesh may be a narrow ledge adjoining a better tower site.
    survey, offset = raster((all_tris-origin)*scale, 1.5)
    room = distance_transform_edt(np.pad(np.isfinite(survey), 1))[1:-1, 1:-1]
    # Keep the approach clear of trunk and spire walls that cast no walkable top.
    side_tris = (np.asarray(solid)-origin)*scale
    obstructed = np.zeros(room.shape, dtype=bool)
    for tri in side_tris:
        at = np.round(tri[:,[0,2]]/1.5-offset).astype(int)
        lo=np.maximum(0,at.min(0)); hi=np.minimum(np.array(room.shape)-1,at.max(0))
        if np.any(hi<lo):
            continue
        h=survey[lo[0]:hi[0]+1,lo[1]:hi[1]+1]
        obstructed[lo[0]:hi[0]+1,lo[1]:hi[1]+1] |= (h<tri[:,1].max()+.6) & (h+3>tri[:,1].min())
    open_space=distance_transform_edt(np.pad(np.isfinite(survey) & ~obstructed,1))[1:-1,1:-1]
    candidates=np.argwhere(open_space>=min(open_space.max(),9))
    positions = (candidates + offset)*1.5
    heights = survey[tuple(candidates.T)]
    best = np.argmin(np.sum(positions**2, axis=1) + heights**2)
    origin += np.array([positions[best,0], heights[best], positions[best,1]]) / scale
    tris = all_tris - origin
    scale = min(scale, 312 / np.max(np.abs(tris)))
    tris *= scale
    grid, low = raster(tris, 1.5)
    mask = np.isfinite(grid)
    indices = np.argwhere(mask)
    pts = np.column_stack(((indices[:,0]+low[0])*1.5, grid[mask], (indices[:,1]+low[1])*1.5))
    clearance = distance_transform_edt(np.pad(mask, 1))[1:-1,1:-1][mask]
    used = []
    def nearby(x, z):
        cost = (pts[:,0]-x)**2 + (pts[:,2]-z)**2 + 2*pts[:,1]**2 + 9*np.maximum(0, 2-clearance)**2
        for before in used:
            cost += 500*np.maximum(0, 2.5-np.hypot(pts[:,0]-before[0],pts[:,2]-before[2]))**2
        chosen = pts[np.argmin(cost)].round(3).tolist()
        used.append(chosen)
        return chosen
    # Choose a broad landing site away from the tower. Measure clearance against
    # both ledges and upright geometry, then keep the squad and patrol on one floor.
    solid_grid = np.zeros(grid.shape, dtype=bool)
    for tri in (np.asarray(solid)-origin)*scale:
        bounds = np.round(tri[:,[0,2]] / 1.5-low).astype(int)
        lo = np.maximum(0,bounds.min(0)); hi = np.minimum(np.array(grid.shape)-1,bounds.max(0))
        if np.any(hi<lo):
            continue
        section = np.s_[lo[0]:hi[0]+1,lo[1]:hi[1]+1]
        h = grid[section]
        solid_grid[section] |= (h+.3<tri[:,1].max()) & (h+2.6>tri[:,1].min())
    walk = mask & ~solid_grid
    spaces = distance_transform_edt(np.pad(walk,1))[1:-1,1:-1][mask]
    distance = np.hypot(pts[:,0],pts[:,2])
    candidates = np.flatnonzero((distance>55) & (spaces>=2))
    if not len(candidates):
        raise ValueError(f"No remote landing area in {slug}")
    anchor = pts[candidates[np.argmax(np.minimum(spaces[candidates],12)*2
                                      - np.abs(distance[candidates]-85)*.1)]]
    walk &= np.abs(grid-anchor[1]) < 3.5
    areas,_ = label(walk)
    anchor_cell = np.rint(anchor[[0,2]]/1.5-low).astype(int)
    connected = areas[tuple(indices.T)] == areas[tuple(anchor_cell)]
    valid = connected & (spaces>=1)
    def arrival(dx,dz):
        cost = (pts[:,0]-anchor[0]-dx)**2+(pts[:,2]-anchor[2]-dz)**2
        cost += 6*(pts[:,1]-anchor[1])**2 + 3*np.maximum(0,2-spaces)**2
        for old in used:
            cost += 1500*np.maximum(0,3.1-np.hypot(pts[:,0]-old[0],pts[:,2]-old[2]))**2
        point = pts[np.argmin(np.where(valid,cost,np.inf))].round(3).tolist()
        used.append(point)
        return point
    pads = [arrival(dx,dz) for dx,dz in [(-2,0),(2,0),(-2,3.5),(2,3.5)]]
    items = [arrival(dx,dz) for dx,dz in [(-5,-4),(0,-5),(5,-4),(7,3),(-7,3)]]
    mons = [arrival(19*np.sin(a),19*np.cos(a)) for a in np.arange(10)*np.pi/5]
    used.clear()
    portals = [nearby(6,11)]
    # Each distinct island gets an arrival point. Large landmasses get several.
    regions, count = label(mask)
    regions = regions[mask]
    for reg in range(1,count+1):
        k = np.flatnonzero(regions == reg)
        if len(k) < 6:
            continue
        point = pts[k[np.argmax(clearance[k])]]
        if np.hypot(point[0], point[2]) > 12:
            portals.append(point.round(3).tolist())
    for _ in range(32):
        d = np.min([np.hypot(pts[:,0]-x,pts[:,2]-z) for x,y,z in portals], axis=0)
        chosen = np.argmax(np.where(clearance >= 2,d,0))
        if d[chosen] < 45:
            break
        portals.append(pts[chosen].round(3).tolist())
    # Visit nearby islands consecutively, ending back at the tower.
    ordered = [portals.pop(0)]
    while portals:
        a = np.array(ordered[-1])
        ordered.append(portals.pop(np.argmin(np.linalg.norm(np.array(portals)-a,axis=1))))
    meta = dict(scale=scale, origin=origin.tolist(), pads=pads, pickups=items, monsters=mons, transfers=ordered,
                kill=float(tris[:,:,1].min()-8), radius=float(np.abs(tris[:,:,[0,2]]).max()+6))
    walls = (np.asarray(solid)-origin)*scale
    walls = walls[np.abs(walls).max(axis=(1,2))<327]
    meta["floorCount"]=len(tris)
    header = json.dumps(meta,separators=(",",":")).encode()
    header += b" " * (-len(header)%4)
    (DEST / f"{slug}.terrain").write_bytes(struct.pack("<I",len(header))+header+np.round(np.concatenate([tris,walls])*100).astype("<i2").tobytes())
    print(slug, len(tris), "surfaces,",len(ordered),"transfer points", "origin",origin.round(2),"spawn",pads[0])


def add_collision_surfaces(slug, name, site, scale, exclude):
    # Preserve the navigation floor set. Collision additionally needs undersides,
    # overhangs, and the non-walkable parts of the supplied trees.
    path = DEST / f"{slug}.terrain"
    raw = path.read_bytes()
    length = struct.unpack_from("<I", raw)[0]
    meta = json.loads(raw[4:4+length])
    original = raw[4+length:]
    floor_count = meta["floorCount"]
    wall_count = meta.get("wallCount", len(original)//18 - floor_count)
    original = original[:18*(floor_count + wall_count)]
    doc, buf = decode(source(name))
    extra = []
    sea_mesh = {"forest":13, "desert":74, "ice":23, "mountain":69}[slug]
    for mesh, tris in primitives(doc, buf):
        if mesh == sea_mesh:
            meta["seaY"] = round(float((tris[:,:,1].max()-meta["origin"][1])*meta["scale"]), 2)
        tree = slug == "forest" and mesh >= 71
        if mesh in exclude and not tree:
            continue
        normals = np.cross(tris[:,1]-tris[:,0], tris[:,2]-tris[:,0])
        mag = np.linalg.norm(normals, axis=1)
        floor = (mesh not in exclude) & (normals[:,1] > .65*mag)
        has_wall = mesh not in exclude or (tree and doc["meshes"][mesh]["primitives"][0]["material"] in (2,18,19))
        wall = has_wall & (abs(normals[:,1]) < .68*mag)
        extra.append((tris[~(floor | wall)]-meta["origin"])*meta["scale"])
    hull = np.concatenate(extra)
    hull = hull[np.abs(hull).max(axis=(1,2))<327]
    meta["wallCount"] = wall_count
    header = json.dumps(meta,separators=(",",":")).encode()
    header += b" " * (-len(header)%4)
    path.write_bytes(struct.pack("<I",len(header))+header+original+np.rint(hull*100).astype("<i2").tobytes())


def prepare_tower_collision():
    doc, buf = decode((DEST / "tower-outside.glb").read_bytes())
    tris = np.concatenate([t for _, t in primitives(doc, buf)])*.025 + [-.7,0,7.8]
    (DEST / "tower-solid.collision").write_bytes(np.rint(tris*100).astype("<i2").tobytes())


def prepare_tower():
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    doc, buf = decode(source("code_lyoko_-_tower"))
    p = doc["meshes"][0]["primitives"][0]
    idx = accessor(doc, buf, p["indices"]).reshape(-1,3)
    from PIL import Image, ImageOps
    import io
    triangles = next(primitives(doc, buf))[1]
    unique, rev = np.unique(triangles.reshape(-1,3).round(2), axis=0, return_inverse=True)
    faces = rev.reshape(-1,3)
    edges = faces[:, [0,1,1,2,2,0]].reshape(-1,2)
    graph = coo_matrix((np.ones(len(edges)), edges.T),shape=(len(unique),len(unique)))
    _, group = connected_components(graph, directed=False)
    # Identify the separate demonstration terrain by its footprint, not its vertex count.
    island = group[faces[:,0]]
    groups = np.unique(island)
    stage = max(groups,key=lambda k: np.ptp(unique[group==k,0])*np.ptp(unique[group==k,2]))
    shaft = [k for k in groups if unique[group==k,1].max()>700]
    assert np.ptp(unique[group==stage,0])>1200 and len(shaft)==2
    views = doc["bufferViews"]
    chunks = [buf[v.get("byteOffset",0):v.get("byteOffset",0)+v["byteLength"]] for v in views]
    def append_view(raw):
        chunks.append(raw)
        views.append({"buffer":0})
        return len(views)-1
    original = doc["accessors"][p["indices"]]
    def indices(selector):
        a = idx[selector].flatten().copy()
        doc["accessors"].append({**original, "bufferView":append_view(a.tobytes()), "byteOffset":0,
                                 "count":len(a),"min":[int(a.min())],"max":[int(a.max())]})
        return len(doc["accessors"])-1
    p["indices"]=indices((island!=stage) & ~np.isin(island,shaft))
    column = dict(p, indices=indices(np.isin(island,shaft)), material=1)
    doc["meshes"][0]["primitives"].append(column)
    image_view = doc["images"][0]["bufferView"]
    art = Image.open(io.BytesIO(chunks[image_view])).convert("RGB")
    art.thumbnail((1536,1536),Image.Resampling.LANCZOS)
    grey = ImageOps.grayscale(art)
    def jpeg(image):
        stream=io.BytesIO()
        image.save(stream,format="JPEG",quality=90,optimize=True)
        return stream.getvalue()
    chunks[image_view]=jpeg(ImageOps.colorize(grey,"#1e1725","#b6acaa"))
    doc["images"][0]["mimeType"]="image/jpeg"
    for image in doc["images"][1:]:
        vi=image["bufferView"]
        detail=Image.open(io.BytesIO(chunks[vi])).convert("RGB")
        detail.thumbnail((1024,1024),Image.Resampling.LANCZOS)
        chunks[vi]=jpeg(detail)
        image["mimeType"]="image/jpeg"
    silver_image=len(doc["images"])
    silver_texture=len(doc["textures"])
    doc["images"].append({"bufferView":append_view(jpeg(ImageOps.colorize(grey,"#958b99","#fff9f1"))),"mimeType":"image/jpeg"})
    doc["textures"].append(dict(doc["textures"][0],source=silver_image))
    doc["materials"].append({"name":"Pearl shaft","doubleSided":True,"pbrMetallicRoughness":{
        "baseColorTexture":{"index":silver_texture},"roughnessFactor":.76,"metallicFactor":0},
        "emissiveTexture":{"index":silver_texture},"emissiveFactor":[.32,.30,.32]})
    packed=bytearray()
    for view,chunk in zip(views,chunks):
        packed.extend(bytes(-len(packed)%4))
        view.update(byteOffset=len(packed),byteLength=len(chunk))
        packed.extend(chunk)
    packed.extend(bytes(-len(packed)%4))
    doc["buffers"][0]["byteLength"]=len(packed)
    header=json.dumps(doc,separators=(",",":")).encode()
    header+=b" " * (-len(header)%4)
    (DEST / "tower-outside.glb").write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(packed),len(header),0x4e4f534a)+header+struct.pack("<II",len(packed),0x004e4942)+packed)


if __name__ == "__main__":
    for sector in SECTORS:
        prepare(*sector)
        add_collision_surfaces(*sector)
    (DEST / "tower-inside.glb").write_bytes(source("code_lyoko_tower_inside"))
    (DEST / "black-manta.glb").write_bytes(source("manta"))
    prepare_tower()
    prepare_tower_collision()
