import * as THREE from "three";

/**
 * High-detail organic 雞中翼 (Mid-joint chicken wing / Wingette).
 * Features anatomical dual-bone contour (ulna & radius), plump leading meat edge,
 * thinner trailing skin edge, cut-end cartilage/marrow details, and thermal swelling.
 */

export const VOX = 0.014;

const KIND = {
  skin: 0,
  meat: 1,
  fat: 2,
  bone: 3,
  marrow: 4,
  cut: 5,
  cart: 6,
} as const;

/** Raw palette */
const PALETTE: [number, number, number][] = [
  [0.96, 0.83, 0.74], // 0: raw chicken skin (warm pinkish-cream)
  [0.91, 0.56, 0.48], // 1: raw meat
  [0.95, 0.82, 0.48], // 2: subcutaneous fat
  [0.94, 0.91, 0.84], // 3: bone
  [0.48, 0.16, 0.14], // 4: marrow
  [0.88, 0.54, 0.48], // 5: cut muscle cross-section
  [0.92, 0.89, 0.85], // 6: joint cartilage
];

function hash2(a: number, b: number) {
  return ((Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0) / 4294967295;
}

/**
 * Generates a high-resolution organic mid-wing BufferGeometry with base positions
 * stored so paintMidWing() can dynamically swell/shrink vertices as it cooks.
 */
export function makeMidWingGeo(): THREE.BufferGeometry {
  const segU = 38; // along bone length (X)
  const segV = 28; // around cross-section perimeter
  const halfLen = 0.168; // ~24 * VOX / 2

  const pos: number[] = [];
  const basePos: number[] = [];
  const col: number[] = [];
  const kind: number[] = [];
  const poreAttr: number[] = [];
  const idx: number[] = [];

  // Helper to evaluate surface point & material kind at (u in [0,1], theta in [0, 2PI))
  function evalSurface(u: number, theta: number) {
    // Organic longitudinal curve (slight natural bow)
    const bowZ = Math.sin(u * Math.PI) * 0.016 - Math.pow(u - 0.5, 2) * 0.012;
    const bowY = Math.sin(u * Math.PI) * 0.008;

    // Width (Z) envelope: flared knuckle joints at ends (u~0, u~1), fuller belly in middle
    const endFlare = Math.pow(Math.cos(u * Math.PI), 6) * 0.016;
    const belly = Math.sin(Math.PI * Math.pow(u, 0.88)) * 0.036;
    const halfWidthZ = 0.056 + belly + endFlare;

    // Thickness (Y) envelope: plump in center, slightly thicker at joints
    const halfThickY = 0.025 + Math.sin(Math.PI * u) * 0.014 + endFlare * 0.45;

    const c = Math.cos(theta); // -1 (trailing thin edge) to +1 (leading thick meat edge)
    const s = Math.sin(theta); // -1 (bottom/bone side) to +1 (top/plump skin side)

    // Asymmetry: leading edge (c > 0) is rounder & meatier; trailing edge (c < 0) tapers flatter
    const zScale = c >= 0 ? halfWidthZ * 1.06 : halfWidthZ * 0.94;
    let z = c * zScale;

    // Taper thickness toward trailing edge
    const edgeTaper = c < 0 ? 1 - 0.36 * Math.pow(-c, 1.5) : 1 + 0.12 * Math.pow(c, 1.2);
    let y = s * halfThickY * edgeTaper;

    // Anatomical dual-bone contour (Ulna at z ~ +0.032, Radius at z ~ -0.026)
    // Creates realistic subtle ridges along the bones and a slight valley between them
    const distUlna = Math.abs(z - halfWidthZ * 0.48);
    const distRadius = Math.abs(z + halfWidthZ * 0.42);
    const ridgeUlna = Math.exp(-(distUlna * distUlna) / 0.00028) * 0.0048;
    const ridgeRadius = Math.exp(-(distRadius * distRadius) / 0.00022) * 0.0038;
    const midGroove = Math.exp(-(z * z) / 0.00035) * 0.0028 * Math.sin(Math.PI * u);

    y += Math.sign(s || 1) * (ridgeUlna + ridgeRadius - midGroove);

    // Subtle organic chicken skin follicle bumps (pores)
    const pore =
      Math.sin(u * 68 + Math.sin(theta * 5) * 1.4) *
      Math.cos(theta * 14 + u * 22) *
      0.00065;
    const nx = 0;
    const ny = s;
    const nz = c;
    y += ny * pore;
    z += nz * pore;

    const x = (u - 0.5) * 2 * halfLen;

    // Determine skin vs subcutaneous fat tint
    let k: number = KIND.skin;
    if (c > 0.45 && Math.abs(s) < 0.55) {
      k = KIND.fat;
    }

    return {
      x,
      y: y + bowY,
      z: z + bowZ,
      k,
      pore: pore * 800,
    };
  }

  // 1. Main body tube rings
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const theta = v * Math.PI * 2;
      const pt = evalSurface(u, theta);
      pos.push(pt.x, pt.y, pt.z);
      basePos.push(pt.x, pt.y, pt.z);
      const p = PALETTE[pt.k];
      col.push(p[0], p[1], p[2]);
      kind.push(pt.k);
      poreAttr.push(pt.pore);
    }
  }

  const ringStride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * ringStride + iv;
      const b = (iu + 1) * ringStride + iv;
      const c = (iu + 1) * ringStride + (iv + 1);
      const d = iu * ringStride + (iv + 1);
      idx.push(a, d, b, b, d, c);
    }
  }

  // 2. Cut ends (u = 0 and u = 1) with exposed muscle, cartilage rim, two bones & marrow
  const capEnds = [
    { u: 0, dir: -1 },
    { u: 1, dir: 1 },
  ];
  const radialRings = 5;

  for (const end of capEnds) {
    const bowZ = Math.sin(end.u * Math.PI) * 0.016 - Math.pow(end.u - 0.5, 2) * 0.012;
    const bowY = Math.sin(end.u * Math.PI) * 0.008;
    const cx = (end.u - 0.5) * 2 * halfLen;

    const centerIdx = pos.length / 3;
    pos.push(cx, bowY, bowZ);
    basePos.push(cx, bowY, bowZ);
    col.push(...PALETTE[KIND.cut]);
    kind.push(KIND.cut);
    poreAttr.push(0);

    const startRingIdx = pos.length / 3;
    for (let ir = 1; ir <= radialRings; ir++) {
      const rFrac = ir / radialRings;
      for (let iv = 0; iv <= segV; iv++) {
        const theta = (iv / segV) * Math.PI * 2;
        const edge = evalSurface(end.u, theta);
        const px = cx + end.dir * (1 - rFrac * 0.7) * 0.002; // slight organic bulge on cut meat
        const py = bowY + (edge.y - bowY) * rFrac;
        const pz = bowZ + (edge.z - bowZ) * rFrac;

        // Classify cut cross-section features (two bones + marrow + cartilage edge)
        const relZ = pz - bowZ;
        const relY = py - bowY;
        const dBone1 = Math.hypot(relZ - 0.032, relY + 0.002);
        const dBone2 = Math.hypot(relZ + 0.028, relY + 0.002);

        let k: number = KIND.cut;
        if (dBone1 < 0.0055 || dBone2 < 0.0045) {
          k = KIND.marrow;
        } else if (dBone1 < 0.0125 || dBone2 < 0.0105) {
          k = KIND.bone;
        } else if (rFrac > 0.84) {
          k = KIND.cart;
        }

        pos.push(px, py, pz);
        basePos.push(px, py, pz);
        col.push(...PALETTE[k]);
        kind.push(k);
        poreAttr.push(0);
      }
    }

    // Center fan triangles
    for (let iv = 0; iv < segV; iv++) {
      const p1 = startRingIdx + iv;
      const p2 = startRingIdx + iv + 1;
      if (end.dir > 0) idx.push(centerIdx, p1, p2);
      else idx.push(centerIdx, p2, p1);
    }

    // Concentric rings
    for (let ir = 0; ir < radialRings - 1; ir++) {
      const r0 = startRingIdx + ir * ringStride;
      const r1 = startRingIdx + (ir + 1) * ringStride;
      for (let iv = 0; iv < segV; iv++) {
        const a = r0 + iv;
        const b = r1 + iv;
        const c = r1 + iv + 1;
        const d = r0 + iv + 1;
        if (end.dir > 0) idx.push(a, b, d, b, c, d);
        else idx.push(a, d, b, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("basePosition", new THREE.Float32BufferAttribute(basePos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 1));
  geo.setAttribute("pore", new THREE.Float32BufferAttribute(poreAttr, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

let sharedMeatGeo: THREE.BufferGeometry | null = null;
let sharedGlazeGeo: THREE.BufferGeometry | null = null;

function meatGeo() {
  if (!sharedMeatGeo) sharedMeatGeo = makeMidWingGeo();
  return sharedMeatGeo;
}

function glazeGeo() {
  if (!sharedGlazeGeo) {
    sharedGlazeGeo = meatGeo().clone();
    sharedGlazeGeo.scale(1.028, 1.045, 1.028);
  }
  return sharedGlazeGeo;
}

function organicWingMat(opts?: { roughness?: number }) {
  return new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: opts?.roughness ?? 0.42, // raw chicken skin has a moist sheen
    metalness: 0.02,
    clearcoat: 0.35, // moist surface / rendered chicken oil
    clearcoatRoughness: 0.28,
    sheen: 0.25,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xffd6c2),
    emissive: new THREE.Color(0x2a140c),
    emissiveIntensity: 0.04,
  });
}

export function assembleMidWing(opts?: { uniqueGeo?: boolean }): THREE.Group {
  const grp = new THREE.Group();
  const geo = opts?.uniqueGeo ? meatGeo().clone() : meatGeo();
  const meat = new THREE.Mesh(geo, organicWingMat());
  meat.name = "meat";
  meat.castShadow = true;
  meat.receiveShadow = true;
  grp.add(meat);

  const glazeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd98218,
    roughness: 0.1,
    metalness: 0.05,
    transmission: 0.28,
    thickness: 0.02,
    transparent: true,
    opacity: 0,
    emissive: 0x451a00,
    emissiveIntensity: 0,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    side: THREE.FrontSide,
    depthWrite: false,
    vertexColors: true,
  });
  const glaze = new THREE.Mesh(opts?.uniqueGeo ? glazeGeo().clone() : glazeGeo(), glazeMat);
  glaze.name = "glaze";
  glaze.visible = false;
  grp.add(glaze);

  // Skewer targets aligned cleanly with the two inter-bone meat zones
  const tA = new THREE.Object3D();
  tA.name = "targetA";
  tA.position.set(0, 0.028, 0.034);
  grp.add(tA);

  const tB = new THREE.Object3D();
  tB.name = "targetB";
  tB.position.set(0, 0.028, -0.032);
  grp.add(tB);

  return grp;
}

/** Organic mini mid-wings piled inside the supermarket bag. */
export function assemblePileWing(marinated = false): THREE.Group {
  const grp = new THREE.Group();
  const geo = meatGeo();
  const mat = new THREE.MeshPhysicalMaterial({
    color: marinated ? new THREE.Color(0x8c4724) : new THREE.Color(0xf5cbb8),
    roughness: marinated ? 0.22 : 0.38,
    clearcoat: marinated ? 0.85 : 0.4,
    clearcoatRoughness: 0.15,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "meat";
  mesh.scale.set(0.46, 0.46, 0.46);
  grp.add(mesh);
  return grp;
}

/** Smooth 5-stage BBQ cooking color ramp: Raw Pink -> Cooked Cream -> Golden Maillard -> Deep Roast -> Charred Black */
function evalCookColor(
  base: [number, number, number],
  cook: number,
  char: number,
  honey: number,
  pore: number,
): [number, number, number] {
  // Stage 1 (0 -> 0.35): Raw pinkish translucent -> opaque cooked pale cream
  const t1 = THREE.MathUtils.clamp(cook / 0.35, 0, 1);
  let r = THREE.MathUtils.lerp(base[0], 0.95, t1);
  let g = THREE.MathUtils.lerp(base[1], 0.88, t1);
  let b = THREE.MathUtils.lerp(base[2], 0.74, t1);

  // Stage 2 (0.35 -> 0.85): Maillard reaction -> rich golden-amber BBQ skin
  const t2 = THREE.MathUtils.clamp((cook - 0.35) / 0.5, 0, 1);
  // Honey accelerates golden caramelization
  const goldBoost = THREE.MathUtils.clamp(t2 + honey * 0.32 * t1, 0, 1);
  const goldR = 0.86 + honey * 0.06;
  const goldG = 0.5 + honey * 0.04;
  const goldB = 0.16;

  r = THREE.MathUtils.lerp(r, goldR, goldBoost);
  g = THREE.MathUtils.lerp(g, goldG, goldBoost);
  b = THREE.MathUtils.lerp(b, goldB, goldBoost);

  // Pore micro-browning (chicken skin follicles brown slightly faster)
  if (pore > 0 && cook > 0.25) {
    const poreBrown = pore * 0.08 * t2;
    r -= poreBrown * 0.4;
    g -= poreBrown * 0.7;
    b -= poreBrown * 0.9;
  }

  // Stage 3 (char 0 -> 1): Deep mahogany -> blistered charcoal black
  if (char > 0.01) {
    const c1 = THREE.MathUtils.clamp(char / 0.45, 0, 1);
    const c2 = THREE.MathUtils.clamp((char - 0.45) / 0.55, 0, 1);

    // Deep mahogany brown
    r = THREE.MathUtils.lerp(r, 0.38, c1);
    g = THREE.MathUtils.lerp(g, 0.16, c1);
    b = THREE.MathUtils.lerp(b, 0.06, c1);

    // Burnt charcoal black
    r = THREE.MathUtils.lerp(r, 0.045, c2);
    g = THREE.MathUtils.lerp(g, 0.038, c2);
    b = THREE.MathUtils.lerp(b, 0.035, c2);
  }

  return [r, g, b];
}

export function paintMidWing(
  mesh: THREE.Mesh,
  heat: number,
  char: number,
  honey: number,
  faceA: number,
  faceB: number,
  innerShade = 0,
  innerSign = 0,
) {
  const g = mesh.geometry as THREE.BufferGeometry;
  const pos = g.attributes.position as THREE.BufferAttribute;
  let basePos = g.attributes.basePosition as THREE.BufferAttribute | undefined;
  if (!basePos) {
    basePos = pos.clone();
    g.setAttribute("basePosition", basePos);
  }

  const kinds = g.attributes.kind as THREE.BufferAttribute | undefined;
  const pores = g.attributes.pore as THREE.BufferAttribute | undefined;
  let col = g.attributes.color as THREE.BufferAttribute;
  if (!col) {
    col = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    g.setAttribute("color", col);
  }

  // Adjust material glossiness dynamically (rendered fat & honey glaze make cooked skin glossy, burnt char turns matte)
  const mat = mesh.material as THREE.MeshPhysicalMaterial;
  if (mat && "roughness" in mat) {
    const oilShine = THREE.MathUtils.clamp(heat * 0.6 + honey * 0.5, 0, 1);
    const burnMatte = THREE.MathUtils.clamp((char - 0.45) / 0.55, 0, 1);
    mat.roughness = THREE.MathUtils.lerp(0.42, 0.18, oilShine) + burnMatte * 0.72;
    mat.clearcoat = Math.max(0, THREE.MathUtils.lerp(0.35, 0.9, oilShine) * (1 - burnMatte));
  }

  for (let i = 0; i < pos.count; i++) {
    const bx = basePos.getX(i);
    const by = basePos.getY(i);
    const bz = basePos.getZ(i);

    const k = kinds ? Math.round(kinds.getX(i)) : KIND.skin;
    const pore = pores ? pores.getX(i) : 0;
    const pal = PALETTE[k] ?? PALETTE[KIND.skin];

    // Smooth blend between top faceA and bottom faceB
    const faceBlend = THREE.MathUtils.smoothstep(by, -0.022, 0.022);
    const localFace = THREE.MathUtils.lerp(faceB, faceA, faceBlend);

    const isBoneOrCart = k === KIND.bone || k === KIND.marrow || k === KIND.cart;
    const cookable = isBoneOrCart ? 0.18 : 1.0;

    // Slight edge/tip faster browning
    const edgeFactor = 1 + Math.abs(bx) * 1.1;
    const localCook = THREE.MathUtils.clamp((heat * 0.48 + localFace * 0.58) * cookable * edgeFactor, 0, 1);
    const localChar = THREE.MathUtils.clamp(char * (0.65 + localFace * 0.55) * cookable * edgeFactor, 0, 1);

    // Thermal swelling & shrinking (meat plumps up when juicy & cooked, shrinks when over-charred)
    if (!isBoneOrCart) {
      const plumpCurve = Math.sin(Math.min(1, localCook * 1.15) * Math.PI); // peaks around 45%-65% cooked
      const shrinkBurn = Math.max(0, localChar - 0.55) * 0.22;
      // Oil bubbles appear on skin at medium-high heat
      const bubble =
        k === KIND.skin && localCook > 0.45 && localChar < 0.7
          ? Math.max(0, Math.sin(bx * 140 + bz * 160 + by * 120)) * 0.028 * localCook
          : 0;

      const scaleYZ = 1 + plumpCurve * 0.085 - shrinkBurn + bubble;
      const scaleX = 1 - localCook * 0.025 - shrinkBurn * 0.4; // meat fibers contract slightly lengthwise

      pos.setXYZ(i, bx * scaleX, by * scaleYZ, bz * scaleYZ);
    }

    let [r, gch, b] = evalCookColor(pal, localCook, localChar, honey, pore);

    if (k === KIND.marrow) {
      // Marrow darkens to rich roasted brown
      const mDark = 1 - localCook * 0.45 - localChar * 0.4;
      r = pal[0] * mDark;
      gch = pal[1] * mDark;
      b = pal[2] * mDark;
    }

    if (innerShade > 0.01 && innerSign !== 0) {
      const t = THREE.MathUtils.clamp((bx * innerSign) / 0.09 + 0.35, 0, 1);
      const sh = innerShade * t * t;
      r *= 1 - sh * 0.5;
      gch *= 1 - sh * 0.45;
      b *= 1 - sh * 0.35;
    }

    col.setXYZ(i, Math.max(0.03, r), Math.max(0.02, gch), Math.max(0.015, b));
  }

  pos.needsUpdate = true;
  col.needsUpdate = true;
}
