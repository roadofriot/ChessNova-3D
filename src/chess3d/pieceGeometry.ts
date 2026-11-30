import * as THREE from 'three';
import type { Color, PieceSymbol } from 'chess.js';

export interface PieceMaterialBundle {
  bodyWhite: THREE.Material;
  bodyBlack: THREE.Material;
  accentWhite: THREE.Material;
  accentBlack: THREE.Material;
  feltWhite: THREE.Material;
  feltBlack: THREE.Material;
  baseRimWhite: THREE.Material;
  baseRimBlack: THREE.Material;
}

export interface PieceGeometryCache {
  felt: THREE.CylinderGeometry;
  baseRim: THREE.TorusGeometry;
  pawnBody: THREE.LatheGeometry;
  pawnHead: THREE.SphereGeometry;
  pawnCollar: THREE.TorusGeometry;
  rookBody: THREE.LatheGeometry;
  rookCollar: THREE.TorusGeometry;
  rookMerlon: THREE.BoxGeometry;
  rookCap: THREE.CylinderGeometry;
  knightPedestal: THREE.LatheGeometry;
  knightCollar: THREE.TorusGeometry;
  knightHead: THREE.ExtrudeGeometry;
  knightMane: THREE.ExtrudeGeometry;
  knightEar: THREE.ConeGeometry;
  bishopBody: THREE.LatheGeometry;
  bishopCollar: THREE.TorusGeometry;
  bishopFinial: THREE.SphereGeometry;
  bishopMitreBand: THREE.BoxGeometry;
  queenBody: THREE.LatheGeometry;
  queenCollar: THREE.TorusGeometry;
  queenPearl: THREE.SphereGeometry;
  queenOrb: THREE.SphereGeometry;
  kingBody: THREE.LatheGeometry;
  kingCollar: THREE.TorusGeometry;
  kingCrownRing: THREE.TorusGeometry;
  kingCrossV: THREE.BoxGeometry;
  kingCrossH: THREE.BoxGeometry;
}

function makeLathe(pts: Array<[number, number]>, segments = 32): THREE.LatheGeometry {
  const vectors = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(vectors, segments);
  geo.computeVertexNormals();
  return geo;
}

function createKnightHeadGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.18, 0.0);
  s.bezierCurveTo(-0.22, 0.16, -0.23, 0.36, -0.17, 0.56);
  s.bezierCurveTo(-0.14, 0.68, -0.05, 0.78, 0.03, 0.80);
  s.lineTo(0.08, 0.72);
  s.bezierCurveTo(0.16, 0.67, 0.24, 0.57, 0.27, 0.47);
  s.bezierCurveTo(0.29, 0.41, 0.25, 0.36, 0.19, 0.37);
  s.lineTo(0.09, 0.42);
  s.bezierCurveTo(0.04, 0.36, 0.12, 0.25, 0.19, 0.14);
  s.bezierCurveTo(0.21, 0.08, 0.20, 0.02, 0.17, 0.0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.036,
    bevelSegments: 4,
    curveSegments: 18,
  });
  geo.translate(0, 0, -0.09);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createKnightManeGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.20, 0.06);
  s.bezierCurveTo(-0.27, 0.24, -0.27, 0.46, -0.20, 0.64);
  s.bezierCurveTo(-0.14, 0.75, -0.05, 0.82, 0.02, 0.83);
  s.lineTo(-0.02, 0.75);
  s.bezierCurveTo(-0.10, 0.68, -0.17, 0.50, -0.18, 0.28);
  s.lineTo(-0.15, 0.06);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.0275);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createPieceGeometryCache(): PieceGeometryCache {
  const felt = new THREE.CylinderGeometry(0.35, 0.36, 0.028, 32);
  const baseRim = new THREE.TorusGeometry(0.348, 0.026, 12, 32);
  baseRim.rotateX(Math.PI / 2);

  const pawnBody = makeLathe([
    [0.31, 0.02],
    [0.32, 0.06],
    [0.27, 0.13],
    [0.23, 0.18],
    [0.16, 0.28],
    [0.12, 0.48],
    [0.14, 0.57],
    [0.19, 0.61],
    [0.11, 0.66],
    [0.09, 0.71],
  ]);
  const pawnHead = new THREE.SphereGeometry(0.165, 28, 22);
  const pawnCollar = new THREE.TorusGeometry(0.165, 0.024, 12, 28);
  pawnCollar.rotateX(Math.PI / 2);

  const rookBody = makeLathe([
    [0.34, 0.02],
    [0.35, 0.07],
    [0.30, 0.15],
    [0.24, 0.22],
    [0.20, 0.34],
    [0.17, 0.74],
    [0.22, 0.84],
    [0.27, 0.89],
    [0.27, 1.03],
    [0.20, 1.03],
    [0.19, 0.94],
  ]);
  const rookCollar = new THREE.TorusGeometry(0.245, 0.024, 12, 28);
  rookCollar.rotateX(Math.PI / 2);
  const rookMerlon = new THREE.BoxGeometry(0.11, 0.12, 0.085);
  const rookCap = new THREE.CylinderGeometry(0.195, 0.195, 0.04, 24);

  const knightPedestal = makeLathe([
    [0.34, 0.02],
    [0.35, 0.07],
    [0.30, 0.15],
    [0.24, 0.23],
    [0.22, 0.31],
    [0.26, 0.36],
    [0.20, 0.41],
  ]);
  const knightCollar = new THREE.TorusGeometry(0.245, 0.025, 12, 28);
  knightCollar.rotateX(Math.PI / 2);
  const knightHead = createKnightHeadGeometry();
  const knightMane = createKnightManeGeometry();
  const knightEar = new THREE.ConeGeometry(0.036, 0.13, 10);

  const bishopBody = makeLathe([
    [0.35, 0.02],
    [0.36, 0.07],
    [0.30, 0.15],
    [0.24, 0.22],
    [0.17, 0.36],
    [0.13, 0.74],
    [0.21, 0.82],
    [0.14, 0.88],
    [0.20, 1.02],
    [0.19, 1.15],
    [0.11, 1.27],
    [0.03, 1.32],
  ]);
  const bishopCollar = new THREE.TorusGeometry(0.205, 0.025, 12, 28);
  bishopCollar.rotateX(Math.PI / 2);
  const bishopFinial = new THREE.SphereGeometry(0.068, 20, 16);
  const bishopMitreBand = new THREE.BoxGeometry(0.22, 0.028, 0.24);

  const queenBody = makeLathe([
    [0.38, 0.02],
    [0.39, 0.08],
    [0.33, 0.17],
    [0.26, 0.25],
    [0.19, 0.42],
    [0.14, 0.86],
    [0.24, 0.96],
    [0.16, 1.04],
    [0.21, 1.20],
    [0.27, 1.34],
    [0.23, 1.38],
    [0.15, 1.36],
    [0.04, 1.44],
  ]);
  const queenCollar = new THREE.TorusGeometry(0.235, 0.026, 12, 32);
  queenCollar.rotateX(Math.PI / 2);
  const queenPearl = new THREE.SphereGeometry(0.044, 14, 12);
  const queenOrb = new THREE.SphereGeometry(0.085, 20, 16);

  const kingBody = makeLathe([
    [0.40, 0.02],
    [0.41, 0.08],
    [0.35, 0.18],
    [0.27, 0.26],
    [0.20, 0.44],
    [0.15, 0.94],
    [0.26, 1.04],
    [0.18, 1.12],
    [0.22, 1.28],
    [0.27, 1.42],
    [0.21, 1.49],
    [0.08, 1.52],
  ]);
  const kingCollar = new THREE.TorusGeometry(0.255, 0.028, 12, 32);
  kingCollar.rotateX(Math.PI / 2);
  const kingCrownRing = new THREE.TorusGeometry(0.245, 0.022, 10, 32);
  kingCrownRing.rotateX(Math.PI / 2);
  const kingCrossV = new THREE.BoxGeometry(0.068, 0.25, 0.068);
  const kingCrossH = new THREE.BoxGeometry(0.20, 0.064, 0.068);

  return {
    felt,
    baseRim,
    pawnBody,
    pawnHead,
    pawnCollar,
    rookBody,
    rookCollar,
    rookMerlon,
    rookCap,
    knightPedestal,
    knightCollar,
    knightHead,
    knightMane,
    knightEar,
    bishopBody,
    bishopCollar,
    bishopFinial,
    bishopMitreBand,
    queenBody,
    queenCollar,
    queenPearl,
    queenOrb,
    kingBody,
    kingCollar,
    kingCrownRing,
    kingCrossV,
    kingCrossH,
  };
}

export function disposePieceGeometryCache(cache: PieceGeometryCache): void {
  Object.values(cache).forEach((geo) => geo.dispose());
}

export function buildChessPieceGroup(
  type: PieceSymbol,
  color: Color,
  cache: PieceGeometryCache,
  materials: PieceMaterialBundle,
  castShadow: boolean
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = color === 'w' ? materials.bodyWhite : materials.bodyBlack;
  const accentMat = color === 'w' ? materials.accentWhite : materials.accentBlack;
  const feltMat = color === 'w' ? materials.feltWhite : materials.feltBlack;
  const rimMat = color === 'w' ? materials.baseRimWhite : materials.baseRimBlack;

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    role: 'body' | 'accent' | 'felt' | 'rim',
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.userData.materialRole = role;
    mesh.userData.pieceColor = color;
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    group.add(mesh);
    return mesh;
  };

  const feltScale = type === 'p' ? 0.88 : type === 'k' ? 1.14 : type === 'q' ? 1.08 : 0.98;
  addPart(cache.felt, feltMat, 'felt', [0, 0.014, 0], undefined, [feltScale, 1, feltScale]);
  addPart(cache.baseRim, rimMat, 'rim', [0, 0.036, 0], undefined, [feltScale * 0.99, 1, feltScale * 0.99]);

  switch (type) {
    case 'p': {
      addPart(cache.pawnBody, bodyMat, 'body');
      addPart(cache.pawnCollar, accentMat, 'accent', [0, 0.60, 0]);
      addPart(cache.pawnHead, bodyMat, 'body', [0, 0.82, 0]);
      break;
    }
    case 'r': {
      addPart(cache.rookBody, bodyMat, 'body');
      addPart(cache.rookCollar, accentMat, 'accent', [0, 0.85, 0]);
      addPart(cache.rookCap, bodyMat, 'body', [0, 0.94, 0]);
      const merlons = 6;
      const radius = 0.228;
      for (let i = 0; i < merlons; i++) {
        const angle = (i / merlons) * Math.PI * 2;
        addPart(
          cache.rookMerlon,
          bodyMat,
          'body',
          [Math.cos(angle) * radius, 1.08, Math.sin(angle) * radius],
          [0, -angle + Math.PI / 2, 0]
        );
      }
      break;
    }
    case 'n': {
      addPart(cache.knightPedestal, bodyMat, 'body');
      addPart(cache.knightCollar, accentMat, 'accent', [0, 0.36, 0]);
      addPart(cache.knightHead, bodyMat, 'body', [0, 0.38, 0]);
      addPart(cache.knightMane, accentMat, 'accent', [0, 0.38, 0]);
      addPart(cache.knightEar, bodyMat, 'body', [-0.06, 1.21, -0.02], [-0.15, 0, 0.14]);
      addPart(cache.knightEar, bodyMat, 'body', [0.06, 1.21, -0.02], [-0.15, 0, -0.14]);
      if (color === 'b') {
        group.rotation.y = Math.PI;
      }
      break;
    }
    case 'b': {
      addPart(cache.bishopBody, bodyMat, 'body');
      addPart(cache.bishopCollar, accentMat, 'accent', [0, 0.82, 0]);
      addPart(cache.bishopMitreBand, accentMat, 'accent', [0, 1.12, 0], [0, 0, 0.55]);
      addPart(cache.bishopFinial, accentMat, 'accent', [0, 1.35, 0]);
      break;
    }
    case 'q': {
      addPart(cache.queenBody, bodyMat, 'body');
      addPart(cache.queenCollar, accentMat, 'accent', [0, 0.96, 0]);
      addPart(cache.queenOrb, accentMat, 'accent', [0, 1.49, 0]);
      const pearls = 8;
      const pr = 0.24;
      for (let i = 0; i < pearls; i++) {
        const a = (i / pearls) * Math.PI * 2;
        addPart(cache.queenPearl, accentMat, 'accent', [Math.cos(a) * pr, 1.38, Math.sin(a) * pr]);
      }
      break;
    }
    case 'k': {
      addPart(cache.kingBody, bodyMat, 'body');
      addPart(cache.kingCollar, accentMat, 'accent', [0, 1.04, 0]);
      addPart(cache.kingCrownRing, accentMat, 'accent', [0, 1.41, 0]);
      addPart(cache.kingCrossV, accentMat, 'accent', [0, 1.62, 0]);
      addPart(cache.kingCrossH, accentMat, 'accent', [0, 1.66, 0]);
      break;
    }
  }

  return group;
}

export function applyThemeToPieceGroup(
  group: THREE.Group,
  materials: PieceMaterialBundle
): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const role = child.userData.materialRole as 'body' | 'accent' | 'felt' | 'rim' | undefined;
      const color = child.userData.pieceColor as Color | undefined;
      if (!role || !color) return;
      if (role === 'body') {
        child.material = color === 'w' ? materials.bodyWhite : materials.bodyBlack;
      } else if (role === 'accent') {
        child.material = color === 'w' ? materials.accentWhite : materials.accentBlack;
      } else if (role === 'felt') {
        child.material = color === 'w' ? materials.feltWhite : materials.feltBlack;
      } else if (role === 'rim') {
        child.material = color === 'w' ? materials.baseRimWhite : materials.baseRimBlack;
      }
    }
  });
}

export function buildGhostPieceGroup(
  type: PieceSymbol,
  color: Color,
  cache: PieceGeometryCache,
  ghostMat: THREE.Material
): THREE.Group {
  const bundle: PieceMaterialBundle = {
    bodyWhite: ghostMat,
    bodyBlack: ghostMat,
    accentWhite: ghostMat,
    accentBlack: ghostMat,
    feltWhite: ghostMat,
    feltBlack: ghostMat,
    baseRimWhite: ghostMat,
    baseRimBlack: ghostMat,
  };
  const g = buildChessPieceGroup(type, color, cache, bundle, false);
  g.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = false;
      c.receiveShadow = false;
      c.renderOrder = 6;
    }
  });
  return g;
}
