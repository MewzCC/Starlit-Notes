"""Blender -b -t 6 --python-exit-code 1 -P festivals.py. Coordinates match Drift-Island."""
import sys
import subprocess
import tempfile
from pathlib import Path
from math import pi, tau, sin, cos, sqrt
import bpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from geometry import Part, link, objects, batches

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
gold, red, milk, pine = "ffb413", "f20822", "fffcef", "066a50"
party = ["ff3685", "1bd8db", "ffb923", "9961ff", "ff6347"]
nodes = [(-44,-40),(-22,-40),(-5,-40),(14,-40),(34,-40),(44,-30),(44,-10),
         (44,6),(44,24),(34,40),(16,40),(-5,40),(-24,40),(-44,32),(-44,15),(-44,-6),(-44,-24)]
gardens = [(-12,-11),(12,-11),(12,11),(-12,11)]
# Individual linked objects keep the master editable. Repeated parts share one mesh.
def stamp(name, part, kind="light"):
    mesh = part.mesh(name, kind)
    def place(pos, size=1, angle=0):
        link(name, mesh, theme, pos, angle, size, finish=kind)
    return place

def star(s, x,y,z,r):
    points = [(x+r*cos(a)*k,y+r*sin(a)*k,z) for i in range(10)
              for a,k in [(pi/2+i*pi/5, .47 if i%2 else 1)]]
    for i,p in enumerate(points):
        for side in [-1,1]:
            s.poly([p,points[(i+1)%10],(x,y,z+side*r*.29)], gold if i%2 else "ffec70", side<0)

def lantern():
    s = Part()
    s.loft((0,0,0),[(-1.65,.85),(-1.35,1.44),(-.74,1.93),(0,2.06),(.74,1.93),(1.35,1.44),(1.65,.85)],red,16)
    for i in range(8):
        a=i*pi/4
        for sign in [-1,1]:
            s.rod((2.07*cos(a),0,2.07*sin(a)),(1.46*cos(a),1.36*sign,1.46*sin(a)),.045,"ff8332",n=4)
    for sign in [-1,1]:
        s.cyl((0,sign*1.62,0),1,.36,gold)
        s.cyl((0,sign*1.85,0),.65,.15,"a41416")
    s.cyl((0,-2.35,0),.115,1,gold)
    s.cyl((0,-3,0),.32,1.1,"ff3d0b",.14)
    return stamp("Silk lantern",s)

def festival_gate():
    s=Part()
    for x in [-5,5]:
        s.cyl((x,5,0),.59,10,"bc0a16")
        for y in [.6,1.4,7.2,9]:
            s.cyl((x,y,0),.76,.36,gold)
    for y,w in [(8,14),(10,17)]:
        s.box((0,y,0),(w,.74,1.2),red,.13)
        for side in [-1,1]:
            s.rod((0,y+.54,0),(side*w*.39,y+.54,0),.45,"44172b")
            s.rod((side*w*.39,y+.54,0),(side*w*.55,y+1.6,0),.45,"44172b",.15)
            s.ball((side*w*.55,y+1.6,0),.35,gold,n=8,steps=4)
    s.box((0,9,0),(4,4,1.4),gold,.12,rot=(0,0,pi/4))
    s.box((0,9,0),(3.4,3.4,1.55),red,.12,rot=(0,0,pi/4))
    for side in [-1,1]:
        s.cyl((0,9,side*.82),1.15,.18,gold,rot=(pi/2,0,0))
        s.box((0,9,side*.94),(.82,.82,.1),"ab1223")
    return stamp("Moon coin gateway",s)

def tree():
    s=Part()
    s.cyl((0,1,0),.8,2,"6c3320")
    for i in range(4):
        y=1+i*3.3
        r=5.6-i*.95
        s.cyl((0,y+3,0),r,6,pine if i%2 else "064533",.05,n=12)
        s.cyl((0,y+4.35,0),r*.65,3.9,"e7fbff",.05,n=12)
        for j in range(12):
            a=tau*j/12
            h=.8+.38*sin(3*a)
            d=r*(1-h/6)
            s.ball((d*cos(a),y+h,d*sin(a)),.44,[red,gold,milk][j%3],n=7,steps=4)
    star(s,0,17.3,0,2.15)
    return stamp("Frosted spruce",s,"paint")

def parcel():
    s=Part()
    s.box((0,1.5,0),(3.8,3,3.8),red,.14)
    s.box((0,3,0),(4,.6,4),"fe3042",.11)
    for a in [0,pi/2]:
        s.box((0,1.7,0),(.65,3.4,4.04),gold,rot=(0,a,0))
    for side in [-1,1]:
        s.ring((side*.58,3.8,0),.57,.16,gold,(pi/2,0,0),n=12)
    return stamp("Ribbon gift",s)

def balloons():
    s=Part()
    for i,c in enumerate(party):
        a=i*tau/5
        x,z=2.75*cos(a),2.75*sin(a)
        y=11+(i*3%5)*1.72
        s.rod((0,0,0),(x,y-2,z),.064,milk,n=5)
        s.ball((x,y,z),(2.03,2.56,2.03),c)
        s.cyl((x,y-2.6,z),.39,.6,c,.08)
        s.ball((x+.47,y+1.33,z+1.57),(.32,.53,.17),milk,n=7,steps=5)
    return stamp("Sorbet bouquet",s,"paint")

def cake():
    s=Part()
    for i in range(3):
        r=5.4-i*1.35
        y=i*3.4
        s.cyl((0,y+1.7,0),r,3.4,["ff4185","ff9bc0","ff4675"][i],n=24,bevel=.2)
        s.cyl((0,y+2.94,0),r+.14,.91,milk,n=24,bevel=.15)
        for j in range(18):
            a=j*tau/18
            s.ball((r*cos(a),y+2.7,r*sin(a)),(.39,.66,.39),milk,n=6,steps=4)
            if j%2:
                s.ball(((r-.5)*cos(a),y+3.55,(r-.5)*sin(a)),.45,red,n=7,steps=4)
    for i in range(5):
        a=i*tau/5
        x,z=1.65*cos(a),1.65*sin(a)
        s.cyl((x,11.85,z),.29,3.3,party[i])
        s.loft((x,13.5,z),[(0,.1),(.42,.5),(1.6,.01)],gold,n=8)
    return stamp("Strawberry layer cake",s)

def sleigh():
    s=Part()
    for z in [-1.25,1.25]:
        s.rod((-3,-1,z),(3,-1,z),.14,gold)
        s.rod((3,-1,z),(4,0,z),.15,gold)
        for x in [-2,2]:
            s.rod((x,-1,z),(x,0,z),.12,gold)
        s.box((0,.85,z),(6,1.9,.35),red,.15)
        s.box((0,1.82,z),(6,.17,.43),gold)
        star(s,0,.9,z,.79)
    s.box((0,.2,0),(6,.6,2.6),red,.18)
    s.ball((-1.8,2,0),1.45,"a75323")
    s.ball((.9,2,0),(1.22,1.6,1.1),red)
    s.ball((1.26,3.8,0),1.06,"ffc297")
    s.ball((1.85,3.32,0),(.86,1.01,1.04),milk)
    s.ball((2.29,3.99,0),.29,"ff8982")
    for sign in [-1,1]:
        s.ball((2.1,4.24,sign*.45),.135,"301725")
        s.rod((1,2.57,sign*.75),(2.6,2.4,sign*1.1),.35,red)
        s.ball((2.65,2.4,sign*1.1),.36,milk)
        s.rod((2.7,2.4,sign*1.1),(13,2,sign*.62),.056,gold)
    s.ring((1.25,4.6,0),.93,.25,milk)
    s.rod((1.25,4.6,0),(-.58,6.1,0),1.09,red,.06)
    s.ball((-.59,6.1,0),.39,milk)
    for x in [6,11]:
        s.ball((x,1,0),(1.7,.83,.81),"a65a30")
        s.rod((x+.9,1,0),(x+1.5,2.56,0),.66,"b8662a",.44)
        s.ball((x+1.82,2.56,0),(.94,.69,.62),"cc8142")
        s.ball((x+2.74,2.52,0),.31,red)
        for sign in [-1,1]:
            s.ball((x+2,2.8,sign*.56),.13,"221121")
            for dx in [-1,1]:
                s.rod((x+dx,1,sign*.44),(x+dx*1.84,-.42,sign*.61),.23,"7b3923",.14)
            for j in range(3):
                s.rod((x+1.45-j*.39,3+j*.3,sign*.37),(x+1.04-j*.39,3.32+j*.3,sign*.37),.12,gold)
                s.rod((x+1.45-j*.39,3+j*.3,sign*.37),(x+1.44-j*.39,3.5+j*.3,sign*.39),.1,gold)
    s.emit("Santa express",theme,(0,23,8),kind="light",santa=True,scale=1.55)

def shower():
    import random
    rng=random.Random(121)
    for k in range(3):
        s=Part()
        for j in range(210 if theme=="birthday" else 350):
            p=(rng.uniform(-63,63),rng.uniform(0,48),rng.uniform(-60,60))
            if theme=="birthday":
                s.box(p,(.49,.92,.066),party[j%5],rot=(rng.random()*pi,rng.random()*pi,j))
            else:
                s.cyl(p,.17,.16,milk,top=.03,n=5)
        s.emit("Paper shower" if theme=="birthday" else "Flurries",theme,kind="light",fall=k+1)

def festoon():
    s=Part()
    for k,(x,z) in enumerate(nodes):
        u,v=nodes[(k+1)%len(nodes)]
        s.cyl((x,5.6,z),.18,11.2,"744030")
        s.ball((x,11.35,z),.45,gold,n=7,steps=4)
        def at(t):
            return (x+(u-x)*t,11-2*sin(pi*t),z+(v-z)*t)
        for j in range(8):
            s.rod(at(j/8),at((j+1)/8),.086,gold,n=5)
            a,b,c=at((j+.5)/8)
            if theme=="spring" and j%2:
                lamp((a,b-1.2,c),.66)
            if theme=="christmas":
                s.ball((a,b-.3,c),.47,[red,"fff181","4dfed1",milk][j%4],n=7,steps=4)
            if theme=="birthday":
                for flip in [True,False]:
                    s.poly([at((j+.06)/8),at((j+.94)/8),(a,b-2.75,c)],party[j%5],flip)
    s.emit("Waterfront garlands",theme,kind="light")

def fireworks():
    for idx,(x,y,z) in enumerate([(-47,24,12),(-24,30,-34),(21,26,-38),(44,22,2)]):
        s=Part()
        for i in range(70):
            t=i*2.4
            h=2*(i+.5)/70-1
            d=sqrt(1-h*h)
            r=12+(i%4)*1.25
            def spark(f):
                return (r*f*d*cos(t),r*f*h-3*f*f,r*f*d*sin(t))
            color=[gold,"ff2447","ff8845","fff2ac"][(idx+i)%4]
            s.rod(spark(.56),spark(.82),.035,color,.14,n=4)
            s.rod(spark(.85),spark(1),.16,color,.04,n=4)
            s.ball(spark(1.04),.22,milk,n=5,steps=3)
        s.emit("Chrysanthemum",theme,(x,y,z),kind="light",burst=idx+1)

for theme in ["spring","christmas","birthday"]:
    start=len(objects)
    if theme=="spring":
        lamp=lantern()
        gate=festival_gate()
        for i in [-1,1]:
            gate((0,0,i*30))
            gate((i*32,0,0),1,pi/2)
            for j in [-1,1]:
                lamp((j*6.6,6,i*30),.86)
                lamp((i*32,6,j*6.6),.86)
        for x,z in gardens:
            s=Part()
            s.cyl((x,6,z),.23,12,gold)
            s.emit("Lantern staff",theme)
            for y in [5,9,13]:
                lamp((x,y,z),.97)
        fireworks()
        for j in range(3):
            s=Part()
            for i in range(8):
                a=tau*(i+j*.29)/8
                x,z=51*cos(a),48*sin(a)
                y=8+(i*11%23)
                s.loft((x,y,z),[(-1.6,.8),(.84,1.5),(1.6,1.14)],"ff5225",8)
                s.cyl((x,y-1.44,z),.84,.5,"ffdd3d",n=8)
            s.emit("Sky lanterns",theme,kind="light",rise=j+1)
    else:
        shower()
    if theme=="christmas":
        sleigh()
        fir,gift=tree(),parcel()
        for i,(x,z) in enumerate(gardens+nodes+[(a,b) for a in [-33,33] for b in [-14,14]]):
            size = .96 if i<4 else .67+.055*(i%4)
            fir((x,0,z),size,.64)
            dx = -1 if x>0 else 1
            dz = -1 if z>0 else 1
            if i<4:
                gift((x+dx*5.5,.12,z+dz*3.8),.78,.4)
                gift((x+dx*3,.12,z+dz*5.7),.55,-.3)
            elif abs(z)>=38:
                gift((x+dx*5.4,.12,z-dz*1.8),.87,.4)
                gift((x+dx*7.8,.12,z-dz*1.3),.56,-.3)
            else:
                gift((x-dx*1.9,.12,z+dz*5.4),.76,.4)
                gift((x-dx*1.6,.12,z+dz*7.8),.55,-.3)
    if theme=="birthday":
        bunch,dessert=balloons(),cake()
        for i,(x,z) in enumerate(nodes):
            bunch((x,10.9,z),.63+.13*(i%3))
        for x,z in gardens:
            dessert((x,0,z),.88 if x*z>0 else .67)
            bunch((x,8 if x*z>0 else 6,z),.68)
    festoon()
    bpy.ops.object.select_all(action="DESELECT")
    for item in objects[start:]:
        item.select_set(True)
    bpy.context.view_layer.objects.active=objects[start]
    with tempfile.TemporaryDirectory() as folder:
        raw=Path(folder)/"festival.glb"
        bpy.ops.export_scene.gltf(filepath=str(raw),export_format="GLB",export_yup=True,
            use_selection=True,export_materials="NONE",export_extras=True,
            export_vertex_color="ACTIVE",export_texcoords=True,export_animations=False)
        subprocess.run(["node",str(HERE/"pack.mjs"),str(raw),
                        str(ROOT/"public/assets/island"/(theme+".glb"))],check=True)
    batches[theme].hide_viewport = theme!="spring"
    batches[theme].hide_render = theme!="spring"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/Island-Festivals.blend"))

