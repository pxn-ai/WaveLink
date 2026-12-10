"""Prepare articulated, forward-facing encounter meshes from the supplied, offline glTF files."""
import json
import struct
from copy import deepcopy

import numpy as np
from scipy.spatial.transform import Rotation
from build_lyoko_worlds import DEST, decode, source

# Local +Z is the attack direction. Preserve the first four RF type IDs.
MODELS = [
    ("blok", "blok", 0, 1.65),
    ("megatank", "code_lyoko_quest_for_infinity_megatank", 0, 2.5),
    ("krab", "code_lyoko_quest_for_infinity_krab", 180, 2.45),
    ("tarantula", "tarantula", 90, 2.5),
    ("creeper", "creeper", 0, .95),
    ("manta", "manta", 90, .45),
]


def read(doc, data, i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    size = {"VEC2": 2, "VEC3": 3, "SCALAR": 1}[a["type"]]
    dtype = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[a["componentType"]])
    return np.ndarray((a["count"], size), dtype, data,
                      v.get("byteOffset", 0)+a.get("byteOffset", 0),
                      (v.get("byteStride", size*dtype.itemsize), dtype.itemsize))


def build(slug, src, yaw, height):
    original, data = decode(source(src))
    doc = {k: deepcopy(original[k]) for k in ("asset", "images", "materials", "textures", "samplers", "extensionsUsed", "extensionsRequired") if k in original}
    doc.update(scenes=[{"nodes": []}], scene=0, nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[])
    blob = bytearray()

    def view(payload):
        blob.extend(bytes(-len(blob) % 4))
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(payload)})
        blob.extend(payload)
        return len(doc["bufferViews"])-1

    def acc(arr, kind):
        arr = np.ascontiguousarray(arr, dtype="<f4")
        desc = {"type": kind, "componentType": 5126, "count": len(arr), "bufferView": view(arr.tobytes())}
        if kind == "VEC3":
            desc.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
        doc["accessors"].append(desc)
        return len(doc["accessors"])-1

    for img in doc.get("images", []):
        v = original["bufferViews"][img["bufferView"]]
        o = v.get("byteOffset", 0)
        img["bufferView"] = view(data[o:o+v["byteLength"]])

    meshes = []
    def visit(i, parent):
        node = original["nodes"][i]
        m = np.eye(4)
        m[:3, :3] = Rotation.from_quat(node.get("rotation", [0,0,0,1])).as_matrix() @ np.diag(node.get("scale", [1]*3))
        m[:3, 3] = node.get("translation", [0]*3)
        m = parent @ (np.array(node["matrix"]).reshape(4,4).T if "matrix" in node else m)
        if "mesh" in node:
            for prim in original["meshes"][node["mesh"]]["primitives"]:
                at = prim["attributes"]
                p = read(original, data, at["POSITION"]) @ m[:3,:3].T + m[:3,3]
                norm = read(original, data, at["NORMAL"]) @ np.linalg.inv(m[:3,:3])
                norm /= np.maximum(1e-8,np.linalg.norm(norm,axis=1)[:,None])
                ix = read(original, data, prim["indices"]).reshape(-1,3)
                if np.linalg.det(m[:3,:3])<0: ix = ix[:,::-1]
                uv = read(original, data, at["TEXCOORD_0"])
                meshes.append((node["mesh"],p,norm,uv,ix,prim["material"]))
        for child in node.get("children",[]): visit(child,m)
    basis = np.eye(4)
    basis[:3,:3] = Rotation.from_euler("y",yaw,degrees=True).as_matrix()
    for i in original["scenes"][original.get("scene",0)]["nodes"]: visit(i,basis)
    all_p=np.concatenate([m[1] for m in meshes])
    low, high = all_p.min(0), all_p.max(0)
    origin = (low+high)/2
    origin[1] = low[1]
    scale = height/(high[1]-low[1])
    for mesh,p,n,uv,ix,mat in meshes:
        p=(p-origin)*scale
        centers=p[ix].mean(1)
        x,y,z=centers.T
        groups=np.full(len(ix),"Body",dtype="U24")
        if slug=="megatank":
            groups[:]="Core"
            if mesh==1:
                groups=np.where(x<0,"ShellL","ShellR")
                # The source is posed open. Close the overlapping equatorial seam.
                for side,direction in [("ShellL",1),("ShellR",-1)]:
                    verts=np.unique(ix[groups==side]);p[verts,0]+=direction*(np.ptp(all_p[:,0])*scale-height)/2
        elif slug=="blok" and mesh==0: groups[:]="Turret"
        elif (slug=="blok" and mesh==1) or (slug=="krab" and mesh==1) or (slug=="tarantula" and mesh in (1,3)):
            groups = np.array(["Leg"+("L" if a<0 else "R")+("F" if (mesh==1 if slug=="tarantula" else c>0) else "B") for a,c in zip(x,z)])
        for name in np.unique(groups):
            sel=ix[groups==name].flatten()
            xyz=p[sel]
            pivot=(xyz.min(0)+xyz.max(0))/2
            if name.startswith("Leg"): pivot=xyz[xyz[:,1]>=np.quantile(xyz[:,1],.9)].mean(0)
            attrs={"POSITION":acc(xyz-pivot,"VEC3"),"NORMAL":acc(n[sel],"VEC3"),"TEXCOORD_0":acc(uv[sel],"VEC2")}
            prim={"attributes":attrs,"material":mat}
            if slug in ("manta","creeper"):
                delta=np.zeros_like(xyz)
                if slug=="manta": delta[:,1]=.5*np.maximum(0,(np.abs(xyz[:,0])-.25))**1.4
                else: delta[:,0]=.20*np.maximum(0,-xyz[:,2])**1.5
                prim["targets"]=[{"POSITION":acc(delta,"VEC3")}]
                if slug=="creeper":
                    stride=np.zeros_like(xyz)
                    reach=np.clip((xyz[:,2]-.22)/.45,0,1)*np.clip((np.abs(xyz[:,0])-.13)/.18,0,1)
                    stride[:,2]=.18*np.sign(xyz[:,0])*reach
                    stride[:,1]=-.12*np.sign(xyz[:,0])*reach
                    prim["targets"].append({"POSITION":acc(stride,"VEC3")})
            idx=len(doc["meshes"])
            doc["meshes"].append({"name":name,"primitives":[prim]})
            doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
            doc["nodes"].append({"mesh":idx,"name":name,"translation":pivot.tolist()})
    blob.extend(bytes(-len(blob)%4))
    doc["buffers"]=[{"byteLength":len(blob)}]
    j=json.dumps(doc,separators=(",",":")).encode();j+=b" "*(-len(j)%4)
    (DEST/(slug+".glb")).write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(j)+len(blob),len(j),0x4e4f534a)+j+struct.pack("<II",len(blob),0x004e4942)+blob)

if __name__=="__main__":
    for model in MODELS: build(*model)
    (DEST/"overboard.glb").write_bytes(source("overboard"))
