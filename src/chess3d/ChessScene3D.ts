import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type {
  BoardThemeId,
  CameraPreset,
  GhostPieceHint,
  ThreatOverlay,
  VisualArrow,
} from '../types/chess';
import {
  applyThemeToPieceGroup,
  buildChessPieceGroup,
  buildGhostPieceGroup,
  createPieceGeometryCache,
  disposePieceGeometryCache,
  type PieceGeometryCache,
  type PieceMaterialBundle,
} from './pieceGeometry';
import {
  createBrushedMetalTexture,
  createContactShadowTexture,
  createCoordinateStripTexture,
  createMarbleTexture,
  createWoodTexture,
} from './textures';

const BOARD_TOP_Y = 0.24;
const SQUARE_SIZE = 1.0;
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface BoardVisualState {
  fen: string;
  selectedSquare: Square | null;
  legalTargets: Square[];
  captureTargets: Square[];
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  hintOriginSquare: Square | null;
  hintTargetSquare: Square | null;
  arrows: VisualArrow[];
  ghostPiece: GhostPieceHint | null;
  threatOverlay: ThreatOverlay | null;
  showThreatMap: boolean;
  reviewMode?: boolean;
  reviewMoveTone?: 'default' | 'brilliant' | 'best' | 'mistake' | 'blunder';
  lastMoveAnimation?: {
    from: Square;
    to: Square;
    capturedColor?: Color;
    capturedType?: PieceSymbol;
    castleRook?: { from: Square; to: Square };
    isPromotion?: boolean;
  } | null;
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
}

interface ActivePieceAnim {
  group: THREE.Group;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  peakHeight: number;
  elapsed: number;
  duration: number;
  onDone?: () => void;
}

interface ThemeMaterials {
  lightTile: THREE.MeshStandardMaterial;
  darkTile: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
  inlay: THREE.MeshStandardMaterial;
  tray: THREE.MeshStandardMaterial;
  pieces: PieceMaterialBundle;
  coordBg: string;
  coordText: string;
  textures: THREE.Texture[];
}

export function squareToWorld(sq: Square, y = BOARD_TOP_Y): THREE.Vector3 {
  const fileIdx = sq.charCodeAt(0) - 97; // 0..7 (a..h)
  const rankIdx = parseInt(sq[1], 10) - 1; // 0..7 (1..8)
  const x = (fileIdx - 3.5) * SQUARE_SIZE;
  const z = (3.5 - rankIdx) * SQUARE_SIZE;
  return new THREE.Vector3(x, y, z);
}

// Reusable scratch vectors outside animation loop (zero per-frame GC)
const _tmpVec = new THREE.Vector3();
const _mouseNdc = new THREE.Vector2();

export class ChessScene3D {
  private container: HTMLElement;
  private onSquareClick: (sq: Square) => void;
  private onBackgroundDoubleTap?: () => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private pieceGeoCache: PieceGeometryCache;
  private themeMaterials: Record<BoardThemeId, ThemeMaterials>;
  private currentTheme: BoardThemeId = 'walnut';

  private tileMeshes = new Map<Square, THREE.Mesh>();
  private raycastTargets: THREE.Object3D[] = [];
  private frameMeshes: THREE.Mesh[] = [];
  private inlayMeshes: THREE.Mesh[] = [];
  private trayMeshes: THREE.Mesh[] = [];
  private coordStrips: { mesh: THREE.Mesh; labels: string[] }[] = [];

  private pieceRoot = new THREE.Group();
  private capturedRoot = new THREE.Group();
  private highlightRoot = new THREE.Group();
  private arrowRoot = new THREE.Group();
  private ghostRoot = new THREE.Group();

  private activePieces = new Map<Square, { group: THREE.Group; type: PieceSymbol; color: Color }>();
  private animations: ActivePieceAnim[] = [];

  private selectedSquare: Square | null = null;
  private hoveredSquare: Square | null = null;
  private hoverRingMesh: THREE.Mesh;
  private checkRingMesh: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0, button: 0 };
  private lastEmptyTap = { ts: 0, x: 0, y: 0 };
  private lastHoverCheck = 0;

  private cameraTransition: {
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  } = {
    pos: new THREE.Vector3(0, 8.6, 8.8),
    target: new THREE.Vector3(0, 0.2, 0),
    active: false,
  };

  private isTitleShowcase = true;
  private titleOrbitAngle = 0.55;
  private cameraLocked = false;
  private showCoordinates = true;
  private animateMoves = true;
  private currentPreset: CameraPreset = 'white';
  private boardScale = 0.9;
  private lastAspectPortrait: boolean | null = null;
  private disposed = false;

  private frameId = 0;
  private timer = new THREE.Timer();
  private renderBusy = false;
  private renderDirty = false;
  private lastFenRendered = '';
  private envRT: THREE.WebGLRenderTarget | null = null;
  private sharedHighlightMats: THREE.Material[] = [];
  private sharedHighlightGeos: THREE.BufferGeometry[] = [];
  private reviewPulseMeshes: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    baseOpacity: number;
    ampOpacity: number;
    phaseOffset: number;
    isRing?: boolean;
  }[] = [];
  private reviewPulseClock = 0;
  private lastReviewedMoveKey = '';
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    onSquareClick: (sq: Square) => void,
    initialTheme: BoardThemeId = 'walnut',
    initialShowCoordinates = true,
    onBackgroundDoubleTap?: () => void,
    initialAnimateMoves = true
  ) {
    this.container = container;
    this.onSquareClick = onSquareClick;
    this.onBackgroundDoubleTap = onBackgroundDoubleTap;
    this.currentTheme = initialTheme;
    this.showCoordinates = initialShowCoordinates;
    this.animateMoves = initialAnimateMoves;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.outline = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0c10);
    this.scene.fog = new THREE.FogExp2(0x0b0c10, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
    const initScale = this.computeCameraDistanceScale(width / height);
    this.camera.position.set(5.4 * initScale, 7.6 * initScale, 8.6 * initScale);
    this.lastAspectPortrait = width / height < 1;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.25, 0);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 36;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.enablePan = false;

    this.controls.addEventListener('start', () => {
      this.cameraTransition.active = false;
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    this.setupLighting();
    this.pieceGeoCache = createPieceGeometryCache();
    this.themeMaterials = this.buildAllThemes();
    this.buildStudioTableAndBoard();

    this.scene.add(this.highlightRoot);
    this.scene.add(this.pieceRoot);
    this.scene.add(this.capturedRoot);
    this.scene.add(this.arrowRoot);
    this.scene.add(this.ghostRoot);

    // Subtle hover outline ring & check halo ring
    const hoverGeo = new THREE.RingGeometry(0.41, 0.47, 4);
    hoverGeo.rotateZ(Math.PI / 4);
    hoverGeo.rotateX(-Math.PI / 2);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0xe6c17a,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.sharedHighlightGeos.push(hoverGeo);
    this.sharedHighlightMats.push(hoverMat);
    this.hoverRingMesh = new THREE.Mesh(hoverGeo, hoverMat);
    this.hoverRingMesh.visible = false;
    this.hoverRingMesh.position.y = BOARD_TOP_Y + 0.012;
    this.scene.add(this.hoverRingMesh);

    const checkGeo = new THREE.RingGeometry(0.36, 0.48, 36);
    checkGeo.rotateX(-Math.PI / 2);
    const checkMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.sharedHighlightGeos.push(checkGeo);
    this.sharedHighlightMats.push(checkMat);
    this.checkRingMesh = new THREE.Mesh(checkGeo, checkMat);
    this.checkRingMesh.visible = false;
    this.checkRingMesh.position.y = BOARD_TOP_Y + 0.015;
    this.scene.add(this.checkRingMesh);

    this.raycaster.layers.set(1);
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.timer.connect(document);
    this.applyTheme(initialTheme);
    this.startLoop();
  }

  private setupLighting(): void {
    // Clean, even neutral hemisphere fill so light & dark squares stay true-to-color
    const hemi = new THREE.HemisphereLight(0xeef4ff, 0x201d19, 0.78);
    this.scene.add(hemi);

    // Balanced neutral-warm studio key light casting soft grounding shadows
    const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.85);
    keyLight.position.set(7.5, 13.5, 6.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    const d = 7.8;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 3;
    this.scene.add(keyLight);

    // Soft cool side fill light
    const fillLight = new THREE.DirectionalLight(0xcad8ee, 0.58);
    fillLight.position.set(-8, 7.5, -4);
    this.scene.add(fillLight);

    // Gentle rim light to define dark piece silhouettes against the studio backdrop
    const rimLight = new THREE.DirectionalLight(0xf5d49a, 0.72);
    rimLight.position.set(-3, 6.5, -10);
    this.scene.add(rimLight);
  }

  private buildAllThemes(): Record<BoardThemeId, ThemeMaterials> {
    const a = this.maxAnisotropy;

    // 1. Classic Walnut & Maple (High-contrast tournament board with crisp inlaid tile borders)
    const lightWoodTex = createWoodTexture('#E0CCA9', '#CBB28A', '#ECE0C9', a, 1, true, '#6E4C2E');
    const darkWoodTex = createWoodTexture('#855736', '#6D4427', '#9A6B47', a, 2, true, '#482A16');
    const cabinetWoodTex = createWoodTexture('#24160F', '#160C07', '#352116', a, 5, true);
    const boxwoodPieceTex = createWoodTexture('#F8F2E4', '#E0CFAF', '#FFFBF2', a, 7, true);
    const ebonyPieceTex = createWoodTexture('#231D1A', '#120E0D', '#352B26', a, 9, true);

    const walnut: ThemeMaterials = {
      lightTile: new THREE.MeshStandardMaterial({
        map: lightWoodTex,
        roughness: 0.84,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
      darkTile: new THREE.MeshStandardMaterial({
        map: darkWoodTex,
        roughness: 0.84,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
      frame: new THREE.MeshStandardMaterial({
        map: cabinetWoodTex,
        roughness: 0.56,
        metalness: 0.04,
        envMapIntensity: 0.4,
      }),
      inlay: new THREE.MeshStandardMaterial({
        color: 0xc59b56,
        roughness: 0.34,
        metalness: 0.72,
      }),
      tray: new THREE.MeshStandardMaterial({
        color: 0x151210,
        roughness: 0.92,
        metalness: 0.0,
      }),
      pieces: {
        bodyWhite: new THREE.MeshPhysicalMaterial({
          map: boxwoodPieceTex,
          color: 0xfffaf0,
          roughness: 0.32,
          metalness: 0.02,
          clearcoat: 0.42,
          clearcoatRoughness: 0.25,
        }),
        bodyBlack: new THREE.MeshPhysicalMaterial({
          map: ebonyPieceTex,
          color: 0x261f1b,
          roughness: 0.32,
          metalness: 0.06,
          clearcoat: 0.45,
          clearcoatRoughness: 0.26,
        }),
        accentWhite: new THREE.MeshStandardMaterial({
          color: 0xb58034,
          roughness: 0.28,
          metalness: 0.78,
        }),
        accentBlack: new THREE.MeshStandardMaterial({
          color: 0xd4a359,
          roughness: 0.26,
          metalness: 0.82,
        }),
        feltWhite: new THREE.MeshStandardMaterial({
          color: 0x163d28,
          roughness: 0.94,
          metalness: 0.0,
        }),
        feltBlack: new THREE.MeshStandardMaterial({
          color: 0x5c1a22,
          roughness: 0.94,
          metalness: 0.0,
        }),
        baseRimWhite: new THREE.MeshStandardMaterial({
          color: 0x2f2116,
          roughness: 0.42,
          metalness: 0.35,
        }),
        baseRimBlack: new THREE.MeshStandardMaterial({
          color: 0xc99a50,
          roughness: 0.3,
          metalness: 0.78,
        }),
      },
      coordBg: '#21140D',
      coordText: '#D8B377',
      textures: [lightWoodTex, darkWoodTex, cabinetWoodTex, boxwoodPieceTex, ebonyPieceTex],
    };

    // 2. Ivory & Slate (Clean glare-free honed stone with crisp inlaid borders)
    const lightMarbleTex = createMarbleTexture('#DFDCD2', '#C2BFB6', '#D5D2C8', a, 12, true, '#5C646E');
    const darkMarbleTex = createMarbleTexture('#57636F', '#46505A', '#657280', a, 15, true, '#313942');
    const frameMarbleTex = createMarbleTexture('#191D22', '#2B3139', '#121519', a, 18, true);

    const marble: ThemeMaterials = {
      lightTile: new THREE.MeshStandardMaterial({
        map: lightMarbleTex,
        roughness: 0.82,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
      darkTile: new THREE.MeshStandardMaterial({
        map: darkMarbleTex,
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.22,
      }),
      frame: new THREE.MeshStandardMaterial({
        map: frameMarbleTex,
        roughness: 0.5,
        metalness: 0.05,
        envMapIntensity: 0.4,
      }),
      inlay: new THREE.MeshStandardMaterial({
        color: 0xcfb06c,
        roughness: 0.3,
        metalness: 0.78,
      }),
      tray: new THREE.MeshStandardMaterial({
        color: 0x15181d,
        roughness: 0.88,
        metalness: 0.02,
      }),
      pieces: {
        bodyWhite: new THREE.MeshPhysicalMaterial({
          map: lightMarbleTex,
          color: 0xfbfaf6,
          roughness: 0.26,
          metalness: 0.02,
          clearcoat: 0.55,
          clearcoatRoughness: 0.2,
        }),
        bodyBlack: new THREE.MeshPhysicalMaterial({
          color: 0x1e242c,
          roughness: 0.28,
          metalness: 0.06,
          clearcoat: 0.55,
          clearcoatRoughness: 0.2,
        }),
        accentWhite: new THREE.MeshStandardMaterial({
          color: 0xc49a4c,
          roughness: 0.26,
          metalness: 0.82,
        }),
        accentBlack: new THREE.MeshStandardMaterial({
          color: 0xc8cfd8,
          roughness: 0.26,
          metalness: 0.84,
        }),
        feltWhite: new THREE.MeshStandardMaterial({
          color: 0x1e3a5f,
          roughness: 0.94,
          metalness: 0.0,
        }),
        feltBlack: new THREE.MeshStandardMaterial({
          color: 0x3b1f2b,
          roughness: 0.94,
          metalness: 0.0,
        }),
        baseRimWhite: new THREE.MeshStandardMaterial({
          color: 0x262d36,
          roughness: 0.38,
          metalness: 0.42,
        }),
        baseRimBlack: new THREE.MeshStandardMaterial({
          color: 0xd0b373,
          roughness: 0.28,
          metalness: 0.8,
        }),
      },
      coordBg: '#171B20',
      coordText: '#DFC389',
      textures: [lightMarbleTex, darkMarbleTex, frameMarbleTex],
    };

    // 3. Silver & Graphite (High-contrast matte architectural palette with inlaid borders)
    const brushedLightTex = createBrushedMetalTexture('#C1C7D2', '#AEB5C2', a, true, '#4B5463');
    const brushedDarkTex = createBrushedMetalTexture('#454E5C', '#373F4B', a, true, '#242A33');

    const obsidian: ThemeMaterials = {
      lightTile: new THREE.MeshStandardMaterial({
        map: brushedLightTex,
        roughness: 0.82,
        metalness: 0.05,
        envMapIntensity: 0.24,
      }),
      darkTile: new THREE.MeshStandardMaterial({
        map: brushedDarkTex,
        roughness: 0.82,
        metalness: 0.08,
        envMapIntensity: 0.24,
      }),
      frame: new THREE.MeshStandardMaterial({
        color: 0x14171d,
        roughness: 0.52,
        metalness: 0.22,
      }),
      inlay: new THREE.MeshStandardMaterial({
        color: 0xd4a359,
        roughness: 0.3,
        metalness: 0.78,
      }),
      tray: new THREE.MeshStandardMaterial({
        color: 0x111318,
        roughness: 0.88,
        metalness: 0.04,
      }),
      pieces: {
        bodyWhite: new THREE.MeshPhysicalMaterial({
          color: 0xfaf3e2,
          roughness: 0.26,
          metalness: 0.12,
          clearcoat: 0.46,
          clearcoatRoughness: 0.2,
        }),
        bodyBlack: new THREE.MeshPhysicalMaterial({
          color: 0x1c2028,
          roughness: 0.28,
          metalness: 0.24,
          clearcoat: 0.48,
          clearcoatRoughness: 0.22,
        }),
        accentWhite: new THREE.MeshStandardMaterial({
          color: 0xc99645,
          roughness: 0.24,
          metalness: 0.84,
        }),
        accentBlack: new THREE.MeshStandardMaterial({
          color: 0xd4a359,
          roughness: 0.26,
          metalness: 0.88,
        }),
        feltWhite: new THREE.MeshStandardMaterial({
          color: 0x1f242d,
          roughness: 0.94,
          metalness: 0.0,
        }),
        feltBlack: new THREE.MeshStandardMaterial({
          color: 0x171a20,
          roughness: 0.94,
          metalness: 0.0,
        }),
        baseRimWhite: new THREE.MeshStandardMaterial({
          color: 0x222730,
          roughness: 0.36,
          metalness: 0.48,
        }),
        baseRimBlack: new THREE.MeshStandardMaterial({
          color: 0xd4a359,
          roughness: 0.28,
          metalness: 0.82,
        }),
      },
      coordBg: '#13161B',
      coordText: '#DDA95C',
      textures: [brushedLightTex, brushedDarkTex],
    };

    // 4. Ice & Nordic Blue (Calm glare-free cool contrast with inlaid borders)
    const lightIceTex = createBrushedMetalTexture('#D1E2F0', '#BFD4E6', a, true, '#4F728F');
    const darkNordicTex = createBrushedMetalTexture('#4D738F', '#3F6078', a, true, '#2B4559');

    const crystal: ThemeMaterials = {
      lightTile: new THREE.MeshStandardMaterial({
        map: lightIceTex,
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.24,
      }),
      darkTile: new THREE.MeshStandardMaterial({
        map: darkNordicTex,
        roughness: 0.82,
        metalness: 0.04,
        envMapIntensity: 0.24,
      }),
      frame: new THREE.MeshStandardMaterial({
        color: 0x16202a,
        roughness: 0.5,
        metalness: 0.16,
      }),
      inlay: new THREE.MeshStandardMaterial({
        color: 0x8ecae6,
        roughness: 0.28,
        metalness: 0.72,
      }),
      tray: new THREE.MeshStandardMaterial({
        color: 0x111921,
        roughness: 0.88,
        metalness: 0.04,
      }),
      pieces: {
        bodyWhite: new THREE.MeshPhysicalMaterial({
          color: 0xf8fbff,
          roughness: 0.22,
          metalness: 0.04,
          clearcoat: 0.65,
          clearcoatRoughness: 0.16,
        }),
        bodyBlack: new THREE.MeshPhysicalMaterial({
          color: 0x1a2c3e,
          roughness: 0.24,
          metalness: 0.1,
          clearcoat: 0.62,
          clearcoatRoughness: 0.18,
        }),
        accentWhite: new THREE.MeshStandardMaterial({
          color: 0x6296b8,
          roughness: 0.26,
          metalness: 0.76,
        }),
        accentBlack: new THREE.MeshStandardMaterial({
          color: 0x7cb9d9,
          roughness: 0.24,
          metalness: 0.84,
        }),
        feltWhite: new THREE.MeshStandardMaterial({
          color: 0x22384d,
          roughness: 0.94,
          metalness: 0.0,
        }),
        feltBlack: new THREE.MeshStandardMaterial({
          color: 0x122230,
          roughness: 0.94,
          metalness: 0.0,
        }),
        baseRimWhite: new THREE.MeshStandardMaterial({
          color: 0x1d3145,
          roughness: 0.36,
          metalness: 0.45,
        }),
        baseRimBlack: new THREE.MeshStandardMaterial({
          color: 0x8ecae6,
          roughness: 0.26,
          metalness: 0.78,
        }),
      },
      coordBg: '#141D26',
      coordText: '#9BD2EC',
      textures: [lightIceTex, darkNordicTex],
    };

    return { walnut, marble, obsidian, crystal };
  }

  private buildStudioTableAndBoard(): void {
    const theme = this.themeMaterials[this.currentTheme];

    // Broad dark architectural studio table surface extending cleanly into horizon fog
    const tableGeo = new THREE.CylinderGeometry(28, 28, 0.4, 64);
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x101217,
      roughness: 0.84,
      metalness: 0.08,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = -0.58;
    tableMesh.receiveShadow = true;
    this.scene.add(tableMesh);

    // Radial contact shadow grounding directly beneath the chessboard cabinet
    const shadowPlaneGeo = new THREE.PlaneGeometry(13.8, 13.8);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const contactTex = createContactShadowTexture();
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    contactShadow.position.y = -0.355;
    this.scene.add(contactShadow);

    // Multi-tiered handcrafted chessboard cabinet
    const plinthGeo = new THREE.BoxGeometry(9.65, 0.22, 9.65);
    const plinthMesh = new THREE.Mesh(plinthGeo, theme.frame);
    plinthMesh.position.y = -0.24;
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = !this.isSoftwareGl;
    this.scene.add(plinthMesh);
    this.frameMeshes.push(plinthMesh);

    const upperCabinetGeo = new THREE.BoxGeometry(9.2, 0.34, 9.2);
    const upperCabinet = new THREE.Mesh(upperCabinetGeo, theme.frame);
    upperCabinet.position.y = 0.04;
    upperCabinet.receiveShadow = true;
    upperCabinet.castShadow = !this.isSoftwareGl;
    this.scene.add(upperCabinet);
    this.frameMeshes.push(upperCabinet);

    // Subtle outer border trim framing the 8x8 playing field (does not bleed between squares)
    const inlayTopGeo = new THREE.BoxGeometry(8.14, 0.045, 8.14);
    const inlayMesh = new THREE.Mesh(inlayTopGeo, theme.inlay);
    inlayMesh.position.y = BOARD_TOP_Y - 0.032;
    inlayMesh.receiveShadow = true;
    this.scene.add(inlayMesh);
    this.inlayMeshes.push(inlayMesh);

    // Outer decorative metallic trim strips on cabinet edges
    const trimGeo = new THREE.BoxGeometry(9.26, 0.035, 9.26);
    const trimMesh = new THREE.Mesh(trimGeo, theme.inlay);
    trimMesh.position.y = -0.11;
    this.scene.add(trimMesh);
    this.inlayMeshes.push(trimMesh);

    // 64 flush, seamless tournament marquetry tiles (zero distracting gaps between squares)
    const tileGeo = new THREE.BoxGeometry(1.0, 0.06, 1.0);
    for (let rankIdx = 0; rankIdx < 8; rankIdx++) {
      for (let fileIdx = 0; fileIdx < 8; fileIdx++) {
        const sq = `${FILES[fileIdx]}${rankIdx + 1}` as Square;
        const isLight = (fileIdx + rankIdx) % 2 === 1;
        const tile = new THREE.Mesh(tileGeo, isLight ? theme.lightTile : theme.darkTile);
        const pos = squareToWorld(sq, BOARD_TOP_Y - 0.03);
        tile.position.copy(pos);
        tile.receiveShadow = true;
        tile.userData.square = sq;
        tile.userData.isLight = isLight;
        tile.layers.enable(1);
        this.scene.add(tile);
        this.tileMeshes.set(sq, tile);
        this.raycastTargets.push(tile);
      }
    }

    // Crisp algebraic chess notation labels overlaid along all 4 rank & file board edges
    const stripGeo = new THREE.PlaneGeometry(8.0, 0.34);
    stripGeo.rotateX(-Math.PI / 2);

    const makeStrip = (labels: string[], x: number, z: number, rotY: number) => {
      const tex = createCoordinateStripTexture(
        labels,
        theme.coordText,
        theme.coordBg,
        this.maxAnisotropy
      );
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new THREE.Mesh(stripGeo, mat);
      mesh.position.set(x, BOARD_TOP_Y - 0.015, z);
      mesh.rotation.y = rotY;
      mesh.visible = this.showCoordinates;
      this.scene.add(mesh);
      this.coordStrips.push({ mesh, labels });
    };

    const fileLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const rankLabelsAsc = ['1', '2', '3', '4', '5', '6', '7', '8'];
    // South (White file edge A->H), North (Black file edge H->A), West (rank 1->8), East (rank 8->1)
    makeStrip(fileLabels, 0, 4.33, 0);
    makeStrip([...fileLabels].reverse(), 0, -4.33, Math.PI);
    makeStrip(rankLabelsAsc, -4.33, 0, Math.PI / 2);
    makeStrip([...rankLabelsAsc].reverse(), 4.33, 0, -Math.PI / 2);

    // Subtle flanking capture trays on the studio table left & right of board
    const trayFrameGeo = new THREE.BoxGeometry(1.45, 0.12, 8.2);
    const trayFeltGeo = new THREE.BoxGeometry(1.25, 0.04, 7.95);
    [-5.95, 5.95].forEach((tx) => {
      const outer = new THREE.Mesh(trayFrameGeo, theme.frame);
      outer.position.set(tx, -0.32, 0);
      outer.receiveShadow = true;
      outer.castShadow = !this.isSoftwareGl;
      this.scene.add(outer);
      this.frameMeshes.push(outer);

      const inner = new THREE.Mesh(trayFeltGeo, theme.tray);
      inner.position.set(tx, -0.24, 0);
      inner.receiveShadow = true;
      this.scene.add(inner);
      this.trayMeshes.push(inner);
    });
  }

  public applyTheme(themeId: BoardThemeId): void {
    this.currentTheme = themeId;
    const theme = this.themeMaterials[themeId];

    this.tileMeshes.forEach((tile) => {
      tile.material = tile.userData.isLight ? theme.lightTile : theme.darkTile;
    });
    this.frameMeshes.forEach((m) => (m.material = theme.frame));
    this.inlayMeshes.forEach((m) => (m.material = theme.inlay));
    this.trayMeshes.forEach((m) => (m.material = theme.tray));

    // Refresh algebraic coordinate label textures to match the board finish
    this.coordStrips.forEach(({ mesh, labels }) => {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = createCoordinateStripTexture(
        labels,
        theme.coordText,
        theme.coordBg,
        this.maxAnisotropy
      );
      mat.needsUpdate = true;
      mesh.visible = this.showCoordinates;
    });

    // Update live pieces and captured tray pieces
    this.activePieces.forEach((entry) => {
      applyThemeToPieceGroup(entry.group, theme.pieces);
    });
    this.capturedRoot.children.forEach((child) => {
      if (child instanceof THREE.Group) {
        applyThemeToPieceGroup(child, theme.pieces);
      }
    });

    this.requestRender();
  }

  public setShowCoordinates(visible: boolean): void {
    this.showCoordinates = visible;
    this.coordStrips.forEach(({ mesh }) => {
      mesh.visible = visible;
    });
    this.requestRender();
  }

  public setAnimateMoves(enabled: boolean): void {
    this.animateMoves = enabled;
    if (!enabled && this.animations.length > 0) {
      for (const anim of this.animations) {
        anim.group.position.copy(anim.endPos);
        anim.onDone?.();
      }
      this.animations = [];
      this.requestRender();
    }
  }

  public setTitleShowcase(active: boolean): void {
    const wasShowcase = this.isTitleShowcase;
    this.isTitleShowcase = active;
    if (wasShowcase && !active) {
      this.setCameraPreset('white');
    }
    this.requestRender();
  }

  public setCameraLocked(locked: boolean): void {
    this.cameraLocked = locked;
    this.controls.enableRotate = !locked;
    this.controls.enableZoom = !locked;
  }

  private computeCameraDistanceScale(aspect: number): number {
    // Portrait mobile viewports narrow horizontal FOV significantly; pull camera back so board fits with clean margins
    const portraitFactor = aspect < 1 ? Math.min(2.2, 1.12 / Math.max(0.42, aspect)) : 1.0;
    const userFactor = 1 / Math.max(0.62, Math.min(1.05, this.boardScale));
    return portraitFactor * userFactor;
  }

  public setBoardScale(scale: number): void {
    const clamped = Math.max(0.65, Math.min(1.0, scale));
    if (Math.abs(clamped - this.boardScale) < 0.005) return;
    this.boardScale = clamped;
    if (!this.isTitleShowcase) {
      this.setCameraPreset(this.currentPreset);
    }
    this.requestRender();
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.currentPreset = preset;
    this.cameraTransition.active = true;
    this.cameraTransition.target.set(0, 0.25, 0);
    const scale = this.computeCameraDistanceScale(this.camera.aspect || 1);
    switch (preset) {
      case 'white':
        this.cameraTransition.pos.set(0, 8.4 * scale, 8.7 * scale);
        break;
      case 'black':
        this.cameraTransition.pos.set(0, 8.4 * scale, -8.7 * scale);
        break;
      case 'top':
        this.cameraTransition.pos.set(0, 12.6 * scale, 0.01);
        break;
      case 'cinematic':
        this.cameraTransition.pos.set(6.4 * scale, 6.2 * scale, 7.6 * scale);
        break;
      case 'side':
        this.cameraTransition.pos.set(9.2 * scale, 7.2 * scale, 0.0);
        break;
    }
    this.requestRender();
  }

  public syncState(state: BoardVisualState): void {
    this.selectedSquare = state.selectedSquare;

    // 1. Sync 3D pieces (with smooth arc animation if a single move just occurred)
    if (state.fen !== this.lastFenRendered) {
      this.syncPiecesFromFen(state.fen, state.lastMoveAnimation ?? null);
      this.syncCapturedPieces(state.capturedByWhite, state.capturedByBlack);
      this.lastFenRendered = state.fen;
    }

    // 2. Sync square highlights (selected, legal, captures, last move, hint squares, threats)
    this.rebuildHighlights(state);

    // 3. Sync 3D curved arrows & ghost piece preview
    this.rebuildArrows(state.arrows);
    this.rebuildGhostPiece(state.ghostPiece);

    // 4. Check ring
    if (state.checkSquare) {
      const p = squareToWorld(state.checkSquare, BOARD_TOP_Y + 0.016);
      this.checkRingMesh.position.set(p.x, p.y, p.z);
      this.checkRingMesh.visible = true;
    } else {
      this.checkRingMesh.visible = false;
    }

    this.requestRender();
  }

  private syncPiecesFromFen(
    fen: string,
    animInfo: BoardVisualState['lastMoveAnimation']
  ): void {
    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      chess = new Chess();
    }
    const theme = this.themeMaterials[this.currentTheme];

    // Check if we can smoothly animate an existing piece group rather than snapping
    if (animInfo && !animInfo.isPromotion && this.activePieces.has(animInfo.from)) {
      const moving = this.activePieces.get(animInfo.from)!;
      const destEntry = this.activePieces.get(animInfo.to);

      // Verify moving piece matches target board square
      const targetBoardPiece = chess.get(animInfo.to);
      if (
        targetBoardPiece &&
        targetBoardPiece.type === moving.type &&
        targetBoardPiece.color === moving.color
      ) {
        // Remove captured mesh cleanly (captured tray is rebuilt immediately)
        if (destEntry) {
          this.pieceRoot.remove(destEntry.group);
          this.activePieces.delete(animInfo.to);
        }

        // En-passant capture cleanup
        if (animInfo.capturedType && !destEntry) {
          const epFile = animInfo.to[0];
          const epRank = animInfo.from[1];
          const epSq = `${epFile}${epRank}` as Square;
          const epEntry = this.activePieces.get(epSq);
          if (epEntry) {
            this.pieceRoot.remove(epEntry.group);
            this.activePieces.delete(epSq);
          }
        }

        this.activePieces.delete(animInfo.from);
        this.activePieces.set(animInfo.to, moving);
        this.assignSquareUserData(moving.group, animInfo.to);

        const endPos = squareToWorld(animInfo.to, BOARD_TOP_Y);
        if (this.animateMoves) {
          const startPos = moving.group.position.clone();
          const peak = moving.type === 'n' ? 1.15 : 0.42;
          this.enqueueAnim(moving.group, startPos, endPos, peak, 0.28);
        } else {
          this.animations = this.animations.filter((a) => a.group !== moving.group);
          moving.group.position.copy(endPos);
        }

        // Simultaneous castling rook transition (fluid or instant)
        if (animInfo.castleRook && this.activePieces.has(animInfo.castleRook.from)) {
          const rook = this.activePieces.get(animInfo.castleRook.from)!;
          this.activePieces.delete(animInfo.castleRook.from);
          this.activePieces.set(animInfo.castleRook.to, rook);
          this.assignSquareUserData(rook.group, animInfo.castleRook.to);
          const rookEndPos = squareToWorld(animInfo.castleRook.to, BOARD_TOP_Y);
          if (this.animateMoves) {
            this.enqueueAnim(
              rook.group,
              rook.group.position.clone(),
              rookEndPos,
              0.55,
              0.32
            );
          } else {
            this.animations = this.animations.filter((a) => a.group !== rook.group);
            rook.group.position.copy(rookEndPos);
          }
        }

        // Sanity-verify piece count matches FEN (prevents any desync on undo/rapid moves)
        let fenCount = 0;
        chess.board().forEach((row) => row.forEach((cell) => cell && fenCount++));
        if (fenCount === this.activePieces.size) {
          return;
        }
      }
    }

    // Full clean rebuild from FEN (initial load, undo, promotion, puzzle jump, FEN import)
    this.animations = [];
    this.activePieces.forEach((entry) => this.pieceRoot.remove(entry.group));
    this.activePieces.clear();

    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        const sq = cell.square;
        const group = buildChessPieceGroup(
          cell.type,
          cell.color,
          this.pieceGeoCache,
          theme.pieces,
          !this.isSoftwareGl
        );
        const pos = squareToWorld(sq, BOARD_TOP_Y);
        group.position.copy(pos);
        this.assignSquareUserData(group, sq);
        this.pieceRoot.add(group);
        this.activePieces.set(sq, { group, type: cell.type, color: cell.color });

        // Gentle vertical drop-in highlight on promoted piece when animations are enabled
        if (this.animateMoves && animInfo?.isPromotion && animInfo.to === sq) {
          group.position.y = BOARD_TOP_Y + 0.9;
          this.enqueueAnim(group, group.position.clone(), pos, 0.15, 0.32);
        }
      }
    }
  }

  private assignSquareUserData(group: THREE.Group, sq: Square): void {
    group.userData.square = sq;
    group.traverse((child) => {
      child.userData.square = sq;
      child.layers.enable(1);
    });
  }

  private enqueueAnim(
    group: THREE.Group,
    startPos: THREE.Vector3,
    endPos: THREE.Vector3,
    peakHeight: number,
    duration: number
  ): void {
    this.animations = this.animations.filter((a) => a.group !== group);
    this.animations.push({
      group,
      startPos,
      endPos,
      peakHeight,
      elapsed: 0,
      duration,
    });
  }

  private syncCapturedPieces(capturedByWhite: PieceSymbol[], capturedByBlack: PieceSymbol[]): void {
    while (this.capturedRoot.children.length > 0) {
      this.capturedRoot.remove(this.capturedRoot.children[0]);
    }
    const theme = this.themeMaterials[this.currentTheme];

    const placeTray = (pieces: PieceSymbol[], color: Color, trayX: number) => {
      pieces.forEach((type, idx) => {
        const group = buildChessPieceGroup(
          type,
          color,
          this.pieceGeoCache,
          theme.pieces,
          !this.isSoftwareGl
        );
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = trayX + (col === 0 ? -0.32 : 0.32);
        const z = -3.3 + row * 0.92;
        group.scale.setScalar(0.66);
        group.position.set(x, -0.22, z);
        this.capturedRoot.add(group);
      });
    };

    // Black pieces captured by White rest in the right tray; White pieces captured by Black in left tray
    placeTray(capturedByWhite, 'b', 5.95);
    placeTray(capturedByBlack, 'w', -5.95);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh) {
        if (!this.sharedHighlightGeos.includes(child.geometry)) {
          child.geometry.dispose();
        }
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (!this.sharedHighlightMats.includes(m)) m.dispose();
        });
      }
    }
  }

  private rebuildHighlights(state: BoardVisualState): void {
    this.reviewPulseMeshes = [];
    this.clearGroup(this.highlightRoot);

    const addSquareOverlay = (sq: Square, colorHex: number, opacity: number, yOffset = 0.008) => {
      const geo = new THREE.PlaneGeometry(0.94, 0.94);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const pos = squareToWorld(sq, BOARD_TOP_Y + yOffset);
      mesh.position.copy(pos);
      this.highlightRoot.add(mesh);
      return { mesh, mat };
    };

    const addRing = (
      sq: Square,
      innerR: number,
      outerR: number,
      colorHex: number,
      opacity: number,
      yOffset = 0.014
    ) => {
      const geo = new THREE.RingGeometry(innerR, outerR, 32);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(squareToWorld(sq, BOARD_TOP_Y + yOffset));
      this.highlightRoot.add(mesh);
      return { mesh, mat };
    };

    // Threat map overlays (optional toggle)
    if (state.showThreatMap && state.threatOverlay) {
      state.threatOverlay.attackedByOpponent.forEach((sq) => {
        addSquareOverlay(sq, 0xdc2626, 0.2, 0.005);
      });
      state.threatOverlay.hangingSquares.forEach((sq) => {
        addSquareOverlay(sq, 0xef4444, 0.36, 0.006);
        addRing(sq, 0.36, 0.44, 0xf87171, 0.85, 0.012);
      });
      state.threatOverlay.defendedByPlayer.forEach((sq) => {
        addSquareOverlay(sq, 0x3b82f6, 0.14, 0.004);
      });
    }

    // Last move subtle highlight (with origin-to-destination arrival glow & breathing pulse in post-game review)
    if (state.lastMove) {
      if (state.reviewMode) {
        const moveKey = `${state.lastMove.from}-${state.lastMove.to}-${state.fen}-${state.reviewMoveTone ?? 'default'}`;
        if (moveKey !== this.lastReviewedMoveKey) {
          this.lastReviewedMoveKey = moveKey;
          this.reviewPulseClock = 0;
        }
        const tone = state.reviewMoveTone ?? 'default';
        const palette =
          tone === 'brilliant'
            ? { fromTile: 0x38bdf8, fromRing: 0x7dd3fc, toTile: 0x22d3ee, toRing: 0xa5f3fc }
            : tone === 'best'
              ? { fromTile: 0x34d399, fromRing: 0x6ee7b7, toTile: 0x10b981, toRing: 0xa7f3d0 }
              : tone === 'mistake'
                ? { fromTile: 0xfb923c, fromRing: 0xfdba74, toTile: 0xf97316, toRing: 0xfed7aa }
                : tone === 'blunder'
                  ? { fromTile: 0xf87171, fromRing: 0xfca5a5, toTile: 0xef4444, toRing: 0xfecaca }
                  : { fromTile: 0xe5b869, fromRing: 0xf3d28b, toTile: 0xf5c86b, toRing: 0xfde68a };

        const fromTile = addSquareOverlay(state.lastMove.from, palette.fromTile, 0.28, 0.007);
        const fromRing = addRing(state.lastMove.from, 0.39, 0.455, palette.fromRing, 0.54, 0.012);
        const toTile = addSquareOverlay(state.lastMove.to, palette.toTile, 0.38, 0.008);
        const toRing = addRing(state.lastMove.to, 0.39, 0.47, palette.toRing, 0.74, 0.013);
        // Subtle origin marker dot on the vacated source square so players trace move flow effortlessly
        const originDotGeo = new THREE.CircleGeometry(0.11, 20);
        originDotGeo.rotateX(-Math.PI / 2);
        const originDotMat = new THREE.MeshBasicMaterial({
          color: palette.fromRing,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        const originDot = new THREE.Mesh(originDotGeo, originDotMat);
        originDot.position.copy(squareToWorld(state.lastMove.from, BOARD_TOP_Y + 0.013));
        this.highlightRoot.add(originDot);

        this.reviewPulseMeshes.push(
          {
            mesh: fromTile.mesh,
            mat: fromTile.mat,
            baseOpacity: 0.2,
            ampOpacity: 0.16,
            phaseOffset: 0,
          },
          {
            mesh: fromRing.mesh,
            mat: fromRing.mat,
            baseOpacity: 0.34,
            ampOpacity: 0.3,
            phaseOffset: 0,
            isRing: true,
          },
          {
            mesh: originDot,
            mat: originDotMat,
            baseOpacity: 0.26,
            ampOpacity: 0.28,
            phaseOffset: 0,
          },
          {
            mesh: toTile.mesh,
            mat: toTile.mat,
            baseOpacity: 0.28,
            ampOpacity: 0.22,
            phaseOffset: 0.72,
          },
          {
            mesh: toRing.mesh,
            mat: toRing.mat,
            baseOpacity: 0.48,
            ampOpacity: 0.36,
            phaseOffset: 0.72,
            isRing: true,
          }
        );
      } else {
        this.lastReviewedMoveKey = '';
        addSquareOverlay(state.lastMove.from, 0xd4a359, 0.24, 0.007);
        addSquareOverlay(state.lastMove.to, 0xd4a359, 0.34, 0.007);
      }
    } else {
      this.lastReviewedMoveKey = '';
    }

    // Progressive hint origin & target square highlights
    if (state.hintOriginSquare) {
      addSquareOverlay(state.hintOriginSquare, 0xeab308, 0.32, 0.009);
      addRing(state.hintOriginSquare, 0.38, 0.46, 0xfacc15, 0.9, 0.015);
    }
    if (state.hintTargetSquare) {
      addSquareOverlay(state.hintTargetSquare, 0x10b981, 0.32, 0.009);
      addRing(state.hintTargetSquare, 0.36, 0.45, 0x34d399, 0.92, 0.016);
    }

    // Selected square warm gold highlight
    if (state.selectedSquare) {
      addSquareOverlay(state.selectedSquare, 0xe5b869, 0.42, 0.01);
      addRing(state.selectedSquare, 0.4, 0.47, 0xf5d491, 0.95, 0.017);
    }

    // Legal non-capture target indicators (sleek brass-emerald disc + ring)
    state.legalTargets.forEach((sq) => {
      const discGeo = new THREE.CircleGeometry(0.145, 24);
      discGeo.rotateX(-Math.PI / 2);
      const discMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.copy(squareToWorld(sq, BOARD_TOP_Y + 0.015));
      this.highlightRoot.add(disc);
      addRing(sq, 0.21, 0.25, 0x34d399, 0.45, 0.014);
    });

    // Legal capture targets (crimson outer ring)
    state.captureTargets.forEach((sq) => {
      addSquareOverlay(sq, 0xef4444, 0.22, 0.009);
      addRing(sq, 0.37, 0.45, 0xf87171, 0.92, 0.016);
    });
  }

  private rebuildArrows(arrows: VisualArrow[]): void {
    this.clearGroup(this.arrowRoot);
    const colorMap: Record<VisualArrow['kind'], number> = {
      best: 0x10b981,
      candidate: 0x38bdf8,
      defense: 0x60a5fa,
      threat: 0xef4444,
    };

    arrows.forEach((arrow) => {
      const start = squareToWorld(arrow.from, BOARD_TOP_Y + 0.16);
      const end = squareToWorld(arrow.to, BOARD_TOP_Y + 0.16);
      const dist = start.distanceTo(end);
      if (dist < 0.1) return;

      const dir = new THREE.Vector3().subVectors(end, start).normalize();
      const shaftEnd = end.clone().addScaledVector(dir, -0.3);
      const mid = start.clone().lerp(shaftEnd, 0.5);
      mid.y += Math.min(1.15, 0.32 + dist * 0.12);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, shaftEnd);
      const radius = arrow.kind === 'best' ? 0.058 : 0.042;
      const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 10, false);
      const mat = new THREE.MeshStandardMaterial({
        color: colorMap[arrow.kind],
        emissive: colorMap[arrow.kind],
        emissiveIntensity: 0.38,
        roughness: 0.28,
        metalness: 0.2,
        transparent: true,
        opacity: arrow.kind === 'best' ? 0.92 : 0.78,
      });

      const tubeMesh = new THREE.Mesh(tubeGeo, mat);
      this.arrowRoot.add(tubeMesh);

      // 3D Arrowhead aligned along the tangent at the curve tip
      const tangent = curve.getTangent(1).normalize();
      const coneGeo = new THREE.ConeGeometry(radius * 2.45, 0.34, 14);
      const coneMesh = new THREE.Mesh(coneGeo, mat);
      coneMesh.position.copy(end).addScaledVector(dir, -0.14);
      coneMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      this.arrowRoot.add(coneMesh);
    });
  }

  private rebuildGhostPiece(ghost: GhostPieceHint | null): void {
    while (this.ghostRoot.children.length > 0) {
      const c = this.ghostRoot.children[0];
      this.ghostRoot.remove(c);
    }
    if (!ghost) return;

    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.42,
      roughness: 0.2,
      depthWrite: false,
    });
    const ghostGroup = buildGhostPieceGroup(
      ghost.type,
      ghost.color,
      this.pieceGeoCache,
      ghostMat
    );
    ghostGroup.position.copy(squareToWorld(ghost.square, BOARD_TOP_Y + 0.02));
    this.ghostRoot.add(ghostGroup);
  }

  private pickSquareFromEvent(clientX: number, clientY: number): Square | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouseNdc, this.camera);

    // Check pieces first, then tiles
    const pieceHits = this.raycaster.intersectObjects(this.pieceRoot.children, true);
    if (pieceHits.length > 0 && pieceHits[0].object.userData.square) {
      return pieceHits[0].object.userData.square as Square;
    }
    const tileHits = this.raycaster.intersectObjects(this.raycastTargets, false);
    if (tileHits.length > 0 && tileHits[0].object.userData.square) {
      return tileHits[0].object.userData.square as Square;
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, button: e.button };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.isTitleShowcase || e.button !== 0) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 7) return; // User orbited the camera

    const sq = this.pickSquareFromEvent(e.clientX, e.clientY);
    if (sq) {
      this.lastEmptyTap.ts = 0;
      this.onSquareClick(sq);
      return;
    }

    // Double-tap outside the 64 squares toggles the controls popup cleanly
    const now = performance.now();
    const tapDist = Math.hypot(e.clientX - this.lastEmptyTap.x, e.clientY - this.lastEmptyTap.y);
    if (now - this.lastEmptyTap.ts < 340 && tapDist < 42) {
      this.lastEmptyTap.ts = 0;
      this.onBackgroundDoubleTap?.();
    } else {
      this.lastEmptyTap = { ts: now, x: e.clientX, y: e.clientY };
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isTitleShowcase) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    const sq = this.pickSquareFromEvent(e.clientX, e.clientY);
    if (sq !== this.hoveredSquare) {
      this.hoveredSquare = sq;
      if (sq) {
        const pos = squareToWorld(sq, BOARD_TOP_Y + 0.013);
        this.hoverRingMesh.position.set(pos.x, pos.y, pos.z);
        this.hoverRingMesh.visible = true;
        this.renderer.domElement.style.cursor = 'pointer';
      } else {
        this.hoverRingMesh.visible = false;
        this.renderer.domElement.style.cursor = 'grab';
      }
      this.requestRender();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.requestRender();
  };

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    el.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('pointermove', this.handlePointerMove);
    el.addEventListener('webglcontextlost', this.handleContextLost);
    el.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    const nextAspect = w / h;
    const isPortrait = nextAspect < 1;
    this.camera.aspect = nextAspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.isTitleShowcase && this.lastAspectPortrait !== isPortrait) {
      this.setCameraPreset(this.currentPreset);
    }
    this.lastAspectPortrait = isPortrait;
    this.requestRender();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender(): void {
    if (this.disposed) return;
    if (!this.isSoftwareGl) return; // Hardware GPU runs smooth continuous loop
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.timer.update();
      const dt = Math.min(this.timer.getDelta(), 0.05);
      const stillAnimating = this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty || stillAnimating) {
          this.requestRender();
        }
      };
      this.afterDraw(done);
    });
  }

  private startLoop(): void {
    if (this.isSoftwareGl) {
      this.requestRender();
      return;
    }
    const tick = (ts?: number) => {
      if (this.disposed) return;
      this.timer.update(ts);
      const dt = Math.min(this.timer.getDelta(), 0.05);
      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);
      this.frameId = requestAnimationFrame(tick);
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private stepSimulation(dt: number): boolean {
    let activeMotion = false;

    // 1. Slow atmospheric title showcase camera orbit (GPU only so software GL stays snappy)
    if (this.isTitleShowcase && !this.isSoftwareGl) {
      this.titleOrbitAngle += dt * 0.14;
      const mult = this.computeCameraDistanceScale(this.camera.aspect || 1);
      this.camera.position.set(
        Math.sin(this.titleOrbitAngle) * 10.6 * mult,
        7.3 * mult,
        Math.cos(this.titleOrbitAngle) * 10.6 * mult
      );
      this.controls.target.set(0, 0.25, 0);
      activeMotion = true;
    }

    // 2. Smooth exponential damping camera preset transitions
    if (this.cameraTransition.active) {
      const lambda = 6.5;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.cameraTransition.pos.x,
        lambda,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.cameraTransition.pos.y,
        lambda,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.cameraTransition.pos.z,
        lambda,
        dt
      );
      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.cameraTransition.target.x,
        lambda,
        dt
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.cameraTransition.target.y,
        lambda,
        dt
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.cameraTransition.target.z,
        lambda,
        dt
      );
      if (
        this.camera.position.distanceTo(this.cameraTransition.pos) < 0.04 &&
        this.controls.target.distanceTo(this.cameraTransition.target) < 0.02
      ) {
        this.camera.position.copy(this.cameraTransition.pos);
        this.controls.target.copy(this.cameraTransition.target);
        this.cameraTransition.active = false;
      } else {
        activeMotion = true;
      }
    }

    // 3. Parabolic arc piece movement animations
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const anim = this.animations[i];
      anim.elapsed += dt;
      const t = Math.min(1, anim.elapsed / anim.duration);
      // Smooth cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      _tmpVec.lerpVectors(anim.startPos, anim.endPos, ease);
      _tmpVec.y += Math.sin(t * Math.PI) * anim.peakHeight;
      anim.group.position.copy(_tmpVec);

      if (t >= 1) {
        anim.group.position.copy(anim.endPos);
        this.animations.splice(i, 1);
        anim.onDone?.();
      } else {
        activeMotion = true;
      }
    }

    // 4. Tactile lift for selected piece (fluid damp or instant snap)
    this.activePieces.forEach((entry, sq) => {
      const isAnimating = this.animations.some((a) => a.group === entry.group);
      if (isAnimating) return;
      const targetY = sq === this.selectedSquare ? BOARD_TOP_Y + 0.18 : BOARD_TOP_Y;
      if (this.animateMoves && Math.abs(entry.group.position.y - targetY) > 0.003) {
        entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, targetY, 14, dt);
        activeMotion = true;
      } else {
        entry.group.position.y = targetY;
      }
    });

    // 5. Subtle origin-to-destination arrival flash + breathing pulse on last-move squares during post-game review
    if (this.reviewPulseMeshes.length > 0 && !this.isSoftwareGl) {
      this.reviewPulseClock += dt;
      // Gentle initial arrival boost that eases smoothly into the continuous pulse
      const arrivalBoost = Math.exp(-this.reviewPulseClock * 3.4) * 0.2;
      for (const item of this.reviewPulseMeshes) {
        const wave = 0.5 + 0.5 * Math.sin(this.reviewPulseClock * 2.85 - item.phaseOffset);
        item.mat.opacity = Math.min(0.95, item.baseOpacity + item.ampOpacity * wave + arrivalBoost);
        if (item.isRing) {
          const s = 0.985 + 0.038 * wave + arrivalBoost * 0.08;
          item.mesh.scale.set(s, 1, s);
        }
      }
      activeMotion = true;
    }

    this.controls.update();
    return activeMotion;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.timer.dispose();
    this.resizeObserver.disconnect();

    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('pointerup', this.handlePointerUp);
    el.removeEventListener('pointermove', this.handlePointerMove);
    el.removeEventListener('webglcontextlost', this.handleContextLost);
    el.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    disposePieceGeometryCache(this.pieceGeoCache);
    this.sharedHighlightGeos.forEach((g) => g.dispose());
    this.sharedHighlightMats.forEach((m) => m.dispose());

    Object.values(this.themeMaterials).forEach((t) => {
      t.lightTile.dispose();
      t.darkTile.dispose();
      t.frame.dispose();
      t.inlay.dispose();
      t.tray.dispose();
      Object.values(t.pieces).forEach((pm) => pm.dispose());
      t.textures.forEach((tex) => tex.dispose());
    });

    this.envRT?.dispose();
    this.renderer.dispose();
    if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
}
