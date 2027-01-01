import * as THREE from 'three';

export function createHospitalEnvironment() {
  const hospital = new THREE.Group();
  hospital.name = 'HospitalEnvironment';
  const FLOOR_HEIGHT = 4.2;
  const animatedDoors = [];
  const elevatorDoors = [];

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.35, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.2 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.7 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.6 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, metalness: 0.3 });

function createSign(text, bgColor='#0369a1', fgColor='#ffffff', w=5, h=1.1) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fgColor; ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}

// --- Build Multi-Storey Hospital ---
const buildingW = 32, buildingD = 20;

// Ground surrounding hospital
const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.1;
ground.receiveShadow = true;
hospital.add(ground);

// 4 Floors: 0=GF, 1=1F, 2=2F, 3=ROOF
for (let f = 0; f < 4; f++) {
  const y = f * FLOOR_HEIGHT;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(buildingW, 0.3, buildingD), f === 3 ? roofMat : floorMat);
  slab.position.set(0, y, 0);
  slab.receiveShadow = true;
  hospital.add(slab);

  // Corner & perimeter pillars
  if (f < 3) {
    for (let px = -15; px <= 15; px += 10) {
      for (let pz of [-9.5, 9.5]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, FLOOR_HEIGHT, 0.6), pillarMat);
        pillar.position.set(px, y + FLOOR_HEIGHT / 2, pz);
        pillar.castShadow = true;
        hospital.add(pillar);
      }
    }
    // Back glass facade
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(buildingW - 1, FLOOR_HEIGHT - 0.5, 0.15), glassMat);
    backGlass.position.set(0, y + FLOOR_HEIGHT / 2, -9.8);
    hospital.add(backGlass);
    // Low front parapet for clear viewing
    const rail = new THREE.Mesh(new THREE.BoxGeometry(buildingW, 0.85, 0.2), glassMat);
    rail.position.set(0, y + 0.45, 9.8);
    hospital.add(rail);
  } else {
    // Rooftop parapet & helipad
    const hPad = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.08, 32), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    hPad.position.set(0, y + 0.2, 0);
    hospital.add(hPad);
    const hSign = createSign('H', '#334155', '#facc15', 3.2, 3.2);
    hSign.rotation.x = -Math.PI / 2;
    hSign.position.set(0, y + 0.26, 0);
    hospital.add(hSign);
  }

  // Elevator shaft & animated doors
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.6, FLOOR_HEIGHT, 2.2), new THREE.MeshStandardMaterial({ color: 0x64748b }));
  shaft.position.set(-12.5, y + FLOOR_HEIGHT / 2, -6.5);
  hospital.add(shaft);
  const eDoorL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.6, 0.15), doorMat);
  const eDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.6, 0.15), doorMat);
  eDoorL.position.set(-13.05, y + 1.4, -5.35);
  eDoorR.position.set(-11.95, y + 1.4, -5.35);
  hospital.add(eDoorL, eDoorR);
  elevatorDoors.push({ L: eDoorL, R: eDoorR, baseX: -12.5, phase: f * 1.4 });

  // Staircase on right side
  const stair = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 6), woodMat);
  stair.position.set(12.5, y + FLOOR_HEIGHT / 2, -4);
  stair.rotation.x = 0.52;
  if (f < 3) hospital.add(stair);
}

// Floor Signboards & Room Furniture
// GF: Emergency, Reception, Waiting Area, Pharmacy
const gfSigns = [
  ['EMERGENCY ENTRANCE', '#dc2626', 0, 3.6, 9.9],
  ['RECEPTION & WAITING', '#0369a1', -5, 3.1, -8.5],
  ['PHARMACY', '#059669', 7, 3.1, -8.5]
];
gfSigns.forEach(([txt, col, x, y, z]) => {
  const s = createSign(txt, col);
  s.position.set(x, y, z);
  hospital.add(s);
});
// Reception Desk
const desk = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 1.6), woodMat);
desk.position.set(-4, 0.7, -4);
hospital.add(desk);
// Waiting Chairs
for (let i = 0; i < 4; i++) {
  const chair = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 0.9), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
  chair.position.set(-4 + i * 2.2, 0.45, 3);
  hospital.add(chair);
}
// Automatic Entrance Doors on GF
const autoL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.2), doorMat);
const autoR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.2), doorMat);
autoL.position.set(-1.1, 1.55, 9.7);
autoR.position.set(1.1, 1.55, 9.7);
hospital.add(autoL, autoR);
animatedDoors.push({ L: autoL, R: autoR });

// 1F: Patient Rooms & Laboratory
const s1a = createSign('PATIENT WARDS', '#0369a1'); s1a.position.set(-5, FLOOR_HEIGHT + 3.1, -8.5); hospital.add(s1a);
const s1b = createSign('LABORATORY', '#7c3aed'); s1b.position.set(7, FLOOR_HEIGHT + 3.1, -8.5); hospital.add(s1b);
for (let bx of [-8, -3, 2, 7]) {
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 1.3), bedMat);
  bed.position.set(bx, FLOOR_HEIGHT + 0.5, -5.5);
  bed.castShadow = true;
  hospital.add(bed);
}

// 2F: ICU & Operation Theatre
const s2a = createSign('INTENSIVE CARE (ICU)', '#be123c'); s2a.position.set(-5, FLOOR_HEIGHT * 2 + 3.1, -8.5); hospital.add(s2a);
const s2b = createSign('OPERATION THEATRE', '#0f766e'); s2b.position.set(7, FLOOR_HEIGHT * 2 + 3.1, -8.5); hospital.add(s2b);
for (let bx of [-7, 5]) {
  const otBed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 1.4), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
  otBed.position.set(bx, FLOOR_HEIGHT * 2 + 0.55, -2);
  hospital.add(otBed);
}

// Rooftop Sign
const sRoof = createSign('ROOFTOP HELIPAD', '#334155', '#facc15');
sRoof.position.set(0, FLOOR_HEIGHT * 3 + 3.2, -8);
hospital.add(sRoof);


  return {
    group: hospital,
    update(t) {
      const doorOpen = (Math.sin(t * 0.9) * 0.5 + 0.5) * 1.4;
      animatedDoors.forEach(d => {
        d.L.position.x = -1.1 - doorOpen;
        d.R.position.x = 1.1 + doorOpen;
      });
      elevatorDoors.forEach(ed => {
        const o = Math.max(0, Math.sin(t * 0.7 + ed.phase)) * 0.85;
        ed.L.position.x = ed.baseX - 0.55 - o;
        ed.R.position.x = ed.baseX + 0.55 + o;
      });
    }
  };
}
