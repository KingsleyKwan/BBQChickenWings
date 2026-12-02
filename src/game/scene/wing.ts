import * as THREE from "three";

/**
 * Anatomically accurate 3D 雞中翼 ("Wing Flat" / Mid-joint chicken wing).
 * Modeled after real raw chicken mid-wing proportions:
 * - Wide, flat rectangular-trapezoid silhouette (~5:1 width-to-thickness ratio, NOT a round sausage).
 * - Asymmetric ends: wider/thicker proximal end (drumette joint) tapering gently to the distal end (wing tip joint).
 * - Two distinct parallel bone cylinders (thick Ulna along leading edge, thinner Radius along trailing edge)
 *   with bulbous white cartilage knuckle tips at all 4 bone ends.
 * - Thin, recessed translucent-pink web of meat & skin stretched flat between the two bones.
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

const PALETTE: [number, number, number][] = [
  [0.87, 0.65, 0.54], // 0: raw chicken skin (warm fleshy pink-tan)
  [0.75, 0.36, 0.33], // 1: pink muscle visible through thin inter-bone web
  [0.90, 0.75, 0.44], // 2: yellowish fat along thick bone edge
  [0.94, 0.91, 0.84], // 3: ivory joint bone
  [0.45, 0.12, 0.10], // 4: dark red marrow
  [0.74, 0.36, 0.32], // 5: cut muscle cross-section
  [0.91, 0.88, 0.83], // 6: white-translucent joint cartilage knuckles
];

export function makeMidWingGeo(): THREE.BufferGeometry {
  const segU = 46; // along bone axis (X)
  const segV = 40; // around cross-section perimeter
  const halfLen = 0.145; // length along X (~0.29 total)

  const pos: number[] = [];
  const basePos: number[] = [];
  const col: number[] = [];
  const kind: number[] = [];
  const poreAttr: number[] = [];
  const idx: number[] = [];

  function evalSurface(u: number, theta: number) {
    // u in [0, 1]: u=0 is proximal end (drumette side, wider), u=1 is distal end (wing-tip side, narrower)
    const taperTrap = 1.12 - u * 0.24; // wider at u=0, slightly narrower at u=1

    // Subtle natural C-curve of a chicken mid-wing
    const bowZ = Math.sin(u * Math.PI) * 0.014;
    const bowY = Math.sin(u * Math.PI) * 0.004;

    // Flat rectangular-ish ends with rounded knuckle corners (high-order super-ellipse profile along u)
    const endRound = Math.pow(Math.sin(Math.pow(u, 0.92) * Math.PI), 0.24);
    // Wide flat wingette half-width (~0.064 -> total width ~0.128, much wider than thick!)
    const halfWidthZ = 0.064 * taperTrap * (0.28 + 0.72 * endRound);

    const c = Math.cos(theta); // -1 (thin trailing edge / Radius) .. +1 (thick leading edge / Ulna)
    const s = Math.sin(theta); // -1 (bottom/inner face) .. +1 (top/outer skin face)

    // Cross-section coordinate across width (Z)
    const z = c * halfWidthZ;

    // Normalized position across width: sgnZ in [-1, +1]
    const sgnZ = c;

    // === REAL WING FLAT CROSS-SECTION: TWO PARALLEL BONES + THIN RECESSED WEB BETWEEN ===
    // Ulna bone sits around sgnZ = +0.58 (thicker), Radius bone sits around sgnZ = -0.58 (thinner)
    const dUlna = Math.abs(sgnZ - 0.56);
    const dRadius = Math.abs(sgnZ + 0.56);

    // Knuckle flare at the 4 bone ends (u near 0.08 or 0.92)
    const endKnuckle =
      Math.exp(-Math.pow((u - 0.08) / 0.11, 2)) * 1.28 +
      Math.exp(-Math.pow((u - 0.92) / 0.11, 2)) * 1.24;
    const knuckleScale = 1 + endKnuckle * 0.28;

    // Thickness (Y) profile across Z:
    // - Thickest over the Ulna bone (0.0175)
    // - Moderately thick over the Radius bone (0.0135)
    // - VERY THIN flat web in the middle between the two bones (0.0052 -> total thickness ~1cm!)
    const ulnaHalfH = 0.0175 * taperTrap * knuckleScale * Math.exp(-(dUlna * dUlna) / 0.11);
    const radiusHalfH = 0.0135 * taperTrap * knuckleScale * Math.exp(-(dRadius * dRadius) / 0.095);
    const centerWebHalfH = 0.0048 * (0.6 + 0.4 * endRound);

    // Combine bone cylinders and thin central web
    let halfThickY = Math.max(centerWebHalfH, ulnaHalfH + radiusHalfH);
    // Smoothly taper outer edges (|c| -> 1) so the perimeter is rounded skin, not sharp
    const edgeRound = Math.pow(Math.max(0.04, 1 - Math.pow(Math.abs(c), 3.2)), 0.42);
    halfThickY *= edgeRound * (0.35 + 0.65 * endRound);

    // Slight top-vs-bottom asymmetry: top skin arches slightly over the bones, underside is flatter
    const sideAsym = s >= 0 ? 1.06 : 0.94;
    let y = s * halfThickY * sideAsym;

    // Subtle concave dip right in the middle of the web (sgnZ ~ 0)
    const webDip = Math.exp(-(sgnZ * sgnZ) / 0.08) * 0.0018 * Math.sin(u * Math.PI);
    y -= (s >= 0 ? 1 : -1) * webDip;

    // Chicken skin follicle bumps (visible pores over skin)
    const poreWave =
      Math.sin(u * 66 + Math.sin(theta * 4) * 1.1) *
      Math.cos(theta * 20 + u * 24);
    const bump = poreWave * 0.0005;
    y += s * bump;

    const x = (u - 0.5) * 2 * halfLen;

    // Material/color classification for instant visual clarity
    let k: number = KIND.skin;
    const isBoneEnd = u < 0.10 || u > 0.90;
    if (isBoneEnd && (dUlna < 0.24 || dRadius < 0.24)) {
      k = KIND.cart; // ivory-white cartilage/bone tips at all 4 corners
    } else if (Math.abs(sgnZ) < 0.30 && u > 0.12 && u < 0.88) {
      k = KIND.meat; // pink muscle showing through the thin central web between the two bones
    } else if (sgnZ > 0.68 && Math.abs(s) < 0.65) {
      k = KIND.fat;  // golden-yellow fat pad along the thick Ulna edge
    }

    return {
      x,
      y: y + bowY,
      z: z + bowZ,
      k,
      pore: poreWave,
    };
  }

  // 1. Main wingette surface
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const theta = v * Math.PI * 2;
      const pt = evalSurface(u, theta);
      pos.push(pt.x, pt.y, pt.z);
      basePos.push(pt.x, pt.y, pt.z);

      const p = PALETTE[pt.k];
      const poreShade = pt.k === KIND.skin || pt.k === KIND.fat ? 1 + pt.pore * 0.055 : 1;
      col.push(p[0] * poreShade, p[1] * poreShade, p[2] * poreShade);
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
      idx.push(a, b, d, b, c, d);
    }
  }

  // 2. Cut joint caps at both ends showing the wide flat cross-section & 2 separated bones
  const capEnds = [
    { u: 0, dir: -1 },
    { u: 1, dir: 1 },
  ];
  const radialRings = 5;

  for (const end of capEnds) {
    const taperTrap = 1.12 - end.u * 0.24;
    const bowZ = Math.sin(end.u * Math.PI) * 0.014;
    const bowY = Math.sin(end.u * Math.PI) * 0.004;
    const cx = (end.u - 0.5) * 2 * halfLen;

    const centerIdx = pos.length / 3;
    pos.push(cx + end.dir * 0.002, bowY, bowZ);
    basePos.push(cx + end.dir * 0.002, bowY, bowZ);
    col.push(...PALETTE[KIND.cut]);
    kind.push(KIND.cut);
    poreAttr.push(0);

    const startRingIdx = pos.length / 3;
    for (let ir = 1; ir <= radialRings; ir++) {
      const rFrac = ir / radialRings;
      for (let iv = 0; iv <= segV; iv++) {
        const theta = (iv / segV) * Math.PI * 2;
        const edge = evalSurface(end.u, theta);
        const dome = Math.cos(rFrac * Math.PI * 0.5) * 0.004;
        const px = cx + end.dir * dome;
        const py = bowY + (edge.y - bowY) * rFrac;
        const pz = bowZ + (edge.z - bowZ) * rFrac;

        const relZ = pz - bowZ;
        const relY = py - bowY;
        const boneZ1 = 0.022 * taperTrap;
        const boneZ2 = -0.022 * taperTrap;
        const dBone1 = Math.hypot(relZ - boneZ1, relY);
        const dBone2 = Math.hypot(relZ - boneZ2, relY);

        let k: number = KIND.cut;
        if (dBone1 < 0.004 || dBone2 < 0.0035) {
          k = KIND.marrow;
        } else if (dBone1 < 0.009 || dBone2 < 0.0075) {
          k = KIND.bone;
        } else if (rFrac > 0.78) {
          k = KIND.cart;
        }

        pos.push(px, py, pz);
        basePos.push(px, py, pz);
        col.push(...PALETTE[k]);
        kind.push(k);
        poreAttr.push(0);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      const p1 = startRingIdx + iv;
      const p2 = startRingIdx + iv + 1;
      if (end.dir > 0) idx.push(centerIdx, p2, p1);
      else idx.push(centerIdx, p1, p2);
    }

    for (let ir = 0; ir < radialRings - 1; ir++) {
      const r0 = startRingIdx + ir * ringStride;
      const r1 = startRingIdx + (ir + 1) * ringStride;
      for (let iv = 0; iv < segV; iv++) {
        const a = r0 + iv;
        const b = r1 + iv;
        const c = r1 + iv + 1;
        const d = r0 + iv + 1;
        if (end.dir > 0) idx.push(a, d, b, b, d, c);
        else idx.push(a, b, d, b, c, d);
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
    sharedGlazeGeo.scale(1.02, 1.04, 1.02);
  }
  return sharedGlazeGeo;
}

function organicWingMat(opts?: { roughness?: number }) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts?.roughness ?? 0.68, // matte-moist chicken skin, no blown-out white glare
    metalness: 0.01,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0x240c06),
    emissiveIntensity: 0.04,
  });
}

export function assembleMidWing(opts?: { uniqueGeo?: boolean }): THREE.Group {
  const grp = new THREE.Group();
  const geo = opts?.uniqueGeo ? meatGeo().clone() : meatGeo();
  const meat = new THREE.Mesh(geo, organicWingMat());
  meat.name = "meat";
  grp.add(meat);

  const glazeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc97414,
    roughness: 0.14,
    metalness: 0.04,
    transmission: 0.25,
    thickness: 0.02,
    transparent: true,
    opacity: 0,
    emissive: 0x3a1400,
    emissiveIntensity: 0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    side: THREE.FrontSide,
    depthWrite: false,
    vertexColors: true,
  });
  const glaze = new THREE.Mesh(opts?.uniqueGeo ? glazeGeo().clone() : glazeGeo(), glazeMat);
  glaze.name = "glaze";
  glaze.visible = false;
  grp.add(glaze);

  // Skewer targets aligned with the thin central meat web between the two bones
  const tA = new THREE.Object3D();
  tA.name = "targetA";
  tA.position.set(-0.028, 0.008, 0.0);
  grp.add(tA);

  const tB = new THREE.Object3D();
  tB.name = "targetB";
  tB.position.set(0.028, 0.008, 0.0);
  grp.add(tB);

  return grp;
}

export function assemblePileWing(marinated = false): THREE.Group {
  const grp = new THREE.Group();
  const geo = meatGeo();
  const mat = new THREE.MeshStandardMaterial({
    color: marinated ? new THREE.Color(0x8c4724) : new THREE.Color(0xe6ab94),
    roughness: marinated ? 0.28 : 0.62,
    side: THREE.DoubleSide,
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
  const t1 = THREE.MathUtils.clamp(cook / 0.35, 0, 1);
  let r = THREE.MathUtils.lerp(base[0], 0.90, t1);
  let g = THREE.MathUtils.lerp(base[1], 0.80, t1);
  let b = THREE.MathUtils.lerp(base[2], 0.64, t1);

  const t2 = THREE.MathUtils.clamp((cook - 0.35) / 0.5, 0, 1);
  const goldBoost = THREE.MathUtils.clamp(t2 + honey * 0.32 * t1, 0, 1);
  const goldR = 0.82 + honey * 0.06;
  const goldG = 0.44 + honey * 0.04;
  const goldB = 0.12;

  r = THREE.MathUtils.lerp(r, goldR, goldBoost);
  g = THREE.MathUtils.lerp(g, goldG, goldBoost);
  b = THREE.MathUtils.lerp(b, goldB, goldBoost);

  const poreShade = 1 + pore * (0.055 - t2 * 0.065);
  r *= poreShade;
  g *= poreShade;
  b *= poreShade;

  if (char > 0.01) {
    const c1 = THREE.MathUtils.clamp(char / 0.45, 0, 1);
    const c2 = THREE.MathUtils.clamp((char - 0.45) / 0.55, 0, 1);

    r = THREE.MathUtils.lerp(r, 0.34, c1);
    g = THREE.MathUtils.lerp(g, 0.14, c1);
    b = THREE.MathUtils.lerp(b, 0.05, c1);

    r = THREE.MathUtils.lerp(r, 0.04, c2);
    g = THREE.MathUtils.lerp(g, 0.035, c2);
    b = THREE.MathUtils.lerp(b, 0.03, c2);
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

  const mat = mesh.material as THREE.MeshStandardMaterial;
  if (mat && "roughness" in mat) {
    const oilShine = THREE.MathUtils.clamp(heat * 0.55 + honey * 0.45, 0, 1);
    const burnMatte = THREE.MathUtils.clamp((char - 0.45) / 0.55, 0, 1);
    mat.roughness = THREE.MathUtils.lerp(0.68, 0.28, oilShine) + burnMatte * 0.65;
  }

  for (let i = 0; i < pos.count; i++) {
    const bx = basePos.getX(i);
    const by = basePos.getY(i);
    const bz = basePos.getZ(i);

    const k = kinds ? Math.round(kinds.getX(i)) : KIND.skin;
    const pore = pores ? pores.getX(i) : 0;
    const pal = PALETTE[k] ?? PALETTE[KIND.skin];

    const faceBlend = THREE.MathUtils.smoothstep(by, -0.012, 0.012);
    const localFace = THREE.MathUtils.lerp(faceB, faceA, faceBlend);

    const isBoneOrCart = k === KIND.bone || k === KIND.marrow || k === KIND.cart;
    const cookable = isBoneOrCart ? 0.16 : 1.0;

    const edgeFactor = 1 + Math.abs(bx) * 1.1;
    const localCook = THREE.MathUtils.clamp((heat * 0.48 + localFace * 0.58) * cookable * edgeFactor, 0, 1);
    const localChar = THREE.MathUtils.clamp(char * (0.65 + localFace * 0.55) * cookable * edgeFactor, 0, 1);

    if (!isBoneOrCart) {
      const plumpCurve = Math.sin(Math.min(1, localCook * 1.15) * Math.PI);
      const shrinkBurn = Math.max(0, localChar - 0.55) * 0.22;
      const bubble =
        k === KIND.skin && localCook > 0.45 && localChar < 0.7
          ? Math.max(0, Math.sin(bx * 140 + bz * 160 + by * 120)) * 0.025 * localCook
          : 0;

      const scaleYZ = 1 + plumpCurve * 0.10 - shrinkBurn + bubble;
      const scaleX = 1 - localCook * 0.025 - shrinkBurn * 0.4;

      pos.setXYZ(i, bx * scaleX, by * scaleYZ, bz * scaleYZ);
    }

    let [r, gch, b] = evalCookColor(pal, localCook, localChar, honey, pore);

    if (k === KIND.marrow) {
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
