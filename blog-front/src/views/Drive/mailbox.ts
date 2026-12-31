import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Along the west verge, facing the arriving driver. The flag swings clear of the curved roof.
export function buildMailbox(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'IslandMailbox'
  root.position.set(-3.72, 0, 13.95)
  root.rotation.y = 2.28
  root.scale.setScalar(0.9)
  scene.add(root)
  const pieces: T.BufferGeometry[] = []
  function paint(g: T.BufferGeometry, color: string, x: number, y: number, z: number) {
    const part = g.toNonIndexed()
    g.dispose()
    part.translate(x, y, z)
    const tint = new T.Color(color)
    const colors = new Float32Array(part.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    part.setAttribute('color', new T.BufferAttribute(colors, 3))
    pieces.push(part)
  }
  function box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: string,
    angle = 0,
  ) {
    paint(new T.BoxGeometry(w, h, d).rotateZ(angle), color, x, y, z)
  }
  const cream = '#fff0bb',
    brass = '#f4ae52',
    green = '#147d78',
    ink = '#103942'
  box(0.86, 0.26, 0.86, 0, 0.14, 0, ink)
  box(0.56, 0.14, 0.56, 0, 0.33, 0, brass)
  box(0.36, 1.28, 0.36, 0, 0.96, 0, green)
  box(1.5, 0.14, 1.84, 0, 1.55, 0, ink)
  box(1.34, 0.86, 1.68, 0, 2.02, 0, green)
  // Barrel roof, rolled brass trim, inset slot and enamel envelope.
  const roof = (r: number, length: number, z: number, color: string) =>
    paint(
      new T.CylinderGeometry(r, r, length, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(
        -Math.PI / 2,
      ),
      color,
      0,
      2.44,
      z,
    )
  roof(0.67, 1.68, 0, green)
  roof(0.69, 0.08, 0.84, brass)
  roof(0.69, 0.08, -0.84, brass)
  roof(0.615, 0.04, 0.89, green)
  box(1.39, 0.095, 1.8, 0, 1.69, 0, brass)
  box(1.06, 0.12, 0.09, 0, 2.52, 0.92, ink)
  box(1.16, 0.075, 0.23, 0, 2.62, 0.96, cream)
  box(0.75, 0.42, 0.05, 0, 2.09, 0.86, cream)
  for (const side of [-1, 1]) box(0.44, 0.036, 0.025, side * 0.18, 2.17, 0.898, ink, side * 0.54)
  box(0.1, 0.1, 0.03, 0, 2.06, 0.92, '#ed403f', Math.PI / 4)
  paint(new T.CylinderGeometry(0.15, 0.15, 0.15, 12).rotateZ(Math.PI / 2), brass, 0.71, 2.12, 0.48)
  function assemble(parent: T.Group, emissive: string) {
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, emissive })
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    for (const part of pieces) part.dispose()
    pieces.length = 0
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return material
  }
  const body = assemble(root, '#19655e')
  const hinge = new T.Group()
  hinge.position.set(0.8, 2.12, 0.48)
  root.add(hinge)
  // Rotate about the hinge, from horizontal along the box to upright.
  box(0.09, 1.6, 0.1, 0, 0.76, 0, '#e52b30')
  paint(
    new T.BoxGeometry(0.12, 0.5, 0.85).translate(0, 0, -0.39).rotateY(-0.58),
    '#ff363b',
    0,
    1.43,
    0,
  )
  paint(
    new T.BoxGeometry(0.13, 0.055, 0.85).translate(0, 0, -0.39).rotateY(-0.58),
    '#ffba72',
    0,
    1.62,
    0,
  )
  const flag = assemble(hinge, '#ff1d26')
  let lift = 0
  function update(unread: boolean, night: number, dt: number, reduced: boolean) {
    const target = unread ? 1 : 0
    lift = reduced ? target : T.MathUtils.clamp(target, lift - dt * 2.5, lift + dt * 2.5)
    hinge.rotation.x = ((T.MathUtils.smootherstep(lift, 0, 1) - 1) * Math.PI) / 2
    body.emissiveIntensity = 0.035 + night * 0.35
    flag.emissiveIntensity = 0.02 + night * 0.06 + lift * (0.38 + night * 0.5)
  }
  update(false, 0, 0, true)
  return { root, hinge, update }
}
