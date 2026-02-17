/* ==========================================================
   1. IMPORTS & LIBRARIES
   ========================================================== */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { createNoise2D } from 'simplex-noise'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { createHUD, updateHUD } from './hud.js';
import { createLiftSystem, animateSystems, spawnSkier, createSkiRack } from './systems.js';

/* ==========================================================
   2. REUSABLE GEOMETRIES
   ========================================================== */
const GEOS = {
    tree: new THREE.ConeGeometry(3, 12, 5),
    iceStar: new THREE.IcosahedronGeometry(5, 0),
    icePyramid: new THREE.CylinderGeometry(0.1, 4, 15, 4),
    iceShard: new THREE.TetrahedronGeometry(6),
    iceTwist: new THREE.TorusKnotGeometry(3, 0.8, 64, 8),
    iceGem: new THREE.DodecahedronGeometry(5, 0),
    iceColumn: new THREE.CylinderGeometry(2, 2, 12, 6),
    post: new THREE.CylinderGeometry(1.5, 1.8, 25, 6),
    beam: new THREE.CylinderGeometry(1.2, 1.2, 45, 6),
    ski: new THREE.BoxGeometry(0.5, 12, 0.2),
    rackFrame: new THREE.CylinderGeometry(0.3, 0.3, 10),
    rackBar: new THREE.CylinderGeometry(0.3, 0.3, 12)
};

/* ==========================================================
   3. SHARED MATERIALS
   ========================================================== */
const woodMat = new THREE.MeshStandardMaterial({ color: 0x4d2600 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
const signMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
const corridorStoneMat = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.9 });
const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0xccffff, metalness: 0.2, roughness: 0.05,
    transmission: 0.9, transparent: true, thickness: 5,
    ior: 1.45, emissive: 0x00ffff, emissiveIntensity: 0.1
});

/* ==========================================================
   4. SCENE & CAMERA SETUP
   ========================================================== */
document.body.style.margin = '0'
const scene = new THREE.Scene()
const dayColor = 0xdcebf5
const nightColor = 0x0a0a1a
scene.background = new THREE.Color(dayColor)
scene.fog = new THREE.Fog(dayColor, 200, 2500)

const myHUD = createHUD();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 4000)
camera.position.set(-450, 180, 250)

const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)) 
renderer.shadowMap.enabled = true
renderer.outputColorSpace = THREE.SRGBColorSpace
document.body.appendChild(renderer.domElement)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.screenSpacePanning = true;

controls.addEventListener('start', () => {
    isTransitioning = false;
});

// Professional constraints
controls.minDistance = 2;    
controls.maxDistance = 800;   
controls.maxPolarAngle = Math.PI / 2.1;

/* ==========================================================
   5. TERRAIN LOGIC & GEOMETRY
   ========================================================== */
const size = 1000
const noise2D = createNoise2D()
const hotelArea = { xMin: 380, xMax: 480, zMin: -60, zMax: 60, height: 5 }
const hubArea = { x: 100, z: 0, radius: 80 }

function getTerrainHeight(x, z) {
  if (x > hotelArea.xMin && x < hotelArea.xMax && z > hotelArea.zMin && z < hotelArea.zMax) return 1.0
  const distToHub = Math.sqrt((x - hubArea.x) ** 2 + (z - hubArea.z) ** 2)
  if (distToHub < hubArea.radius) return 1.0
  const dz = Math.abs(z)
  const valleyFloor = 140
  const sideFactor = Math.max(0, dz - valleyFloor)
  const falloff = Math.pow(sideFactor / (size / 2.5), 2.2)
  return falloff * 180 + noise2D(x * 0.01, z * 0.01) * 12 * (falloff + 0.1)
}

function isInSkiSlope(x, z) {
  const isRightSide = z > 140
  const isLeftRun = x > -200 && x < -80
  const isRightRun = x > 80 && x < 200
  return (isRightSide && (isLeftRun || isRightRun)) || (z < -140 && x > -160 && x < 160)
}

const geometry = new THREE.PlaneGeometry(size, size, 150, 150)
geometry.rotateX(-Math.PI / 2)
const vertices = geometry.attributes.position
const colors = []
const alphas = []

for (let i = 0; i < vertices.count; i++) {
  const x = vertices.getX(i); const z = vertices.getZ(i); const y = getTerrainHeight(x, z)
  vertices.setY(i, y)
  if (isInSkiSlope(x, z)) colors.push(1, 1, 1)
  else if (y > 100) colors.push(0.98, 0.98, 1)
  else colors.push(0.85, 0.88, 0.92)
  alphas.push((x > hotelArea.xMin && x < hotelArea.xMax && z > hotelArea.zMin && z < hotelArea.zMax) ? 0 : 1)
}

geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
geometry.setAttribute('alpha', new THREE.Float32BufferAttribute(alphas, 1))
geometry.computeVertexNormals()

const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, transparent: true });
const terrain = new THREE.Mesh(geometry, terrainMat)
terrain.receiveShadow = true

terrain.material.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('varying vec3 vColor;', 'varying vec3 vColor;\nvarying float vAlpha;')
    .replace('vColor = color;', 'vColor = color;\nvAlpha = alpha;')
    .replace('#include <color_pars_vertex>', '#include <color_pars_vertex>\nattribute float alpha;');
  shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vColor;', 'varying vec3 vColor;\nvarying float vAlpha;')
    .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a * vAlpha );')
}
scene.add(terrain)

/* ==========================================================
   6. VEGETATION & WORLD MODELS
   ========================================================== */
// TREES (Instanced)
const treeMaxCount = 2000;
const trees = new THREE.InstancedMesh(GEOS.tree, new THREE.MeshStandardMaterial({ color: 0x1a331a, roughness: 0.9 }), treeMaxCount)
const dummy = new THREE.Object3D();
let tIdx = 0
for (let i = 0; i < treeMaxCount; i++) {
  const px = (Math.random() - 0.5) * size; const pz = (Math.random() - 0.5) * size; const h = getTerrainHeight(px, pz)
  if(!(px > 0 && px < 500 && Math.abs(pz) < 100) && !isInSkiSlope(px, pz) && h > 10) {
    dummy.position.set(px, h + 6, pz); dummy.updateMatrix(); trees.setMatrixAt(tIdx++, dummy.matrix)
  }
}
trees.count = tIdx; scene.add(trees)

// EXTERNAL MODELS (Hotel & Cabins)
const loader = new GLTFLoader()
const villageLights = []
let hotelModel
const hotelWindows = []
const lampData = []
let isHotelLoaded = false;

function loadModels() {
  if (isHotelLoaded) return;
  isHotelLoaded = true;

  loader.load('/models/source/hotel.glb', (gltf) => {
    hotelModel = gltf.scene;
    hotelModel.scale.set(8, 8, 8);
    hotelModel.position.set((hotelArea.xMin + hotelArea.xMax) / 2, 0.1, (hotelArea.zMin + hotelArea.zMax) / 2);
    hotelModel.rotation.y = Math.PI;
    hotelModel.traverse((node) => {
      if (node.isMesh) {
        const box = new THREE.Box3().setFromObject(node);
        const sizeVec = new THREE.Vector3(); box.getSize(sizeVec);
        if (sizeVec.y < 0.3 && (box.getCenter(new THREE.Vector3()).y - hotelModel.position.y) < 0.05) { node.visible = false; return; }
        const nodeName = node.name.toLowerCase();
        const matName = node.material?.name?.toLowerCase() || '';
        if ((nodeName.includes('glass') || matName.includes('glass')) && !node.name.includes('_2')) {
            const oldMat = node.material;
            node.material = new THREE.MeshStandardMaterial({
                color: oldMat.color, map: oldMat.map, emissive: new THREE.Color(0x000000), emissiveIntensity: 0,
                polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10
            });
            hotelWindows.push(node);
        }
        node.castShadow = true; node.receiveShadow = true;
      }
    });
    scene.add(hotelModel);

    // SIGN SETUP
    const signGroup = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x111111 })); signGroup.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x333333 })); pole.position.y = 3; signGroup.add(pole);
    const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d');
    canvas.width = 512; canvas.height = 256;
    ctx.fillStyle = '#440000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#ffaa00'; ctx.lineWidth = 20; ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
    ctx.fillStyle = '#ffffff'; ctx.font = 'Bold 110px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('HOTEL', canvas.width / 2, canvas.height / 2);
    const textTexture = new THREE.CanvasTexture(canvas);
    const board = new THREE.Mesh(new THREE.BoxGeometry(5, 2, 0.4), new THREE.MeshStandardMaterial({ map: textTexture, emissiveMap: textTexture, emissive: new THREE.Color(0x000000), emissiveIntensity: 0 }));
    board.position.y = 6; signGroup.add(board);
    const signLight = new THREE.PointLight(0xff3300, 0, 15); signLight.position.set(0, 6, 2); signGroup.add(signLight);
    signGroup.position.set(0, 5.5, 0); hotelModel.add(signGroup);
    hotelModel.userData.rotatingSign = signGroup; hotelModel.userData.signBoard = board; hotelModel.userData.signLight = signLight; hotelModel.userData.textTexture = textTexture;
  });

  loader.load('/models/source/winter_cabin.glb', (gltf) => {
    [{ x: 40, z: -40, rot: -140 }, { x: 80, z: -60, rot: 180 }, { x: 120, z: -30, rot: -230 }].forEach((spot) => {
      const cabin = gltf.scene.clone(); cabin.scale.set(80, 80, 80); cabin.position.set(spot.x, 1.0, spot.z);
      cabin.rotation.y = Math.PI + (spot.rot * Math.PI / 180); scene.add(cabin);
      const pLight = new THREE.PointLight(0xffaa00, 0, 100); pLight.position.set(spot.x, 20, spot.z);
      scene.add(pLight); villageLights.push(pLight);
    });
  });
}
loadModels();

/* ==========================================================
   7. DECORATIONS (Hotel Front, Gateway, Fence)
   ========================================================== */
// HOTEL FRONT DECORATION
const hotelEntryPos = { x: 430, z: 0 };
const decorationGroup = new THREE.Group();
const iceLights = [];
const treeMat = new THREE.MeshStandardMaterial({ color: 0x051a05 });
const uTreeMap = [{tx: -90, tz: -50}, {tx: -90, tz: -20}, {tx: -90, tz: 20}, {tx: -90, tz: 50}, {tx: -70, tz: -65}, {tx: -45, tz: -75}, {tx: -20, tz: -85}, {tx: -70, tz: 65}, {tx: -45, tz: 75}, {tx: -20, tz: 85}];

uTreeMap.forEach(pos => {
    const tree = new THREE.Mesh(GEOS.tree, treeMat);
    tree.position.set(pos.tx, 6, pos.tz);
    decorationGroup.add(tree);
});

const uArtMap = [{ x: -65, z: -45, geo: GEOS.iceStar }, { x: -45, z: -55, geo: GEOS.icePyramid }, { x: -25, z: -65, geo: GEOS.iceShard }, { x: -65, z: 45, geo: GEOS.iceTwist }, { x: -45, z: 55, geo: GEOS.iceGem }, { x: -25, z: 65, geo: GEOS.iceColumn }];

uArtMap.forEach((pos, i) => {
    const sculpture = new THREE.Mesh(pos.geo, iceMat);
    sculpture.position.set(pos.x, 6, pos.z);
    decorationGroup.add(sculpture);
    const iLight = new THREE.PointLight(i < 3 ? 0x00ffff : 0xaa00ff, 0, 45);
    iLight.position.set(pos.x, 2, pos.z);
    decorationGroup.add(iLight);
    iceLights.push(iLight);
});
decorationGroup.position.set(hotelEntryPos.x - 10, 0.5, hotelEntryPos.z);
scene.add(decorationGroup);

// RESORT GATEWAY
const arrivalPos = { x: -300, z: 0 };
const arrivalGroup = new THREE.Group();
const gatewayStoneMat = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 1.0 });
const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

const welcomeCanvas = document.createElement('canvas');
const wCtx = welcomeCanvas.getContext('2d');
welcomeCanvas.width = 1024; welcomeCanvas.height = 256;
wCtx.fillStyle = '#111111'; wCtx.fillRect(0, 0, welcomeCanvas.width, welcomeCanvas.height);
wCtx.strokeStyle = '#ffaa00'; wCtx.lineWidth = 20; wCtx.strokeRect(10, 10, welcomeCanvas.width - 20, welcomeCanvas.height - 20);
wCtx.fillStyle = '#ffffff'; wCtx.font = 'Bold 140px Arial'; wCtx.textAlign = 'center'; wCtx.textBaseline = 'middle'; wCtx.fillText('WELCOME', welcomeCanvas.width / 2, welcomeCanvas.height / 2);
const welcomeTexture = new THREE.CanvasTexture(welcomeCanvas);
const welcomeMat = new THREE.MeshStandardMaterial({ map: welcomeTexture, emissiveMap: welcomeTexture, emissive: new THREE.Color(0x000000), emissiveIntensity: 2.0 });

const towerGeo = new THREE.CylinderGeometry(4, 5, 35, 8);
const towerL = new THREE.Mesh(towerGeo, gatewayStoneMat); towerL.position.set(0, 17.5, -22); arrivalGroup.add(towerL);
const towerR = new THREE.Mesh(towerGeo, gatewayStoneMat); towerR.position.set(0, 17.5, 22); arrivalGroup.add(towerR);
const arch = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 50), gatewayStoneMat); arch.position.set(0, 32, 0); arrivalGroup.add(arch);
const gatewaySign = new THREE.Mesh(new THREE.BoxGeometry(2, 10, 45), welcomeMat); gatewaySign.position.set(0, 38, 0); arrivalGroup.add(gatewaySign);

const gatewayLanterns = [];
[60, 100, 140].forEach((zOffset, index) => {
    [-1, 1].forEach(side => {
        const currentZ = zOffset * side;
        const tree = new THREE.Mesh(GEOS.tree, new THREE.MeshStandardMaterial({ color: 0x112211 }));
        tree.position.set(0, 6, currentZ); tree.scale.set(1.5, 1.5, 1.5); arrivalGroup.add(tree);
        if (index < 2) {
            const lGroup = new THREE.Group();
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 15), new THREE.MeshStandardMaterial({color: 0x111111})); post.position.y = 7.5; lGroup.add(post);
            const light = new THREE.PointLight(0xffaa00, 0, 60);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.8), lanternGlowMat.clone()); bulb.position.y = 15; light.position.y = 15;
            lGroup.add(light, bulb); lGroup.position.set(8, 0, (zOffset + 20) * side); arrivalGroup.add(lGroup);
            gatewayLanterns.push({ light, bulb });
        }
    });
});
const archLightL = new THREE.PointLight(0xffffff, 0, 45); archLightL.position.set(8, 30, -15); arrivalGroup.add(archLightL);
const archLightR = new THREE.PointLight(0xffffff, 0, 45); archLightR.position.set(8, 30, 15); arrivalGroup.add(archLightR);
gatewayLanterns.push({ light: archLightL, bulb: { material: { color: { setHex: () => {} } } } }, { light: archLightR, bulb: { material: { color: { setHex: () => {} } } } });
arrivalGroup.position.set(arrivalPos.x, getTerrainHeight(arrivalPos.x, arrivalPos.z), arrivalPos.z);
scene.add(arrivalGroup);

// BOULDERS
function createOrganicStone(x, z) {
    const group = new THREE.Group();
    const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), corridorStoneMat);
    const sX = 6 + Math.random() * 4; const sY = 4 + Math.random() * 3; const sZ = 6 + Math.random() * 4;
    stone.scale.set(sX, sY, sZ); stone.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI);
    group.add(stone);
    const snow = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), snowCapMat);
    snow.scale.set(sX * 1.1, sY * 0.4, sZ * 1.1); snow.position.y = sY * 0.5; group.add(snow);
    group.position.set(x, getTerrainHeight(x, z) + 1, z); scene.add(group);
}

// SKI RACKS & FENCES
[-270, -230, -190].forEach((x, index) => {
    createSkiRack(scene, x, -35, getTerrainHeight);
    createSkiRack(scene, x, 35, getTerrainHeight);  
    if (index === 0 || index === 2) { [-1, 1].forEach(side => createOrganicStone(x, side * 50)); }
});

function createExtensionFence(sideZ) {
    const startX = -175; const endX = -80; const posts = 4;
    for (let i = 0; i <= posts; i++) {
        const x = startX + (endX - startX) * (i / posts); const y = getTerrainHeight(x, sideZ);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 6), woodMat); post.position.set(x, y + 3, sideZ); scene.add(post);
        if (i < posts) {
            const dist = Math.abs((startX + (endX - startX) * ((i + 1) / posts)) - x);
            const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, dist), new THREE.MeshStandardMaterial({ color: 0x887766 }));
            rope.position.set(x + (dist/2), y + 4.5, sideZ); rope.rotation.z = Math.PI / 2; scene.add(rope);
        }
        if (i === 0 || i === posts) createOrganicStone(x, sideZ > 0 ? sideZ + 15 : sideZ - 15);
    }
}
createExtensionFence(-35); createExtensionFence(35);

/* ==========================================================
   8. SKI SYSTEMS & SIMULATION
   ========================================================== */
const liftSystems = [
    createLiftSystem(scene, getTerrainHeight, -160, -480, -100, true),
    createLiftSystem(scene, getTerrainHeight, 160, -480, -100, true),
    createLiftSystem(scene, getTerrainHeight, -200, 480, 120, false),
    createLiftSystem(scene, getTerrainHeight, -80, 480, 120, false),
    createLiftSystem(scene, getTerrainHeight, 80, 480, 120, false),
    createLiftSystem(scene, getTerrainHeight, 200, 480, 120, false)
];

const skiers = [];
const skierGroup = new THREE.Group();
scene.add(skierGroup);

loader.load('models/source/skier.glb', (gltf) => {
    const modelTemplate = gltf.scene;

    const spawnConfig = [
        { count: 8, zStart: -480, zEnd: -160, xMid: 0, xVar: 180, cW: 35 },
        { count: 6, zStart: 480, zEnd: 160, xMid: -140, xVar: 50, cW: 12 },
        { count: 6, zStart: 480, zEnd: 160, xMid: 140, xVar: 50, cW: 12 }
    ];

    spawnConfig.forEach(cfg => {
        for (let i = 0; i < cfg.count; i++) {
            const model = modelTemplate.clone();
            model.scale.set(5, 5, 5);
            skierGroup.add(model);

            const laneIndex = i % 3;
            const xPos = cfg.xMid + ((laneIndex - 1) * (cfg.xVar / 2));

            skiers.push({
                mesh: model,
                originalSideX: xPos,
                sideX: xPos,
                zStart: cfg.zStart,
                zEnd: cfg.zEnd,
                speed: 0.06 + (laneIndex * 0.04),
                progress: (i / cfg.count),
                cW: cfg.cW,
                cF: 1.2,
                off: (laneIndex * Math.PI / 2),
                yOffset: 10,
                isReverse: cfg.zStart > 0
            });
        }
    });
});

/* ==========================================================
   9. GLOBAL LIGHTING & ENVIRONMENT
   ========================================================== */
const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(200, 400, 100); scene.add(sun)
const ambient = new THREE.AmbientLight(0xffffff, 0.6); scene.add(ambient)
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x4444ff, 0.4); scene.add(hemiLight);

// ICE RINK
const ice = new THREE.Mesh(new THREE.CircleGeometry(35, 32), new THREE.MeshStandardMaterial({ color: 0x88ccff, metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.6 }));
ice.rotation.x = -Math.PI / 2; ice.position.set(50, 1.1, 40); scene.add(ice);
const skatingGroup = new THREE.Group(); skatingGroup.position.set(50, 1.1, 40); scene.add(skatingGroup);
for(let i=0; i<4; i++) {
    const skater = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1, 4, 8), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
    skater.position.set(Math.cos((i/4)*Math.PI*2)*15, 1, Math.sin((i/4)*Math.PI*2)*15); skatingGroup.add(skater);
}

// STREET LAMPS
function createStreetLamp(x, z) {
    const group = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 15), new THREE.MeshStandardMaterial({color: 0x111111})); post.position.y = 7.5; group.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial({color: 0x000000})); bulb.position.y = 16; group.add(bulb);
    const light = new THREE.PointLight(0xffaa00, 0, 50); light.position.set(0, 16, 0); group.add(light);
    group.position.set(x, getTerrainHeight(x, z), z); scene.add(group); lampData.push({ bulb, light });
}
createStreetLamp(40, 0); createStreetLamp(130, 0);

// SNOW PARTICLES
const snowCount = 6000;
const snowPositions = new Float32Array(snowCount * 3)
for (let i = 0; i < snowCount * 3; i += 3) {
    snowPositions[i] = (Math.random()-0.5)*size; snowPositions[i+1] = Math.random()*500; snowPositions[i+2] = (Math.random()-0.5)*size
}
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3))
const snowParticles = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, transparent: true, opacity: 0.7 }))
scene.add(snowParticles)

// CENTRAL BONFIRE
const firePos = { x: 200, z: 0 };
const bonfireGroup = new THREE.Group();
const pit = new THREE.Mesh(new THREE.TorusGeometry(8, 2, 8, 16), new THREE.MeshStandardMaterial({ color: 0x444444 })); pit.rotation.x = Math.PI / 2; bonfireGroup.add(pit);
for (let i = 0; i < 5; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 10), woodMat);
    log.rotation.z = Math.PI / 2; log.rotation.y = (i / 5) * Math.PI * 2; log.position.y = 1; bonfireGroup.add(log);
}
// Circular Benches
const benchGeo = new THREE.BoxGeometry(12, 1.5, 4);
for (let i = 0; i < 4; i++) {
    const benchAngle = (i / 4) * Math.PI * 2;
    const bench = new THREE.Mesh(benchGeo, woodMat);
    bench.position.set(Math.cos(benchAngle) * 20, 1, Math.sin(benchAngle) * 20); bench.rotation.y = -benchAngle + Math.PI / 2;
    const legGeo = new THREE.BoxGeometry(1, 2, 1);
    [-5, 5].forEach(lx => { const leg = new THREE.Mesh(legGeo, woodMat); leg.position.set(lx, -1, 0); bench.add(leg); });
    bonfireGroup.add(bench);
}
const fireLight = new THREE.PointLight(0xff6600, 0, 100); fireLight.position.set(0, 5, 0); bonfireGroup.add(fireLight);
bonfireGroup.position.set(firePos.x, getTerrainHeight(firePos.x, firePos.z), firePos.z);
scene.add(bonfireGroup);

/* ==========================================================
   10. INTERACTION & INPUT
   ========================================================== */
let isNight = false;
const clock = new THREE.Clock();
let cameraTargetPos = new THREE.Vector3(-450, 180, 250);
let controlsTargetPos = new THREE.Vector3(100, 0, 0);
let isTransitioning = false;

window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase(); // Create the 'key' variable here

    // --- NIGHT TOGGLE ---
    if(key === 'n') {
        isNight = !isNight;
        scene.background.setHex(isNight ? nightColor : dayColor); 
        scene.fog.color.setHex(isNight ? nightColor : dayColor);
        sun.intensity = isNight ? 0.05 : 1.2; 
        ambient.intensity = isNight ? 0.1 : 0.6;
        skierGroup.visible = !isNight;
        
        lampData.forEach(l => { 
            l.light.intensity = isNight ? 4 : 0; 
            l.bulb.material.color.setHex(isNight ? 0xffffaa : 0x000000); 
        });
        
        villageLights.forEach(l => l.intensity = isNight ? 60 : 0);
        
        hotelWindows.forEach(win => {
            const occupied = Math.random() > 0.3;
            win.material.emissiveIntensity = isNight && occupied ? (10 + Math.random()*10) : 0;
            win.material.emissive.setHex(isNight ? 0xffaa00 : 0x000000);
        });

        if (hotelModel && hotelModel.userData.signBoard) {
            hotelModel.userData.signBoard.material.emissive.setHex(isNight ? 0xff3300 : 0x000000);
            hotelModel.userData.signBoard.material.emissiveIntensity = isNight ? 2.5 : 0;
            hotelModel.userData.signLight.intensity = isNight ? 15 : 0;
        }

        updateHUD(myHUD, isNight);
        fireLight.intensity = isNight ? 50 : 0;
        
        gatewayLanterns.forEach(l => { 
            l.light.intensity = isNight ? 200 : 0; 
            l.bulb.material.color = isNight ? new THREE.Color(0xffcc00) : new THREE.Color(0x000000); 
        });
        
        welcomeMat.emissive.setHex(isNight ? 0xffaa00 : 0x000000);
        welcomeMat.emissiveIntensity = isNight ? 2 : 0;
    } // End of 'N' block

    // --- TELEPORT ---
    if (key === 'h') { // Hotel
        cameraTargetPos.set(500, 60, 100);
        controlsTargetPos.set(430, 5, 0);
        isTransitioning = true;
    }

    if (key === 'g') { // Gateway
        cameraTargetPos.set(-450, 60, 100);
        controlsTargetPos.set(-300, 5, 0);
        isTransitioning = true;
    }

    if (key === 'r') { // Reset
        cameraTargetPos.set(-450, 180, 250);
        controlsTargetPos.set(100, 0, 0);
        isTransitioning = true;
    }
});

/* ==========================================================
   11. CORE ANIMATION LOOP
   ========================================================== */
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta(); const elapsed = clock.getElapsedTime();
    controls.update();

    // Optimized Snow Logic
    const posAttr = snowParticles.geometry.attributes.position;
    for (let i = 1; i < posAttr.array.length; i += 3) {
        posAttr.array[i] -= 0.8;
        if (posAttr.array[i] < 0) posAttr.array[i] = 500;
    }
    posAttr.needsUpdate = true;

    if (skatingGroup) skatingGroup.rotation.y += delta * 0.5;
    if (hotelModel && hotelModel.userData.rotatingSign) hotelModel.userData.rotatingSign.rotation.y += delta * 1.0;

    // Combined Night Decoration Loop
    if (isNight) {
        fireLight.intensity = 40 + Math.sin(elapsed * 15) * 20;
        decorationGroup.children.forEach((child) => {
            if (child.isMesh && child.material.transmission > 0) {
                child.rotation.y += delta * 0.2; child.rotation.x += delta * 0.05;
            }
        });
        iceLights.forEach((l, i) => { l.intensity = 20 + (i < 3 ? Math.sin(elapsed * 1.5) : Math.cos(elapsed * 1.5)) * 15; });
    }

    if (isTransitioning) {
        // Smoothly move camera and target
        camera.position.lerp(cameraTargetPos, 0.07);
        controls.target.lerp(controlsTargetPos, 0.07);

        // distance threshold
        if (camera.position.distanceTo(cameraTargetPos) < 1.0) {
            isTransitioning = false;
        }
    }

    controls.update();

    animateSystems(delta, elapsed, liftSystems, skiers, getTerrainHeight, isNight);
    renderer.render(scene, camera);
}

// START THE SCENE
animate();