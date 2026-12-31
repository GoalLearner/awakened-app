# Sunbreaker as a 3D cape, from the painting: a cloth that wraps the wearer's back (the painting on the outside, dark lining
# inside), relief from the painting, domed shoulder plates. blender -b -P mesh.py  ->  model.glb + tex.png   (free: no paid model)
import bpy, numpy as np, math, os
D=os.path.dirname(os.path.abspath(__file__))
def load(p):
    im=bpy.data.images.load(p); w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); return a.reshape(h,w,4)[::-1]
img=load(D+'/original.png'); m=load(D+'/work/alpha.png')[...,0]; S=img.shape[0]
def blur(a,r):
    k=np.exp(-np.arange(-3*r,3*r+1)**2/(2*r*r)); k/=k.sum()
    p=np.pad(a,((3*r,3*r),(0,0)),'edge'); a=np.stack([np.convolve(p[:,j],k,'valid') for j in range(a.shape[1])],1)
    p=np.pad(a,((0,0),(3*r,3*r)),'edge'); return np.stack([np.convolve(p[i],k,'valid') for i in range(a.shape[0])])
st=3; N=S//st; lum=img[...,:3].mean(2)
L=lum[:N*st,:N*st].reshape(N,st,N,st).mean((1,3)); M=m[:N*st,:N*st].reshape(N,st,N,st).mean((1,3))
relief=blur(L,3)-blur(L,19)
inside=M>.45
# shoulder plates (900 px view): two domes
yy,xx=np.mgrid[0:N,0:N]; X=xx/N*900; Y=yy/N*900
def poly(pts):
    r=np.zeros((N,N),bool); n=len(pts)
    for i in range(n):
        (x0,y0),(x1,y1)=pts[i],pts[(i+1)%n]
        if y0!=y1: r^=((y0>Y)!=(y1>Y))&(X<(x1-x0)*(Y-y0)/(y1-y0)+x0)
    return r.astype(np.float32)
pm=np.maximum(poly([(297,14),(330,45),(382,125),(372,170),(338,185),(334,226),(255,275),(172,335),(168,290),(182,140),(205,110),(270,55)]),
              poly([(555,8),(568,45),(640,72),(690,170),(694,250),(712,300),(640,255),(588,212),(582,165),(545,165),(528,125),(538,70),(530,40)]))
plate=blur(pm,2)*np.sqrt(np.clip((blur(pm,16)-.38)/.62,0,1))
cx=450.; half=np.maximum(190.,205+(np.arange(N)/N*900-250)*.34)
u=np.clip((X-cx)/half[:,None],-1.45,1.45)
z=-(1-np.cos(1.3*u))*half[:,None]*.88     # wraps round the wearer: the sides come forward, away from the viewer
z+=26*np.cos((X-cx)/34.)*np.clip((Y-330)/520,0,1)*.5           # soft folds, deeper toward the hem
z+=relief*46+plate*44
smooth=z-relief*46-plate*34; front=z; back=smooth-9
V=[];F=[];UV=[];idf=-np.ones((N,N),int); idb=idf.copy()
P=lambda r,c,zz:((c/N*900-450)/450,-zz/450,(450-r/N*900)/450)
for r in range(N):
    for c in range(N):
        if inside[r,c]:
            idf[r,c]=len(V); V.append(P(r,c,front[r,c])); UV.append(((c+.5)/N*.5,1-(r+.5)/N))
            idb[r,c]=len(V); V.append(P(r,c,back[r,c])); UV.append((.5+(c+.5)/N*.5,1-(r+.5)/N))
E={}
for r in range(N-1):
    for c in range(N-1):
        q=((r,c),(r+1,c),(r+1,c+1),(r,c+1))
        if all(inside[p] for p in q):
            F.append([idf[p] for p in q]); F.append([idb[p] for p in q[::-1]])
            for a,b in zip(q,q[1:]+q[:1]): E[(a,b)]=1
for a,b in list(E):
    if (b,a) not in E: F.append([idf[b],idf[a],idb[a],idb[b]])
# the cut edge follows the pixels: run it smooth
V=np.array(V,float); nb={}
for a,b in E:
    if (b,a) not in E: nb.setdefault(a,[]).append(b); nb.setdefault(b,[]).append(a)
for i in (idf,idb):
    K=[p for p in nb if len(nb[p])==2]; me_=np.array([i[p] for p in K]); n0=np.array([i[nb[p][0]] for p in K]); n1=np.array([i[nb[p][1]] for p in K])
    for _ in range(6): V[me_]=.5*V[me_]+.25*(V[n0]+V[n1])
me=bpy.data.meshes.new('cape'); me.from_pydata(V.tolist(),[],F); uv=me.uv_layers.new()
lv=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',lv); uv.data.foreach_set('uv',np.array(UV,np.float32)[lv].ravel())
# texture: the painting on the left; on the right the lining = the same light seeping through dark cloth
rgb=img[...,:3].copy(); a=m[...,None]
fill=np.array([.10,.08,.06]); rgb=rgb*a+fill*(1-a)
sat=np.clip((rgb.max(2)-rgb.min(2)-.28)/.4,0,1)[...,None]
hem=np.clip((np.arange(S)/S*900-690)/90,0,1)[:,None,None]
lin=np.array([.05,.036,.03])*(1+.8*np.cos(np.arange(S)/S*900/17.)[None,:,None]*.5)+0*rgb
lin=lin*(1-sat*(.35+.65*hem))+rgb*np.array([1,.8,.6])*sat*(.35+.65*hem)
T=np.ones((S,2*S,4),np.float32); T[:,:S,:3]=rgb; T[:,S:,:3]=lin
t=bpy.data.images.new('tex',2*S,S); t.pixels.foreach_set(T[::-1].ravel()); t.filepath_raw=D+'/tex.png'; t.file_format='PNG'; t.save()
bpy.ops.wm.read_factory_settings(use_empty=True) if False else None
for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o,do_unlink=True)
ob=bpy.data.objects.new('cape',me); bpy.context.scene.collection.objects.link(ob)
mt=bpy.data.materials.new('m'); mt.use_nodes=True; n=mt.node_tree.nodes; im=n.new('ShaderNodeTexImage'); im.image=t
mt.node_tree.links.new(im.outputs[0],next(x for x in n if x.type=='BSDF_PRINCIPLED').inputs['Base Color']); me.materials.append(mt)
bpy.ops.export_scene.gltf(filepath=D+'/model.glb'); print('MESH',len(V),len(F))
