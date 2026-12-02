import * as THREE from "three";

/**
 * High-recognition 3D 雞中翼 (Mid-joint chicken wing / Wingette).
 * Sculpted for instant first-glance recognition:
 * 1. Classic mid-wing silhouette: bulbous knuckle ends (cartilage/bone tips) with a slightly waisted mid-section.
 * 2. Prominent dual parallel bone ridges (thick Ulna + thinner Radius) separated by a deep central meat valley
 *    (where the 2-prong BBQ fork pierces).
 * 3. Asymmetric cross-section: plump meaty leading edge vs. thin, slightly curved trailing skin flap.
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
  [0.88, 0.67, 0.56], // 0: raw chicken skin (warm fleshy pink-cream)
  [0.76, 0.34, 0.30], // 1: raw muscle meat (visible in the central inter-bone groove)
  [0.91, 0.76, 0.42], // 2: yellowish subcutaneous fat along thick bone edge
  [0.95, 0.92, 0.84], // 3: white-ivory joint bone
  [0.44, 0.11, 0.09], // 4: dark crimson marrow at bone ends
  [0.74, 0.35, 0.31], // 5: cut muscle cross-section
  [0.90, 0.87, 0.82], // 6: translucent-white joint cartilage
];

export function makeMidWingGeo(): THREE.BufferGeometry {
  const segU = 44; // along bone axis (X)
  const segV = 36; // around cross-section
  const halfLen = 0.145; // compact, authentic mid-wing length-to-width ratio

  const pos: number[] = [];
  const basePos: number[] = [];
  const col: number[] = [];
  const kind: number[] = [];
  const poreAttr: number[] = [];
  const idx: number[] = [];

  function evalSurface(u: number, theta: number) {
    // u in [0, 1] from left joint to right joint
    // Classic slight C-curve of a chicken mid-wing
    const bowZ = Math.sin(u * Math.PI) * 0.016;
    const bowY = Math.sin(u * Math.PI) * 0.005;

    // Signature mid-wing width profile:
    // Bulging knuckles at u=0.08 & u=0.92, gentle waist in the middle, plump meat belly
    const endBulge =
      Math.exp(-Math.pow((u - 0.07) / 0.11, 2)) * 0.016 +
      Math.exp(-Math.pow((u - 0.93) / 0.11, 2)) * 0.016;
    const endTaper = Math.sin(Math.pow(u, 0.75) * Math.PI);
    const halfWidthZ = (0.048 + endBulge) * (0.62 + 0.38 * endTaper);

    // Thickness profile (Y): thicker over the two bones & knuckles, thinner in the middle valley
    const knuckleThick =
      Math.exp(-Math.pow((u - 0.06) / 0.10, 2)) * 0.010 +
      Math.exp(-Math.pow((u - 0.94) / 0.10, 2)) * 0.010;
    const baseThickY = (0.022 + knuckleThick) * (0.65 + 0.35 * endTaper);

    const c = Math.cos(theta); // -1 (thin skin edge) .. +1 (thick ulna bone edge)
    const s = Math.sin(theta); // -1 (inner/underside) .. +1 (outer/skin side)

    // Asymmetric width: thicker meaty front edge (c > 0), flatter thin skin flap at back (c < 0)
    const z = c >= 0 ? c * halfWidthZ * 1.06 : c * halfWidthZ * 0.94;

    // Taper thickness toward the trailing skin edge (c < 0) so it looks like real wing skin flap
    const flapTaper = c < 0 ? 1 - 0.48 * Math.pow(-c, 1.35) : 1 + 0.15 * Math.pow(c, 1.2);
    let y = s * baseThickY * flapTaper;

    // === SIGNATURE DUAL-BONE ANATOMY (Ulna + Radius + Deep Central Valley) ===
    const ulnaZ = halfWidthZ * 0.44;   // thicker main bone
    const radiusZ = -halfWidthZ * 0.36; // thinner secondary bone
    const valleyZ = halfWidthZ * 0.04;  // groove between the two bones

    const dUlna = Math.abs(z - ulnaZ);
    const dRadius = Math.abs(z - radiusZ);
    const dValley = Math.abs(z - valleyZ);

    // Prominent raised bone ridges running end-to-end
    const ulnaRidge = Math.exp(-(dUlna * dUlna) / 0.00024) * 0.0085;
    const radiusRidge = Math.exp(-(dRadius * dRadius) / 0.00018) * 0.0062;
    // Deep concave groove between the two bones (crucial for instant visual recognition!)
    const interBoneGroove =
      Math.exp(-(dValley * dValley) / 0.00028) * 0.0078 * Math.sin(u * Math.PI);

    const signY = s >= 0 ? 1 : -1;
    // Top side has deep valley + dual ridges; bottom side is slightly flatter with dual ridges
    const grooveFactor = s >= 0 ? 1.0 : 0.65;
    y += signY * (ulnaRidge + radiusRidge - interBoneGroove * grooveFactor);

    // Subtle skin follicle bumps (chicken skin pores)
    const poreWave =
      Math.sin(u * 68 + Math.sin(theta * 4) * 1.2) *
      Math.cos(theta * 18 + u * 22);
    const bump = poreWave * 0.00065;
    y += s * bump;

    const x = (u - 0.5) * 2 * halfLen;

    // Color/material region mapping for strong visual readability
    let k: number = KIND.skin;
    const nearEnd = u < 0.075 || u > 0.925;
    if (nearEnd && (dUlna < 0.015 || dRadius < 0.013)) {
      k = KIND.cart; // white cartilage/bone tips peeking at both ends
    } else if (dValley < halfWidthZ * 0.24 && u > 0.12 && u < 0.88) {
      k = KIND.meat; // pinkish meat tone inside the central valley between the two bones
    } else if (c > 0.45 && Math.abs(s) < 0.55) {
      k = KIND.fat;  // warm yellowish fat pad along the thick meaty edge
    }

    return {
      x,
      y: y + bowY,
      z: z + bowZ,
      k,
      pore: poreWave,
    };
  }

  // 1. Main body surface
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

  // 2. Cut joint caps at both ends showing the 2 distinct circular bone cross-sections + red marrow
  const capEnds = [
    { u: 0, dir: -1 },
    { u: 1, dir: 1 },
  ];
  const radialRings = 6;

  for (const end of capEnds) {
    const bowZ = Math.sin(end.u * Math.PI) * 0.016;
    const bowY = Math.sin(end.u * Math.PI) * 0.005;
    const cx = (end.u - 0.5) * 2 * halfLen;

    const centerIdx = pos.length / 3;
    pos.push(cx + end.dir * 0.003, bowY, bowZ);
    basePos.push(cx + end.dir * 0.003, bowY, bowZ);
    col.push(...PALETTE[KIND.cut]);
    kind.push(KIND.cut);
    poreAttr.push(0);

    const startRingIdx = pos.length / 3;
    for (let ir = 1; ir <= radialRings; ir++) {
      const rFrac = ir / radialRings;
      for (let iv = 0; iv <= segV; iv++) {
        const theta = (iv / segV) * Math.PI * 2;
        const edge = evalSurface(end.u, theta);
        // Slightly domed knuckle cap
        const dome = Math.cos(rFrac * Math.PI * 0.5) * 0.005;
        const px = cx + end.dir * dome;
        const py = bowY + (edge.y - bowY) * rFrac;
        const pz = bowZ + (edge.z - bowZ) * rFrac;

        const relZ = pz - bowZ;
        const relY = py - bowY;
        // Two clear bone cross-sections matching the Ulna and Radius ridges
        const dBone1 = Math.hypot(relZ - 0.016, relY);
        const dBone2 = Math.hypot(relZ + 0.013, relY);

        let k: number = KIND.cut;
        if (dBone1 < 0.0055 || dBone2 < 0.0045) {
          k = KIND.marrow;
        } else if (dBone1 < 0.012 || dBone2 < 0.010) {
          k = KIND.bone;
        } else if (rFrac > 0.80) {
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
    sharedGlazeGeo.scale(1.022, 1.035, 1.022);
  }
  return sharedGlazeGeo;
}

function organicWingMat(opts?: { roughness?: number }) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts?.roughness ?? 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0x260e08),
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

  // Skewer targets aligned cleanly with the two inter-bone meat zones
  const tA = new THREE.Object3D();
  tA.name = "targetA";
  tA.position.set(0, 0.022, 0.024);
  grp.add(tA);

  const tB = new THREE.Object3D();
  tB.name = "targetB";
  tB.position.set(0, 0.022, -0.022);
  grp.add(tB);

  return grp;
}

export function assemblePileWing(marinated = false): THREE.Group {
  const grp = new THREE.Group();
  const geo = meatGeo();
  const mat = new THREE.MeshStandardMaterial({
    color: marinated ? new THREE.Color(0x8c4724) : new THREE.Color(0xe6ab94),
    roughness: marinated ? 0.28 : 0.55,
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
    const oilShine = THREE.MathUtils.clamp(heat * 0.6 + honey * 0.5, 0, 1);
    const burnMatte = THREE.MathUtils.clamp((char - 0.45) / 0.55, 0, 1);
    mat.roughness = THREE.MathUtils.lerp(0.62, 0.24, oilShine) + burnMatte * 0.68;
  }

  for (let i = 0; i < pos.count; i++) {
    const bx = basePos.getX(i);
    const by = basePos.getY(i);
    const bz = basePos.getZ(i);

    const k = kinds ? Math.round(kinds.getX(i)) : KIND.skin;
    const pore = pores ? pores.getX(i) : 0;
    const pal = PALETTE[k] ?? PALETTE[KIND.skin];

    const faceBlend = THREE.MathUtils.smoothstep(by, -0.020, 0.020);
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
          ? Math.max(0, Math.sin(bx * 140 + bz * 160 + by * 120)) * 0.028 * localCook
          : 0;

      const scaleYZ = 1 + plumpCurve * 0.085 - shrinkBurn + bubble;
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
