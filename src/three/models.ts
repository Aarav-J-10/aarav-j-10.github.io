// Parametric models of both drones, built from part specifications and the build photos.
// Units are millimetres; each root group is scaled by 0.001 so the exported glTF is in metres
// (true scale for AR). Every part is its own named Object3D.
//
// This file must stay plain, erasable TypeScript that imports only `three`: scripts/build-models.mjs
// runs it directly in Node (type stripping) to export public/models/*.glb. The browser never
// rebuilds this geometry; it loads the GLBs.
//
// Metadata travels in userData (exported as glTF extras):
//   part:    the parts.json key the node belongs to
//   explode: [dx, dy, dz] in mm, the "Pull it apart" offset at 100%
//   spin:    +1 counter-clockwise, -1 clockwise (seen from above) for propellers
//   decal:   text drawn onto this plane at runtime with a canvas texture
//   kind:    'electronics' stays opaque in X-ray mode; 'carbon' gets the twill normal map
import * as THREE from 'three';

type V3 = [number, number, number];

// ---------- materials (MeshStandardMaterial roughness rules from the brief) ----------
const cache = new Map<string, THREE.MeshStandardMaterial>();
function material(name: string, color: number, roughness: number, metalness = 0): THREE.MeshStandardMaterial {
  const key = `${name}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ name, color, roughness, metalness });
    cache.set(key, m);
  }
  return m;
}
const M = {
  pcb: () => material('pcb', 0x151515, 0.4),
  gold: () => material('gold-pad', 0xc9a227, 0.3, 0.8),
  armRed: () => material('arm-red', 0xc8202c, 0.55),
  armWhite: () => material('arm-white', 0xf2f2ee, 0.55),
  motorBell: () => material('motor-bell', 0xb3121f, 0.3, 0.8),
  black: () => material('black-plastic', 0x161616, 0.55),
  blackMetal: () => material('black-metal', 0x1a1a1a, 0.3, 0.8),
  prop: () => material('prop', 0x111111, 0.55),
  escBlue: () => material('esc-heatshrink', 0x1f5fbf, 0.55),
  zip: () => material('zip-tie', 0xf4f4f0, 0.55),
  damper: () => material('damper', 0x3ec6d0, 0.55),
  grey: () => material('grey-plastic', 0x2a2a2a, 0.55),
  white: () => material('white-plastic', 0xf2f2ee, 0.55),
  lens: () => material('lens', 0x0b0b0b, 0.3, 0.8),
  red: () => material('red-plastic', 0xd0222c, 0.55),
  led: () => material('led-red', 0xe0262f, 0.55),
  xt: () => material('xt-yellow', 0xf2c200, 0.55),
  leadRed: () => material('lead-red', 0xb71c1c, 0.55),
  leadBlack: () => material('lead-black', 0x101010, 0.55),
  birch: () => material('birch', 0xc9a274, 0.7),
  steel: () => material('steel', 0xb8bcc0, 0.3, 0.8),
  servo: () => material('servo-black', 0x141414, 0.55),
  servoBand: () => material('servo-band', 0xd6338a, 0.55),
  cord: () => material('cord', 0xe8e2d0, 0.55),
  box: () => material('first-aid-box', 0xf4f4f2, 0.55),
  cross: () => material('first-aid-cross', 0xd0222c, 0.55),
  carbon: () => material('carbon', 0x1a1a1a, 0.35, 0.1),
  duct: () => material('duct', 0x1a1a1a, 0.55),
  gremlin: () => material('scout-motor', 0x202020, 0.3, 0.8),
  wire: () => material('antenna-wire', 0x161616, 0.55),
  wireTip: () => material('antenna-tip', 0xf2f2ee, 0.55),
};

// ---------- helpers ----------
function mesh(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function group(name: string, part?: string, extra: Record<string, unknown> = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  if (part) g.userData.part = part;
  Object.assign(g.userData, extra);
  return g;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 24) => new THREE.CylinderGeometry(rt, rb, h, seg);
/** A flat shape extruded upward (shape drawn in x/z, thickness along +y). */
function slab(shape: THREE.Shape, thickness: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(Math.PI / 2); // shape y -> world z, extrusion -> world -y
  g.translate(0, thickness, 0);
  return g;
}
function circlePath(cx: number, cy: number, r: number, cw = false): THREE.Path {
  const p = new THREE.Path();
  p.absarc(cx, cy, r, 0, Math.PI * 2, cw);
  return p;
}
function tube(name: string, points: V3[], radius: number, mat: THREE.Material, closed = false): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.3);
  return mesh(name, new THREE.TubeGeometry(curve, closed ? 40 : 18, radius, 6, closed), mat);
}
/** A text plane; the browser paints the text onto it with a canvas texture. */
function decal(name: string, text: string, w: number, h: number, pos: V3, baseMat: THREE.Material, rot: V3 = [-Math.PI / 2, 0, 0]): THREE.Mesh {
  const m = mesh(name, new THREE.PlaneGeometry(w, h), baseMat, pos, rot);
  m.userData.decal = text;
  m.castShadow = false;
  return m;
}

/**
 * Twisted propeller blades: `sections` airfoil sections per blade from hub to tip, with pitch
 * angle atan(pitch / (2πr)). dir = +1 for counter-clockwise rotation seen from above, -1 clockwise.
 */
export function propGeometry(diameter: number, pitch: number, blades: number, dir: 1 | -1, hubR: number, chordMax: number, sections = 8): THREE.BufferGeometry {
  const R = diameter / 2;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a0 = (b / blades) * Math.PI * 2;
    const er = new THREE.Vector3(Math.cos(a0), 0, -Math.sin(a0));
    const et = new THREE.Vector3(-Math.sin(a0), 0, -Math.cos(a0)).multiplyScalar(dir); // direction of travel
    const base = pos.length / 3;
    for (let i = 0; i < sections; i++) {
      const t = i / (sections - 1);
      const r = hubR + t * (R - hubR);
      const chord = chordMax * (t < 0.35 ? 0.72 + 0.8 * t : 1 - 0.78 * ((t - 0.35) / 0.65));
      const th = 2.4 * (1 - t) + 0.8;
      const ang = Math.atan(pitch / (2 * Math.PI * r));
      const pts: [number, number][] = [[chord / 2, 0], [0.1 * chord, th / 2], [-chord / 2, 0], [0.1 * chord, -th / 2]];
      for (const [u, v] of pts) {
        // leading edge (+u, direction of travel) raised by the pitch angle
        const uu = u * Math.cos(ang) - v * Math.sin(ang);
        const vv = u * Math.sin(ang) + v * Math.cos(ang);
        const p = er.clone().multiplyScalar(r).addScaledVector(et, uu);
        pos.push(p.x, vv, p.z);
      }
    }
    for (let i = 0; i < sections - 1; i++) {
      for (let k = 0; k < 4; k++) {
        const a = base + i * 4 + k, b2 = base + i * 4 + ((k + 1) % 4);
        const c = a + 4, d = b2 + 4;
        if (dir > 0) idx.push(a, c, b2, b2, c, d); else idx.push(a, b2, c, b2, d, c);
      }
    }
    const tip = base + (sections - 1) * 4;
    if (dir > 0) idx.push(tip, tip + 1, tip + 2, tip, tip + 2, tip + 3); else idx.push(tip, tip + 2, tip + 1, tip, tip + 3, tip + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// =====================================================================================
// Delivery drone: F450, 450 mm motor-to-motor diagonal. Front is +z, up is +y.
// y = 0 is the underside of the lower (power distribution) plate.
// =====================================================================================
const PLATE_T = 1.6;
const ARM_ROOT_H = 22;
const ARM_TIP_H = 14;
const ARM_W = 18;
const MOTOR_R = 225; // 450 / 2
const UPPER_Y = PLATE_T + ARM_ROOT_H; // underside of the upper plate

/** F450 centre plate: about 140 mm across the flats, chamfered corners, lightening holes. */
function centrePlateShape(withPads: boolean): THREE.Shape {
  const a = 70, c = 24;
  const s = new THREE.Shape();
  s.moveTo(-a + c, -a); s.lineTo(a - c, -a); s.lineTo(a, -a + c); s.lineTo(a, a - c);
  s.lineTo(a - c, a); s.lineTo(-a + c, a); s.lineTo(-a, a - c); s.lineTo(-a, -a + c); s.closePath();
  // lightening holes: a centre slot pair and four round holes between the arms
  const slot = (x: number) => {
    const p = new THREE.Path();
    p.moveTo(x - 5, -22); p.lineTo(x + 5, -22); p.lineTo(x + 5, 22); p.lineTo(x - 5, 22); p.closePath();
    return p;
  };
  if (!withPads) { s.holes.push(slot(-12), slot(12)); }
  for (const [x, y] of [[0, 50], [0, -50], [50, 0], [-50, 0]] as const) s.holes.push(circlePath(x, y, 7, true));
  return s;
}

/** Side profile of one arm: root (x = 0) to beyond the motor centre; truss holes go through. */
function armGeometry(length: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const taperStart = 48;
  s.moveTo(0, 0);
  s.lineTo(length, 0);
  s.lineTo(length, ARM_TIP_H);
  s.lineTo(taperStart, ARM_ROOT_H);
  s.lineTo(0, ARM_ROOT_H);
  s.closePath();
  // triangular truss openings, alternating up and down
  const n = 6;
  const x0 = taperStart + 8, x1 = length - 40;
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const xa = x0 + i * step + 2, xb = x0 + (i + 1) * step - 2;
    const hAt = (x: number) => ARM_ROOT_H - ((ARM_ROOT_H - ARM_TIP_H) * (x - taperStart)) / (length - taperStart);
    const p = new THREE.Path();
    if (i % 2 === 0) { p.moveTo(xa, 3); p.lineTo(xb, 3); p.lineTo((xa + xb) / 2, hAt((xa + xb) / 2) - 3); }
    else { p.moveTo(xa, hAt(xa) - 3); p.lineTo((xa + xb) / 2, 3); p.lineTo(xb, hAt(xb) - 3); }
    p.closePath();
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: ARM_W, bevelEnabled: false });
  g.translate(0, 0, -ARM_W / 2); // centre across the width; local x is along the arm, y up
  return g;
}

function buildMotor(name: string, part: string, explode: V3): THREE.Group {
  const g = group(name, part, { explode });
  g.add(mesh(`${name}_base`, cyl(14, 14, 6, 28), M.blackMetal(), [0, 3, 0]));
  g.add(mesh(`${name}_bell`, cyl(14, 14, 17, 28), M.motorBell(), [0, 6 + 8.5, 0]));
  g.add(mesh(`${name}_cap`, cyl(9, 12, 3, 24), M.blackMetal(), [0, 24.5, 0]));
  return g;
}

function buildProp(name: string, dir: 1 | -1, explode: V3, diameter = 254, pitch = 114.3): THREE.Group {
  const g = group(name, 'motors', { explode, spin: dir, propRadius: diameter / 2 });
  g.add(mesh(`${name}_blades`, propGeometry(diameter, pitch, 2, dir, 9, 24), M.prop()));
  g.add(mesh(`${name}_hub`, cyl(8, 8, 8, 20), M.prop(), [0, 0, 0]));
  g.add(mesh(`${name}_nut`, new THREE.ConeGeometry(5, 10, 16), M.blackMetal(), [0, 8, 0]));
  return g;
}

export function buildDelivery(): THREE.Group {
  const root = group('delivery');
  root.userData.model = 'delivery';

  // ---- frame: lower PCB plate with gold pads, upper plate
  const frame = group('frame', 'frame');
  const lower = group('frame_bottom', 'frame', { explode: [0, -12, 0] });
  lower.add(mesh('plate_bottom', slab(centrePlateShape(true), PLATE_T), M.pcb()));
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    for (const off of [-6, 6]) {
      const r = 52;
      const x = Math.cos(a) * r - Math.sin(a) * off, z = Math.sin(a) * r + Math.cos(a) * off;
      lower.add(mesh(`pad_${i}_${off > 0 ? 'p' : 'n'}`, cyl(3, 3, 0.4, 16), M.gold(), [x, PLATE_T + 0.2, z]));
    }
  }
  const upper = group('frame_top', 'frame', { explode: [0, 26, 0] });
  upper.add(mesh('plate_top', slab(centrePlateShape(false), PLATE_T), M.pcb(), [0, UPPER_Y, 0]));
  frame.add(lower, upper);
  root.add(frame);

  // ---- arms: front red, rear white; motor mount and landing foot on each
  const ARM_START = 28;
  const armLen = MOTOR_R - ARM_START + 22; // ~220 mm
  const arms: { name: string; ax: number; az: number; red: boolean; motor: string; prop: string; dir: 1 | -1 }[] = [
    // ArduPilot quad X: 1 front-right CCW, 2 rear-left CCW, 3 front-left CW, 4 rear-right CW.
    // Front is +z; the drone's right is -x.
    { name: 'arm_fr', ax: -1, az: 1, red: true, motor: 'motor_1', prop: 'prop_1', dir: 1 },
    { name: 'arm_rl', ax: 1, az: -1, red: false, motor: 'motor_2', prop: 'prop_2', dir: 1 },
    { name: 'arm_fl', ax: 1, az: 1, red: true, motor: 'motor_3', prop: 'prop_3', dir: -1 },
    { name: 'arm_rr', ax: -1, az: -1, red: false, motor: 'motor_4', prop: 'prop_4', dir: -1 },
  ];
  const armGeo = armGeometry(armLen);
  arms.forEach((a, i) => {
    const dir = new THREE.Vector3(a.ax, 0, a.az).normalize();
    const yaw = Math.atan2(-dir.z, dir.x);
    const out: V3 = [dir.x * 70, 0, dir.z * 70];
    const arm = group(a.name, 'arms', { explode: out });
    arm.rotation.y = yaw;
    const am = a.red ? M.armRed() : M.armWhite();
    arm.add(mesh(`${a.name}_beam`, armGeo, am, [ARM_START, PLATE_T, 0]));
    const tipX = MOTOR_R;
    arm.add(mesh(`${a.name}_mount`, cyl(17, 17, 4, 28), am, [tipX, PLATE_T + ARM_TIP_H + 2, 0]));
    arm.add(mesh(`${a.name}_foot`, new THREE.CylinderGeometry(4, 6, 24, 12), am, [tipX - 4, PLATE_T - 12, 0]));
    arm.add(mesh(`${a.name}_foot_pad`, new THREE.SphereGeometry(6.5, 12, 8), am, [tipX - 4, PLATE_T - 24, 0]));
    root.add(arm);

    const mx = dir.x * MOTOR_R, mz = dir.z * MOTOR_R;
    const motorY = PLATE_T + ARM_TIP_H + 4;
    const motor = buildMotor(a.motor, 'motors', [dir.x * 70, 10, dir.z * 70]);
    motor.position.set(mx, motorY, mz);
    root.add(motor);
    const prop = buildProp(a.prop, a.dir, [dir.x * 110, 80, dir.z * 110]);
    prop.position.set(mx, motorY + 27, mz);
    prop.rotation.y = i * 0.9; // blades not all parallel
    root.add(prop);

    // ESC under the arm, held with two zip ties
    const esc = group(`esc_${i + 1}`, 'escs', { explode: [dir.x * 40, -30, dir.z * 40], kind: 'electronics' });
    esc.rotation.y = yaw;
    const ex = 118;
    esc.add(mesh(`esc_${i + 1}_body`, box(45, 8, 24), M.escBlue(), [ex, PLATE_T - 4, 0]));
    for (const dx of [-13, 13]) esc.add(mesh(`esc_${i + 1}_tie_${dx > 0 ? 'b' : 'a'}`, box(2.6, ARM_ROOT_H - 2 + 10, 26), M.zip(), [ex + dx, PLATE_T + (ARM_ROOT_H - 12) / 2 - 2, 0]));
    root.add(esc);
  });

  // ---- flight controller on four cyan dampers, centre of the top plate
  const topY = UPPER_Y + PLATE_T;
  const pix = group('pixhawk', 'pixhawk', { explode: [0, 70, 0], kind: 'electronics' });
  for (const [x, z] of [[-19, -34], [19, -34], [-19, 34], [19, 34]] as const) pix.add(mesh(`pixhawk_damper_${x > 0 ? 'r' : 'l'}${z > 0 ? 'f' : 'b'}`, cyl(4.5, 4.5, 6, 16), M.damper(), [x, topY + 3, z]));
  pix.add(mesh('pixhawk_body', box(50, 15.5, 81.5), M.black(), [0, topY + 6 + 7.75, 0]));
  pix.add(mesh('pixhawk_arrow', new THREE.ConeGeometry(4, 9, 3), M.white(), [0, topY + 6 + 15.6, 30], [-Math.PI / 2, 0, 0]));
  pix.add(decal('decal_pixhawk', 'pixhawk', 40, 10, [0, topY + 6 + 15.6, -4], M.black(), [-Math.PI / 2, 0, Math.PI / 2]));
  root.add(pix);

  // ---- 3DR telemetry radio with a stub antenna
  const tel = group('telemetry', 'telemetry', { explode: [40, 95, 10], kind: 'electronics' });
  tel.add(mesh('telemetry_body', box(27, 14, 55), M.grey(), [45, topY + 7, 18]));
  tel.add(decal('decal_3dr', '3DR', 18, 9, [45, topY + 14.1, 18], M.grey(), [-Math.PI / 2, 0, Math.PI / 2]));
  tel.add(mesh('telemetry_sma', cyl(3, 3, 8, 12), M.steel(), [45, topY + 7, 49.5], [Math.PI / 2, 0, 0]));
  tel.add(mesh('telemetry_antenna', cyl(4, 4.5, 46, 14), M.black(), [45, topY + 26, 55], [-0.25, 0, 0]));
  root.add(tel);

  // ---- GPS puck on a folding mast at the rear of the top plate, leaning slightly forward
  const gps = group('gps', 'gps', { explode: [0, 150, -20], kind: 'electronics' });
  gps.add(mesh('gps_hinge', box(16, 9, 16), M.black(), [0, topY + 4.5, -55]));
  const mast = group('gps_mast');
  mast.position.set(0, topY + 9, -55);
  mast.rotation.x = 0.14; // leans forward
  mast.add(mesh('gps_mast_tube', cyl(4, 4, 120, 14), M.black(), [0, 60, 0]));
  mast.add(mesh('gps_plate', cyl(14, 14, 3, 20), M.black(), [0, 121.5, 0]));
  mast.add(mesh('gps_puck', cyl(30, 30, 15, 40), M.grey(), [0, 130.5, 0]));
  const arrow = new THREE.Shape();
  arrow.moveTo(0, 14); arrow.lineTo(9, 0); arrow.lineTo(3.5, 0); arrow.lineTo(3.5, -12); arrow.lineTo(-3.5, -12); arrow.lineTo(-3.5, 0); arrow.lineTo(-9, 0); arrow.closePath();
  mast.add(mesh('gps_emblem', slab(arrow, 0.6), M.white(), [0, 138, 0], [0, Math.PI, 0]));
  gps.add(mast);
  root.add(gps);

  // ---- receiver between the plates, two antenna wires
  const rx = group('receiver', 'receiver', { explode: [-60, 40, -30], kind: 'electronics' });
  rx.add(mesh('receiver_body', box(26, 15, 47), M.black(), [-36, PLATE_T + 7.5, -18]));
  rx.add(tube('receiver_ant_a', [[-36, PLATE_T + 10, -42], [-48, PLATE_T + 12, -70], [-70, PLATE_T + 18, -92]], 0.9, M.wire()));
  rx.add(tube('receiver_ant_b', [[-30, PLATE_T + 10, -42], [-16, PLATE_T + 12, -72], [-8, PLATE_T + 20, -96]], 0.9, M.wire()));
  rx.add(mesh('receiver_ant_a_tip', cyl(1.1, 1.1, 28, 8), M.wireTip(), [-74, PLATE_T + 19, -96], [Math.PI / 2, 0, 0.6]));
  rx.add(mesh('receiver_ant_b_tip', cyl(1.1, 1.1, 28, 8), M.wireTip(), [-6, PLATE_T + 21, -100], [Math.PI / 2, 0, -0.2]));
  root.add(rx);

  // ---- Caddx Ant FPV camera at the front of the lower plate, pointing forward and slightly down
  const fpv = group('fpv', 'fpv', { explode: [0, 10, 60], kind: 'electronics' });
  const cam = group('fpv_cam');
  cam.position.set(0, PLATE_T + 9, 74);
  cam.rotation.x = 0.17; // nose down
  cam.add(mesh('fpv_body', box(14, 14, 12), M.black(), [0, 0, 0]));
  cam.add(mesh('fpv_lens', cyl(5, 5.5, 8, 18), M.lens(), [0, 0, 10], [Math.PI / 2, 0, 0]));
  cam.add(mesh('fpv_bracket', box(18, 2, 14), M.black(), [0, -8, -2]));
  fpv.add(cam);
  root.add(fpv);

  // ---- UBEC, safety switch, buzzer on the top plate
  const ubec = group('ubec', 'ubec', { explode: [-40, 60, -40], kind: 'electronics' });
  ubec.add(mesh('ubec_body', box(15, 8, 25), M.black(), [-45, topY + 4, -38]));
  ubec.add(mesh('ubec_band', box(15.6, 8.6, 4), M.leadRed(), [-45, topY + 4, -38]));
  root.add(ubec);
  const sw = group('safety_switch', 'safety_switch', { explode: [-50, 80, 30], kind: 'electronics' });
  sw.add(mesh('switch_body', box(20, 9, 20), M.black(), [-46, topY + 4.5, 36]));
  sw.add(mesh('switch_ring', new THREE.TorusGeometry(5.8, 1.1, 8, 24), M.led(), [-46, topY + 9.2, 36], [Math.PI / 2, 0, 0]));
  sw.add(mesh('switch_button', cyl(4.4, 4.4, 3.2, 20), M.black(), [-46, topY + 10.4, 36]));
  root.add(sw);
  const buzz = group('buzzer', 'buzzer', { explode: [-45, 50, 0], kind: 'electronics' });
  buzz.add(mesh('buzzer_body', cyl(6, 6, 9, 20), M.black(), [-46, topY + 4.5, 6]));
  buzz.add(mesh('buzzer_hole', cyl(1.5, 1.5, 0.4, 10), M.lens(), [-46, topY + 9.2, 6]));
  root.add(buzz);

  // ---- 3S 2200 mAh battery strapped under the lower plate, yellow XT60 and leads
  const bat = group('battery', 'battery', { explode: [0, -60, 0] });
  bat.add(mesh('battery_pack', box(34, 24, 105), M.grey(), [0, -12, 0]));
  bat.add(mesh('battery_label', box(34.4, 14, 60), M.escBlue(), [0, -12, 4]));
  bat.add(mesh('battery_strap', box(36, 26, 14), M.black(), [0, -11.5, -22]));
  bat.add(mesh('battery_xt60', box(16, 8, 15), M.xt(), [0, -6, -66]));
  bat.add(tube('battery_lead_red', [[-3, -6, -73], [-4, -2, -84], [-6, 6, -78], [-8, 2, -55]], 1.6, M.leadRed()));
  bat.add(tube('battery_lead_black', [[3, -6, -73], [4, -2, -84], [6, 6, -78], [8, 2, -55]], 1.6, M.leadBlack()));
  root.add(bat);

  // ---- payload latch: birch base, two wooden guides, MG90S servo, 2 mm steel rod
  const latch = group('latch', 'latch', { explode: [0, -120, 0] });
  const by = -24 - 5; // underside of the base
  latch.add(mesh('latch_base', box(90, 5, 60), M.birch(), [0, by + 2.5, 0]));
  latch.add(mesh('latch_guide_a', box(10, 12, 14), M.birch(), [-28, by - 6, 0]));
  latch.add(mesh('latch_guide_b', box(10, 12, 14), M.birch(), [15, by - 6, 0]));
  const servo = group('latch_servo');
  servo.position.set(-2, by - 6.1, 20);
  servo.add(mesh('servo_body', box(28.5, 12.2, 22.8), M.servo()));
  servo.add(mesh('servo_band', box(4.5, 12.8, 23.4), M.servoBand(), [4, 0, 0]));
  servo.add(mesh('servo_hub', cyl(2.6, 2.6, 4, 12), M.white(), [-8, 0, -12.5], [Math.PI / 2, 0, 0]));
  const horn = group('latch_horn');
  horn.position.set(-8, 0, -14.2);
  horn.add(mesh('servo_horn_arm', box(16, 4, 1.6), M.white(), [6, 0, 0]));
  servo.add(horn);
  latch.add(servo);
  const rod = group('latch_rod');
  rod.position.set(0, by - 8, 0);
  rod.add(mesh('latch_rod_steel', cyl(1, 1, 70, 10), M.steel(), [0, 0, 0], [0, 0, Math.PI / 2]));
  latch.add(rod);
  root.add(latch);

  // ---- demo payload: white first-aid box with a red cross, hanging on a cord loop over the rod
  const rodY = by - 8;
  const pay = group('payload', 'payload', { explode: [0, -160, 0] });
  const lx = -20;
  pay.add(tube('payload_loop', [[lx, rodY - 46, -5], [lx, rodY - 6, -3.2], [lx, rodY + 2.2, 0], [lx, rodY - 6, 3.2], [lx, rodY - 46, 5]], 0.9, M.cord(), true));
  const boxTop = rodY - 46;
  pay.add(mesh('payload_box', box(80, 40, 60), M.box(), [lx, boxTop - 20, 0]));
  const crossOn = (name: string, pos: V3, rot: V3) => {
    pay.add(mesh(`${name}_v`, box(9, 26, 0.8), M.cross(), pos, rot));
    pay.add(mesh(`${name}_h`, box(26, 9, 0.8), M.cross(), pos, rot));
  };
  crossOn('payload_cross_front', [lx, boxTop - 20, 30.4], [0, 0, 0]);
  crossOn('payload_cross_back', [lx, boxTop - 20, -30.4], [0, 0, 0]);
  crossOn('payload_cross_side', [lx - 40.4, boxTop - 20, 0], [0, Math.PI / 2, 0]);
  root.add(pay);

  // ---- simple, tidy wiring bundles
  const wiring = group('wiring');
  arms.forEach((a, i) => {
    const d = new THREE.Vector3(a.ax, 0, a.az).normalize();
    const p = (r: number, y: number, side: number): V3 => [d.x * r - d.z * side, y, d.z * r + d.x * side];
    wiring.add(tube(`wire_esc${i + 1}_pos`, [p(96, PLATE_T - 4, -3), p(72, PLATE_T - 2, -3), p(54, PLATE_T + 0.8, -5)], 1.2, M.leadRed()));
    wiring.add(tube(`wire_esc${i + 1}_neg`, [p(96, PLATE_T - 4, 3), p(72, PLATE_T - 2, 3), p(54, PLATE_T + 0.8, 5)], 1.2, M.leadBlack()));
    wiring.add(tube(`wire_esc${i + 1}_motor`, [p(140, PLATE_T - 4, 0), p(185, PLATE_T + 2, 0), p(218, PLATE_T + ARM_TIP_H + 4, 0)], 1.3, M.leadBlack()));
  });
  wiring.add(tube('wire_gps', [[0, topY + 12, -55], [6, topY + 6, -42], [10, topY + 14, -30]], 1, M.leadBlack()));
  wiring.add(tube('wire_telemetry', [[45, topY + 4, -8], [30, topY + 8, -14], [20, topY + 14, -20]], 1, M.leadBlack()));
  wiring.add(tube('wire_receiver', [[-36, PLATE_T + 15, 5], [-30, topY + 2, 8], [-22, topY + 12, 10]], 1, M.leadBlack()));
  root.add(wiring);

  root.scale.setScalar(0.001);
  return root;
}

// =====================================================================================
// Scout drone: ducted cinewhoop, about 150 mm square, 70 mm inside-diameter ducts.
// y = 0 is the underside of the carbon plate. Front is +z.
// =====================================================================================
export function buildScout(): THREE.Group {
  const root = group('scout');
  root.userData.model = 'scout';
  const C = 38; // duct centre offset: four 76 mm ducts make ~152 mm overall
  const PT = 2.5;

  const frame = group('scout_frame', 'scout_frame', { explode: [0, 0, 0] });
  // carbon plate: centre square plus four arms out to the motor positions
  const plate = new THREE.Shape();
  const hw = 6.5; // half width of each arm
  const pts: [number, number][] = [];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const r = C * Math.SQRT2 + 9;
    const across = (s: number, rr: number): [number, number] => [ca * rr - sa * s, sa * rr + ca * s];
    pts.push(across(-hw, 24), across(-hw, r), across(hw, r), across(hw, 24));
  }
  plate.moveTo(...pts[0]);
  for (const p of pts.slice(1)) plate.lineTo(...p);
  plate.closePath();
  plate.holes.push(circlePath(0, 0, 5, true));
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    plate.holes.push(circlePath(Math.cos(a) * C * Math.SQRT2, Math.sin(a) * C * Math.SQRT2, 2.6, true));
  }
  const plateMesh = mesh('scout_plate', slab(plate, PT), M.carbon());
  plateMesh.userData.kind = 'carbon';
  frame.add(plateMesh);
  // ducts
  const ductProfile = [
    new THREE.Vector2(35, -4), new THREE.Vector2(37.5, -4), new THREE.Vector2(37.5, 12), new THREE.Vector2(39.5, 14),
    new THREE.Vector2(39.5, 15.5), new THREE.Vector2(35.5, 15.5), new THREE.Vector2(35, 13), new THREE.Vector2(35, -4),
  ];
  const ductGeo = new THREE.LatheGeometry(ductProfile, 48);
  const centres: [number, number][] = [[-C, C], [C, C], [-C, -C], [C, -C]];
  centres.forEach(([x, z], i) => {
    frame.add(mesh(`scout_duct_${i + 1}`, ductGeo, M.duct(), [x, 0, z]));
    // duct mounting tabs to the plate
    frame.add(mesh(`scout_duct_tab_${i + 1}`, box(10, 3, 10), M.duct(), [x * 0.55, PT + 1.5, z * 0.55]));
  });
  root.add(frame);

  // Betaflight quad X: 1 rear-right, 2 front-right, 3 rear-left, 4 front-left (props-in: 1 and 4 CW).
  const layout: { x: number; z: number; dir: 1 | -1 }[] = [
    { x: -C, z: -C, dir: -1 }, { x: -C, z: C, dir: 1 }, { x: C, z: -C, dir: 1 }, { x: C, z: C, dir: -1 },
  ];
  layout.forEach((m, i) => {
    const out: V3 = [Math.sign(m.x) * 25, 8, Math.sign(m.z) * 25];
    const mot = group(`scout_motor_${i + 1}`, 'scout_motors', { explode: out });
    mot.position.set(m.x, PT, m.z);
    mot.add(mesh(`scout_motor_${i + 1}_base`, cyl(7, 7, 3, 20), M.gremlin(), [0, 1.5, 0]));
    mot.add(mesh(`scout_motor_${i + 1}_bell`, cyl(7, 7, 7, 20), M.gremlin(), [0, 6.5, 0]));
    root.add(mot);
    const prop = group(`scout_prop_${i + 1}`, 'scout_motors', { explode: [Math.sign(m.x) * 35, 40, Math.sign(m.z) * 35], spin: m.dir, propRadius: 31.75 });
    prop.position.set(m.x, PT + 11, m.z);
    prop.rotation.y = i * 0.7;
    prop.add(mesh(`scout_prop_${i + 1}_blades`, propGeometry(63.5, 63.5, 3, m.dir, 4.5, 12), M.prop()));
    prop.add(mesh(`scout_prop_${i + 1}_hub`, cyl(4.5, 4.5, 5, 16), M.prop()));
    root.add(prop);
  });

  // GHF411 all-in-one flight controller, 32 x 32 mm, on standoffs
  const fc = group('scout_fc', 'scout_fc', { explode: [0, 30, 0], kind: 'electronics' });
  for (const [x, z] of [[-12.75, -12.75], [12.75, -12.75], [-12.75, 12.75], [12.75, 12.75]] as const) fc.add(mesh(`scout_fc_standoff_${x > 0 ? 'r' : 'l'}${z > 0 ? 'f' : 'b'}`, cyl(1.6, 1.6, 5, 10), M.blackMetal(), [x, PT + 2.5, z]));
  fc.add(mesh('scout_fc_board', box(32, 1.6, 32), M.pcb(), [0, PT + 5.8, 0]));
  fc.add(mesh('scout_fc_mcu', box(9, 1.2, 9), M.black(), [0, PT + 7.2, 0]));
  for (let k = 0; k < 4; k++) fc.add(mesh(`scout_fc_fet_${k}`, box(5, 1, 6), M.black(), [k < 2 ? -10 : 10, PT + 7.1, k % 2 ? 9 : -9]));
  root.add(fc);

  // R81 receiver with one antenna
  const rx = group('scout_rx', 'scout_rx', { explode: [-20, 45, -15], kind: 'electronics' });
  rx.add(mesh('scout_rx_body', box(10, 3, 12), M.black(), [-6, PT + 8.6, -10]));
  rx.add(tube('scout_rx_antenna', [[-6, PT + 9, -16], [-8, PT + 16, -26], [-10, PT + 32, -34]], 0.6, M.wire()));
  rx.add(mesh('scout_rx_antenna_tip', cyl(0.9, 0.9, 12, 8), M.wireTip(), [-10.5, PT + 38, -36.5], [-0.35, 0, 0]));
  root.add(rx);

  // FPV camera at the front, tilted up 15°
  const fpv = group('scout_fpv', 'scout_fpv', { explode: [0, 20, 40], kind: 'electronics' });
  const cam = group('scout_fpv_cam');
  cam.position.set(0, PT + 11, 18);
  cam.rotation.x = -0.2618; // 15° up
  cam.add(mesh('scout_fpv_body', box(14, 14, 12), M.black()));
  cam.add(mesh('scout_fpv_lens', cyl(4.5, 5, 7, 16), M.lens(), [0, 0, 9], [Math.PI / 2, 0, 0]));
  fpv.add(cam);
  fpv.add(mesh('scout_fpv_mount_l', box(2, 16, 10), M.duct(), [-8.5, PT + 8, 18]));
  fpv.add(mesh('scout_fpv_mount_r', box(2, 16, 10), M.duct(), [8.5, PT + 8, 18]));
  root.add(fpv);

  // XT30 battery lead at the rear
  const xt = group('scout_xt30', 'scout_xt30', { explode: [0, 10, -40] });
  xt.add(tube('scout_xt30_red', [[-1.5, PT + 6, -10], [-2, PT + 3, -22], [-2, PT + 2, -34]], 0.9, M.leadRed()));
  xt.add(tube('scout_xt30_black', [[1.5, PT + 6, -10], [2, PT + 3, -22], [2, PT + 2, -34]], 0.9, M.leadBlack()));
  xt.add(mesh('scout_xt30_plug', box(10, 5, 8), M.xt(), [0, PT + 2, -38]));
  root.add(xt);

  // LiDAR under the plate, facing down
  const lidar = group('scout_lidar', 'scout_lidar', { explode: [0, -40, 0], kind: 'electronics' });
  lidar.add(mesh('scout_lidar_body', box(25, 10, 15), M.black(), [0, -5, -6]));
  lidar.add(mesh('scout_lidar_eye_a', cyl(3, 3, 1, 14), M.lens(), [-6, -10.4, -6]));
  lidar.add(mesh('scout_lidar_eye_b', cyl(3, 3, 1, 14), M.lens(), [6, -10.4, -6]));
  root.add(lidar);

  root.scale.setScalar(0.001);
  return root;
}
