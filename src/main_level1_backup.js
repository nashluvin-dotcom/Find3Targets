import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x829bad);
scene.fog = new THREE.Fog(0x829bad, 60, 150);

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 250);
camera.position.set(0, 22, 70);
camera.lookAt(0, 8, 0);

const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x53616c, 2));

const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.set(-20, 40, 20);
scene.add(sun);

const oldCity = new THREE.Group();
oldCity.name = 'Old_City_Backup';
scene.add(oldCity);

function mat(color) {
  return new THREE.MeshStandardMaterial({color, roughness:0.8});
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(160,160),
  mat(0x53634d)
);
ground.rotation.x = -Math.PI/2;
oldCity.add(ground);

const road = new THREE.Mesh(
  new THREE.PlaneGeometry(18,130),
  mat(0x30343a)
);
road.rotation.x = -Math.PI/2;
road.position.y = 0.03;
oldCity.add(road);


const buildingColors = [
  0xb69b83,0x8799a8,0xb5a28e,0x8b9990,0xaaa0a0,
  0x818b9d,0xb18d78,0x879c9b,0xa69a80,0x85838b
];

const people = [];
const npcMixers = [];

const skinColors = [0xd5a27d,0xb97850,0xe0b18b,0x996344,0xc88e68];
const hairColors = [0x171311,0x29201b,0x38271e,0x171923];
const shoeColors = [0x171717,0x292929,0x49352b,0x343d50];
const shoeGeo = new THREE.SphereGeometry(.13,8,6);
const shoeSoleGeo = new THREE.BoxGeometry(.22,.045,.34);
const shoeSoleMat = mat(0x111111);
const shoeLaceGeo = new THREE.BoxGeometry(.12,.012,.018);
const shoeLaceMat = mat(0xe8e8e8);
const pantsColors = [0x343d50,0x20232b,0x55545a,0x514033,0x263b50];
const jacketColors = [0x263b50,0x303030,0x654333,0x394c3d];
const zipperMat = mat(0xd5c49a);
const zipperGeo = new THREE.BoxGeometry(.018,.58,.012);
const shirtColors = [
  0xc94b48,0x3978b8,0xd9ad48,
  0x439a70,0x8655a5,0xe2ddd0
];

// SHARED LOW-POLY FACE DETAILS
const hairMat = mat(0x171311);
const eyeWhiteMat = mat(0xf5eee5);
const pupilMat = mat(0x171313);
const browMat = mat(0x30221d);

const hairGeo = new THREE.SphereGeometry(.24,10,7);
hairGeo.scale(1,.52,1);
const eyeGeo = new THREE.SphereGeometry(.035,8,6);
const pupilGeo = new THREE.SphereGeometry(.018,7,5);
const browGeo = new THREE.SphereGeometry(.045,.018,.025,8,6);
const noseGeo = new THREE.SphereGeometry(.035,7,5);
const earGeo = new THREE.SphereGeometry(.055,7,5);


// 3D HAND-HELD ITEMS
const itemColors = {
  Red: 0xd52b32, Blue: 0x2468d8, Yellow: 0xe6bd25,
  Green: 0x279653, Black: 0x242424, Brown: 0x79502e
};

function giveHeldItem(person, type, color) {
  if (person.heldItemGroup) {
    person.heldItemGroup.parent.remove(person.heldItemGroup);
  }

  const item = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: itemColors[color], roughness: 0.65
  });
  const dark = new THREE.MeshStandardMaterial({color: 0x222222});
  const white = new THREE.MeshStandardMaterial({color: 0xf1f1f1});

  function part(geometry, mat, x=0, y=0, z=0) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x,y,z);
    item.add(mesh);
    return mesh;
  }

  if (type === 'bag') {
    part(new THREE.BoxGeometry(.27,.22,.12), material, 0,0,0);
    const handle = part(new THREE.TorusGeometry(.075,.014,6,14), dark, 0,.13,0);
    handle.scale.set(1,.85,1);
  } else if (type === 'phone') {
    part(new THREE.BoxGeometry(.12,.23,.025), dark);
    part(new THREE.BoxGeometry(.095,.18,.008), material,0,0,.017);
    part(new THREE.BoxGeometry(.035,.008,.009),white,0,-.09,.023);
  } else if (type === 'bottle') {
    part(new THREE.CylinderGeometry(.045,.055,.25,10),material);
    part(new THREE.CylinderGeometry(.025,.025,.045,8),dark,0,.145,0);
  } else if (type === 'briefcase') {
    part(new THREE.BoxGeometry(.29,.20,.10),material);
    part(new THREE.BoxGeometry(.10,.035,.025),dark,0,.12,0);
  } else if (type === 'umbrella') {
    part(new THREE.CylinderGeometry(.012,.012,.38,7),dark);
    part(new THREE.ConeGeometry(.17,.13,10),material,0,.23,0);
    part(new THREE.TorusGeometry(.025,.012,5,8),dark,0,-.20,0);
  } else if (type === 'newspaper') {
    part(new THREE.BoxGeometry(.22,.28,.025),white);
    part(new THREE.BoxGeometry(.16,.018,.008),dark,0,.07,.018);
    part(new THREE.BoxGeometry(.14,.012,.008),dark,0,.025,.018);
    part(new THREE.BoxGeometry(.15,.012,.008),dark,0,-.02,.018);
  } else if (type === 'cup') {
    part(new THREE.CylinderGeometry(.065,.05,.15,10),material);
    part(new THREE.TorusGeometry(.04,.012,6,12),white,.075,0,0);
  } else {
    part(new THREE.BoxGeometry(.23,.19,.12),material);
    part(new THREE.TorusGeometry(.07,.012,6,12),dark,0,.12,0);
  }

  item.position.set(0,-.49,.12);
  const handIndex = Math.floor(Math.random() * person.forearms.length);
  item.rotation.z = handIndex === 0 ? -.20 : .20;
  person.forearms[handIndex].add(item);

  person.heldItemGroup = item;
  person.heldItemType = type;
  person.heldItemColor = color;
  person.heldItemKey = type + ':' + color;
  person.heldItemLabel = color + ' ' + type;
}

function makePerson(index, x, y, z) {
  const group = new THREE.Group();
  const shirt = mat(shirtColors[index % shirtColors.length]);
  const skin = mat(skinColors[index % skinColors.length]);
  const pants = mat(pantsColors[index % pantsColors.length]);
  const clothingStyle = index % 3;

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(.28,.34,.85,10), shirt
  );
  body.position.y = .98;
  group.add(body);

  // JACKET STYLE: outer layer and front zipper
  if (clothingStyle === 2) {
    const jacket = new THREE.Mesh(
      new THREE.CylinderGeometry(.295,.355,.87,10),
      mat(jacketColors[index % jacketColors.length])
    );
    jacket.position.y = .98;
    group.add(jacket);

    const zipper = new THREE.Mesh(zipperGeo, zipperMat);
    zipper.position.set(0,.98,.354);
    group.add(zipper);
  }

  // FORMAL SHIRT: small front buttons
  if (clothingStyle === 1) {
    for (let b=0; b<3; b++) {
      const button = new THREE.Mesh(
        new THREE.SphereGeometry(.018,6,5),
        zipperMat
      );
      button.position.set(0,1.17-b*.17,.337);
      group.add(button);
    }
  }

  const headPivot = new THREE.Group();
  headPivot.position.y = 1.58;

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(.24,12,10), skin
  );
  headPivot.add(head);

  const personHairMat = mat(hairColors[index % hairColors.length]);
  const hair = new THREE.Mesh(hairGeo, personHairMat);
  const hairStyle = index % 3;
  hair.scale.set(
    hairStyle === 1 ? 1.08 : 1,
    hairStyle === 2 ? .78 : 1,
    hairStyle === 1 ? 1.08 : 1
  );
  hair.position.y += hairStyle === 2 ? -.025 : 0;
  hair.position.set(0,.15,-.025);
  headPivot.add(hair);

  const panicEyes = [];
  const panicBrows = [];

  for (const side of [-1,1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    panicEyes.push(eye);
    eye.position.set(side*.085,.035,.205);
    headPivot.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side*.085,.035,.235);
    headPivot.add(pupil);

    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side*.085,.095,.205);
    panicBrows.push(brow);
    headPivot.add(brow);

    const ear = new THREE.Mesh(earGeo, skin);
    ear.position.set(side*.235,0,0);
    headPivot.add(ear);
  }

  const nose = new THREE.Mesh(noseGeo, skin);
  nose.position.set(0,-.035,.235);
  nose.scale.set(.7,1,1);
  headPivot.add(nose);

  // THREE FACIAL EXPRESSIONS
  const expression = index % 3;
  const mouthMat = mat(0x542d27);

  const mouthPoints = expression === 0
    ? [[-.055,-.105],[0,-.135],[.055,-.105]]
    : expression === 1
      ? [[-.05,-.115],[0,-.115],[.05,-.115]]
      : [[-.055,-.135],[0,-.105],[.055,-.135]];

  mouthPoints.forEach(([mx,my]) => {
    const point = new THREE.Mesh(
      new THREE.SphereGeometry(.014,6,5),
      mouthMat
    );
    point.position.set(mx,my,.222);
    point.scale.set(1,.75,.55);
    headPivot.add(point);
  });

  const panicMouth = new THREE.Mesh(
    new THREE.SphereGeometry(.045, 8, 8),
    mouthMat
  );
  panicMouth.position.set(0, -.115, .225);
  panicMouth.scale.set(.8, 1.2, .35);
  panicMouth.visible = false;
  headPivot.add(panicMouth);

  headPivot.userData.panicEyes = panicEyes;
  headPivot.userData.panicBrows = panicBrows;
  headPivot.userData.panicMouth = panicMouth;

  group.add(headPivot);

  const arms = [];
  const forearms = [];

  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * .36, 1.28, 0);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(.09,.10,.38,8), shirt
    );
    upperArm.position.y = -.18;
    pivot.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -.36;

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(.075,.085,.32,8), skin
    );
    forearm.position.y = -.15;
    elbow.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(.085,8,6), skin
    );
    hand.position.y = -.33;
    elbow.add(hand);

    // FOUR FINGERS
    for (let finger = 0; finger < 4; finger++) {
      const fingerMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(.012,.015,.105,5),
        skin
      );
      fingerMesh.position.set(
        (finger - 1.5) * .035,
        -.405,
        .025
      );
      fingerMesh.rotation.z = (finger - 1.5) * -.10;
      elbow.add(fingerMesh);
    }

    // THUMB
    const thumb = new THREE.Mesh(
      new THREE.CylinderGeometry(.014,.018,.075,5),
      skin
    );
    thumb.position.set(side * .085,-.345,.025);
    thumb.rotation.z = side * -.65;
    elbow.add(thumb);

    pivot.add(elbow);
    group.add(pivot);
    arms.push(pivot);
    forearms.push(elbow);
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * .14, .66, 0);

    // UPPER LEG
    const upperLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(.105,.11,.34,8), pants
    );
    upperLeg.position.y = -.17;
    pivot.add(upperLeg);

    // KNEE JOINT
    const knee = new THREE.Group();
    knee.position.y = -.34;
    const kneeJoint = new THREE.Mesh(
      new THREE.SphereGeometry(.085,8,6), pants
    );
    knee.add(kneeJoint);

    // LOWER LEG
    const lowerLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(.075,.09,.32,8), pants
    );
    lowerLeg.position.y = -.16;
    knee.add(lowerLeg);

    // ANKLE SOCKS
    const sockColors = [0xf2f2f2,0x777777,0x252525,0xd8d8d8];
    const sockMat = mat(sockColors[index % sockColors.length]);
    const sock = new THREE.Mesh(
      new THREE.CylinderGeometry(.078,.078,.13,8), sockMat
    );
    sock.position.set(0,-.285,.015);
    knee.add(sock);

    // SNEAKER
    const foot = new THREE.Group();
    foot.position.y = 0;

    const shoeMat = mat(shoeColors[index % shoeColors.length]);
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.scale.set(.9,.45,1.35);
    shoe.position.set(0,-.30,.07);
    foot.add(shoe);

    const sole = new THREE.Mesh(shoeSoleGeo, shoeSoleMat);
    sole.position.set(0,-.355,.07);
    foot.add(sole);

    for (let lace = 0; lace < 3; lace++) {
      const laceMesh = new THREE.Mesh(shoeLaceGeo, shoeLaceMat);
      laceMesh.position.set(0,-.245,.025 + lace * .055);
      foot.add(laceMesh);
    }

    knee.add(foot);
    pivot.add(knee);
    pivot.userData.knee = knee;
    pivot.userData.foot = foot;

    group.add(pivot);
    legs.push(pivot);
  }

  // NATURAL BODY PROPORTION VARIATIONS
  const heightVariants = [0.88,0.95,1.0,1.06,1.12];
  const widthVariants = [0.88,0.95,1.0,1.08,1.16];
  const heightScale = heightVariants[index % heightVariants.length];
  const widthScale = widthVariants[(index * 3) % widthVariants.length];
  group.scale.set(widthScale,heightScale,widthScale);

  group.position.set(x,y,z);
  group.traverse(obj => {
    if (obj.isMesh) obj.userData.targetGroup = group;
  });
  scene.add(group);

  people.push({
    group, body, headPivot, phase: Math.random()*6.28, baseY: y,
    legs, arms, forearms,
    walking: y === 0,
    startX: x, startZ: z,
    direction: Math.random() < .5 ? -1 : 1,
    distance: 0,
    limit: 5 + Math.random()*5,
    speed: .006 + Math.random()*.004,
    shirtColorIndex: index % shirtColors.length,
    clothingStyle: index % 3
  });
}
let personIndex = 0;

for (let i=0; i<10; i++) {
  const side = i%2===0 ? -1 : 1;
  const row = Math.floor(i/2);
  const x = side*(15 + (i%3)*1.2);
  const z = -32 + row*16;
  const h = 15 + (i%3)*1.5;
  const w = 9;
  const depth = 9;

  const building = new THREE.Mesh(
    new THREE.BoxGeometry(w,h,depth),
    mat(buildingColors[i])
  );
  building.position.set(x,h/2,z);
  building.castShadow = true;
  building.receiveShadow = true;
  oldCity.add(building);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w+.5,.35,depth+.5),
    mat(0x454c57)
  );
  roof.position.set(x,h+.17,z);
  oldCity.add(roof);

  // ALL ELEVATED PEOPLE STAND ON BUILDING TERRACES
  for (let rooftopPerson = 0; rooftopPerson < 5; rooftopPerson++) {
    const roofX = x - 3 + (rooftopPerson % 3) * 3;
    const roofZ = z - 2 + Math.floor(rooftopPerson / 3) * 4;
    makePerson(personIndex++, roofX, h + .36, roofZ);
  }

  // Side windows
  for (let floor=0; floor<4; floor++) {
    for (let col=0; col<2; col++) {
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1,1.4),
        mat(0x75a9bf)
      );
      win.position.set(
        x+w/2+.015,
        2.5+floor*3.1,
        z+(col-.5)*3
      );
      win.rotation.y = Math.PI/2;
      oldCity.add(win);
    }
  }
}


// 90 ROAD PEDESTRIANS
for (let i = 0; i < 90; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  const lane = 2.2 + (Math.floor(i / 2) % 3) * 1.7;
  const row = Math.floor(i / 6);
  const x = side * lane;
  const z = -42 + row * 5.5 + (Math.random() - 0.5) * 2;

  makePerson(personIndex++, x, 0, z);
}


// GIVE EVERY CHARACTER A RANDOM HAND ITEM
const availableItems = ['bag','phone','bottle','briefcase','umbrella','newspaper','cup','basket'];
const availableColors = Object.keys(itemColors);

people.forEach(person => {
  giveHeldItem(
    person,
    availableItems[Math.floor(Math.random()*availableItems.length)],
    availableColors[Math.floor(Math.random()*availableColors.length)]
  );
});

const hud=document.createElement('div');
hud.id='hud';
hud.innerHTML=`
  <h2>FIND 3 TARGETS</h2>
  <p>OBSERVATION MISSION</p>
  <div id="timer">05:00</div>
  <div id="count">TARGETS: 0 / 3</div>
  <div id="hearts">❤️ ❤️ ❤️</div>
  <div id="clues"></div>
  <button id="shootBtn">SHOOT</button>
  <div id="zoom">
    <button id="minus">−</button>
    <button id="plus">+</button>
  </div>
  <div id="verticalMove">
    <button id="upMove">▲</button>
    <button id="downMove">▼</button>
  </div>
`;
document.body.appendChild(hud);

// MAIN WELCOME SCREEN
const welcome = document.createElement('div');
welcome.id = 'welcomeScreen';
welcome.innerHTML = `
  <img src="/find3targets-banner.png" alt="Find 3 Targets">
  <div class="level-actions">
    <button id="startGameBtn">LEVEL 1 — CITY STREET</button>
    <button id="startHospitalBtn">LEVEL 2 — HOSPITAL ESCAPE</button>
  </div>
`;
document.body.appendChild(welcome);
document.body.classList.add('intro-screen');

document.getElementById('startGameBtn').addEventListener('click', () => {
  if (gameStarted) return;
  gameStarted = true;
  document.body.classList.remove('intro-screen');
  welcome.remove();
});

document.getElementById('startHospitalBtn').addEventListener('click', () => {
  location.href = '/hospital_escape.html';
});


// THREE RANDOM TARGETS + CLUE HUD
const targetSpecs = [
  {type:'bag', color:'Red'},
  {type:'phone', color:'Blue'},
  {type:'bottle', color:'Yellow'}
];

const gameTargets = people.filter(p => p.walking)
  .sort(() => Math.random() - 0.5).slice(0, 3);

gameTargets.forEach((target, i) => {
  giveHeldItem(target, targetSpecs[i].type, targetSpecs[i].color);
});

const reservedItemKeys = new Set(targetSpecs.map(x => x.type + ':' + x.color));
people.forEach(person => {
  if (gameTargets.includes(person)) return;
  let attempts = 0;
  while (reservedItemKeys.has(person.heldItemKey) && attempts < 30) {
    giveHeldItem(
      person,
      availableItems[Math.floor(Math.random()*availableItems.length)],
      availableColors[Math.floor(Math.random()*availableColors.length)]
    );
    attempts++;
  }
});
let heartsLeft = 3;
let completedTargets = 0;
let gameOver = false;
let seconds = 300;
let gameStarted = false;

const cluesEl = document.getElementById('clues');
gameTargets.forEach((target, i) => {
  const clue = document.createElement('div');
  clue.className = 'target-clue';
  clue.id = `clue-${i}`;
  clue.textContent = `${i + 1}. Find the person holding a ${target.heldItemLabel}`;
  cluesEl.appendChild(clue);
});

function updateGameHud() {
  document.getElementById('hearts').textContent =
    '❤️ '.repeat(heartsLeft).trim() || '💔';
  document.getElementById('count').textContent =
    `TARGETS: ${completedTargets} / 3`;
}

function finishGame(message) {
  if (gameOver) return;
  gameOver = true;
  const panel = document.createElement('div');
  panel.id = 'gameOverPanel';
  panel.innerHTML = `<div class="game-over-card"><h2>${message}</h2><p>TARGETS: ${completedTargets} / 3</p><button id="restartGame">RESTART</button></div>`;
  document.body.appendChild(panel);
  document.getElementById('restartGame').addEventListener('click', () => location.reload());
}


const scope=document.createElement('div');
scope.id='scope';
scope.innerHTML=`
  
`;
document.body.appendChild(scope);

// ORIGINAL SMOOTH ORBIT CAMERA
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 6.5, -10);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 8;
controls.maxDistance = 125;
controls.minPolarAngle = 0.05;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.update();

document.getElementById('plus').onclick = () => {
  controls.dollyIn(1.2);
  controls.update();
};

document.getElementById('minus').onclick = () => {
  controls.dollyOut(1.2);
  controls.update();
};

document.getElementById('upMove').onclick = () => {
  controls.target.y += 2;
  controls.update();
};

document.getElementById('downMove').onclick = () => {
  controls.target.y = Math.max(1, controls.target.y - 2);
  controls.update();
};

// TAP TO LOCK TARGET, DRAG IS HANDLED BY ORBIT CONTROLS
let tapStart = null;

renderer.domElement.addEventListener('pointerdown', e => {
  tapStart = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', e => {
  if (!tapStart) return;
  const moved = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
  if (moved < 10) trySelectTarget(e);
  tapStart = null;
});

setInterval(() => {
  if (!gameStarted || gameOver) return;
  if (seconds > 0) seconds--;
  document.getElementById('timer').textContent =
    String(Math.floor(seconds / 60)).padStart(2, '0') + ':' +
    String(seconds % 60).padStart(2, '0');
  if (seconds <= 0) finishGame('TIME UP!');
}, 1000);

// ONE FINGER: rotate around the whole city
// TWO FINGERS: pinch to zoom
// TAP TO LOCK TARGET
const targetRaycaster = new THREE.Raycaster();
const targetPointer = new THREE.Vector2();
let lockedTarget = null;

const targetMarker = new THREE.Group();

const plusMaterial = new THREE.MeshBasicMaterial({
  color: 0xff1010,
  depthTest: false,
  depthWrite: false
});

const plusHorizontal = new THREE.Mesh(
  new THREE.BoxGeometry(0.38, 0.055, 0.035),
  plusMaterial
);
const plusVertical = new THREE.Mesh(
  new THREE.BoxGeometry(0.055, 0.38, 0.035),
  plusMaterial
);

targetMarker.add(plusHorizontal, plusVertical);
targetMarker.renderOrder = 999;
targetMarker.visible = false;
scene.add(targetMarker);

function lockTarget(group) {
  lockedTarget = group;
  targetMarker.visible = true;
  console.log('TARGET LOCKED:', group.name || 'Human');
}


// SHOOT AND CROWD PANIC AUDIO
let gameAudio = null;

function playGunshot() {
  const shot = new Audio('/audio/gunshot.mp3');
  shot.volume = 1;
  shot.currentTime = 0;
  shot.play().catch(err => console.warn('Gunshot audio:', err));
}

// RECORDED CROWD SCREAMS + CARTESIA PANIC VOICES
const panicVoiceFiles = [
  '/audio/kabir-panic-test.mp3',
  '/audio/panic-varun-fast.mp3',
  '/audio/panic-rohan-fast.mp3',
  '/audio/panic-deepak-fast.mp3'
];

let panicAudioPlayers = [];
let panicAudioStopTimer = null;

function stopPanicAudio() {
  if (panicAudioStopTimer) clearTimeout(panicAudioStopTimer);
  panicAudioStopTimer = null;

  panicAudioPlayers.forEach(audio => {
    audio.pause();
    audio.currentTime = 0;
  });
  panicAudioPlayers = [];
}

function playPanicVoices() {
  stopPanicAudio();

  const crowd = new Audio('/audio/public-crowd-panic-5sec.mp3');
  crowd.volume = 0.9;
  panicAudioPlayers.push(crowd);
  crowd.play().catch(err => console.warn('Crowd audio:', err));

  const shuffled = [...panicVoiceFiles].sort(() => Math.random() - 0.5);
  shuffled.slice(0, 3).forEach((file, i) => {
    const voice = new Audio(file);
    voice.volume = 0.8;
    panicAudioPlayers.push(voice);

    setTimeout(() => {
      if (performance.now() < panicUntil) {
        voice.play().catch(err => console.warn('Panic voice:', err));
      }
    }, 250 + i * 1050);
  });

  panicAudioStopTimer = setTimeout(stopPanicAudio, 5000);
}

// FIVE-SECOND PANIC RUN AFTER SHOOTING
let panicUntil = 0;

function triggerPanic() {
  const now = performance.now();
  panicUntil = now + 5000;

  playGunshot();
  playPanicVoices();

  people.forEach(p => {
    if (!p.walking) return;

    if (p.panicSpeed === undefined) {
      p.panicSpeed = p.speed;
    }

    const reaction = Math.random();
    p.panicTurned = false;

    if (reaction < 0.20) {
      p.panicType = 'freeze';
      p.panicStartAt = now + 1000 + Math.random() * 1000;
      p.speed = 0.035;
    } else if (reaction < 0.45) {
      p.panicType = 'turn';
      p.panicStartAt = now + 400 + Math.random() * 300;
      p.speed = 0.085 + Math.random() * 0.025;
    } else {
      p.panicType = 'sprint';
      p.panicStartAt = now;
      p.speed = 0.10 + Math.random() * 0.035;
    }

    const angle = Math.random() * Math.PI * 2;
    const distance = 7 + Math.random() * 13;

    p.panicX = THREE.MathUtils.clamp(
      p.group.position.x + Math.sin(angle) * distance, -28, 28
    );
    p.panicZ = THREE.MathUtils.clamp(
      p.group.position.z + Math.cos(angle) * distance, -58, 58
    );
  });
}


function createHitParticles(position) {
  const count = 18;
  const positions = new Float32Array(count * 3);
  const velocities = [];

  for (let i = 0; i < count; i++) {
    positions[i * 3] = position.x;
    positions[i * 3 + 1] = position.y;
    positions[i * 3 + 2] = position.z;

    velocities.push({
      x: (Math.random() - 0.5) * 0.16,
      y: Math.random() * 0.16 + 0.04,
      z: (Math.random() - 0.5) * 0.16
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: 0xd00018,
    size: 0.14,
    transparent: true,
    opacity: 0.95,
    depthWrite: false
  });

  const particles = new THREE.Points(geometry, material);
  particles.renderOrder = 1001;
  scene.add(particles);

  const started = performance.now();
  let previous = started;

  function animateParticles(now) {
    const elapsed = now - started;
    const delta = Math.min((now - previous) / 16.67, 2);
    previous = now;

    const array = geometry.attributes.position.array;

    for (let i = 0; i < count; i++) {
      const v = velocities[i];
      array[i * 3] += v.x * delta;
      array[i * 3 + 1] += v.y * delta;
      array[i * 3 + 2] += v.z * delta;
      v.y -= 0.008 * delta;
    }

    geometry.attributes.position.needsUpdate = true;
    material.opacity = Math.max(0, 0.95 * (1 - elapsed / 500));

    if (elapsed < 500) {
      requestAnimationFrame(animateParticles);
    } else {
      scene.remove(particles);
      geometry.dispose();
      material.dispose();
    }
  }

  requestAnimationFrame(animateParticles);
}


function triggerCameraShake() {
  const canvas = renderer.domElement;
  canvas.classList.remove('impact-camera-shake');
  void canvas.offsetWidth;
  canvas.classList.add('impact-camera-shake');

  setTimeout(() => {
    canvas.classList.remove('impact-camera-shake');
  }, 380);
}

function shootLockedTarget() {
  if (gameOver) return;
  if (!lockedTarget) {
    console.log('No locked target to shoot');
    return;
  }

  const victim = people.find(p => p.group === lockedTarget);
  if (!victim || victim.falling) return;

  triggerPanic();

  const targetIndex = gameTargets.indexOf(victim);
  const correctTarget = targetIndex !== -1 && !victim.gameCompleted;

  if (correctTarget) {
    victim.gameCompleted = true;
    completedTargets++;

    const clueEl = document.getElementById(`clue-${targetIndex}`);
    if (clueEl) {
      clueEl.classList.add('clue-complete');
      clueEl.textContent += '  ✓';
    }
    updateGameHud();

    if (completedTargets >= 3) {
      setTimeout(() => finishGame('MISSION COMPLETE!'), 900);
    }
  } else {
    heartsLeft--;
    updateGameHud();
  }

  // BULLET TRACER
  lockedTarget.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(lockedTarget);
  const impactPoint = bounds.getCenter(new THREE.Vector3());

  const tracerGeometry = new THREE.BufferGeometry().setFromPoints([
    camera.position.clone(),
    impactPoint.clone()
  ]);
  const tracerMaterial = new THREE.LineBasicMaterial({
    color: 0xffee88,
    transparent: true,
    opacity: 1,
    depthTest: false
  });
  const tracer = new THREE.Line(tracerGeometry, tracerMaterial);
  tracer.renderOrder = 1000;
  scene.add(tracer);

  setTimeout(() => {
    scene.remove(tracer);
    tracerGeometry.dispose();
    tracerMaterial.dispose();
  }, 140);

  // HIT FLASH
  const flashMaterial = new THREE.MeshBasicMaterial({
    color: 0xffdd44,
    transparent: true,
    opacity: 1
  });
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 8),
    flashMaterial
  );
  flash.position.copy(impactPoint);
  scene.add(flash);

  setTimeout(() => {
    scene.remove(flash);
    flash.geometry.dispose();
    flashMaterial.dispose();
  }, 260);

  createHitParticles(impactPoint);
  triggerCameraShake();

  // EVERY SHOT CHARACTER FALLS
  victim.falling = true;
  victim.fallStarted = performance.now();
  victim.fallDirection = Math.random() < 0.5 ? -1 : 1;
  victim.walking = false;

  targetMarker.visible = false;
  lockedTarget = null;

  console.log(correctTarget ? 'CORRECT TARGET HIT' : 'WRONG PERSON HIT - HEART LOST');

  if (heartsLeft <= 0) {
    setTimeout(() => finishGame('GAME OVER'), 900);
  }
}

document.getElementById('shootBtn').addEventListener('click', shootLockedTarget);


function getTargetGroup(obj) {
  let current = obj;
  while (current) {
    if (current.userData.targetGroup) return current.userData.targetGroup;
    if (current === window.indianMaleCharacter) return current;
    current = current.parent;
  }
  return null;
}

function trySelectTarget(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  targetPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  targetPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  targetRaycaster.setFromCamera(targetPointer, camera);

  const selectable = [];
  people.forEach(p => p.group.traverse(obj => {
    if (obj.isMesh) selectable.push(obj);
  }));

  if (window.indianMaleCharacter) {
    window.indianMaleCharacter.traverse(obj => {
      if (obj.isMesh) selectable.push(obj);
    });
  }

  const hits = targetRaycaster.intersectObjects(selectable, false);
  for (const hit of hits) {
    const group = getTargetGroup(hit.object);
    if (group) {
      lockTarget(group);
      return true;
    }
  }
  console.log('No human at tapped position');
  return false;
}

// LOAD REALISTIC INDIAN CITY ENVIRONMENT
const cityLoader = new GLTFLoader();

cityLoader.load(
  '/indian_city_street.glb',
  (gltf) => {
    const city = gltf.scene;
    city.name = 'Indian_City_Street_Environment';
    scene.add(city);

    oldCity.visible = false;

    camera.position.set(16, 11, 48);
    camera.lookAt(0, 6.5, -10);
    syncOrbitFromCamera();

    console.log('Indian city environment loaded successfully');
  },
  undefined,
  (error) => {
    console.error('City GLB loading failed:', error);
  }
);

let previousFrameTime = 0;

function animate(t){
  requestAnimationFrame(animate);

  const delta = previousFrameTime
    ? Math.min((t - previousFrameTime) / 1000, 0.05)
    : 0;
  previousFrameTime = t;

  controls.update();

  if (lockedTarget) {
    lockedTarget.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(lockedTarget);
    const pos = new THREE.Vector3();
    lockedTarget.getWorldPosition(pos);
    const topY = bounds.isEmpty() ? pos.y + 2.5 : bounds.max.y;
    targetMarker.position.set(pos.x, topY + 0.18, pos.z);
    targetMarker.quaternion.copy(camera.quaternion);
  }

  const panicActive = performance.now() < panicUntil;

  people.forEach(p => {
    // TARGET FALL ANIMATION
    if (p.falling) {
      const elapsed = performance.now() - p.fallStarted;
      const progress = Math.min(elapsed / 850, 1);
      const eased = progress * progress * (3 - 2 * progress);

      p.group.rotation.z = p.fallDirection * eased * 1.48;
      p.group.position.y = p.baseY + Math.sin(progress * Math.PI) * 0.10;

      if (progress >= 1) {
        p.falling = false;
        p.walking = false;
        p.group.rotation.z = p.fallDirection * 1.48;
        p.group.position.y = p.baseY;
      }
      return;
    }

    if (!p.walking) return;

    if (!panicActive && p.panicSpeed !== undefined) {
      p.speed = p.panicSpeed;
      delete p.panicSpeed;
      delete p.panicX;
      delete p.panicZ;
      delete p.panicType;
      delete p.panicStartAt;
      delete p.panicTurned;
    }

    const reactionWaiting = panicActive &&
      p.panicType && performance.now() < p.panicStartAt;

    const face = p.headPivot.userData;
    const scared = panicActive && p.panicType;
    face.panicEyes.forEach(eye => {
      eye.scale.y = scared ? 1.65 : 1;
    });
    face.panicBrows.forEach((brow, i) => {
      brow.position.y = scared ? .125 : .095;
      brow.rotation.z = scared ? (i === 0 ? -.18 : .18) : 0;
    });
    face.panicMouth.visible = !!scared;

    if (reactionWaiting && p.panicType === 'turn' && !p.panicTurned) {
      p.group.rotation.y += Math.PI;
      p.panicTurned = true;
    }

    const move = reactionWaiting ? 0 : p.speed * 60 * delta;

    if (panicActive && p.panicX !== undefined && !reactionWaiting) {
      let dx = p.panicX - p.group.position.x;
      let dz = p.panicZ - p.group.position.z;
      let distance = Math.hypot(dx, dz);

      if (distance < 1.5) {
        const angle = Math.random() * Math.PI * 2;
        const range = 6 + Math.random() * 12;

        p.panicX = THREE.MathUtils.clamp(
          p.group.position.x + Math.sin(angle) * range, -28, 28
        );
        p.panicZ = THREE.MathUtils.clamp(
          p.group.position.z + Math.cos(angle) * range, -58, 58
        );

        dx = p.panicX - p.group.position.x;
        dz = p.panicZ - p.group.position.z;
        distance = Math.hypot(dx, dz);
      }

      if (distance > 0.001) {
        let steerX = dx / distance;
        let steerZ = dz / distance;
        let avoidX = 0;
        let avoidZ = 0;

        for (const other of people) {
          if (other === p || !other.walking) continue;

          const ox = p.group.position.x - other.group.position.x;
          const oz = p.group.position.z - other.group.position.z;
          const d = Math.hypot(ox, oz);

          if (d > 0.001 && d < 1.5) {
            const strength = (1.5 - d) / 1.5;
            avoidX += (ox / d) * strength;
            avoidZ += (oz / d) * strength;
          }
        }

        steerX += avoidX * 1.8;
        steerZ += avoidZ * 1.8;

        const steerLength = Math.hypot(steerX, steerZ) || 1;
        steerX /= steerLength;
        steerZ /= steerLength;

        p.group.position.x += steerX * move;
        p.group.position.z += steerZ * move;
        p.group.rotation.y = Math.atan2(steerX, steerZ);
      }
    } else if (!panicActive && !reactionWaiting) {
      p.group.position.z += p.direction * move;

      if (p.group.position.z > 58 || p.group.position.z < -58) {
        p.direction *= -1;
      }

      p.group.rotation.y = p.direction > 0 ? 0 : Math.PI;
    }

    p.distance += move;

    const runFactor = THREE.MathUtils.clamp((p.speed - 0.035) / 0.045, 0, 1);
    const walkCycle = t * (0.006 + p.speed * 0.12) + p.phase + runFactor * t * 0.0008;
    const swing = Math.sin(walkCycle) * (0.65 + runFactor * 0.35);

    p.legs[0].rotation.x = swing;
    p.legs[1].rotation.x = -swing;

    // NATURAL KNEE BENDING
    const leftBend = Math.max(0, -Math.sin(walkCycle)) * (.65 + runFactor * .65);
    const rightBend = Math.max(0, Math.sin(walkCycle)) * (.65 + runFactor * .65);

    p.legs[0].userData.knee.rotation.x = leftBend;
    p.legs[1].userData.knee.rotation.x = rightBend;
    p.legs[0].userData.foot.rotation.x = -leftBend * .45;
    p.legs[1].userData.foot.rotation.x = -rightBend * .45;
    p.arms[0].rotation.x = -swing * (0.7 + runFactor * 0.35);
    p.arms[1].rotation.x = swing * (0.7 + runFactor * 0.35);

    p.forearms[0].rotation.x = .12 + Math.max(0, swing) * .22;
    p.forearms[1].rotation.x = .12 + Math.max(0, -swing) * .22;

    if (!panicActive) p.group.rotation.y = p.direction > 0 ? 0 : Math.PI;
    p.group.position.y = p.baseY + Math.abs(Math.sin(walkCycle)) * (0.025 + runFactor * 0.045);

    p.body.rotation.z = Math.sin(walkCycle) * 0.035 - runFactor * 0.10;
    p.headPivot.rotation.y = Math.sin(walkCycle * 0.5) * 0.10;
    p.headPivot.rotation.z = Math.sin(walkCycle) * 0.025;
  });

  renderer.render(scene,camera);
}
animate(0);

window.addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});
