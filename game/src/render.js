// Sabotase Dapur — render: the Three.js scene. One dense kitchen in a
// 3/4 top-down view, camera height ~12 so the turkey and Bram stay LARGE
// and readable. All hero furniture is Blender GLB; the room shell (floor,
// walls, window, rug, rail) is built here from primitives. The camera
// follows with exponential smoothing (1 - exp(-rate*dt)), never a fixed
// lerp, and hard-cuts on respawn.

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { ROOM, FURNITURE, COVER, CAMERA, SITES, BRAM } from './config.js';

const ASSETS = ['oven', 'table', 'knife', 'pantry', 'cage', 'crate', 'drawer', 'door', 'turkey', 'bram', 'corn'];

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 384;
  const g = c.getContext('2d');
  const cols = ['#c9b18c', '#b39a78'];
  const tw = 64, th = 64;
  // Deterministic per-tile wear: a hash of the tile index tints each tile
  // a little warmer or darker, so the floor is never a flat checkerboard.
  const hash = (x, y) => {
    const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = cols[(x + y) % 2];
    g.fillRect(x * tw, y * th, tw, th);
    const h = hash(x, y);
    g.fillStyle = h < 0.5 ? `rgba(255,214,150,${0.02 + h * 0.06})` : `rgba(40,25,10,${0.02 + (h - 0.5) * 0.09})`;
    g.fillRect(x * tw, y * th, tw, th);
    // A worn corner on some tiles: years of feet.
    if (h > 0.72) {
      g.fillStyle = 'rgba(60,40,20,0.08)';
      g.beginPath();
      g.arc(x * tw + tw * (0.2 + h * 0.6), y * th + th * (0.2 + (1 - h) * 0.6), 12 + h * 10, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,0.05)';
    g.fillRect(x * tw, y * th, tw, 2);
    g.fillRect(x * tw, y * th, 2, th);
  }
  // Speckles so the floor is not flat plastic.
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(60,40,20,${0.03 + Math.random() * 0.05})`;
    g.fillRect(Math.random() * 512, Math.random() * 384, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Wood grain for the wainscot: vertical streaks, deterministic.
function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6b4a2f';
  g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    const h = Math.sin(x * 0.7) * 0.5 + 0.5;
    g.fillStyle = `rgba(40,22,8,${0.08 + h * 0.16})`;
    g.fillRect(x, 0, 2, 128);
    g.fillStyle = `rgba(214,164,110,${0.04 + (1 - h) * 0.06})`;
    g.fillRect(x + 2, 0, 1, 128);
  }
  // A knot here and there.
  for (const [kx, ky] of [[30, 40], [90, 90], [60, 15]]) {
    g.strokeStyle = 'rgba(40,22,8,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(kx, ky, 5, 8, 0, 0, Math.PI * 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Framed pictures: a painted scene, not a flat beige panel. Two variants
// — a pumpkin still life and autumn hills — drawn once, shared.
function pictureTexture(variant) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const g = c.getContext('2d');
  if (variant === 0) {
    // Pumpkin still life on a table.
    const grad = g.createLinearGradient(0, 0, 0, 96);
    grad.addColorStop(0, '#e8c890');
    grad.addColorStop(1, '#a87c48');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 96);
    g.fillStyle = '#7a4a20';
    g.fillRect(0, 66, 128, 30);
    g.fillStyle = '#d97a1e';
    g.beginPath();
    g.arc(64, 52, 24, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#a34d08';
    g.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.arc(64 + i * 8, 52, 24, -0.5, 0.5);
      g.stroke();
    }
    g.strokeStyle = '#4a6a20';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(64, 28);
    g.lineTo(64, 18);
    g.stroke();
    g.fillStyle = '#c22e2e';
    g.beginPath();
    g.arc(28, 58, 8, 0, Math.PI * 2);
    g.arc(100, 60, 7, 0, Math.PI * 2);
    g.fill();
  } else {
    // Autumn hills under a low sun.
    const grad = g.createLinearGradient(0, 0, 0, 96);
    grad.addColorStop(0, '#f2b25c');
    grad.addColorStop(0.6, '#e08a4a');
    grad.addColorStop(1, '#8a5a30');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 96);
    g.fillStyle = '#ffd98a';
    g.beginPath();
    g.arc(96, 26, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#6a4a1e';
    g.beginPath();
    g.moveTo(0, 70);
    g.quadraticCurveTo(40, 44, 80, 66);
    g.quadraticCurveTo(110, 78, 128, 64);
    g.lineTo(128, 96);
    g.lineTo(0, 96);
    g.fill();
    g.fillStyle = '#4a3410';
    g.fillRect(34, 46, 4, 18);
    g.beginPath();
    g.arc(36, 42, 12, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rugTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#8a3b2e';
  g.fillRect(0, 0, 256, 192);
  g.strokeStyle = '#d9a441';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 236, 172);
  g.strokeStyle = '#e8dcc0';
  g.lineWidth = 3;
  g.strokeRect(26, 26, 204, 140);
  g.fillStyle = '#d9a441';
  g.beginPath();
  g.arc(128, 96, 26, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class WorldRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2a2118);
    this.scene.fog = new THREE.Fog(0x2a2118, 30, 55);
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 100);
    this.groups = {};
    this.cornMeshes = [];
    this.featherMeshes = [];
    this.cageDoors = [];
    this.doorPanel = null;
    this.doorOpen = 0; // 0 closed .. 1 open
    this.lanternPivot = null;
    this.camTarget = { x: 2, z: 13.5 };
    this.ghostHistory = [];
    this.ghosts = [];
    this.freedTurkeys = [];
    this._ringProgress = -1;
    this._coneRange = -1;
  }

  async loadAssets() {
    const loader = new GLTFLoader();
    for (const name of ASSETS) {
      const gltf = await loader.loadAsync(`assets/${name}.glb`);
      const g = gltf.scene;
      g.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      this.groups[name] = g;
    }
  }

  build(layout) {
    const s = this.scene;
    // --- lights ---
    this.ambientLight = new THREE.AmbientLight(0xffe8c8, 0.55);
    s.add(this.ambientLight);
    const sun = new THREE.DirectionalLight(0xffe0b8, 1.6);
    this.sunLight = sun;
    sun.position.set(6, 20, 24);
    sun.target.position.set(12, 0, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -4; sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -4;
    sun.shadow.camera.far = 60;
    sun.shadow.bias = -0.0005;
    s.add(sun);
    s.add(sun.target);
    this.ovenLight = new THREE.PointLight(0xff7a2a, 12, 9, 2);
    this.ovenLight.position.set(4.5, 1.6, 2.4);
    s.add(this.ovenLight);
    this.doorLight = new THREE.PointLight(0x7dff8a, 0, 7, 2);
    this.doorLight.position.set(20.5, 2.0, 2.0);
    s.add(this.doorLight);
    // Warm evening light through the window: a second warm point so the
    // north side of the room is not flat.
    const winLight = new THREE.PointLight(0xffb060, 6, 8, 2);
    winLight.position.set(13, 2.5, 3);
    s.add(winLight);
    // Celebration light: dark until the turkey wins, then a warm golden
    // wash over the middle of the room where the freed turkeys celebrate
    // — the win shot must read bright, not dusk-dark.
    this.winLight = new THREE.PointLight(0xffd23e, 0, 16, 1.6);
    this.winLight.position.set(19, 3.5, 7);
    s.add(this.winLight);

    // --- floor + rug ---
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM.w, ROOM.h),
      new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(ROOM.w / 2, 0, ROOM.h / 2);
    floor.receiveShadow = true;
    s.add(floor);
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 3.6),
      new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.95 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(8, 0.02, 10.5);
    rug.receiveShadow = true;
    s.add(rug);

    // --- walls (muted plaster, dark wood wainscot with grain) ---
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.95 });
    const wainsMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.85 });
    const mkWall = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      s.add(m);
      const wains = new THREE.Mesh(new THREE.BoxGeometry(w === 0.5 ? 0.56 : w, 1.0, d === 0.5 ? 0.56 : d), wainsMat);
      wains.position.set(x, 0.5, z);
      s.add(wains);
      return m;
    };
    // North wall with a gap for the back door (x 19.6..21.4).
    mkWall(19.6, ROOM.wallH, 0.5, 9.8, ROOM.wallH / 2, 0.25);
    mkWall(2.6, ROOM.wallH, 0.5, 22.7, ROOM.wallH / 2, 0.25);
    mkWall(24, ROOM.wallH, 0.5, 12, ROOM.wallH / 2, 15.75); // south
    mkWall(0.5, ROOM.wallH, 16, 0.25, ROOM.wallH / 2, 8); // west
    mkWall(0.5, ROOM.wallH, 16, 23.75, ROOM.wallH / 2, 8); // east
    // Window on the north wall, warm evening light.
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.4),
      new THREE.MeshBasicMaterial({ color: 0xffc46b }),
    );
    win.position.set(13, 1.9, 0.51);
    s.add(win);
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.6, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.8 }),
    );
    winFrame.position.set(13, 1.9, 0.48);
    s.add(winFrame);
    // Re-add the glowing pane in front of the frame's hole.
    win.position.z = 0.53;
    // Window mullions: a cross of dark wood, so the pane reads as a
    // window instead of a blank beige rectangle.
    const mullV = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 1.4, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.8 }),
    );
    mullV.position.set(13, 1.9, 0.55);
    s.add(mullV);
    const mullH = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.07, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.8 }),
    );
    mullH.position.set(13, 1.9, 0.55);
    s.add(mullH);

    // Wall pictures (seeded decoration) — painted scenes in dark frames.
    const picTex = [pictureTexture(0), pictureTexture(1)];
    let picIdx = 0;
    for (const d of layout.deco) {
      if (d.kind !== 'picture') continue;
      const frame = new THREE.Mesh(
        new THREE.PlaneGeometry(d.w + 0.16, d.w * 0.7 + 0.16),
        new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: 0.8 }),
      );
      frame.position.set(d.x, 2.1, 0.52);
      s.add(frame);
      const pic = new THREE.Mesh(
        new THREE.PlaneGeometry(d.w, d.w * 0.7),
        new THREE.MeshStandardMaterial({ map: picTex[picIdx % 2], roughness: 0.9 }),
      );
      picIdx++;
      pic.position.set(d.x, 2.1, 0.53);
      s.add(pic);
    }
    // Floor stains (seeded decoration).
    for (const d of layout.deco) {
      if (d.kind !== 'stain') continue;
      const stain = new THREE.Mesh(
        new THREE.CircleGeometry(d.r, 20),
        new THREE.MeshBasicMaterial({ color: 0x3a2a18, transparent: true, opacity: 0.18, depthWrite: false }),
      );
      stain.rotation.x = -Math.PI / 2;
      stain.position.set(d.x, 0.015, d.z);
      s.add(stain);
    }

    // Hanging pot rail near the oven — copper pots. Metalness stays low:
    // bare metal with no environment map renders black, so the copper
    // reads through a warm colour and a little emissive instead.
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 3, 8),
      new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.5, metalness: 0.3 }),
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.set(8, 2.6, 2.0);
    s.add(rail);
    for (let i = 0; i < 3; i++) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.16, 0.3, 12),
        new THREE.MeshStandardMaterial({ color: 0xc87a3a, roughness: 0.4, metalness: 0.3, emissive: 0x3a1f08, emissiveIntensity: 0.5 }),
      );
      pot.position.set(7 + i * 1.0, 2.35, 2.0);
      pot.castShadow = true;
      s.add(pot);
    }

    // --- furniture from the layout ---
    const place = (name, x, z, rotY = 0, y = 0) => {
      const g = this.groups[name].clone();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      s.add(g);
      return g;
    };
    place('oven', 4.5, 0.95);
    place('table', 8, 6);
    place('pantry', 22.9, 5, -Math.PI / 2);
    place('drawer', 13, 0.95);
    const doorPlaced = place('door', 20.5, 0.75);
    const cageA = place('cage', 19.0, 12.6);
    const cageB = place('cage', 21.6, 12.6);
    place('crate', 12, 9);
    place('crate', 13.2, 9.6);
    place('crate', 12, 9, 0, 0.9); // stacked
    place('crate', 5, 12);
    place('crate', 16.5, 3.5);

    // Cage doors: parent their bars + knob under the door so they swing.
    for (const cage of [cageA, cageB]) {
      const door = cage.getObjectByName('cage_door');
      if (door) {
        cage.updateMatrixWorld(true);
        for (const child of [...cage.children]) {
          if (child.name.startsWith('cage_door_bar') || child.name === 'cage_door_knob') {
            door.attach(child);
          }
        }
        this.cageDoors.push(door);
      }
    }
    // Back door: knob rides the panel (use the placed clone, not the template).
    const panel = doorPlaced.getObjectByName('door_panel');
    if (panel) {
      doorPlaced.updateMatrixWorld(true);
      const knob = doorPlaced.getObjectByName('door_knob');
      if (knob) panel.attach(knob);
      this.doorPanel = panel;
    }

    // Corn pickups — scaled up 1.35x so they read at a glance, not only
    // when looked for: they are the game's score pickups.
    for (const c of layout.corn) {
      const g = this.groups.corn.clone();
      g.position.set(c.x, 0, c.z);
      g.rotation.y = Math.random() * Math.PI;
      g.scale.setScalar(1.35);
      s.add(g);
      this.cornMeshes.push(g);
    }

    // Turkey + Bram (single live instances; the GLB groups are reused).
    this.turkeyGroup = this.groups.turkey;
    this.turkeyGroup.position.set(2, 0, 13.5);
    s.add(this.turkeyGroup);
    this.farmerGroup = this.groups.bram;
    this.farmerGroup.position.set(12, 0, 4);
    s.add(this.farmerGroup);
    // Lantern pivot: frame + glass + handle swing together from the top.
    const lanFrame = this.farmerGroup.getObjectByName('bram_lantern_frame');
    if (lanFrame) {
      const pivot = new THREE.Group();
      const p = new THREE.Vector3();
      lanFrame.getWorldPosition(p);
      this.farmerGroup.updateMatrixWorld(true);
      pivot.position.copy(this.farmerGroup.worldToLocal(p.clone()));
      this.farmerGroup.add(pivot);
      pivot.attach(lanFrame);
      const glass = this.farmerGroup.getObjectByName('bram_lantern_glass');
      if (glass) pivot.attach(glass);
      const handle = this.farmerGroup.getObjectByName('bram_lantern_handle');
      if (handle) pivot.attach(handle);
      this.lanternPivot = pivot;
    }

    // Knife: starts on the table.
    this.knifeGroup = this.groups.knife;
    this.knifeGroup.position.set(8, 1.06, 6);
    this.knifeGroup.rotation.set(0, 0.6, 0);
    s.add(this.knifeGroup);
    // The blade must read as STEEL: the GLB's steel (metalness 0.9) has
    // no environment map to reflect, so it renders near-black. Swap it
    // for a bright low-metal steel with a self-lit sheen, and lay a thin
    // white glint strip along the blade's top edge — measured from the
    // blade's own bounding box, so it lands right whatever the orientation.
    this.knifeGroup.updateMatrixWorld(true);
    const blade = this.knifeGroup.getObjectByName('knife_blade');
    if (blade) {
      const steel = new THREE.MeshStandardMaterial({
        color: 0xeef2f6, metalness: 0.35, roughness: 0.2,
        emissive: 0x9aa7b4, emissiveIntensity: 0.35,
      });
      blade.material = steel;
      const tip = this.knifeGroup.getObjectByName('knife_tip');
      if (tip) tip.material = steel;
      const bb = new THREE.Box3().setFromObject(blade);
      const size = new THREE.Vector3();
      bb.getSize(size);
      const center = new THREE.Vector3();
      bb.getCenter(center);
      const longZ = size.z >= size.x;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(longZ ? 0.035 : size.x, 0.02, longZ ? size.z : 0.035),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      const local = this.knifeGroup.worldToLocal(center.clone());
      strip.position.set(local.x, local.y + size.y / 2 + 0.006, local.z);
      this.knifeGroup.add(strip);
    }

    // --- Si Kucing: a small dark-grey cat from primitives ---
    this.catGroup = new THREE.Group();
    const catMat = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.9 });
    const catBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), catMat);
    catBody.scale.set(1, 0.75, 1.6);
    catBody.position.y = 0.22;
    catBody.castShadow = true;
    this.catGroup.add(catBody);
    const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), catMat);
    catHead.position.set(0, 0.42, 0.42);
    catHead.castShadow = true;
    this.catGroup.add(catHead);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.13, 8), catMat);
      ear.position.set(sx * 0.09, 0.58, 0.4);
      this.catGroup.add(ear);
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x7dff8a }),
      );
      eye.position.set(sx * 0.06, 0.45, 0.56);
      this.catGroup.add(eye);
    }
    const catTail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.5, 8), catMat);
    catTail.position.set(0, 0.4, -0.5);
    catTail.rotation.x = -0.9;
    this.catGroup.add(catTail);
    const catChest = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 }),
    );
    catChest.scale.set(1, 1.2, 0.6);
    catChest.position.set(0, 0.24, 0.38);
    this.catGroup.add(catChest);
    s.add(this.catGroup);
    // Cat vision cone (small, orange; red while it stares at the turkey).
    this.catCone = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.catCone.position.y = 0.05;
    s.add(this.catCone);
    // "!" above the cat while it is alerting Bram.
    this.catAlert = new THREE.Group();
    const bangBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.03), new THREE.MeshBasicMaterial({ color: 0xff3b2e }));
    bangBar.position.y = 0.12;
    const bangDot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.03), new THREE.MeshBasicMaterial({ color: 0xff3b2e }));
    bangDot.position.y = -0.1;
    this.catAlert.add(bangBar);
    this.catAlert.add(bangDot);
    this.catAlert.visible = false;
    s.add(this.catAlert);
    // "?" above the cat while it STALKS (crouching, creeping): a torus
    // arc + dot, amber — the stalk reads at a glance, distinct from the
    // red "!" of the alert.
    this.catStalk = new THREE.Group();
    const qArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.035, 8, 14, 4.4),
      new THREE.MeshBasicMaterial({ color: 0xffb020 }),
    );
    qArc.position.y = 0.14;
    qArc.rotation.z = 0.6;
    const qDot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), new THREE.MeshBasicMaterial({ color: 0xffb020 }));
    qDot.position.y = -0.12;
    this.catStalk.add(qArc);
    this.catStalk.add(qDot);
    this.catStalk.visible = false;
    s.add(this.catStalk);

    // --- Thanksgiving in progress: the table is being set ---
    // All of these are visual dressing on top of the table (the table's
    // collision rect is unchanged) and against the walls — nothing here
    // blocks movement, so the sim, the paths and the bot are untouched.
    const tableProps = [];
    const woodMid = new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.85 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.3 });
    const pumpkinMat = new THREE.MeshStandardMaterial({ color: 0xd97a1e, roughness: 0.8 });
    const addProp = (mesh, x, y, z, ry = 0) => {
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      s.add(mesh);
      tableProps.push(mesh);
      return mesh;
    };
    // Cutting board with dough + rolling pin (west end of the table).
    addProp(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.45), woodMid), 6.5, 1.03, 6.5, 0.3);
    const dough = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 16), cream);
    addProp(dough, 6.5, 1.08, 6.5);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.55, 10), woodMid);
    pin.rotation.z = Math.PI / 2;
    addProp(pin, 6.5, 1.09, 5.5, 0.5);
    // Serving platter with the roast, a small pumpkin, stacked plates.
    // The roast is the centrepiece of the Thanksgiving table: bigger,
    // with a warm glow so it reads at a glance from the top-down camera.
    addProp(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.3, emissive: 0x3a2408, emissiveIntensity: 0.6 })), 9.6, 1.04, 5.6);
    const roast = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0x8a5424, roughness: 0.7, emissive: 0x2a1408, emissiveIntensity: 0.5 }),
    );
    roast.scale.set(1.4, 0.55, 1);
    addProp(roast, 9.6, 1.12, 5.6);
    const tablePumpkin = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), pumpkinMat);
    tablePumpkin.scale.y = 0.8;
    addProp(tablePumpkin, 9.7, 1.18, 6.6);
    const plate1 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.04, 18), cream);
    addProp(plate1, 7.2, 1.03, 5.4);
    const plate2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.04, 18), cream);
    addProp(plate2, 7.2, 1.07, 5.4);
    // A jar of preserves.
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.3, metalness: 0.1 }),
    );
    addProp(jar, 6.3, 1.14, 5.3);
    // Floor dressing, tucked against the walls: a pumpkin by the oven,
    // a flour sack on the west wall, firewood for the oven, a basket of
    // apples in the south-east corner, a doormat at the back door.
    const floorPumpkin = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), pumpkinMat);
    floorPumpkin.scale.y = 0.8;
    addProp(floorPumpkin, 0.85, 0.34, 3.4);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 8), woodMid);
    addProp(stem, 0.85, 0.72, 3.4);
    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.95 }),
    );
    sack.scale.set(1, 0.85, 1);
    addProp(sack, 0.8, 0.32, 8.6);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8), woodMid);
      log.rotation.z = Math.PI / 2;
      addProp(log, 6.9, 0.1 + i * 0.17, 1.05);
    }
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.32, 0.35, 14),
      new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.9 }),
    );
    addProp(basket, 22.7, 0.18, 14.4);
    const appleMat = new THREE.MeshStandardMaterial({ color: 0xc22e2e, roughness: 0.6 });
    for (const [ax, az] of [[-0.12, -0.08], [0.12, -0.05], [0, 0.12], [0.05, 0.02]]) {
      const apple = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), appleMat);
      addProp(apple, 22.7 + ax, 0.42, 14.4 + az);
    }
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.03, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x5a2a20, roughness: 0.95 }),
    );
    mat.position.set(20.5, 0.02, 2.3);
    mat.receiveShadow = true;
    s.add(mat);
    // Oven steam: three soft wisps above the chimney, alive while the
    // oven still burns (driven by sim time, so runs stay identical).
    this.steamGroup = new THREE.Group();
    this.steamPuffs = [];
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false }),
      );
      puff.position.set(4.5 + (i - 1) * 0.22, 2.3 + i * 0.28, 1.0);
      this.steamGroup.add(puff);
      this.steamPuffs.push(puff);
    }
    s.add(this.steamGroup);
    // Dust motes drifting in the window light — one Points cloud,
    // positions from a fixed hash so the frame is identical every run.
    const dustN = 48;
    const dPos = new Float32Array(dustN * 3);
    for (let i = 0; i < dustN; i++) {
      const h1 = Math.sin(i * 127.1) * 43758.5453;
      const h2 = Math.sin(i * 311.7) * 12543.1234;
      const h3 = Math.sin(i * 74.7) * 9876.5432;
      dPos[i * 3] = 10 + (h1 - Math.floor(h1)) * 6;
      dPos[i * 3 + 1] = 1 + (h2 - Math.floor(h2)) * 2.2;
      dPos[i * 3 + 2] = 2 + (h3 - Math.floor(h3)) * 6;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    this.dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.06, transparent: true, opacity: 0.5, depthWrite: false }));
    this.dust.frustumCulled = false;
    s.add(this.dust);

    // Freed turkeys (hidden until a cage opens).
    for (let i = 0; i < 2; i++) {
      const g = this.groups.turkey.clone();
      g.visible = false;
      s.add(g);
      this.freedTurkeys.push({ group: g, state: 'hidden', t: 0, from: null, to: null });
    }

    // Ghost trail: 3 fading turkey silhouettes while sprinting.
    for (let i = 0; i < 3; i++) {
      const g = this.groups.turkey.clone();
      g.traverse((o) => {
        if (o.isMesh) {
          o.material = new THREE.MeshBasicMaterial({ color: 0x8a5a30, transparent: true, opacity: 0.22 - i * 0.07, depthWrite: false });
          o.castShadow = false;
        }
      });
      g.visible = false;
      s.add(g);
      this.ghosts.push(g);
    }

    // Vision cone: a flat fan rebuilt from Bram's range + state.
    this.coneMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.coneMesh.position.y = 0.06;
    s.add(this.coneMesh);

    // Dotted sight-line (chase / suspicious / search).
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.sightLine = new THREE.Line(lineGeo, new THREE.LineDashedMaterial({ color: 0xff3b2e, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.9 }));
    this.sightLine.visible = false;
    s.add(this.sightLine);

    // Channel progress ring (floats above the channel point). Cyan on
    // purpose: the oven glow is warm orange, so a warm ring disappears
    // into it — the ring must read at a glance in a still.
    this.ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1.02, 32),
      new THREE.MeshBasicMaterial({ color: 0x2ee6ff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.visible = false;
    s.add(this.ringMesh);
    this.ringBg = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1.02, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ringBg.rotation.x = -Math.PI / 2;
    this.ringBg.visible = false;
    s.add(this.ringBg);

    // Particles: one THREE.Points, preallocated.
    const N = 240;
    this._pGeo = new THREE.BufferGeometry();
    this._pPos = new Float32Array(N * 3);
    this._pCol = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) this._pPos[i * 3 + 1] = -10;
    this._pGeo.setAttribute('position', new THREE.BufferAttribute(this._pPos, 3));
    this._pGeo.setAttribute('color', new THREE.BufferAttribute(this._pCol, 3));
    this.points = new THREE.Points(this._pGeo, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    this.points.frustumCulled = false;
    s.add(this.points);

    this.resize(1280, 720);
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  resetKnife() {
    this.knifeGroup.position.set(8, 1.06, 6);
    this.knifeGroup.rotation.set(0, 0.6, 0);
    this.knifeGroup.visible = true;
  }

  grabKnife() {
    // The knife is carried from now on; main.js positions it each frame.
  }

  // --- per-frame visual sync (visual only; the sim owns the numbers) ---
  update(realDt, st) {
    const { turkey, bram, cat, ovenOn, time, feel, channel, doorUnlocked, bramPrints } = st;
    // Si Kucing: position + facing from the sim, bob while walking, cone
    // follows its facing (orange while patrolling, AMBER while stalking,
    // red while staring). A stalking cat crouches low (squashed body) and
    // a dashing one stretches; the "?" floats above it while it stalks.
    if (cat && this.catGroup) {
      const cg = this.catGroup;
      cg.position.set(cat.x, 0, cat.z);
      cg.rotation.y = cat.facing;
      const catAmp = cat.speed > 0.1 ? 1 : 0;
      cg.position.y = 0.03 * Math.abs(Math.sin(time * 9)) * catAmp;
      cg.scale.set(1, cat.mode === 'stalk' ? 0.62 : cat.mode === 'dash' ? 0.85 : 1, cat.mode === 'dash' ? 1.25 : 1);
      const catRange = 4.5;
      const half = 0.55;
      const seg = 16;
      const verts = [0, 0, 0];
      for (let i = 0; i <= seg; i++) {
        const a = -half + (2 * half * i) / seg;
        verts.push(Math.sin(a) * catRange, 0, Math.cos(a) * catRange);
      }
      const idx = [];
      for (let i = 1; i <= seg; i++) idx.push(0, i, i + 1);
      this.catCone.geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      this.catCone.geometry.setIndex(idx);
      this.catCone.geometry.computeVertexNormals();
      this.catCone.position.set(cat.x, 0.05, cat.z);
      this.catCone.rotation.y = cat.facing;
      const alerted = cat.mode === 'alert';
      const stalking = cat.mode === 'stalk' || cat.mode === 'dash';
      this.catCone.material.color.setHex(alerted ? 0xff3b2e : stalking ? 0xff7a00 : 0xff9a2e);
      this.catCone.material.opacity = alerted ? 0.32 : stalking ? 0.24 : 0.16;
      this.catAlert.visible = alerted;
      this.catAlert.position.set(cat.x, 1.05 + Math.sin(time * 4) * 0.05, cat.z);
      this.catStalk.visible = cat.mode === 'stalk';
      this.catStalk.position.set(cat.x, 1.0 + Math.sin(time * 4) * 0.05, cat.z);
    }
    // Win celebration light: the room brightens the moment the turkey
    // escapes, so the celebration reads in the win still.
    if (this.winLight) {
      this.winLight.intensity = st.won ? 26 : 0;
      this.ambientLight.intensity = st.won ? 0.9 : 0.55;
      this.sunLight.intensity = st.won ? 2.1 : 1.6;
    }
    // Oven steam: alive while the oven still burns, dead once sabotaged.
    if (this.steamGroup) {
      this.steamGroup.visible = !!ovenOn;
      if (ovenOn) {
        this.steamPuffs.forEach((p, i) => {
          const k = (time * 0.7 + i * 0.33) % 1;
          p.position.y = 2.3 + i * 0.28 + k * 0.5;
          const sc = 0.7 + k * 0.7;
          p.scale.setScalar(sc);
          p.material.opacity = 0.16 * (1 - k);
        });
      }
    }
    // Dust motes: slow breathing drift in the window light.
    if (this.dust) {
      this.dust.position.y = Math.sin(time * 0.3) * 0.12;
      this.dust.material.opacity = 0.4 + Math.sin(time * 0.5) * 0.1;
    }
    // Turkey.
    const tg = this.turkeyGroup;
    tg.position.set(turkey.x, 0, turkey.z);
    tg.rotation.y = turkey.facing;
    const sq = feel.squashScale(1 / 60);
    const crouch = turkey.crouching ? 0.8 : 1;
    tg.scale.set(sq.x, sq.y * crouch, sq.z);
    tg.visible = !(turkey.invuln > 0 && Math.floor(time * 8) % 2 === 0);
    // Ghost trail while sprinting: stretch + fading silhouettes.
    if (turkey.sprinting && turkey.moving) {
      this.ghostHistory.push({ x: turkey.x, z: turkey.z, f: turkey.facing });
      if (this.ghostHistory.length > 9) this.ghostHistory.shift();
      for (let i = 0; i < 3; i++) {
        const h = this.ghostHistory[this.ghostHistory.length - 1 - (i + 1) * 2];
        if (h) {
          this.ghosts[i].visible = true;
          this.ghosts[i].position.set(h.x, 0, h.z);
          this.ghosts[i].rotation.y = h.f;
        } else this.ghosts[i].visible = false;
      }
    } else {
      this.ghostHistory.length = 0;
      for (const g of this.ghosts) g.visible = false;
    }
    // Bram: bob + lean from his own speed, lantern swing.
    const fg = this.farmerGroup;
    fg.position.set(bram.x, 0, bram.z);
    fg.rotation.y = bram.facing;
    const amp = bram.speed > 0.1 ? 1 : 0;
    const phase = time * (bram.speed > 3 ? 11 : 7);
    fg.position.y = 0.05 * Math.abs(Math.sin(phase)) * amp;
    fg.rotation.z = 0.06 * Math.sin(phase) * amp;
    fg.rotation.x = 0.03 * amp;
    if (this.lanternPivot) {
      this.lanternPivot.rotation.x = 0.4 * Math.sin(phase * 0.9) * amp;
      this.lanternPivot.rotation.z = 0.12 * Math.sin(phase * 0.5) * amp;
    }
    // Vision cone.
    const range = { patrol: BRAM.visionPatrol, suspicious: BRAM.visionSuspicious, chase: BRAM.visionChase, search: BRAM.visionSearch }[bram.state];
    const style = {
      patrol: { color: 0xffd23e, opacity: 0.26 },
      suspicious: { color: 0xff9a2e, opacity: 0.32 },
      chase: { color: 0xff3b2e, opacity: 0.30 },
      search: { color: 0xff9a2e, opacity: 0.30 },
    }[bram.state];
    if (Math.abs(range - this._coneRange) > 0.01) {
      this._coneRange = range;
      const half = BRAM.coneHalf;
      const seg = 24;
      const verts = [0, 0, 0];
      for (let i = 0; i <= seg; i++) {
        const a = -half + (2 * half * i) / seg;
        verts.push(Math.sin(a) * range, 0, Math.cos(a) * range);
      }
      const idx = [];
      for (let i = 1; i <= seg; i++) idx.push(0, i, i + 1);
      this.coneMesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      this.coneMesh.geometry.setIndex(idx);
      this.coneMesh.geometry.computeVertexNormals();
    }
    this.coneMesh.material.color.setHex(style.color);
    this.coneMesh.material.opacity = style.opacity;
    this.coneMesh.position.set(bram.x, 0.06, bram.z);
    this.coneMesh.rotation.y = bram.facing;
    // Sight line.
    if (st.sightLine && (bram.state === 'chase' || bram.state === 'suspicious' || bram.state === 'search')) {
      this.sightLine.visible = true;
      const p = this.sightLine.geometry.attributes.position;
      p.setXYZ(0, bram.x, 1.5, bram.z);
      p.setXYZ(1, st.sightLine.x, 0.9, st.sightLine.z);
      p.needsUpdate = true;
      this.sightLine.computeLineDistances();
      this.sightLine.material.color.setHex(st.sightLine.blocked ? 0xff9a2e : 0xff3b2e);
    } else {
      this.sightLine.visible = false;
    }
    // Channel progress ring.
    if (channel && channel.active) {
      const prog = channel.progress / channel.duration;
      this.ringMesh.visible = true;
      this.ringBg.visible = true;
      this.ringMesh.position.set(channel.x, 2.0, channel.z);
      this.ringBg.position.set(channel.x, 2.0, channel.z);
      if (Math.abs(prog - this._ringProgress) > 0.02) {
        this._ringProgress = prog;
        this.ringMesh.geometry.dispose();
        this.ringMesh.geometry = new THREE.RingGeometry(0.78, 1.02, 32, 1, -Math.PI / 2, Math.max(0.01, prog * Math.PI * 2));
      }
    } else {
      this.ringMesh.visible = false;
      this.ringBg.visible = false;
      this._ringProgress = -1;
    }
    // Knife: carried by the turkey, or on the table, or stashed. Carried
    // it is scaled up 2.2x and laid FLAT with the blade pointing forward
    // (the turkey's facing) — tilted, the long blade foreshortens to a
    // small blob from the top-down camera; flat, its full length reads.
    if (st.knifeState === 'carried') {
      this.knifeGroup.visible = true;
      this.knifeGroup.scale.setScalar(2.2);
      const fx = Math.sin(turkey.facing), fz = Math.cos(turkey.facing);
      this.knifeGroup.position.set(turkey.x + fx * 0.45, 0.55, turkey.z + fz * 0.45);
      this.knifeGroup.rotation.set(0, turkey.facing + Math.PI, 0);
    } else if (st.knifeState === 'table') {
      this.knifeGroup.visible = true;
      this.knifeGroup.scale.setScalar(1);
      this.knifeGroup.position.set(8, 1.06, 6);
      this.knifeGroup.rotation.set(0, 0.6, 0);
    } else {
      this.knifeGroup.visible = false;
    }
    // Cage doors + back door (eased).
    this.cageDoors.forEach((d, i) => {
      const open = st.cageOpen[i] ? 1 : 0;
      d.rotation.y += ((open ? -1.9 : 0) - d.rotation.y) * (1 - Math.exp(-6 * realDt));
    });
    if (this.doorPanel) {
      const target = doorUnlocked ? -1.85 : 0;
      this.doorPanel.rotation.y += (target - this.doorPanel.rotation.y) * (1 - Math.exp(-4 * realDt));
      this.doorLight.intensity = doorUnlocked ? 6 + Math.sin(time * 3) * 2 : 0;
    }
    // Oven flicker (visual only, driven by sim time so runs stay identical).
    this.ovenLight.intensity = 10 + Math.sin(time * 7) * 2 + Math.sin(time * 13.7) * 1.5;
    // Freed turkeys: run to the door, then celebrate (bobbing).
    this.freedTurkeys.forEach((ft, i) => {
      if (ft.state === 'hidden') return;
      if (ft.state === 'running') {
        ft.t += realDt;
        const k = Math.min(1, ft.t / 1.6);
        const e = 1 - Math.pow(1 - k, 2);
        ft.group.position.set(
          ft.from.x + (ft.to.x - ft.from.x) * e,
          0,
          ft.from.z + (ft.to.z - ft.from.z) * e,
        );
        ft.group.rotation.y = Math.atan2(ft.to.x - ft.from.x, ft.to.z - ft.from.z);
        if (k >= 1) ft.state = 'celebrate';
      } else {
        ft.group.position.y = Math.abs(Math.sin(time * 6 + i * 2)) * 0.3;
        ft.group.rotation.y += realDt * 2;
      }
    });
    // Particles.
    for (let i = 0; i < feel.particles.length; i++) {
      const p = feel.particles[i];
      if (p.alive) {
        this._pPos[i * 3] = p.x;
        this._pPos[i * 3 + 1] = p.y;
        this._pPos[i * 3 + 2] = p.z;
        const c = new THREE.Color(p.color);
        this._pCol[i * 3] = c.r;
        this._pCol[i * 3 + 1] = c.g;
        this._pCol[i * 3 + 2] = c.b;
      } else {
        this._pPos[i * 3 + 1] = -10;
      }
    }
    this._pGeo.attributes.position.needsUpdate = true;
    this._pGeo.attributes.color.needsUpdate = true;
  }

  freeTurkey(i, from, to) {
    const ft = this.freedTurkeys[i];
    if (!ft || ft.state !== 'hidden') return;
    ft.group.visible = true;
    ft.group.position.set(from.x, 0, from.z);
    ft.from = from;
    ft.to = to;
    ft.t = 0;
    ft.state = 'running';
  }

  // --- camera: exponential smoothing, follow AFTER the target moves ---
  placeCamera(snap, turkey, dt) {
    const lookX = turkey.x + turkey.vx * CAMERA.lookAhead;
    const lookZ = turkey.z + turkey.vz * CAMERA.lookAhead;
    const dx = lookX - this.camTarget.x, dz = lookZ - this.camTarget.z;
    const d = Math.hypot(dx, dz);
    if (snap || d > 0.6) {
      const k = snap ? 1 : 1 - Math.exp(-CAMERA.followRate * dt);
      this.camTarget.x += dx * k;
      this.camTarget.z += dz * k;
    }
  }

  updateCamera(dt, turkey, feel, chase) {
    this.placeCamera(false, turkey, dt);
    const shake = feel.shakeOffset();
    const zoom = feel.zoom * (chase ? 1.08 : 1);
    const h = CAMERA.height * zoom;
    const back = CAMERA.back * zoom;
    this.camera.position.set(
      this.camTarget.x + shake.x,
      h,
      this.camTarget.z + back + shake.z,
    );
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  renderStats() {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }
}
