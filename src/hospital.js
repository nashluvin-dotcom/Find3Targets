import * as THREE from 'three';

export function createSign(text, bgColor='#0369a1', fgColor='#ffffff', w=5, h=1.1) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor; ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, 1004, 236);
  ctx.fillStyle = fgColor;
  ctx.font = `bold ${text.length > 22 ? 58 : 92}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 128, 940);
  const tex = new THREE.CanvasTexture(c);
  const material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
}

export function createHospitalEnvironment() {
  const hospital = new THREE.Group();
  hospital.name = 'HospitalEnvironment';
  const FLOOR_HEIGHT = 4.2;
  const animatedDoors = [];
  const elevatorDoors = [];

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xe8f5e9, roughness: 0.35, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffe0b2, roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x40c4ff, transparent: true, opacity: 0.42, roughness: 0.1, metalness: 0.2 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xb3e5fc, roughness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xffcc80, roughness: 0.55 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x80deea, roughness: 0.6 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x26c6da, transparent: true, opacity: 0.68, metalness: 0.3 });



// --- Build Multi-Storey Hospital ---
const buildingW = 32, buildingD = 20;

// Ground surrounding hospital
const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: 0xa5d6a7, roughness: 0.9 }));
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

// SOLID CONCRETE SIDE WALLS — LEFT AND RIGHT
const sideWallMat = new THREE.MeshStandardMaterial({
  color: 0xd1d5db,
  roughness: 0.88,
  metalness: 0.02
});
for (const side of [-1, 1]) {
  const sideWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, FLOOR_HEIGHT * 3, buildingD),
    sideWallMat
  );
  sideWall.position.set(side * 15.72, FLOOR_HEIGHT * 1.5, 0);
  sideWall.castShadow = true;
  sideWall.receiveShadow = true;
  hospital.add(sideWall);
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
// EMERGENCY DEPARTMENT — PATIENT STRETCHER
const stretcherMetal = new THREE.MeshStandardMaterial({color:0x9eabb5,metalness:0.7,roughness:0.3});
const stretcherMattress = new THREE.MeshStandardMaterial({color:0xe3f2fd,roughness:0.85});
const stretcher = new THREE.Group();
const stretcherBase = new THREE.Mesh(new THREE.BoxGeometry(2.5,0.16,0.95),stretcherMetal);
stretcherBase.position.y=1.05;
stretcher.add(stretcherBase);
const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.35,0.22,0.88),stretcherMattress);
mattress.position.y=1.24;
stretcher.add(mattress);
for (const x of [-1,1]) {
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.85,0.1),stretcherMetal);
  leg.position.set(x,0.55,0);
  stretcher.add(leg);
  for (const z of [-0.32,0.32]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,0.09,16),new THREE.MeshStandardMaterial({color:0x263238}));
    wheel.rotation.x=Math.PI/2;
    wheel.position.set(x,0.13,z);
    stretcher.add(wheel);
  }
}
const railMat = stretcherMetal;
for (const z of [-0.48,0.48]) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.35,0.12,0.08),railMat);
  rail.position.set(0,1.48,z);
  stretcher.add(rail);
}
stretcher.position.set(-1.5,0,5.2);
stretcher.rotation.y=-Math.PI/2;
hospital.add(stretcher);

// PORTABLE EMERGENCY OXYGEN CYLINDER
const oxygenMat = new THREE.MeshStandardMaterial({color:0x43a047,metalness:0.35,roughness:0.4});
const oxygen = new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,1.45,20),oxygenMat);
oxygen.position.set(2.8,0.85,5.2);
hospital.add(oxygen);
const oxygenTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.2,16),stretcherMetal);
oxygenTop.position.set(2.8,1.68,5.2);
hospital.add(oxygenTop);
const oxygenValve = new THREE.Mesh(new THREE.BoxGeometry(0.35,0.12,0.12),stretcherMetal);
oxygenValve.position.set(2.8,1.82,5.2);
hospital.add(oxygenValve);

// EMERGENCY MEDICAL TROLLEY
const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.25,0.18,0.75),stretcherMetal);
trolley.position.set(4.5,0.95,5.2);
hospital.add(trolley);
const trolleyShelf = new THREE.Mesh(new THREE.BoxGeometry(1.2,0.1,0.7),stretcherMetal);
trolleyShelf.position.set(4.5,0.48,5.2);
hospital.add(trolleyShelf);
for (const x of [4,5]) {
  for (const z of [4.9,5.5]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.65,0.07),stretcherMetal);
    leg.position.set(x,0.65,z);
    hospital.add(leg);
  }
}

// REALISTIC PHARMACY MEDICINE RACKS
const rackMat = new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.65});
const medicineColors = [0x43a047,0x2196f3,0xffb300,0xe53935,0x8e24aa,0x00acc1];
for (let r=0;r<3;r++) {
  const rack = new THREE.Mesh(new THREE.BoxGeometry(4.8,2.8,0.28),rackMat);
  rack.position.set(7,1.65,-6.8+r*2.1);
  hospital.add(rack);
  for (let level=0;level<3;level++) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.9,0.09,0.85),rackMat);
    shelf.position.set(7,0.55+level*0.85,-6.8+r*2.1);
    hospital.add(shelf);
    for (let m=0;m<6;m++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.48,0.52,0.58),
        new THREE.MeshStandardMaterial({color:medicineColors[(m+level+r)%medicineColors.length],roughness:0.8})
      );
      box.position.set(4.9+m*0.82,0.86+level*0.85,-6.8+r*2.1);
      hospital.add(box);
    }
  }
}

// Reception Desk
const desk = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 1.6), woodMat);
desk.position.set(-4, 0.7, -4);
hospital.add(desk);
// REALISTIC RECEPTION DESK EQUIPMENT
const monitorBodyMat = new THREE.MeshStandardMaterial({color:0x263238, roughness:0.35, metalness:0.25});
const monitorScreenMat = new THREE.MeshStandardMaterial({color:0x1565c0, emissive:0x0d47a1, emissiveIntensity:0.35});
const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.65,1.05,0.12),monitorBodyMat);
monitor.position.set(-4,1.85,-4.55);
hospital.add(monitor);
const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.48,0.86),monitorScreenMat);
screen.position.set(-4,1.85,-4.48);
hospital.add(screen);
const monitorStand = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.42,0.18),monitorBodyMat);
monitorStand.position.set(-4,1.43,-4.5);
hospital.add(monitorStand);
const keyboard = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.07,0.42),monitorBodyMat);
keyboard.position.set(-4,1.29,-3.85);
hospital.add(keyboard);
const fileMat = new THREE.MeshStandardMaterial({color:0xffb74d, roughness:0.8});
for (let i=0;i<3;i++) {
  const file = new THREE.Mesh(new THREE.BoxGeometry(0.65,0.12,0.9),fileMat);
  file.position.set(-6.1+i*0.72,1.32,-4.05);
  hospital.add(file);
}

// RECEPTION WALL CLOCK AND INFORMATION BOARD
const clockFrameMat = new THREE.MeshStandardMaterial({color:0x455a64, metalness:0.65, roughness:0.3});
const clockFaceMat = new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.5});
const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.62,0.62,0.12,32),clockFrameMat);
clock.rotation.x=Math.PI/2;
clock.position.set(-10,2.8,-9.45);
hospital.add(clock);
const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.53,32),clockFaceMat);
clockFace.position.set(-10,2.8,-9.37);
hospital.add(clockFace);
const clockHandMat = new THREE.MeshBasicMaterial({color:0x263238});
const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.045,0.3,0.025),clockHandMat);
hourHand.position.set(-10,2.88,-9.33);
hospital.add(hourHand);
const minuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.035,0.42,0.025),clockHandMat);
minuteHand.position.set(-9.91,2.8,-9.32);
minuteHand.rotation.z=-0.8;
hospital.add(minuteHand);

const noticeFrame = new THREE.Mesh(
  new THREE.BoxGeometry(2.8,1.8,0.16),
  new THREE.MeshStandardMaterial({color:0x795548,roughness:0.7})
);
noticeFrame.position.set(-7,2.5,-9.45);
hospital.add(noticeFrame);
const noticeBoard = new THREE.Mesh(
  new THREE.PlaneGeometry(2.55,1.55),
  new THREE.MeshStandardMaterial({color:0xfff3cd,roughness:0.9})
);
noticeBoard.position.set(-7,2.5,-9.35);
hospital.add(noticeBoard);

// REALISTIC HOSPITAL WAITING CHAIRS
const seatMats = [0x1976d2, 0xf57c00, 0x7b1fa2, 0x388e3c].map(c =>
  new THREE.MeshStandardMaterial({color:c, roughness:0.72})
);
const chairMetal = new THREE.MeshStandardMaterial({color:0x9eabb5, metalness:0.75, roughness:0.3});
for (let i = 0; i < 4; i++) {
  const x = -4 + i * 2.2;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.18,0.82),seatMats[i]);
  seat.position.set(x,0.72,3);
  hospital.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.95,0.16),seatMats[i]);
  back.position.set(x,1.22,3.34);
  hospital.add(back);
  for (const dx of [-0.52,0.52]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.68,0.09),chairMetal);
    leg.position.set(x+dx,0.34,3);
    hospital.add(leg);
  }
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

// REALISTIC PATIENT WARD BEDDING AND CABINETS
const sheetMat = new THREE.MeshStandardMaterial({color:0xfafafa,roughness:0.95});
const pillowMat = new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.9});
const cabinetMat = new THREE.MeshStandardMaterial({color:0xe0e0e0,roughness:0.65});
for (const bx of [-8,-3,2,7]) {
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.25,0.12,1.22),sheetMat);
  sheet.position.set(bx,FLOOR_HEIGHT+0.91,-5.5);
  hospital.add(sheet);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.62,0.18,0.82),pillowMat);
  pillow.position.set(bx-0.72,FLOOR_HEIGHT+1.06,-5.5);
  hospital.add(pillow);
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.75,1.15,0.72),cabinetMat);
  cabinet.position.set(bx+1.65,FLOOR_HEIGHT+0.72,-5.5);
  hospital.add(cabinet);
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.58,0.28,0.035),stretcherMetal);
  drawer.position.set(bx+1.65,FLOOR_HEIGHT+0.85,-5.12);
  hospital.add(drawer);
}

// 2F: ICU & Operation Theatre
const s2a = createSign('INTENSIVE CARE (ICU)', '#be123c'); s2a.position.set(-5, FLOOR_HEIGHT * 2 + 3.1, -8.5); hospital.add(s2a);
const s2b = createSign('OPERATION THEATRE', '#0f766e'); s2b.position.set(7, FLOOR_HEIGHT * 2 + 3.1, -8.5); hospital.add(s2b);
for (let bx of [-7, 5]) {
  const otBed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 1.4), new THREE.MeshStandardMaterial({ color: 0x26a69a, roughness: 0.45 }));
  otBed.position.set(bx, FLOOR_HEIGHT * 2 + 0.55, -2);
  hospital.add(otBed);
}


// ICU PATIENT MONITORS AND IV DRIP STANDS
const icuMonitorBody = new THREE.MeshStandardMaterial({color:0x263238,metalness:0.35,roughness:0.4});
const icuScreenMat = new THREE.MeshStandardMaterial({color:0x102a35,emissive:0x003c46,emissiveIntensity:0.8});
const ecgMat = new THREE.MeshBasicMaterial({color:0x00ff80});
const ivMetal = new THREE.MeshStandardMaterial({color:0xb0bec5,metalness:0.8,roughness:0.25});
const ivBagMat = new THREE.MeshStandardMaterial({color:0xb3e5fc,transparent:true,opacity:0.72});
for (const bx of [-7,5]) {
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.25,0.95,0.2),icuMonitorBody);
  monitor.position.set(bx-1.8,FLOOR_HEIGHT*2+2.1,-2);
  hospital.add(monitor);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(1.05,0.72),icuScreenMat);
  display.position.set(bx-1.8,FLOOR_HEIGHT*2+2.1,-1.89);
  hospital.add(display);
  const ecg = new THREE.Mesh(new THREE.BoxGeometry(0.78,0.025,0.018),ecgMat);
  ecg.position.set(bx-1.8,FLOOR_HEIGHT*2+2.05,-1.86);
  hospital.add(ecg);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,2.4,12),ivMetal);
  pole.position.set(bx+1.8,FLOOR_HEIGHT*2+1.6,-2);
  hospital.add(pole);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42,0.62,0.18),ivBagMat);
  bag.position.set(bx+1.8,FLOOR_HEIGHT*2+2.85,-2);
  hospital.add(bag);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.65,0.06,0.06),ivMetal);
  hook.position.set(bx+1.8,FLOOR_HEIGHT*2+2.9,-2);
  hospital.add(hook);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38,0.38,0.08,16),ivMetal);
  base.position.set(bx+1.8,FLOOR_HEIGHT*2+0.38,-2);
  hospital.add(base);
}

// REALISTIC OPERATION THEATRE EQUIPMENT
const otSteel = new THREE.MeshStandardMaterial({color:0xb0bec5,metalness:0.82,roughness:0.24});
const otWhite = new THREE.MeshStandardMaterial({color:0xf5f5f5,roughness:0.45});
const otLightMat = new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xfff4cc,emissiveIntensity:1.2});
for (const bx of [5]) {
  // Ceiling-mounted surgical light arm
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,1.5,12),otSteel);
  arm.position.set(bx,FLOOR_HEIGHT*2+3.55,-2);
  hospital.add(arm);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.72,0.58,0.18,24),otWhite);
  lamp.position.set(bx,FLOOR_HEIGHT*2+2.75,-2);
  hospital.add(lamp);
  const lampFace = new THREE.Mesh(new THREE.CircleGeometry(0.48,24),otLightMat);
  lampFace.rotation.x = -Math.PI/2;
  lampFace.position.set(bx,FLOOR_HEIGHT*2+2.64,-2);
  hospital.add(lampFace);

  // Stainless-steel instrument trolley
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.5,0.12,0.85),otSteel);
  top.position.set(bx+2.1,FLOOR_HEIGHT*2+1.15,-2);
  hospital.add(top);
  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.08,0.72),otSteel);
  lowerShelf.position.set(bx+2.1,FLOOR_HEIGHT*2+0.55,-2);
  hospital.add(lowerShelf);
  for (const dx of [-0.58,0.58]) {
    for (const dz of [-0.28,0.28]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.85,8),otSteel);
      leg.position.set(bx+2.1+dx,FLOOR_HEIGHT*2+0.72,-2+dz);
      hospital.add(leg);
    }
  }
  for (let i=0;i<3;i++) {
    const tool = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.035,0.42),otSteel);
    tool.position.set(bx+1.7+i*0.35,FLOOR_HEIGHT*2+1.24,-2);
    hospital.add(tool);
  }

  // Anaesthesia machine
  const machine = new THREE.Mesh(new THREE.BoxGeometry(0.72,1.25,0.55),otWhite);
  machine.position.set(bx-2.1,FLOOR_HEIGHT*2+1.05,-2);
  hospital.add(machine);
  const machineScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.48,0.32),icuScreenMat);
  machineScreen.position.set(bx-2.1,FLOOR_HEIGHT*2+1.35,-1.715);
  hospital.add(machineScreen);
  const gasCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,0.9,12),new THREE.MeshStandardMaterial({color:0x43a047,metalness:0.4}));
  gasCylinder.position.set(bx-2.1,FLOOR_HEIGHT*2+0.48,-2.55);
  hospital.add(gasCylinder);
}

// REALISTIC HOSPITAL OUTDOOR CAMPUS
const outdoorGrassMat = new THREE.MeshStandardMaterial({color:0x4caf50, roughness:0.95});
const pathMat = new THREE.MeshStandardMaterial({color:0xd7ccc8, roughness:0.9});
const treeTrunkMat = new THREE.MeshStandardMaterial({color:0x795548});
const leafMats = [0x2e7d32,0x388e3c,0x558b2f,0x43a047].map(c => new THREE.MeshStandardMaterial({color:c, roughness:0.9}));
const flowerMats = [0xff4081,0xffeb3b,0xffffff,0xce93d8].map(c => new THREE.MeshStandardMaterial({color:c}));

// Garden lawns on both sides of the hospital
for (const side of [-1,1]) {
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(15,0.12,30), outdoorGrassMat);
  lawn.position.set(side*25,0.02,0);
  lawn.receiveShadow = true;
  hospital.add(lawn);

  const path = new THREE.Mesh(new THREE.BoxGeometry(3,0.08,25), pathMat);
  path.position.set(side*25,0.1,1);
  hospital.add(path);

  // Trees with layered green canopies
  for (let i=0;i<4;i++) {
    const x = side*(20 + (i%2)*9);
    const z = -10 + i*7;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.35,3,8),treeTrunkMat);
    trunk.position.set(x,1.5,z);
    trunk.castShadow = true;
    hospital.add(trunk);

    for (let layer=0;layer<3;layer++) {
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(1.5-layer*0.18,12,10),
        leafMats[(i+layer)%leafMats.length]
      );
      crown.position.set(x,3.1+layer*0.75,z);
      crown.castShadow = true;
      hospital.add(crown);
    }

    // Colourful flower beds around each tree
    for (let f=0;f<5;f++) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6),flowerMats[(i+f)%flowerMats.length]);
      flower.position.set(x-1+(f%3)*0.8,0.35,z-1.2+Math.floor(f/3)*0.8);
      hospital.add(flower);
    }
  }
}

// Main ambulance driveway and parking bay
const driveway = new THREE.Mesh(new THREE.BoxGeometry(18,0.1,25),new THREE.MeshStandardMaterial({color:0x616b75,roughness:0.95}));
driveway.position.set(23,0.02,22);
driveway.receiveShadow = true;
hospital.add(driveway);

const parkingLineMat = new THREE.MeshBasicMaterial({color:0xffffff});
for (let x of [16,30]) {
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.03,12),parkingLineMat);
  line.position.set(x,0.1,22);
  hospital.add(line);
}


// REALISTIC INDIAN HOSPITAL AMBULANCE
const ambulance = new THREE.Group();
ambulance.name = 'Hospital_Ambulance';

const ambulanceWhite = new THREE.MeshStandardMaterial({color:0xfafafa,roughness:0.48});
const ambulanceRed = new THREE.MeshStandardMaterial({color:0xe53935,roughness:0.5});
const ambulanceGlass = new THREE.MeshStandardMaterial({color:0x263f50,metalness:0.35,roughness:0.18});
const rubberMat = new THREE.MeshStandardMaterial({color:0x171717,roughness:0.95});
const rimMat = new THREE.MeshStandardMaterial({color:0xb0bec5,metalness:0.75,roughness:0.25});
const lightMat = new THREE.MeshStandardMaterial({color:0xfff59d,emissive:0xffc107,emissiveIntensity:0.7});
const blueLightMat = new THREE.MeshStandardMaterial({color:0x1565ff,emissive:0x1565ff,emissiveIntensity:1.5});

const vanBody = new THREE.Mesh(new THREE.BoxGeometry(5.8,2.1,2.5),ambulanceWhite);
vanBody.position.y=1.65;
vanBody.castShadow=true;
vanBody.receiveShadow=true;
ambulance.add(vanBody);

const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.5,1.45,2.42),ambulanceWhite);
cabin.position.set(1.25,3.25,0);
cabin.castShadow=true;
ambulance.add(cabin);

// Red emergency stripe on both sides
for(const side of [-1,1]){
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.7,0.38,0.035),ambulanceRed);
  stripe.position.set(0,1.75,side*1.27);
  ambulance.add(stripe);

  const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(1.25,0.85,0.045),ambulanceGlass);
  sideWindow.position.set(1.25,3.3,side*1.23);
  ambulance.add(sideWindow);
}

// Front windshield
const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9,0.85,0.045),ambulanceGlass);
windshield.position.set(2.52,3.35,0);
windshield.rotation.z=-0.12;
ambulance.add(windshield);

// Rear windows
const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(0.05,0.9,1.65),ambulanceGlass);
rearWindow.position.set(-2.92,2.55,0);
ambulance.add(rearWindow);

// Four wheels with silver rims
for(const x of [-1.9,1.9]){
  for(const side of [-1,1]){
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.68,0.68,0.28,20),rubberMat);
    wheel.rotation.x=Math.PI/2;
    wheel.position.set(x,0.78,side*1.28);
    wheel.castShadow=true;
    ambulance.add(wheel);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.32,0.3,16),rimMat);
    rim.rotation.x=Math.PI/2;
    rim.position.copy(wheel.position);
    rim.position.z += side*0.04;
    ambulance.add(rim);
  }
}

// Headlights and front bumper
for(const side of [-1,1]){
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.42,0.48),lightMat);
  headlight.position.set(2.94,1.85,side*0.82);
  ambulance.add(headlight);
}
const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.25,2.55),rimMat);
bumper.position.set(2.98,1.05,0);
ambulance.add(bumper);

// Rooftop emergency light bar
const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.5,0.2,0.48),blueLightMat);
lightBar.position.set(0.9,4.02,0);
ambulance.add(lightBar);

// Emergency text board on the roof
const emergencySign = createSign('AMBULANCE','#d32f2f','#ffffff',2.6,0.55);
emergencySign.position.set(-1.2,2.9,1.27);
ambulance.add(emergencySign);

ambulance.position.set(23,0.12,22);
ambulance.rotation.y=-Math.PI/2;
hospital.add(ambulance);

// AMBULANCE FRONT GRILLE, RED CROSS AND REAR DETAILS
const grilleMat = new THREE.MeshStandardMaterial({color:0x263238,metalness:0.65,roughness:0.35});
const crossMat = new THREE.MeshStandardMaterial({color:0xd50000,roughness:0.5});
const mirrorMat = new THREE.MeshStandardMaterial({color:0x37474f,metalness:0.45,roughness:0.3});

// Front grille and grille slats
const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06,0.48,1.15),grilleMat);
grille.position.set(3.02,1.48,0);
ambulance.add(grille);
for(let i=0;i<4;i++){
  const slat = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.045,1.05),rimMat);
  slat.position.set(3.06,1.3+i*0.12,0);
  ambulance.add(slat);
}

// Red medical crosses on both sides
for(const side of [-1,1]){
  const vertical = new THREE.Mesh(new THREE.BoxGeometry(0.42,0.12,0.045),crossMat);
  vertical.position.set(-1.75,2.35,side*1.28);
  ambulance.add(vertical);
  const horizontal = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.42,0.05),crossMat);
  horizontal.position.set(-1.75,2.35,side*1.28);
  ambulance.add(horizontal);

  const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.32,0.22,0.35),mirrorMat);
  mirror.position.set(2.05,3.15,side*1.48);
  ambulance.add(mirror);
}

// Rear door split and handles
for(const side of [-1,1]){
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055,0.28,0.06),rimMat);
  handle.position.set(-2.99,2.05,side*0.38);
  ambulance.add(handle);
}

// Outdoor benches
const benchMat = new THREE.MeshStandardMaterial({color:0xffb74d,roughness:0.65});
for (const side of [-1,1]) {
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8,0.18,0.8),benchMat);
  bench.position.set(side*25,0.65,12);
  hospital.add(bench);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(2.4,0.65,0.18),woodMat);
  legs.position.set(side*25,0.32,12);
  hospital.add(legs);
}

// Rooftop Sign
const sRoof = createSign('ROOFTOP HELIPAD', '#334155', '#facc15');
sRoof.position.set(0, FLOOR_HEIGHT * 3 + 3.2, -8);
hospital.add(sRoof);

// Main hospital identity sign
const hospitalName = createSign('CITYCARE', '#063b73', '#ffffff', 13, 2.5);
hospitalName.position.set(0, 13.1, 10.25);
hospital.add(hospitalName);

const hospitalSubtitle = createSign('MULTISPECIALITY HOSPITAL', '#ffffff', '#063b73', 13, 1.35);
hospitalSubtitle.position.set(0, 11.2, 10.27);
hospital.add(hospitalSubtitle);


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
