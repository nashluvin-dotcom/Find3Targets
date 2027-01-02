import * as THREE from 'three';
import { createHospitalEnvironment, createSign } from './hospital.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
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

const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x53616c, 2);
scene.add(hemisphereLight);

const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.set(-20, 40, 20);
const airportDayLightIntensity = sun.intensity;
const airportDayHemiIntensity = hemisphereLight.intensity;
let airportNightMode = false;
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -70;
sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70;
sun.shadow.camera.bottom = -70;
sun.shadow.bias = -0.0002;
scene.add(sun);

const oldCity = new THREE.Group();
oldCity.name = 'Old_City_Backup';
scene.add(oldCity);

// LEVEL 2: HOSPITAL ENVIRONMENT (hidden until unlocked)
const hospitalData = createHospitalEnvironment();
const hospitalGroup = hospitalData.group;
hospitalGroup.visible = false;
scene.add(hospitalGroup);

// LEVEL 3: SHOPPING MALL ENVIRONMENT (hidden until preview/unlocked)
const mallGroup = new THREE.Group();
mallGroup.name = 'Shopping_Mall_Environment';
mallGroup.visible = false;
scene.add(mallGroup);

let mallColliders = [];
let mallAnimatedParts = [];
let mallLoaded = false;

const mallLoader = new GLTFLoader();
mallLoader.load(
  '/indian_shopping_mall.glb',
  (gltf) => {
    const mall = gltf.scene;
    mall.name = 'Indian_Shopping_Mall';

    mall.traverse(child => {
      if (child.name === 'MainMallBrand') {
        child.visible = false;
      }
      if (!child.isMesh) return;

      child.frustumCulled = true;
      child.castShadow = false;
      child.receiveShadow = true;

      const materials = Array.isArray(child.material)
        ? child.material : [child.material];

      materials.forEach(material => {
        if (material && material.map) {
          material.map.anisotropy = 2;
        }
      });

      mallColliders.push(child);
    });

    const box = new THREE.Box3().setFromObject(mall);
    mall.position.y -= box.min.y;

    const mallNameSign = createSign('CITY MALL', '#063b73', '#ffffff', 26, 5);
    mallNameSign.name = 'CityMallHospitalStyleSign';
    mallNameSign.position.set(0, 25.0, 33.5);
    mall.add(mallNameSign);

    mallGroup.add(mall);

    // MALL REALISTIC INDOOR LIGHTING
    const mallLighting = new THREE.Group();
    mallLighting.name = 'Mall_Indoor_Lighting';
    [-24, 0, 24].forEach(x => {
      [-18, 0, 18].forEach(z => {
        const light = new THREE.PointLight(0xffedcf, 22, 34, 2);
        light.position.set(x, 18, z);
        mallLighting.add(light);
      });
    });
    mallGroup.add(mallLighting);

    // ANIMATED MALL ESCALATORS
    const mallMotionGroup = new THREE.Group();
    mallMotionGroup.name = 'Mall_Animated_Mechanisms';
    const treadMaterial = new THREE.MeshStandardMaterial({
      color: 0x65717b, metalness: 0.8, roughness: 0.32
    });
    const liftDoorMaterial = new THREE.MeshStandardMaterial({
      color: 0x9ba9b5, metalness: 0.82, roughness: 0.25
    });
    const liftFrameMaterial = new THREE.MeshStandardMaterial({
      color: 0x263b4b, metalness: 0.45, roughness: 0.4
    });

    for (const floorY of [0, 6.2]) {
      for (const ramp of [
        { x0: -21, x1: -14.5, y0: floorY, y1: floorY + 6.2, z: -4 },
        { x0: -14.5, x1: -21, y0: floorY + 6.2, y1: floorY, z: 4 }
      ]) {
        const steps = [];
        for (let i = 0; i < 12; i++) {
          const tread = new THREE.Mesh(
            new THREE.BoxGeometry(0.62, 0.13, 1.28),
            treadMaterial
          );
          tread.castShadow = false;
          tread.receiveShadow = true;
          mallMotionGroup.add(tread);
          steps.push(tread);
        }
        mallAnimatedParts.push({
          type: 'escalator',
          steps,
          x0: ramp.x0, x1: ramp.x1,
          y0: ramp.y0, y1: ramp.y1,
          z: ramp.z,
          phase: mallAnimatedParts.length * 0.37
        });
      }
    }

    // THREE-FLOOR LIFT DOORS
    for (const shaftX of [18.5, 22.5]) {
      for (const floorY of [0, 6.2, 12.4]) {
        const opening = new THREE.Group();
        opening.name = 'Visible_Lift_Entrance';
        const darkCabin = new THREE.Mesh(
          new THREE.BoxGeometry(2.12, 2.48, 0.08),
          new THREE.MeshStandardMaterial({
            color: 0x101923, metalness: 0.25, roughness: 0.8,
            emissive: 0x142b3b, emissiveIntensity: 0.45
          })
        );
        darkCabin.position.set(shaftX, floorY + 1.35, 1.68);
        opening.add(darkCabin);

        const frameParts = [
          [shaftX - 1.18, floorY + 1.35, 1.78, 0.12, 2.75, 0.16],
          [shaftX + 1.18, floorY + 1.35, 1.78, 0.12, 2.75, 0.16],
          [shaftX, floorY + 2.68, 1.78, 2.48, 0.12, 0.16]
        ];
        frameParts.forEach(([x,y,z,w,h,d]) => {
          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(w,h,d), liftFrameMaterial
          );
          frame.position.set(x,y,z);
          opening.add(frame);
        });
        mallMotionGroup.add(opening);

        const doors = [];
        for (const side of [-1, 1]) {
          const door = new THREE.Mesh(
            new THREE.BoxGeometry(1.12, 2.48, 0.14),
            liftDoorMaterial
          );
          door.position.set(shaftX + side * 0.57, floorY + 1.35, 1.78);
          mallMotionGroup.add(door);
          doors.push({ mesh: door, side, baseX: door.position.x });
        }

        let cabin = null;
        if (floorY === 0) {
          cabin = new THREE.Mesh(
          new THREE.BoxGeometry(1.85, 2.25, 1.9),
          new THREE.MeshStandardMaterial({
            color: 0x71899b, metalness: 0.65, roughness: 0.3,
            emissive: 0x183044, emissiveIntensity: 0.25
          })
        );
        cabin.position.set(shaftX, 1.35, 0.15);
          mallMotionGroup.add(cabin);
        }

        mallAnimatedParts.push({
          type: 'lift',
          doors,
          cabin,
          shaftX,
          phase: mallAnimatedParts.length * 0.8
        });
      }
    }

    mallMotionGroup.position.y = mall.position.y;
    mallGroup.add(mallMotionGroup);
    mallGroup.updateMatrixWorld(true);

    const mallObjects = [];
    mall.traverse(child => {
      if (!child.isMesh) return;
      const bounds = new THREE.Box3().setFromObject(child);
      const size = bounds.getSize(new THREE.Vector3());
      mallObjects.push({
        name: child.name,
        size: size.toArray().map(v => +v.toFixed(2)),
        position: child.getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(2))
      });
    });

    console.log('MALL MESH COUNT:', mallObjects.length);
    console.log('MALL OBJECT DIAGNOSTIC:', mallObjects.slice(0, 100));
    if (mallDiagnosticPanel) {
      mallDiagnosticPanel.textContent =
        'MALL MESH COUNT: ' + mallObjects.length + '\\n\\n' +
        mallObjects.slice(0, 100).map((obj, i) =>
          (i + 1) + '. ' + (obj.name || 'Unnamed') +
          ' | size: ' + obj.size.join(', ') +
          ' | pos: ' + obj.position.join(', ')
        ).join('\\n');
    }

    mallLoaded = true;
    console.log('Shopping Mall GLB loaded successfully');
  },
  undefined,
  error => console.error('Mall GLB loading failed:', error)
);



// LEVEL 4: INTERNATIONAL AIRPORT ENVIRONMENT
const airportGroup = new THREE.Group();
airportGroup.name = 'International_Airport_Environment';
airportGroup.visible = false;
scene.add(airportGroup);

let airportAnimatedParts = [];
let airportInteractMeshes = [];
let airportLoaded = false;
let airportColliders = [];

const airportLoader = new GLTFLoader();
airportLoader.load(
  '/mumbai_airport_t2_level4.glb?v=20261231-2026',
  (gltf) => {
    try {
    const airport = gltf.scene;
    airport.name = 'Indian_International_Airport';
    airport.userData.aircraft = airport.getObjectByName('Aircraft_Fuselage') || null;

    airport.traverse(child => {
      if (!child.isMesh) return;
      child.frustumCulled = true;
      child.castShadow = false;
      child.receiveShadow = true;
      airportColliders.push(child);
    });

    const box = new THREE.Box3().setFromObject(airport);
    console.log('AIRPORT MODEL BOUNDS:',box.getSize(new THREE.Vector3()).toArray(),'CENTER:',box.getCenter(new THREE.Vector3()).toArray());

    airport.position.y -= box.min.y;
    airportGroup.add(airport);
    airportGroup.updateMatrixWorld(true);

    const obstacleCandidates = [];
    airportColliders.forEach(mesh => {
      const bounds = new THREE.Box3().setFromObject(mesh);
      if (bounds.isEmpty()) return;
      const size = bounds.getSize(new THREE.Vector3());
      if (size.x > 0.45 && size.z > 0.45 && size.y > 0.35 && size.y < 5) {
        obstacleCandidates.push({
          name: mesh.name,
          size: size.toArray().map(v => +v.toFixed(2)),
          center: bounds.getCenter(new THREE.Vector3()).toArray().map(v => +v.toFixed(2))
        });
      }
    });
    console.log('AIRPORT OBSTACLE CANDIDATES:', obstacleCandidates.length, obstacleCandidates.slice(0, 60));

    // AIRCRAFT ENGINE FANS AND NAVIGATION LIGHTS
    ['Aircraft_Engine_L','Aircraft_Engine_R'].forEach((name,index)=>{
      const engine=airport.getObjectByName(name);
      if(!engine) return;
      const fan=new THREE.Group();
      fan.name='Aircraft_Engine_Fan_'+index;
      const hub=new THREE.Mesh(
        new THREE.CylinderGeometry(0.16,0.16,0.12,16),
        new THREE.MeshStandardMaterial({color:0xc8d2dc,metalness:0.8,roughness:0.25})
      );
      fan.add(hub);
      const bladeMat=new THREE.MeshStandardMaterial({
        color:0x34495e,metalness:0.65,roughness:0.3
      });
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4;
        const blade=new THREE.Mesh(
          new THREE.BoxGeometry(0.09,0.62,0.13),bladeMat
        );
        blade.position.set(Math.sin(angle)*0.28,0,Math.cos(angle)*0.28);
        blade.rotation.y=-angle;
        fan.add(blade);
      }
      engine.add(fan);
      airportAnimatedParts.push({object:fan,speed:18});
    });

    const navigationLights=[
      {name:'Aircraft_Navigation_Red',x:-19.2,y:4.9,z:-70.2,color:0xff2020},
      {name:'Aircraft_Navigation_Green',x:-19.2,y:4.9,z:-33.8,color:0x20ff75}
    ];
    navigationLights.forEach(light=>{
      const lamp=new THREE.Mesh(
        new THREE.SphereGeometry(0.28,14,12),
        new THREE.MeshStandardMaterial({
          color:light.color,emissive:light.color,
          emissiveIntensity:1.2
        })
      );
      lamp.name=light.name;
      lamp.position.set(light.x,light.y,light.z);
      airport.add(lamp);
      airportAnimatedParts.push({object:lamp,blink:true});
    });

    // CHECK-IN QUEUE BARRIERS
    const queueGroup = new THREE.Group();
    queueGroup.name = 'Airport_CheckIn_Queue_Barriers';

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xb8c3cc, metalness: 0.8, roughness: 0.25
    });
    const beltMat = new THREE.MeshStandardMaterial({
      color: 0x183d68, metalness: 0.15, roughness: 0.55
    });

    [-20, -10, 0, 10, 20].forEach(x => {
      [3.5, 7.5].forEach(z => {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.075, 0.95, 12),
          poleMat
        );
        pole.position.set(x, 0.675, z);
        queueGroup.add(pole);

        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 10, 8),
          poleMat
        );
        cap.position.set(x, 1.16, z);
        queueGroup.add(cap);
      });

      const belt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 4, 8),
        beltMat
      );
      belt.rotation.x = Math.PI / 2;
      belt.position.set(x, 1.02, 5.5);
      queueGroup.add(belt);
    });

    airportGroup.add(queueGroup);

    // CHECK-IN BAGGAGE CONVEYOR BELTS
    const conveyorGroup = new THREE.Group();
    conveyorGroup.name = 'Airport_Baggage_Conveyors';

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x87939c, metalness: 0.8, roughness: 0.3
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x343b43, roughness: 0.85
    });
    const rollerMat = new THREE.MeshStandardMaterial({
      color: 0xb5bdc3, metalness: 0.85, roughness: 0.25
    });

    [-19, 0, 19].forEach(x => {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.16, 1.25), frameMat
      );
      base.position.set(x, 0.85, 6.5);
      conveyorGroup.add(base);

      const belt = new THREE.Mesh(
        new THREE.BoxGeometry(5.05, 0.055, 1.12), rubberMat
      );
      belt.position.set(x, 1.0, 6.5);
      conveyorGroup.add(belt);

      [-2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25].forEach(offset => {
        const roller = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 1.08, 10), rollerMat
        );
        roller.rotation.x = Math.PI / 2;
        roller.position.set(x + offset, 1.035, 6.5);
        conveyorGroup.add(roller);
      });

      [-2.35, 2.35].forEach(offset => {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.48, 0.12), frameMat
        );
        leg.position.set(x + offset, 0.425, 6.5);
        conveyorGroup.add(leg);
      });
    });

    // MOVING CHECK-IN SUITCASES AND BAGGAGE SCANNER
    const movingBagColors=[0x243f68,0x9b3030,0xd6a52c,0x34383d];
    [-19,0,19].forEach((x,index)=>{
      for(let j=0;j<3;j++){
        const bag=new THREE.Group();
        const shell=new THREE.Mesh(
          new THREE.BoxGeometry(0.72,0.62,0.48),
          new THREE.MeshStandardMaterial({
            color:movingBagColors[(index+j)%movingBagColors.length],
            roughness:0.62,metalness:0.12
          })
        );
        shell.position.y=0.36;
        bag.add(shell);
        const handle=new THREE.Mesh(
          new THREE.BoxGeometry(0.28,0.06,0.07),
          new THREE.MeshStandardMaterial({color:0x222831,metalness:0.65})
        );
        handle.position.set(0,0.7,0);
        bag.add(handle);
        bag.position.set(x-1.65+j*1.45,1.04,6.5);
        conveyorGroup.add(bag);
        airportAnimatedParts.push({
          object:bag,moveAxis:'x',
          origin:x-1.65+j*1.45,
          moveRange:0.42,
          phase:index*1.4+j*1.8
        });
      }
    });

    const scannerFrame=new THREE.Group();
    scannerFrame.name='Airport_Baggage_Scanner';
    const scannerMat=new THREE.MeshStandardMaterial({
      color:0x344b60,metalness:0.65,roughness:0.3
    });
    [-0.72,0.72].forEach(x=>{
      const post=new THREE.Mesh(
        new THREE.BoxGeometry(0.12,1.55,0.16),scannerMat
      );
      post.position.set(x,0.78,0);
      scannerFrame.add(post);
    });
    const scannerTop=new THREE.Mesh(
      new THREE.BoxGeometry(1.55,0.14,0.2),scannerMat
    );
    scannerTop.position.y=1.58;
    scannerFrame.add(scannerTop);
    const scanLight=new THREE.Mesh(
      new THREE.BoxGeometry(0.9,0.045,0.08),
      new THREE.MeshBasicMaterial({color:0x22eaff})
    );
    scanLight.position.set(0,1.48,0.12);
    scannerFrame.add(scanLight);
    scannerFrame.position.set(-19,1.0,6.5);
    conveyorGroup.add(scannerFrame);
    airportAnimatedParts.push({object:scanLight,blink:true});

    airportGroup.add(conveyorGroup);

    // AIRPORT LUGGAGE TROLLEY STAND
    const trolleyGroup = new THREE.Group();
    trolleyGroup.name = 'Airport_Luggage_Trolley_Stand';

    const trolleyMetal = new THREE.MeshStandardMaterial({
      color: 0xb8c2ca, metalness: 0.85, roughness: 0.25
    });
    const suitcaseColors = [0x243f68, 0x8b3030, 0x33383d];

    [29, 33, 37].forEach((x, i) => {
      const cart = new THREE.Group();

      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.09, 0.85), trolleyMetal
      );
      platform.position.set(0, 0.48, 0);
      cart.add(platform);

      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.07, 0.07), trolleyMetal
      );
      handle.position.set(0, 1.12, -0.48);
      cart.add(handle);

      [-0.48, 0.48].forEach(dx => {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.62, 0.07), trolleyMetal
        );
        bar.position.set(dx, 0.82, -0.43);
        cart.add(bar);
      });

      [-0.42, 0.42].forEach(dx => {
        [-0.25, 0.25].forEach(dz => {
          const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.12, 0.09, 12),
            new THREE.MeshStandardMaterial({color: 0x222222})
          );
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(dx, 0.15, dz);
          cart.add(wheel);
        });
      });

      const suitcase = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.62, 0.42),
        new THREE.MeshStandardMaterial({
          color: suitcaseColors[i], roughness: 0.65
        })
      );
      suitcase.position.set(0, 0.84, 0.02);
      cart.add(suitcase);

      cart.position.set(x, 0.90, 0);
      trolleyGroup.add(cart);
    });

    airportGroup.add(trolleyGroup);

    // AIRPORT EXTERIOR ROAD, MARKINGS AND STREET LIGHTS
    const exteriorGroup = new THREE.Group();
    exteriorGroup.name = 'Airport_Exterior_Road_And_Landscape';

    const asphaltMat = new THREE.MeshStandardMaterial({
      color: 0x292f35, roughness: 0.95
    });
    const whiteRoadMat = new THREE.MeshStandardMaterial({
      color: 0xf2f2e9, roughness: 0.8
    });
    const yellowRoadMat = new THREE.MeshStandardMaterial({
      color: 0xf5c542, roughness: 0.8
    });
    const dividerMat = new THREE.MeshStandardMaterial({
      color: 0x777f75, roughness: 0.9
    });

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(180, 0.12, 22),
      asphaltMat
    );
    road.position.set(0, 0.12, 42);
    exteriorGroup.add(road);

    const centerLine = new THREE.Mesh(
      new THREE.BoxGeometry(178, 0.025, 0.18),
      yellowRoadMat
    );
    centerLine.position.set(0, 0.195, 42);
    exteriorGroup.add(centerLine);

    [-10, 10].forEach(z => {
      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(178, 0.025, 0.16),
        whiteRoadMat
      );
      edge.position.set(0, 0.195, 42 + z);
      exteriorGroup.add(edge);
    });

    const divider = new THREE.Mesh(
      new THREE.BoxGeometry(180, 0.28, 1.1),
      dividerMat
    );
    divider.position.set(0, 0.2, 42);
    exteriorGroup.add(divider);

    for (let x = -82; x <= 82; x += 8) {
      [-5, 5].forEach(z => {
        const dash = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 0.025, 0.13),
          whiteRoadMat
        );
        dash.position.set(x, 0.205, 42 + z);
        exteriorGroup.add(dash);
      });
    }


    // AIRPORT ENTRANCE ROAD CARS
    const carColors = [0xffffff, 0x173d72, 0xc52f32, 0xd5aa32];
    const wheelMat = new THREE.MeshStandardMaterial({color: 0x17191c});
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8fc4dc, metalness: 0.35, roughness: 0.2
    });

    [-62, -22, 24, 65].forEach((x, i) => {
      const car = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: carColors[i], metalness: 0.35, roughness: 0.35
      });

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.85, 1.65), bodyMat
      );
      body.position.y = 0.72;
      car.add(body);

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.75, 1.42), glassMat
      );
      cabin.position.set(-0.15, 1.45, 0);
      car.add(cabin);

      [-1.15, 1.15].forEach(wx => {
        [-0.82, 0.82].forEach(wz => {
          const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.34, 0.34, 0.18, 16),
            wheelMat
          );
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, 0.38, wz);
          car.add(wheel);
        });
      });

      const headlightMat = new THREE.MeshBasicMaterial({color: 0xfff2bd});
      [-0.52, 0.52].forEach(z => {
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.2, 0.28), headlightMat
        );
        lamp.position.set(1.94, 0.78, z);
        car.add(lamp);
      });

      car.position.set(x, 0, i % 2 === 0 ? 36.5 : 47.5);
      exteriorGroup.add(car);
    });

    // TREES ALONG BOTH SIDES OF ENTRANCE ROAD
    const trunkMat = new THREE.MeshStandardMaterial({color: 0x79502e});
    const leafMats = [
      new THREE.MeshStandardMaterial({color: 0x236b3c, roughness: 0.9}),
      new THREE.MeshStandardMaterial({color: 0x34834a, roughness: 0.9})
    ];

    [-78, -58, -38, -18, 2, 22, 42, 62, 82].forEach((x, i) => {
      [25, 59].forEach((z, side) => {
        const tree = new THREE.Group();

        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.32, 2.8, 10),
          trunkMat
        );
        trunk.position.y = 1.4;
        tree.add(trunk);

        const crown = new THREE.Mesh(
          new THREE.SphereGeometry(1.45, 12, 10),
          leafMats[(i + side) % 2]
        );
        crown.position.y = 3.5;
        crown.scale.set(1, 1.15, 1);
        tree.add(crown);

        tree.position.set(x, 0, z);
        exteriorGroup.add(tree);
      });
    });

    airportGroup.add(exteriorGroup);


    // AIRPORT MAIN FLIGHT INFORMATION DISPLAY
    const flightBoard = new THREE.Group();
    flightBoard.name = 'Airport_Main_Flight_Information';

    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1024;
    boardCanvas.height = 256;
    const ctx = boardCanvas.getContext('2d');
    ctx.translate(boardCanvas.width, 0);
    ctx.scale(-1, 1);

    ctx.fillStyle = '#071526';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#f5c542';
    ctx.font = 'bold 34px Arial';
    ctx.fillText('ARRIVALS', 28, 48);
    ctx.fillText('DEPARTURES', 530, 48);
    ctx.strokeStyle = '#4c789c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(512, 18);
    ctx.lineTo(512, 238);
    ctx.stroke();

    function flightRows(x, rows) {
      ctx.font = 'bold 19px Arial';
      ctx.fillStyle = '#9fc8e8';
      ctx.fillText('FLIGHT   FROM / TO       TIME       STATUS', x, 82);
      rows.forEach((r, i) => {
        const y = 119 + i * 38;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(r[0] + '   ' + r[1] + '     ' + r[2], x, y);
        ctx.fillStyle = '#52e39a';
        ctx.fillText(r[3], x + 300, y);
      });
    }

    flightRows(28, [
      ['AI 101', 'DEL', '08:30', 'LANDED'],
      ['6E 204', 'BLR', '09:15', 'ON TIME'],
      ['UK 811', 'GOI', '10:05', 'ON TIME']
    ]);
    flightRows(530, [
      ['AI 202', 'DXB', '09:00', 'BOARDING'],
      ['6E 315', 'DEL', '09:45', 'ON TIME'],
      ['UK 412', 'LHR', '10:30', 'ON TIME']
    ]);

    const boardTexture = new THREE.CanvasTexture(boardCanvas);
    boardTexture.colorSpace = THREE.SRGBColorSpace;
    airportAnimatedParts.push({
      flightBoard:true,ctx,texture:boardTexture,lastUpdate:0,cycle:0
    });
    const boardMaterial = new THREE.MeshBasicMaterial({
      map: boardTexture, side: THREE.DoubleSide
    });
    const boardMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(15.0, 3.7),
      boardMaterial
    );
    boardMesh.position.set(0, 5.2, 15.78);
    flightBoard.add(boardMesh);
    airportGroup.add(flightBoard);


    // COMPLETE AIRPORT FACILITIES
    const facilities = new THREE.Group();
    facilities.name = 'Airport_Complete_Facilities';

    const steel = new THREE.MeshStandardMaterial({color:0x9daab4,metalness:0.75,roughness:0.3});
    const dark = new THREE.MeshStandardMaterial({color:0x252d35,roughness:0.8});
    const blue = new THREE.MeshStandardMaterial({color:0x174b78,roughness:0.55});
    const glass = new THREE.MeshStandardMaterial({color:0x8bc8df,metalness:0.25,roughness:0.2});
    const white = new THREE.MeshStandardMaterial({color:0xe8edf0,roughness:0.65});
    const green = new THREE.MeshStandardMaterial({color:0x238b55,roughness:0.7});
    const red = new THREE.MeshStandardMaterial({color:0xc52d2d,roughness:0.65});
    const yellow = new THREE.MeshStandardMaterial({color:0xf3c542,roughness:0.65});

    function facilityBox(parent, w, h, d, material, x, y, z) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
      m.position.set(x,y,z);
      parent.add(m);
      return m;
    }

    // SECURITY CHECK: THREE METAL DETECTOR LANES + X-RAY SCANNERS
    [-32,-24,-16].forEach((x,i) => {
      const lane = new THREE.Group();
      facilityBox(lane,0.14,2.25,0.16,steel,-0.85,1.125,0);
      facilityBox(lane,0.14,2.25,0.16,steel,0.85,1.125,0);
      facilityBox(lane,1.84,0.14,0.16,steel,0,2.18,0);
      facilityBox(lane,1.45,0.12,0.12,blue,0,0.16,0);
      facilityBox(lane,1.8,0.72,1.15,dark,0,0.42,-2.0);
      facilityBox(lane,1.95,0.08,1.28,steel,0,0.82,-2.0);
      facilityBox(lane,0.55,0.08,0.48,green,0,0.88,-2.0);
      facilityBox(lane,0.16,0.9,0.12,red,1.15,0.55,-1.7);
      lane.position.set(x,0,-1.0);
      facilities.add(lane);
    });

    // IMMIGRATION COUNTERS AND QUEUE DIVIDERS
    [15,23,31].forEach((x,i) => {
      facilityBox(facilities,5.0,1.05,1.15,blue,x,0.55,-12.5);
      facilityBox(facilities,4.7,0.10,1.0,white,x,1.12,-12.5);
      facilityBox(facilities,0.12,0.8,0.12,steel,x-1.5,1.55,-12.45);
      facilityBox(facilities,0.12,0.8,0.12,steel,x+1.5,1.55,-12.45);
      facilityBox(facilities,1.0,0.65,0.06,glass,x,1.52,-12.0);
      facilityBox(facilities,0.65,0.42,0.08,dark,x,1.38,-11.85);
    });

    // BAGGAGE CLAIM: THREE CAROUSELS
    [-12,0,12].forEach((x,i) => {
      const carousel = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(3.0,0.18,10,48),
        dark
      );
      ring.rotation.x = Math.PI/2;
      ring.position.y = 0.95;
      carousel.add(ring);
      const inner = new THREE.Mesh(
        new THREE.CylinderGeometry(2.82,2.82,0.12,48),
        steel
      );
      inner.position.y = 0.82;
      carousel.add(inner);
      const belt = new THREE.Mesh(
        new THREE.CylinderGeometry(2.65,2.65,0.10,48),
        dark
      );
      belt.position.y = 0.90;
      carousel.add(belt);
      for(let a=0;a<8;a++){
        const angle=a*Math.PI/4;
        const bag=new THREE.Mesh(
          new THREE.BoxGeometry(0.65,0.75,0.5),
          [blue,red,dark][a%3]
        );
        bag.position.set(Math.cos(angle)*2.0,1.35,Math.sin(angle)*2.0);
        carousel.add(bag);
      }
      carousel.position.set(x,0,-29);
      facilities.add(carousel);
    });

    // BAGGAGE CLAIM SUPPORT PILLARS AND SIGN
    facilityBox(facilities,24,0.18,0.5,blue,0,4.2,-24);
    facilityBox(facilities,0.18,2.2,0.18,steel,-11,2.9,-24);
    facilityBox(facilities,0.18,2.2,0.18,steel,11,2.9,-24);

    // TAXI STAND: CANOPY, SIGN AND TAXI VEHICLES
    facilityBox(facilities,34,0.22,5.0,blue,0,4.0,64);
    [-15,15].forEach(x=>facilityBox(facilities,0.22,4.0,0.22,steel,x,2,64));
    facilityBox(facilities,12,0.8,0.25,yellow,0,4.65,61.35);
    [-10,0,10].forEach((x,i)=>{
      const taxi=new THREE.Group();
      const body=new THREE.Mesh(new THREE.BoxGeometry(4.0,0.9,1.8),yellow);
      body.position.y=0.72; taxi.add(body);
      const cabin=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.75,1.55),glass);
      cabin.position.set(-0.1,1.48,0); taxi.add(cabin);
      [-1.15,1.15].forEach(wx=>[-0.83,0.83].forEach(wz=>{
        const wh=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.32,0.18,14),dark);
        wh.rotation.x=Math.PI/2; wh.position.set(wx,0.36,wz); taxi.add(wh);
      }));
      taxi.position.set(x,0,70);
      facilities.add(taxi);
    });

    // AIRPORT SHUTTLE BUS
    const bus = new THREE.Group();
    facilityBox(bus,10,2.8,2.5,white,0,1.65,0);
    facilityBox(bus,8.8,1.15,2.54,glass,0,2.25,0);
    facilityBox(bus,9.4,0.18,2.58,blue,0,0.95,0);
    [-3.2,3.2].forEach(x=>[-1.2,1.2].forEach(z=>{
      const wh=new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.48,0.2,16),dark);
      wh.rotation.x=Math.PI/2; wh.position.set(x,0.48,z); bus.add(wh);
    }));
    bus.position.set(48,0,68);
    facilities.add(bus);

    // ESCALATORS: TWO INCLINED STEPWAYS
    [-1,1].forEach(side=>{
      const escalator=new THREE.Group();
      const slope=facilityBox(escalator,2.8,0.22,9.0,dark,0,0,0);
      slope.rotation.x=side*0.28;
      for(let i=0;i<12;i++){
        const step=facilityBox(escalator,2.45,0.12,0.48,steel,0,0.2+i*0.18,-3.8+i*0.68);
        step.rotation.x=side*0.28;
      }
      [-1.5,1.5].forEach(x=>{
        const rail=facilityBox(escalator,0.12,0.18,9.0,glass,x,0.75,0);
        rail.rotation.x=side*0.28;
      });
      escalator.position.set(side*35,0,-3);
      facilities.add(escalator);
    });

    // ELEVATOR DOORS AND FRAMES
    [-36,36].forEach(x=>{
      facilityBox(facilities,3.0,3.4,0.35,steel,x,1.7,12);
      facilityBox(facilities,1.25,2.8,0.12,glass,x-0.68,1.45,11.78);
      facilityBox(facilities,1.25,2.8,0.12,glass,x+0.68,1.45,11.78);
      facilityBox(facilities,0.18,0.45,0.12,green,x,3.45,11.75);
      facilityBox(facilities,0.35,0.45,0.12,dark,x+2.0,1.5,11.75);
    });

    // INFORMATION DESK
    facilityBox(facilities,5.0,1.0,1.6,blue,34,0.55,5);
    facilityBox(facilities,4.7,0.12,1.45,white,34,1.12,5);
    facilityBox(facilities,2.2,0.85,0.12,glass,34,1.7,4.25);
    facilityBox(facilities,1.1,0.65,0.12,dark,34,1.45,4.15);

    // WASHROOM DOORS AND SIGN PANELS
    [-36,-30].forEach((x,i)=>{
      facilityBox(facilities,2.0,2.7,0.15,blue,x,1.35,17);
      facilityBox(facilities,1.55,2.3,0.08,white,x,1.3,16.88);
      facilityBox(facilities,1.8,0.65,0.18,blue,x,3.0,17);
    });

    // CCTV CAMERAS ON TERMINAL WALLS
    [-30,-15,0,15,30].forEach(x=>{
      facilityBox(facilities,0.35,0.18,0.55,dark,x,7.2,20.5);
      const camera=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.12,0.35,12),steel);
      camera.rotation.x=Math.PI/2;
      camera.position.set(x,7.0,20.1);
      facilities.add(camera);
      const lens=new THREE.Mesh(new THREE.SphereGeometry(0.09,10,8),dark);
      lens.position.set(x,7.0,19.9);
      facilities.add(lens);
    });

    // FIRE EXTINGUISHERS AND DUSTBINS
    [-34,-26,26,34].forEach(x=>{
      facilityBox(facilities,0.42,0.85,0.38,red,x,0.48,15);
      facilityBox(facilities,0.28,0.12,0.12,steel,x,0.95,14.8);
    });
    [-34,-18,18,34].forEach(x=>{
      const bin=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.25,0.85,16),steel);
      bin.position.set(x,0.43,8);
      facilities.add(bin);
      const lid=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.08,16),dark);
      lid.position.set(x,0.9,8);
      facilities.add(lid);
    });

    // WALL CLOCKS
    [-24,0,24].forEach(x=>{
      const clock=new THREE.Mesh(new THREE.CylinderGeometry(0.65,0.65,0.12,24),white);
      clock.rotation.x=Math.PI/2;
      clock.position.set(x,6.0,20.7);
      facilities.add(clock);
      const hand=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.48,0.05),dark);
      hand.position.set(x,6.08,20.6);
      facilities.add(hand);
    });

    airportGroup.add(facilities);


    // AIRPORT_FINAL_MEGA_UPGRADE
    const megaAirport = new THREE.Group();
    megaAirport.name = 'Airport_Final_Mega_Upgrade';

    const megaMat = (color, metalness=0, roughness=0.7, emissive=0) =>
      new THREE.MeshStandardMaterial({
        color, metalness, roughness,
        emissive: color,
        emissiveIntensity: emissive
      });

    const megaWhite = megaMat(0xe9edf2);
    const megaBlue = megaMat(0x123c68);
    const megaGlass = megaMat(0x66c9e8, 0.25, 0.2);
    const megaSteel = megaMat(0x687782, 0.8, 0.3);
    const megaBlack = megaMat(0x20252a);
    const megaRed = megaMat(0xc62828);
    const megaYellow = megaMat(0xffc928);
    const megaGreen = megaMat(0x16c784, 0.1, 0.3, 0.35);
    const megaAmber = megaMat(0xff9d20, 0.1, 0.3, 0.4);

    function megaBox(w,h,d,mat,x,y,z,parent=megaAirport) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      m.position.set(x,y,z);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function megaCylinder(radius,height,mat,x,y,z,parent=megaAirport) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(radius,radius,height,12),mat
      );
      m.position.set(x,y,z);
      parent.add(m);
      return m;
    }

    function megaSphere(radius,mat,x,y,z,parent=megaAirport) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(radius,16,12),mat
      );
      m.position.set(x,y,z);
      m.castShadow=true;
      m.receiveShadow=true;
      parent.add(m);
      return m;
    }

    // 1. PASSENGER BOARDING BRIDGE TOWARDS THE EXISTING AIRCRAFT
    const boardingBridge = new THREE.Group();
    boardingBridge.name = 'Airport_Passenger_Boarding_Bridge';
    megaBox(3.2,0.35,22,megaSteel,-18,4.15,-34,boardingBridge);
    megaBox(2.7,2.2,21.5,megaGlass,-18,5.35,-34,boardingBridge);
    megaBox(2.9,0.18,22,megaWhite,-18,6.55,-34,boardingBridge);
    megaBox(0.12,0.55,22,megaBlue,-19.55,6.15,-34,boardingBridge);
    megaBox(0.12,0.55,22,megaBlue,-16.45,6.15,-34,boardingBridge);
    [-42,-34,-26].forEach(z=>{
      megaBox(0.22,3.7,0.22,megaSteel,-19.2,2.2,z,boardingBridge);
      megaBox(0.22,3.7,0.22,megaSteel,-16.8,2.2,z,boardingBridge);
    });
    megaBox(3.4,0.25,2.2,megaYellow,-18,4.0,-45.5,boardingBridge);
    megaAirport.add(boardingBridge);

    // 2. AIRPORT GROUND SERVICE VEHICLES
    function makeServiceVehicle(name,x,z,color,type='van') {
      const v = new THREE.Group();
      v.name = name;
      const bodyW = type === 'tanker' ? 2.5 : 2.0;
      const bodyL = type === 'tanker' ? 5.8 : 3.8;

      megaBox(bodyW,0.85,bodyL,megaMat(color,0.15,0.4),0,1.0,0,v);
      megaBox(bodyW*0.82,0.75,1.45,megaGlass,0,1.75,bodyL*0.22,v);
      megaBox(bodyW+0.08,0.13,bodyL+0.12,megaBlack,0,0.55,0,v);

      if (type === 'tanker') {
        const tank = new THREE.Mesh(
          new THREE.CylinderGeometry(0.78,0.78,3.1,20),
          megaWhite
        );
        tank.rotation.x = Math.PI/2;
        tank.position.set(0,1.9,-0.65);
        v.add(tank);
        megaBox(0.14,0.2,0.3,megaRed,0,2.72,-0.65,v);
      }

      [-1,1].forEach(side=>{
        [-1.25,1.25].forEach(offset=>{
          const wheel = megaCylinder(0.42,0.22,megaBlack,side*(bodyW/2),0.48,offset,v);
          wheel.rotation.z = Math.PI/2;
          const hub = megaCylinder(0.18,0.24,megaSteel,side*(bodyW/2),0.48,offset,v);
          hub.rotation.z = Math.PI/2;
        });
      });

      megaBox(0.16,0.16,0.16,megaYellow,-0.65,1.7,bodyL/2,v);
      megaBox(0.16,0.16,0.16,megaYellow,0.65,1.7,bodyL/2,v);
      v.position.set(x,0,z);
      megaAirport.add(v);
      airportAnimatedParts.push({
        object:v, moveAxis:'x', origin:x,
        moveRange:0.85, phase:x*0.13
      });
      return v;
    }

    makeServiceVehicle('Airport_Follow_Me_Car',-65,-68,0xffc928,'car');
    makeServiceVehicle('Airport_Fuel_Tanker',-47,-68,0xe8edf2,'tanker');
    makeServiceVehicle('Airport_Fire_Rescue_Truck',-29,-68,0xd62828,'van');
    makeServiceVehicle('Airport_Baggage_tractor',2,-68,0x16a6a0,'car');
    makeServiceVehicle('Airport_Apron_Shuttle',24,-68,0x1766a8,'van');

    // RUNWAY EXTRA LIGHTS REMOVED

    // 4. ATC RADAR AND BEACON
    const radarAssembly = new THREE.Group();
    radarAssembly.name = 'Airport_ATC_Rotating_Radar';
    radarAssembly.position.set(62,16.5,-48);
    megaBox(0.45,0.35,5,megaSteel,0,0,0,radarAssembly);
    megaBox(0.3,0.3,8,megaWhite,0,0,0,radarAssembly);
    megaBox(0.22,0.22,2.2,megaRed,0,0,0,radarAssembly);
    megaAirport.add(radarAssembly);
    airportAnimatedParts.push({object:radarAssembly,speed:1.15});

    const atcBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.32,12,10),
      megaRed
    );
    atcBeacon.position.set(62,19,-48);
    megaAirport.add(atcBeacon);
    airportAnimatedParts.push({object:atcBeacon,blink:true});

    // 5. DEPARTURE LOUNGE, CHARGING POINTS AND SHOPS
    [-30,-22,22,30].forEach((x,i)=>{
      const kiosk = new THREE.Group();
      megaBox(2.1,1.7,1.1,megaBlue,0,0.85,0,kiosk);
      megaBox(1.8,0.85,0.08,megaGlass,0,1.15,0.58,kiosk);
      megaBox(1.7,0.12,0.12,megaYellow,0,1.8,0.62,kiosk);
      megaBox(0.45,0.55,0.08,megaBlack,0,0.55,0.62,kiosk);
      kiosk.position.set(x,0,-17);
      megaAirport.add(kiosk);
    });

    [-27,-18,18,27].forEach(x=>{
      megaBox(0.65,1.25,0.18,megaSteel,x,0.62,-20);
      megaBox(0.42,0.65,0.08,megaBlue,x,0.7,-19.88);
      megaBox(0.12,0.12,0.1,megaGreen,x,1.12,-19.78);
    });

    // 6. AIRPORT STAFF: PILOTS, CABIN CREW AND APRON CREW
    function makeAirportStaff(name,x,z,uniform) {
      const person = new THREE.Group();
      person.name = name;
      const cloth = megaMat(uniform);
      const skin = megaMat(0xb9825c);
      const trousers = megaMat(0x202c43);
      megaCylinder(0.22,0.72,cloth,0,1.35,0,person);
      megaCylinder(0.16,0.28,skin,0,1.85,0,person);
      megaBox(0.42,0.55,0.25,trousers,-0.13,0.48,0,person);
      megaBox(0.42,0.55,0.25,trousers,0.13,0.48,0,person);
      megaCylinder(0.18,0.22,skin,0,2.05,0,person);
      megaBox(0.28,0.08,0.28,megaBlue,0,2.18,0,person);
      [-1,1].forEach(side=>{
        megaBox(0.13,0.62,0.15,cloth,side*0.29,1.35,0,person);
        megaBox(0.16,0.16,0.18,skin,side*0.29,1.02,0,person);
      });
      person.position.set(x,0,z);
      megaAirport.add(person);
    }

    makeAirportStaff('Airport_Pilot_Staff',-35,-62,0x263d66);
    makeAirportStaff('Airport_Cabin_Crew',-24,-62,0x8d2447);
    makeAirportStaff('Airport_Ground_Crew_1',-12,-62,0xffa51e);
    makeAirportStaff('Airport_Ground_Crew_2',12,-62,0xffa51e);
    makeAirportStaff('Airport_Security_Staff',34,-62,0x263d66);
    makeAirportStaff('Airport_Ramp_Staff',42,-62,0x16a6a0);

    // 7. PA SPEAKERS AND BOARDING SIGNAL LIGHTS
    [-28,-14,14,28].forEach(x=>{
      megaBox(0.65,0.42,0.38,megaBlack,x,6.8,19.5);
      megaBox(0.35,0.08,0.08,megaYellow,x,6.8,19.25);
    });

    const boardingSignal = new THREE.Mesh(
      new THREE.SphereGeometry(0.22,12,10),
      megaGreen
    );
    boardingSignal.position.set(0,7.0,18.8);
    megaAirport.add(boardingSignal);
    airportAnimatedParts.push({object:boardingSignal,blink:true});


    // 8. ANIMATED PASSENGER BOARDING TO AIRCRAFT
    const boardingClothes=[0x1565c0,0x8e24aa,0x008577,0xd84315,0x3949ab,0xad1457];
    for(let i=0;i<6;i++){
      const passenger=new THREE.Group();
      passenger.name='Airport_Boarding_Passenger_'+(i+1);
      const clothes=megaMat(boardingClothes[i]);
      const skin=megaMat(0xb9825c);
      const dark=megaMat(0x263238);
      megaCylinder(0.22,0.78,clothes,0,1.35,0,passenger);
      megaSphere(0.19,skin,0,1.96,0,passenger);
      megaBox(0.17,0.62,0.19,dark,-0.13,0.48,0,passenger);
      megaBox(0.17,0.62,0.19,dark,0.13,0.48,0,passenger);
      megaCylinder(0.075,0.58,clothes,-0.29,1.38,0,passenger);
      megaCylinder(0.075,0.58,clothes,0.29,1.38,0,passenger);
      passenger.position.set(-18+(i%2===0?-0.65:0.65),0,-18-Math.floor(i/2)*2.2);
      passenger.rotation.y=Math.PI;
      megaAirport.add(passenger);
      airportAnimatedParts.push({
        object:passenger,
        boarding:true,
        startZ:passenger.position.z,
        distance:13,
        speed:0.85+i*0.045,
        phase:i*2.1
      });
    }


    // AIRPORT NIGHT FLOODLIGHT SYSTEM
    const nightLights=new THREE.Group();
    nightLights.name='Airport_Night_Floodlights';
    nightLights.visible=false;
    const floodLampMat=new THREE.MeshStandardMaterial({
      color:0xffffff,emissive:0xfff1c2,emissiveIntensity:2
    });
    const floodPoleMat=megaMat(0x45515c);
    [-1,1].forEach(side=>{
      [-88,-108,-128,-148].forEach(z=>{
        const x=side*15;
        megaCylinder(0.16,12,floodPoleMat,x,6,z,nightLights);
        megaBox(1.4,0.18,0.55,floodLampMat,x,12,z,nightLights);
        const light=new THREE.PointLight(0xffe8bd,95,38,2);
        light.position.set(x,11.7,z);
        nightLights.add(light);
      });
      [-12,12].forEach(x=>{
        const pole=new THREE.Mesh(
          new THREE.CylinderGeometry(0.12,0.2,8,8),floodPoleMat
        );
        pole.position.set(side*42,4,x+18);
        nightLights.add(pole);
        const lamp=new THREE.PointLight(0xffffff,65,30,2);
        lamp.position.set(side*42,8.2,x+18);
        nightLights.add(lamp);
      });
    });
    megaAirport.add(nightLights);


    // AIRPORT MOVING 3D CLOUDS
    const cloudMat=megaMat(0xf1f5f8);
    for(let i=0;i<5;i++){
      const cloud=new THREE.Group();
      cloud.name='Airport_Moving_Cloud_'+(i+1);
      const cx=[-48,-24,0,24,48][i];
      megaSphere(3.2,cloudMat,-3,0,0,cloud);
      megaSphere(4.2,cloudMat,0,0,0,cloud);
      megaSphere(3.0,cloudMat,3,0.2,0,cloud);
      megaSphere(2.7,cloudMat,0,1.8,0,cloud);
      cloud.position.set(cx,32+i%2*5,-65-i*17);
      megaAirport.add(cloud);
      airportAnimatedParts.push({
        object:cloud,moveAxis:'x',origin:cx,
        moveRange:8,phase:i*1.7
      });
    }


    // 9. INTERACTIVE AIRPORT FACILITIES
    const checkinBody=megaBox(1.5,2.0,0.9,megaMat(0x263b52),8,1,-5,megaAirport);
    const checkinScreen=megaBox(1.15,0.85,0.08,megaMat(0x16bde0),8,1.65,-5.48,megaAirport);
    const checkinAction='CHECK-IN KIOSK: Scan your ticket, verify passenger details and collect your boarding pass.';
    [checkinBody,checkinScreen].forEach(o=>{
      o.userData.airportAction=checkinAction;
      airportInteractMeshes.push(o);
    });

    const securityAction='SECURITY CHECK: Keep your baggage in the tray and pass through the security scanner.';
    const securityParts=[];
    securityParts.push(megaBox(0.18,2.5,0.18,megaMat(0x778899),-8,1.25,-3,megaAirport));
    securityParts.push(megaBox(0.18,2.5,0.18,megaMat(0x778899),-5.8,1.25,-3,megaAirport));
    securityParts.push(megaBox(2.35,0.18,0.18,megaMat(0x778899),-6.9,2.5,-3,megaAirport));
    securityParts.push(megaBox(1.7,0.35,2.1,megaMat(0x34495e),-6.9,0.35,-5,megaAirport));
    securityParts.forEach(o=>{
      o.userData.airportAction=securityAction;
      airportInteractMeshes.push(o);
    });

    const gateAction='BOARDING GATE: Keep your boarding pass ready. Follow the gate number and wait for the boarding announcement.';
    const gateDesk=megaBox(2.8,1.15,0.9,megaMat(0x263b52),-18,0.58,-27,megaAirport);
    const gateScreen=megaBox(1.7,0.65,0.08,megaMat(0x16bde0),-18,1.35,-27.48,megaAirport);
    const gateSign=megaBox(2.4,0.65,0.16,megaMat(0x087f65),-18,3.0,-27,megaAirport);
    [gateDesk,gateScreen,gateSign].forEach(o=>{
      o.userData.airportAction=gateAction;
      airportInteractMeshes.push(o);
    });

    airportGroup.add(megaAirport);
    // END AIRPORT_FINAL_MEGA_UPGRADE


    // AIRPORT_LAST_POLISH_PASS
    const polish = new THREE.Group();
    polish.name = 'Airport_Last_Polish_Pass';

    const polishMat = (color, emissive=0) =>
      new THREE.MeshStandardMaterial({
        color, emissive:color, emissiveIntensity:emissive,
        metalness:0.15, roughness:0.55
      });

    const signBlue=polishMat(0x07509a,0.12);
    const signWhite=polishMat(0xf4f6fa);
    const doorGlass=polishMat(0x75c9e8,0.2);
    const doorFrame=polishMat(0x687782);
    const stepMat=polishMat(0x9aa5ae);

    function polishBox(w,h,d,mat,x,y,z,parent=polish) {
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      m.position.set(x,y,z);
      parent.add(m);
      return m;
    }

    // AUTOMATIC SLIDING TERMINAL ENTRANCE DOORS
    const autoDoors=new THREE.Group();
    autoDoors.name='Airport_Automatic_Entrance_Doors';
    const leftDoor=polishBox(1.25,2.8,0.16,doorGlass,-0.64,1.4,0,autoDoors);
    const rightDoor=polishBox(1.25,2.8,0.16,doorGlass,0.64,1.4,0,autoDoors);
    [-1.3,1.3].forEach(x=>{
      polishBox(0.12,3.0,0.24,doorFrame,x,1.5,0,autoDoors);
    });
    autoDoors.position.set(0,0,21.0);
    polish.add(autoDoors);
    airportAnimatedParts.push({
      doors:[leftDoor,rightDoor], phase:0
    });

    // ARRIVALS, DEPARTURES, GATES AND BAGGAGE DIRECTION SIGNS
    const signSpecs=[
      {x:-34,z:12,label:'DEPARTURES'},
      {x:34,z:12,label:'ARRIVALS'},
      {x:-34,z:-12,label:'GATES 1 - 8'},
      {x:34,z:-12,label:'BAGGAGE CLAIM'}
    ];
    signSpecs.forEach(spec=>{
      const board=new THREE.Group();
      polishBox(4.8,1.05,0.18,signBlue,0,0,0,board);
      polishBox(4.45,0.06,0.08,signWhite,0,-0.43,0.13,board);
      board.position.set(spec.x,4.1,spec.z);
      board.name='Airport_Sign_'+spec.label.replaceAll(' ','_');
      polish.add(board);
    });

    // SMALL MOVING ESCALATOR STEP BELTS
    [-35,35].forEach((x,index)=>{
      const belt=new THREE.Group();
      belt.name='Airport_Escalator_Steps_'+index;
      for(let i=0;i<7;i++){
        const step=polishBox(1.7,0.12,0.48,stepMat,0,0.18,i*0.58,belt);
        step.userData.stepIndex=i;
      }
      belt.position.set(x,0.15,-5);
      polish.add(belt);
      airportAnimatedParts.push({
        escalator:belt, phase:index*1.7
      });
    });

    // RAIN PARTICLES OUTSIDE THE TERMINAL
    const rainGroup=new THREE.Group();
    rainGroup.name='Airport_Exterior_Rain';
    const rainMat=new THREE.LineBasicMaterial({
      color:0x9bcbe8,transparent:true,opacity:0.5
    });
    const rainDrops=[];
    for(let i=0;i<100;i++){
      const points=[
        new THREE.Vector3(0,0,0),
        new THREE.Vector3(0,-0.75,0)
      ];
      const geometry=new THREE.BufferGeometry().setFromPoints(points);
      const drop=new THREE.Line(geometry,rainMat);
      drop.position.set(
        -85+Math.random()*170,
        3+Math.random()*22,
        27+Math.random()*42
      );
      rainGroup.add(drop);
      rainDrops.push(drop);
    }
    rainGroup.visible=false;
    polish.add(rainGroup);
    airportAnimatedParts.push({rain:rainDrops});

    // EXTRA APPROACH LIGHTS REMOVED

    airportGroup.add(polish);
    // END AIRPORT_LAST_POLISH_PASS

    airportLoaded = true;

    console.log('International Airport GLB loaded successfully');
    } catch(error) {
      console.error('AIRPORT SETUP ERROR:',error);
      const btn=document.getElementById('selectAirportBtn');
      if(btn) btn.textContent='AIRPORT ERROR: '+(error.message||error);
    }
  },
  undefined,
  error => {
    console.error('Airport GLB loading failed:',error);
    const btn=document.getElementById('selectAirportBtn');
    if(btn) btn.textContent='GLB ERROR: '+(error.message||error);
  }
);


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
  } else if (type === 'medicalCase') {
    part(new THREE.BoxGeometry(.30,.23,.14), material);
    part(new THREE.BoxGeometry(.11,.035,.025), dark, 0,.135,0);
    part(new THREE.BoxGeometry(.045,.13,.012), white, 0,0,.078);
    part(new THREE.BoxGeometry(.12,.045,.012), white, 0,0,.078);
  } else if (type === 'biohazardFolder') {
    part(new THREE.BoxGeometry(.25,.31,.035), material);
    part(new THREE.BoxGeometry(.19,.018,.012), dark, 0,.105,.025);
    part(new THREE.BoxGeometry(.15,.018,.012), dark, 0,.065,.025);
    part(new THREE.BoxGeometry(.12,.018,.012), dark, 0,.025,.025);
    part(new THREE.CircleGeometry(.055,12), dark, 0,-.075,.026);
  } else if (type === 'oxygenPack') {
    part(new THREE.CylinderGeometry(.075,.075,.29,12), material);
    part(new THREE.CylinderGeometry(.035,.035,.055,8), dark, 0,.17,0);
    part(new THREE.BoxGeometry(.09,.055,.045), white, 0,.205,0);
    part(new THREE.BoxGeometry(.055,.035,.012), dark, 0,-.02,.076);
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
  const specialLabels = {
    medicalCase: 'Medical Case',
    biohazardFolder: 'Biohazard Folder',
    oxygenPack: 'Oxygen Pack'
  };
  person.heldItemLabel = specialLabels[type]
    ? color + ' ' + specialLabels[type]
    : color + ' ' + type;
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

// SAVE ORIGINAL LEVEL 1 NPC STATES
const level1PeopleState = people.map(p => ({
  x: p.group.position.x,
  y: p.group.position.y,
  z: p.group.position.z,
  baseY: p.baseY,
  walking: p.walking,
  visible: p.group.visible,
  direction: p.direction,
  speed: p.speed
}));

let currentLevel = 1;

const hud=document.createElement('div');
hud.id='hud';
hud.innerHTML=`
  <h2>FIND 3 TARGETS</h2>
  <p>OBSERVATION MISSION</p>
  <div id="timer">05:00</div>
  <div id="count">TARGETS: 0 / 3</div>
  <div id="hearts">❤️ ❤️ ❤️</div>
  <div id="targetHearts">💚 💚 💚</div>
  <div id="clues"></div>
  <div id="targetInstruction">EXPLORE • FIND 3 TARGETS</div>
  <div id="moveJoystick"><div id="moveJoystickKnob"></div></div>
  <button id="airportMuteBtn" type="button">🔊 SOUND ON</button>
  <button id="backToMainMenuBtn" type="button">⬅ BACK TO MAIN MENU</button>
  <button id="shootBtn">SHOOT</button>
  <div id="zoom">
    <span id="zoomInstruction">FINGER TO ZOOM</span>
    <button id="minus">−</button>
    <button id="plus">+</button>
  </div>
  <div id="verticalMove">
    <button class="hospital-floor-btn" data-floor="0">G</button>
    <button class="hospital-floor-btn" data-floor="1">1</button>
    <button class="hospital-floor-btn" data-floor="2">2</button>
    <button class="hospital-floor-btn" data-floor="3">ROOF</button>
  </div>
`;
document.body.appendChild(hud);
const airportInteractionToast=document.createElement('div');
airportInteractionToast.id='airportInteractionToast';
airportInteractionToast.style.cssText='position:fixed;left:50%;bottom:105px;transform:translateX(-50%);z-index:10000;display:none;max-width:88%;padding:12px 18px;background:rgba(5,18,35,.94);border:1px solid #48d9ff;border-radius:10px;color:#fff;font: bold 14px Arial;text-align:center;pointer-events:none;box-shadow:0 0 16px #168bba;';
document.body.appendChild(airportInteractionToast);

const mallDiagnosticPanel = document.createElement('pre');
mallDiagnosticPanel.id = 'mallDiagnosticPanel';
mallDiagnosticPanel.style.cssText = 'display:none;position:fixed;top:12px;left:10px;right:10px;max-height:65vh;overflow:auto;z-index:30000;padding:12px;background:rgba(0,12,25,.96);color:#8fffd2;border:2px solid #39d9ff;border-radius:10px;font:11px monospace;white-space:pre-wrap;pointer-events:auto;';
document.body.appendChild(mallDiagnosticPanel);



// MAIN WELCOME SCREEN + LEVEL SELECTION
const welcome = document.createElement('div');
welcome.id = 'welcomeScreen';
welcome.innerHTML = `
  <img src="/find3targets-banner.png" alt="Find 3 Targets">
  <div id="mainMenu" class="main-menu">
    <button id="startGameBtn">PLAY GAME</button>
  </div>
  <div id="levelSelectPanel" class="level-select-panel" hidden>
    <div class="level-select-title">SELECT YOUR LEVEL</div>
    <div class="level-actions">
      <button class="level-card" id="selectCityBtn">
        <img src="/levels/level1_city.png" alt="City">
      </button>
      <button class="level-card" id="selectHospitalBtn">
        <img src="/levels/level2_hospital.png" alt="Hospital">
      </button>
      <button class="level-card" id="selectMallBtn">
        <img src="/levels/level3_mall.png" alt="Shopping Mall">
      </button>
      <button class="level-card" id="selectAirportBtn">
        <img src="/levels/level4_airport.png" alt="CITY AIRPORT">
      </button>
    </div>
  </div>
`;
document.body.appendChild(welcome);

document.getElementById('backToMainMenuBtn').addEventListener('click', () => {
  gameStarted = false;
  gameOver = true;
  stopAllLevelAmbience();

  if (airportEngineMaster && airportEngineContext) {
    airportEngineMaster.gain.setTargetAtTime(0, airportEngineContext.currentTime, 0.1);
  }
  airportEngineOn = false;

  const gameOverPanel = document.getElementById('gameOverPanel');
  if (gameOverPanel) gameOverPanel.remove();

  hud.style.display = 'none';
  document.getElementById('backToMainMenuBtn').style.display = 'none';
  document.getElementById('airportMuteBtn').style.display = 'none';

  document.body.classList.remove('intro-screen');
  welcome.classList.add('level-selection-page');
  welcome.style.display = 'flex';
  welcome.classList.add('level-selection-page');

  const mainMenu = document.getElementById('mainMenu');
  const levelPanel = document.getElementById('levelSelectPanel');
  mainMenu.hidden = true;
  levelPanel.hidden = false;
  levelPanel.style.display = 'flex';
  levelPanel.classList.add('level-select-panel');
});

document.body.classList.add('intro-screen');

document.getElementById('startGameBtn').addEventListener('click', () => {
  document.getElementById('mainMenu').hidden = true;
  document.getElementById('levelSelectPanel').hidden = false;
  welcome.classList.add('level-selection-page');
});

function startCityLevel1() {
  stopAirportAmbience();
  currentLevel = 1;
  gameOver = false;
  heartsLeft = 3;
  completedTargets = 0;
  seconds = 300;
  gameStarted = true;
  hud.style.display = 'block';
  document.getElementById('backToMainMenuBtn').style.display = 'block';

  const muteButton = document.getElementById('airportMuteBtn');
  if (muteButton) muteButton.style.display = 'block';
  startLevelAmbience();

  if (cityEnvironment) cityEnvironment.visible = true;
  oldCity.visible = false;
  hospitalGroup.visible = false;
  mallGroup.visible = false;
  airportGroup.visible = false;

  lockedTarget = null;
  targetMarker.visible = false;

  const oldPanel = document.getElementById('gameOverPanel');
  if (oldPanel) oldPanel.remove();

  people.forEach((p, i) => {
    const state = level1PeopleState[i];
    p.group.position.set(state.x, state.y, state.z);
    p.baseY = state.baseY;
    p.group.visible = state.visible;
    p.walking = state.walking;
    p.direction = state.direction;
    p.speed = state.speed;
    p.distance = 0;
    p.falling = false;
    p.gameCompleted = false;
    p.group.rotation.z = 0;
    delete p.hospitalFloor;
    delete p.hospitalGardenNPC;
    delete p.hospitalGardenZone;
    delete p.panicSpeed;
    delete p.panicX;
    delete p.panicZ;
    delete p.panicType;
    delete p.panicStartAt;
    delete p.panicTurned;
  });

  targetSpecs = [
    {type:'bag', color:'Red'},
    {type:'phone', color:'Blue'},
    {type:'bottle', color:'Yellow'}
  ];

  gameTargets = people.filter(p => p.walking && p.group.visible)
    .sort(() => Math.random() - 0.5).slice(0, 3);

  gameTargets.forEach((target, i) => {
    giveHeldItem(target, targetSpecs[i].type, targetSpecs[i].color);
  });

  const reserved = new Set(targetSpecs.map(x => x.type + ':' + x.color));
  people.forEach(person => {
    if (gameTargets.includes(person)) return;
    let attempts = 0;
    while (reserved.has(person.heldItemKey) && attempts < 40) {
      giveHeldItem(
        person,
        availableItems[Math.floor(Math.random() * availableItems.length)],
        availableColors[Math.floor(Math.random() * availableColors.length)]
      );
      attempts++;
    }
  });

  cluesEl.innerHTML = '';
  gameTargets.forEach((target, i) => {
    const clue = document.createElement('div');
    clue.className = 'target-clue';
    clue.id = `clue-${i}`;
    const itemIcons = {
      bag: '🎒', phone: '📱', bottle: '🧴',
      briefcase: '💼', umbrella: '☂️', newspaper: '📰',
      cup: '🥤', basket: '🧺', medicalCase: '🧰',
      biohazardFolder: '📁', oxygenPack: '🫁'
    };
    clue.innerHTML = `<span class="clue-icon">${itemIcons[target.heldItemType] || '🔎'}</span><span class="clue-text">${i + 1}. Find the person holding a ${target.heldItemLabel}</span>`;
    cluesEl.appendChild(clue);
  });

  document.getElementById('timer').textContent = '05:00';
  updateGameHud();

  camera.position.set(0, 1.65, 80);
  controls.target.set(0, 6.5, -10);
  controls.update();

  startCityMarketAmbience();
  updateCitySoundButton();
}

function enterSelectedLevel(startLevel) {
  if (gameStarted) return;
  gameStarted = true;
  document.body.classList.remove('intro-screen');
  welcome.style.display = 'none';
  startLevel();
}

document.getElementById('selectCityBtn').addEventListener('click', () => {
  enterSelectedLevel(startCityLevel1);
});

document.getElementById('selectHospitalBtn').addEventListener('click', () => {
  enterSelectedLevel(startHospitalLevel2);
});

document.getElementById('selectAirportBtn').addEventListener('click', () => {
  const btn = document.getElementById('selectAirportBtn');
  if (!airportLoaded) {
    btn.textContent = 'LOADING AIRPORT...';
    btn.disabled = true;
    const waitForAirport = setInterval(() => {
      if (airportLoaded) {
        clearInterval(waitForAirport);
        enterSelectedLevel(startAirportLevel4);
      }
    }, 250);
    return;
  }
  enterSelectedLevel(startAirportLevel4);
});

document.getElementById('selectMallBtn').addEventListener('click', () => {
  const btn = document.getElementById('selectMallBtn');
  if (!mallLoaded) {
    btn.textContent = 'LOADING MALL...';
    btn.disabled = true;
    const waitForMall = setInterval(() => {
      if (mallLoaded) {
        clearInterval(waitForMall);
        enterSelectedLevel(startMallLevel3);
      }
    }, 250);
    return;
  }
  enterSelectedLevel(startMallLevel3);
});


// THREE RANDOM TARGETS + CLUE HUD
let targetSpecs = [
  {type:'bag', color:'Red'},
  {type:'phone', color:'Blue'},
  {type:'bottle', color:'Yellow'}
];

let gameTargets = people.filter(p => p.walking)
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
  const itemIcons = {
      bag: '🎒', phone: '📱', bottle: '🧴',
      briefcase: '💼', umbrella: '☂️', newspaper: '📰',
      cup: '🥤', basket: '🧺', medicalCase: '🧰',
      biohazardFolder: '📁', oxygenPack: '🫁'
    };
    clue.innerHTML = `<span class="clue-icon">${itemIcons[target.heldItemType] || '🔎'}</span><span class="clue-text">${i + 1}. Find the person holding a ${target.heldItemLabel}</span>`;
  cluesEl.appendChild(clue);
});

function updateGameHud() {
  document.getElementById('hearts').textContent =
    '❤️ '.repeat(heartsLeft).trim() || '💔';
  document.getElementById('count').textContent =
    `TARGETS: ${completedTargets} / 3`;
  document.getElementById('targetHearts').textContent =
    '💚 '.repeat(Math.max(0, 3 - completedTargets)) +
    '🖤 '.repeat(completedTargets);
}

function finishGame(message) {
  if (gameOver) return;
  gameOver = true;

  const level1Won = currentLevel === 1 && message === 'MISSION COMPLETE!';
  const level2Won = currentLevel === 2 && message === 'MISSION COMPLETE!';
  const heading = level2Won ? 'HOSPITAL ESCAPE COMPLETE!' : message;

  const panel = document.createElement('div');
  panel.id = 'gameOverPanel';

  panel.innerHTML = `
    <div class="game-over-card">
      <h2>${level1Won ? 'LEVEL 1 COMPLETE!' : heading}</h2>
      <p>TARGETS: ${completedTargets} / 3</p>
      <button id="${level1Won ? 'unlockHospital' : 'restartGame'}">
        ${level1Won ? 'HOSPITAL ESCAPE' : 'RESTART'}
      </button>
    </div>
  `;

  document.body.appendChild(panel);

  if (level1Won) {
    document.getElementById('unlockHospital').addEventListener(
      'click', startHospitalLevel2
    );
  } else {
    document.getElementById('restartGame').addEventListener(
      'click', () => location.reload()
    );
  }
}

// LEVEL 2: REUSE EXISTING NPCs INSIDE THE HOSPITAL
function startHospitalLevel2() {
  stopCityMarketAmbience();
  stopAirportAmbience();
  const muteButton = document.getElementById('airportMuteBtn');
  if (muteButton) muteButton.style.display = 'block';
  currentLevel = 2;
  playerHeight = 1.65;
  camera.position.set(0, playerHeight, 15);
  const floorControl = document.getElementById('verticalMove');
  if (floorControl) floorControl.style.setProperty('display', 'flex', 'important');
  startLevelAmbience();
  gameOver = false;
  heartsLeft = 3;
  completedTargets = 0;
  seconds = 300;
  gameStarted = true;
  hud.style.display = 'block';
  document.getElementById('backToMainMenuBtn').style.display = 'block';

  if (cityEnvironment) cityEnvironment.visible = false;
  oldCity.visible = false;
  hospitalGroup.visible = true;

  lockedTarget = null;
  targetMarker.visible = false;

  const oldPanel = document.getElementById('gameOverPanel');
  if (oldPanel) oldPanel.remove();

  const floorSlots = [
    ...[-10,-6,-2,2,6,10].flatMap(x => [-6,6].map(z => ({x,z,floor:0}))),
    ...[-10,-6,-2,2,6].flatMap(x => [-6,5].map(z => ({x,z,floor:1}))),
    ...[-10,-6,-2,2,6].flatMap(x => [-6,5].map(z => ({x,z,floor:2}))),
    ...[-9,-3,3,9].flatMap(x => [-6,6].map(z => ({x,z,floor:3})))
  ];

  const hospitalPeople = [...people]
    .sort(() => Math.random() - 0.5).slice(0, 40);

  people.forEach(p => {
    p.group.visible = false;
    p.walking = false;
    p.falling = false;
    p.gameCompleted = false;
    delete p.panicSpeed;
    delete p.panicX;
    delete p.panicZ;
    delete p.panicType;
    delete p.panicStartAt;
    delete p.panicTurned;
    delete p.hospitalGardenZone;
    p.group.rotation.z = 0;
  });

  const gardenPeople = [...people]
    .filter(p => !hospitalPeople.includes(p))
    .sort(() => Math.random() - 0.5)
    .slice(0, 30);

  hospitalPeople.forEach((p, i) => {
    const slot = floorSlots[i];
    const floorY = slot.floor * 4.2 + 0.18;

    p.group.visible = true;
    p.group.position.set(
      slot.x + (Math.random() - 0.5) * 0.7,
      floorY,
      slot.z + (Math.random() - 0.5) * 0.7
    );

    p.baseY = floorY;
    p.walking = true;
    p.hospitalFloor = slot.floor;
    p.startX = p.group.position.x;
    p.startZ = p.group.position.z;
    p.direction = Math.random() < 0.5 ? -1 : 1;
    p.distance = 0;
    p.speed = 0.006 + Math.random() * 0.004;
    p.group.rotation.y = p.direction > 0 ? 0 : Math.PI;

    giveHeldItem(
      p,
      availableItems[Math.floor(Math.random() * availableItems.length)],
      availableColors[Math.floor(Math.random() * availableColors.length)]
    );
  });

  const gardenZones = [
    {minX:-34, maxX:-18, minZ:-30, maxZ:30},
    {minX:18, maxX:34, minZ:-30, maxZ:30},
    {minX:-17, maxX:17, minZ:13, maxZ:34},
    {minX:-17, maxX:17, minZ:-34, maxZ:-13}
  ];

  gardenPeople.forEach((p, i) => {
    const zone = {...gardenZones[i % gardenZones.length]};

    p.group.visible = true;
    p.group.position.set(
      zone.minX + Math.random() * (zone.maxX - zone.minX),
      0.18,
      zone.minZ + Math.random() * (zone.maxZ - zone.minZ)
    );

    p.baseY = 0.18;
    p.walking = true;
    p.hospitalGardenNPC = true;
    p.hospitalGardenZone = zone;
    p.gardenTargetX = zone.minX + Math.random() * (zone.maxX - zone.minX);
    p.gardenTargetZ = zone.minZ + Math.random() * (zone.maxZ - zone.minZ);
    p.speed = 0.018 + Math.random() * 0.012;
    p.distance = 0;
  });

  targetSpecs = [
    {type:'medicalCase', color:'Red'},
    {type:'biohazardFolder', color:'Yellow'},
    {type:'oxygenPack', color:'Blue'}
  ];

  gameTargets = [...hospitalPeople]
    .sort(() => Math.random() - 0.5).slice(0, 3);

  gameTargets.forEach((target, i) => {
    giveHeldItem(target, targetSpecs[i].type, targetSpecs[i].color);
  });

  const reserved = new Set(targetSpecs.map(x => x.type + ':' + x.color));

  hospitalPeople.forEach(person => {
    if (gameTargets.includes(person)) return;
    let attempts = 0;

    while (reserved.has(person.heldItemKey) && attempts < 40) {
      giveHeldItem(
        person,
        availableItems[Math.floor(Math.random() * availableItems.length)],
        availableColors[Math.floor(Math.random() * availableColors.length)]
      );
      attempts++;
    }
  });

  cluesEl.innerHTML = '';

  gameTargets.forEach((target, i) => {
    const clue = document.createElement('div');
    clue.className = 'target-clue';
    clue.id = `clue-${i}`;
    const itemIcons = {
      bag: '🎒', phone: '📱', bottle: '🧴',
      briefcase: '💼', umbrella: '☂️', newspaper: '📰',
      cup: '🥤', basket: '🧺', medicalCase: '🧰',
      biohazardFolder: '📁', oxygenPack: '🫁'
    };
    clue.innerHTML = `<span class="clue-icon">${itemIcons[target.heldItemType] || '🔎'}</span><span class="clue-text">${i + 1}. Find the person holding a ${target.heldItemLabel}</span>`;
    cluesEl.appendChild(clue);
  });

  document.getElementById('timer').textContent = '05:00';
  updateGameHud();

  camera.position.set(0, 1.65, 15);
  controls.target.set(0, 6.5, 0);
  controls.update();
}



// LEVEL 3: REUSE EXISTING NPCs INSIDE THE SHOPPING MALL
function startMallLevel3() {
  stopCityMarketAmbience();
  if (!mallLoaded) {
    console.warn('Shopping Mall is still loading. Please try again shortly.');
    return;
  }

  stopAirportAmbience();
  const muteButton = document.getElementById('airportMuteBtn');
  if (muteButton) muteButton.style.display = 'block';
  currentLevel = 3;
  playerHeight = 1.65;
  const floorControl = document.getElementById('verticalMove');
  if (floorControl) {
    floorControl.style.setProperty('display', 'flex', 'important');
    floorControl.querySelectorAll('.hospital-floor-btn').forEach((button, i) => {
      button.style.display = i === 3 ? 'none' : 'block';
      button.textContent = ['G', '1', '2'][i] || '';
    });
  }
  startLevelAmbience();
  if (mallDiagnosticPanel) mallDiagnosticPanel.style.display = 'none';
  gameOver = false;
  heartsLeft = 3;
  completedTargets = 0;
  seconds = 300;
  gameStarted = true;
  hud.style.display = 'block';
  document.getElementById('backToMainMenuBtn').style.display = 'block';

  if (cityEnvironment) cityEnvironment.visible = false;
  oldCity.visible = false;
  hospitalGroup.visible = false;
  mallGroup.visible = true;

  lockedTarget = null;
  targetMarker.visible = false;

  const oldPanel = document.getElementById('gameOverPanel');
  if (oldPanel) oldPanel.remove();

  // 45 indoor visitors across three floors + 30 outdoor visitors.
  const indoorSlots = [];
  for (let floor = 0; floor < 3; floor++) {
    const slots = [];
    for (const z of [-27, 27]) {
      for (const x of [-24, -12, 0, 12, 24]) {
        slots.push({ x, z, floor });
      }
    }
    for (const x of [-36, 36]) {
      for (const z of [-12, 0, 12]) {
        slots.push({ x, z, floor });
      }
    }
    indoorSlots.push(...slots.slice(0, 15));
  }

  const outdoorSlots = [];
  const outdoorZones = [
    { minX: -38, maxX: 38, minZ: 36, maxZ: 53 },
    { minX: -38, maxX: 38, minZ: -53, maxZ: -36 },
    { minX: -62, maxX: -46, minZ: -30, maxZ: 38 },
    { minX: 46, maxX: 62, minZ: -30, maxZ: 38 }
  ];

  outdoorZones.forEach((zone, index) => {
    const count = index < 2 ? 9 : 6;
    for (let i = 0; i < count; i++) {
      outdoorSlots.push({
        x: zone.minX + Math.random() * (zone.maxX - zone.minX),
        z: zone.minZ + Math.random() * (zone.maxZ - zone.minZ),
        zone
      });
    }
  });

  const selectedPeople = [...people].sort(() => Math.random() - 0.5).slice(0, 75);
  const indoorPeople = selectedPeople.slice(0, 45);
  const outdoorPeople = selectedPeople.slice(45, 75);
  const mallPeople = [...indoorPeople, ...outdoorPeople];

  people.forEach(p => {
    p.group.visible = false;
    p.walking = false;
    p.falling = false;
    p.gameCompleted = false;
    delete p.panicSpeed;
    delete p.panicX;
    delete p.panicZ;
    delete p.panicType;
    delete p.panicStartAt;
    delete p.panicTurned;
    delete p.mallZone;
    delete p.mallTargetX;
    delete p.mallTargetZ;
    p.group.rotation.z = 0;
  });

  indoorPeople.forEach((p, i) => {
    const slot = indoorSlots[i];
    const floorY = [0.66, 7.46, 13.66][slot.floor];
    p.group.visible = true;
    p.group.position.set(
      slot.x + (Math.random() - 0.5) * 2,
      floorY,
      slot.z + (Math.random() - 0.5) * 2
    );
    p.baseY = floorY;
    p.walking = true;
    p.mallFloor = slot.floor;
    p.mallZone = Math.abs(slot.z) > 20
      ? { minX: -29, maxX: 29, minZ: slot.z < 0 ? -30 : 23, maxZ: slot.z < 0 ? -23 : 30 }
      : { minX: slot.x < 0 ? -40 : 32, maxX: slot.x < 0 ? -32 : 40, minZ: -18, maxZ: 18 };
    p.startX = p.group.position.x;
    p.startZ = p.group.position.z;
    p.direction = Math.random() < 0.5 ? -1 : 1;
    p.distance = 0;
    p.speed = 0.006 + Math.random() * 0.004;
    p.group.rotation.y = p.direction > 0 ? 0 : Math.PI;
  });

  outdoorPeople.forEach((p, i) => {
    const slot = outdoorSlots[i];
    p.group.visible = true;
    p.group.position.set(slot.x, 0.66, slot.z);
    p.baseY = 0.66;
    p.walking = true;
    p.mallFloor = 0;
    p.mallZone = { ...slot.zone };
    p.startX = slot.x;
    p.startZ = slot.z;
    p.direction = Math.random() < 0.5 ? -1 : 1;
    p.distance = 0;
    p.speed = 0.006 + Math.random() * 0.004;
    p.group.rotation.y = p.direction > 0 ? 0 : Math.PI;
  });

  mallPeople.forEach(p => {
    giveHeldItem(
      p,
      availableItems[Math.floor(Math.random() * availableItems.length)],
      availableColors[Math.floor(Math.random() * availableColors.length)]
    );
  });

  targetSpecs = [
    {type:'bag', color:'Red'},
    {type:'phone', color:'Blue'},
    {type:'briefcase', color:'Yellow'}
  ];

  gameTargets = [...mallPeople]
    .sort(() => Math.random() - 0.5).slice(0, 3);

  gameTargets.forEach((target, i) => {
    giveHeldItem(target, targetSpecs[i].type, targetSpecs[i].color);
  });

  const reserved = new Set(targetSpecs.map(x => x.type + ':' + x.color));

  mallPeople.forEach(person => {
    if (gameTargets.includes(person)) return;
    let attempts = 0;

    while (reserved.has(person.heldItemKey) && attempts < 40) {
      giveHeldItem(
        person,
        availableItems[Math.floor(Math.random() * availableItems.length)],
        availableColors[Math.floor(Math.random() * availableColors.length)]
      );
      attempts++;
    }
  });

  cluesEl.innerHTML = '';

  gameTargets.forEach((target, i) => {
    const clue = document.createElement('div');
    clue.className = 'target-clue';
    clue.id = `clue-${i}`;
    const itemIcons = {
      bag: '🎒', phone: '📱', bottle: '🧴',
      briefcase: '💼', umbrella: '☂️', newspaper: '📰',
      cup: '🥤', basket: '🧺', medicalCase: '🧰',
      biohazardFolder: '📁', oxygenPack: '🫁'
    };
    clue.innerHTML = `<span class="clue-icon">${itemIcons[target.heldItemType] || '🔎'}</span><span class="clue-text">${i + 1}. Find the person holding a ${target.heldItemLabel}</span>`;
    cluesEl.appendChild(clue);
  });

  document.getElementById('timer').textContent = '05:00';
  updateGameHud();

  camera.position.set(0, 1.65, 39);
  controls.target.set(0, 6.5, 0);
  controls.update();
}



// LEVEL 4: INTERNATIONAL AIRPORT
function startAirportLevel4() {
  stopCityMarketAmbience();
  if (!airportLoaded) {
    console.warn('Airport is still loading. Please try again.');
    return;
  }

  currentLevel = 4;
  playerHeight = 1.65;
  const floorControl = document.getElementById('verticalMove');
  if (floorControl) floorControl.style.setProperty('display', 'none', 'important');
  const muteButton = document.getElementById('airportMuteBtn');
  if (muteButton) muteButton.style.display = 'block';
  startAirportAmbience();
  updateAirportMuteButton();
  gameOver = false;
  heartsLeft = 3;
  completedTargets = 0;
  seconds = 300;
  gameStarted = true;
  hud.style.display = 'block';
  document.getElementById('backToMainMenuBtn').style.display = 'block';

  if (cityEnvironment) cityEnvironment.visible = false;
  oldCity.visible = false;
  hospitalGroup.visible = false;
  mallGroup.visible = false;
  airportGroup.visible = true;

  lockedTarget = null;
  targetMarker.visible = false;

  const oldPanel = document.getElementById('gameOverPanel');
  if (oldPanel) oldPanel.remove();

  const lanes = [-28, -21, -14, -7, 0];
  const airportSlots = [];

  lanes.forEach(z => {
    for (let i = 0; i < 9; i++) {
      airportSlots.push({
        x: -32 + i * 8,
        z,
        minX: -34,
        maxX: 34,
        minZ: z - 2,
        maxZ: z + 2
      });
    }
  });

  const airportPeople = [...people]
    .sort(() => Math.random() - 0.5).slice(0, 45);

  people.forEach(p => {
    p.group.visible = false;
    p.walking = false;
    p.falling = false;
    p.gameCompleted = false;
    delete p.panicSpeed;
    delete p.panicX;
    delete p.panicZ;
    delete p.panicType;
    delete p.panicStartAt;
    delete p.panicTurned;
    delete p.mallZone;
    delete p.airportZone;
    p.group.rotation.z = 0;
  });

  airportPeople.forEach((p, i) => {
    const slot = airportSlots[i];

    p.group.visible = true;
    const npcFloorY = slot.z >= -14 ? 0.90 : 0.66;
    p.group.position.set(
      slot.x + (Math.random() - 0.5) * 0.8,
      npcFloorY,
      slot.z + (Math.random() - 0.5) * 0.8
    );

    p.baseY = npcFloorY;
    p.walking = true;
    p.airportZone = {
      minX: slot.minX,
      maxX: slot.maxX,
      minZ: slot.minZ,
      maxZ: slot.maxZ
    };
    p.startX = p.group.position.x;
    p.startZ = p.group.position.z;
    p.direction = Math.random() < 0.5 ? -1 : 1;
    p.distance = 0;
    p.speed = 0.006 + Math.random() * 0.004;
    p.group.rotation.y = p.direction > 0 ? 0 : Math.PI;

    giveHeldItem(
      p,
      availableItems[Math.floor(Math.random() * availableItems.length)],
      availableColors[Math.floor(Math.random() * availableColors.length)]
    );
  });

  targetSpecs = [
    {type:'bag', color:'Red'},
    {type:'phone', color:'Blue'},
    {type:'briefcase', color:'Yellow'}
  ];

  gameTargets = [...airportPeople]
    .sort(() => Math.random() - 0.5).slice(0, 3);

  gameTargets.forEach((target, i) => {
    giveHeldItem(target, targetSpecs[i].type, targetSpecs[i].color);
  });

  const reserved = new Set(targetSpecs.map(x => x.type + ':' + x.color));

  airportPeople.forEach(person => {
    if (gameTargets.includes(person)) return;
    let attempts = 0;

    while (reserved.has(person.heldItemKey) && attempts < 40) {
      giveHeldItem(
        person,
        availableItems[Math.floor(Math.random() * availableItems.length)],
        availableColors[Math.floor(Math.random() * availableColors.length)]
      );
      attempts++;
    }
  });

  cluesEl.innerHTML = '';
  gameTargets.forEach((target, i) => {
    const clue = document.createElement('div');
    clue.className = 'target-clue';
    clue.id = `clue-${i}`;
    const itemIcons = {
      bag: '🎒', phone: '📱', bottle: '🧴',
      briefcase: '💼', umbrella: '☂️', newspaper: '📰',
      cup: '🥤', basket: '🧺', medicalCase: '🧰',
      biohazardFolder: '📁', oxygenPack: '🫁'
    };
    clue.innerHTML = `<span class="clue-icon">${itemIcons[target.heldItemType] || '🔎'}</span><span class="clue-text">${i + 1}. Find the person holding a ${target.heldItemLabel}</span>`;
    cluesEl.appendChild(clue);
  });

  document.getElementById('timer').textContent = '05:00';
  updateGameHud();

  camera.position.set(0, 1.65, 28);
  controls.target.set(0, 3, -14);
  controls.update();
}


const scope=document.createElement('div');
scope.id='scope';
scope.innerHTML=`
  
`;
document.body.appendChild(scope);

// FIRST-PERSON CAMERA COMPATIBILITY CONTROLS
const cameraTarget = new THREE.Vector3(0, 6.5, -10);
const controls = {
  target: {
    set(x, y, z) {
      cameraTarget.set(x, y, z);
      camera.lookAt(cameraTarget);
    },
    get y() { return cameraTarget.y; },
    set y(value) {
      cameraTarget.y = value;
      camera.lookAt(cameraTarget);
    }
  },
  update() {
    camera.lookAt(cameraTarget);
  }
};
controls.update();

document.getElementById('plus').onclick = () => {};
document.getElementById('minus').onclick = () => {};
document.querySelectorAll('.hospital-floor-btn').forEach(button => {
  button.addEventListener('click', () => {
    if (![2, 3].includes(currentLevel) || !gameStarted || gameOver) return;
    const floor = Number(button.dataset.floor);
    const maxFloor = currentLevel === 2 ? 3 : 2;
    if (!Number.isInteger(floor) || floor < 0 || floor > maxFloor) return;
    if (currentLevel === 2) {
      playerHeight = floor * 4.2 + 1.65;
      camera.position.set(-12.5, playerHeight, -3.6);
    } else {
      playerHeight = [2.31, 9.11, 15.31][floor];
      camera.position.set(18.5, playerHeight, 5);
    }
    playerPitch = 0;
    playerYaw = 0;
    document.querySelectorAll('.hospital-floor-btn').forEach(b => {
      b.style.background = Number(b.dataset.floor) === floor ? '#9b7b35' : 'rgba(8,25,45,.94)';
    });
  });
});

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

// TIMER DISABLED: exploration has no time limit.
const timerElement = document.getElementById('timer');
if (timerElement) timerElement.style.display = 'none';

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

    const minX = p.mallZone ? p.mallZone.minX : p.hospitalGardenZone ? p.hospitalGardenZone.minX : currentLevel === 2 ? -13 : currentLevel === 3 ? -38 : -28;
    const maxX = p.mallZone ? p.mallZone.maxX : p.hospitalGardenZone ? p.hospitalGardenZone.maxX : currentLevel === 2 ? 13 : currentLevel === 3 ? 38 : 28;
    const minZ = p.mallZone ? p.mallZone.minZ : p.hospitalGardenZone ? p.hospitalGardenZone.minZ : currentLevel === 2 ? -7 : currentLevel === 3 ? -28 : -58;
    const maxZ = p.mallZone ? p.mallZone.maxZ : p.hospitalGardenZone ? p.hospitalGardenZone.maxZ : currentLevel === 2 ? 7 : currentLevel === 3 ? 28 : 58;

    p.panicX = THREE.MathUtils.clamp(
      p.group.position.x + Math.sin(angle) * distance, minX, maxX
    );
    p.panicZ = THREE.MathUtils.clamp(
      p.group.position.z + Math.cos(angle) * distance, minZ, maxZ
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

// LEVEL 2: DISTINCT MEDICAL CLUE SOUNDS
let hospitalAudioContext = null;

function playHospitalClueSound(index) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!hospitalAudioContext) {
      hospitalAudioContext = new AudioContextClass();
    }

    const ctx = hospitalAudioContext;
    if (ctx.state === 'suspended') ctx.resume();

    const patterns = [
      [660, 880],       // Red Medical Case
      [520, 780, 1040], // Yellow Biohazard Folder
      [440, 660, 880]   // Blue Oxygen Pack
    ];

    const notes = patterns[index] || patterns[0];
    notes.forEach((frequency, i) => {
      const start = ctx.currentTime + i * 0.13;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.23);
    });
  } catch (error) {
    console.warn('Hospital clue sound unavailable:', error);
  }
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

    if (currentLevel === 2) {
      playHospitalClueSound(targetIndex);
    }

    const clueEl = document.getElementById(`clue-${targetIndex}`);
    if (clueEl) {
      clueEl.classList.add('clue-complete');
      if (!clueEl.querySelector('.clue-check')) {
        const check = document.createElement('span');
        check.className = 'clue-check';
        check.textContent = '✓';
        clueEl.appendChild(check);
      }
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
document.getElementById('airportMuteBtn').addEventListener('click', () => {
  if (currentLevel >= 1 && currentLevel <= 4) {
    toggleLevelAmbience();
  }
});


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
  if(currentLevel===4 && airportInteractMeshes.length){
    const airportHits=targetRaycaster.intersectObjects(airportInteractMeshes,false);
    if(airportHits.length){
      const action=airportHits[0].object.userData.airportAction;
      if(action && airportInteractionToast){
        airportInteractionToast.textContent=action;
        airportInteractionToast.style.display='block';
        clearTimeout(window.airportToastTimer);
        window.airportToastTimer=setTimeout(()=>{
          airportInteractionToast.style.display='none';
        },3500);
      }
      return true;
    }
  }


  const selectable = [];
  people.forEach(p => {
    if (!p.group.visible) return;
    p.group.traverse(obj => {
      if (obj.isMesh) selectable.push(obj);
    });
  });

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
let cityEnvironment = null;


cityLoader.load(
  '/indian_city_street.glb',
  (gltf) => {
    const city = gltf.scene;
    cityEnvironment = city;
    city.name = 'Indian_City_Street_Environment';
    scene.add(city);

    // REALISTIC SUNLIGHT SHADOWS FOR CITY OBJECTS
    let shadowMeshCount = 0;
    city.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
        shadowMeshCount++;
      }
    });
    console.log('City shadow meshes enabled:', shadowMeshCount);

    // COLORFUL NAME BOARDS FOR 14 CITY BUILDINGS
    const buildingNames = [
      'POONAM PALM',
      'ROYAL PALM',
      'KARARI TOWER',
      'M AMIN TOWER',
      'SAI SANGAM',
      'DANGE COMPLEX 1',
      'DANGE COMPLEX 2',
      'DANGE COMPLEX 3',
      'DANGE CROWN',
      'ALIVIA HEIGHT',
      'GULSHAN TOWER',
      'SUNRISE RESIDENCY',
      'SHREEJI PLAZA',
      'OM SAI HEIGHTS'
    ];

    const boardColors = [
      '#d62828', '#1565c0', '#6a1b9a', '#008577',
      '#ef6c00', '#283593', '#ad1457', '#2e7d32',
      '#4527a0', '#0277bd', '#c62828', '#00695c',
      '#5e35b1', '#bf360c'
    ];

    buildingNames.forEach((name, index) => {
      const building = city.getObjectByName(
        `Building_${index + 1}_` +
        ['6F','4F','7F','3F','5F','8F','2F','7F','3F','6F','4F','5F','6F','3F'][index]
      );
      if (!building) {
        console.warn('Building not found for sign:', name);
        return;
      }

      building.updateWorldMatrix(true, true);
      const bounds = new THREE.Box3().setFromObject(building);
      if (bounds.isEmpty()) return;

      const width = Math.max(4, Math.min(bounds.max.x - bounds.min.x, 13));
      const height = width * 0.22;

      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 220;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = boardColors[index];
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 12;
      ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);

      ctx.font = 'bold 78px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = '#000000';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffffff';

      let fontSize = 78;
      while (ctx.measureText(name).width > 940 && fontSize > 34) {
        fontSize -= 2;
        ctx.font = `bold ${fontSize}px Arial`;
      }
      ctx.fillText(name, 512, 110);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;

      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({
          map: texture,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );

      const worldPosition = new THREE.Vector3(
        (bounds.min.x + bounds.max.x) / 2,
        bounds.min.y + (bounds.max.y - bounds.min.y) * 0.72,
        bounds.max.z + 0.18
      );

      board.position.copy(city.worldToLocal(worldPosition));
      board.renderOrder = 10;
      city.add(board);
    });

    console.log('14 colorful city building name boards added');

    oldCity.visible = false;

    if (currentLevel === 1) {
      city.visible = true;
    } else {
      city.visible = false;
    }
console.log('Indian city environment loaded successfully');
  },
  undefined,
  (error) => {
    console.error('City GLB loading failed:', error);
  }
);

// FIRST-PERSON CAMERA LOOK: RIGHT-SIDE SWIPE
renderer.domElement.addEventListener('pointerdown', e => {
  if (!gameStarted || gameOver || e.clientX < innerWidth * 0.38) return;
  lookPointerId = e.pointerId;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerId !== lookPointerId) return;
  const dx = e.clientX - lastLookX;
  const dy = e.clientY - lastLookY;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
  playerYaw -= dx * 0.004;
  playerPitch = THREE.MathUtils.clamp(playerPitch - dy * 0.004, -1.35, 1.35);
});
function releaseLook(e) {
  if (e.pointerId === lookPointerId) lookPointerId = null;
}
renderer.domElement.addEventListener('pointerup', releaseLook);
renderer.domElement.addEventListener('pointercancel', releaseLook);

// FIRST-PERSON JOYSTICK INPUT
const moveJoystick = document.getElementById('moveJoystick');
const moveJoystickKnob = document.getElementById('moveJoystickKnob');
let joystickPointerId = null;

function updateJoystick(e) {
  const rect = moveJoystick.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxRadius = rect.width * 0.34;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const distance = Math.hypot(dx, dy);
  if (distance > maxRadius) {
    dx = dx / distance * maxRadius;
    dy = dy / distance * maxRadius;
  }
  joystickX = dx / maxRadius;
  joystickY = dy / maxRadius;
  moveJoystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

moveJoystick.addEventListener('pointerdown', e => {
  e.preventDefault();
  joystickPointerId = e.pointerId;
  moveJoystick.setPointerCapture(e.pointerId);
  updateJoystick(e);
});
moveJoystick.addEventListener('pointermove', e => {
  if (e.pointerId === joystickPointerId) updateJoystick(e);
});
function releaseJoystick(e) {
  if (e.pointerId !== joystickPointerId) return;
  joystickPointerId = null;
  joystickX = 0;
  joystickY = 0;
  moveJoystickKnob.style.transform = 'translate(0px, 0px)';
}
moveJoystick.addEventListener('pointerup', releaseJoystick);
moveJoystick.addEventListener('pointercancel', releaseJoystick);

// FIRST-PERSON PLAYER STATE
const playerVelocity = new THREE.Vector3();
let playerYaw = 0;
let playerPitch = 0;
let joystickX = 0;
let joystickY = 0;
let lookPointerId = null;
let lastLookX = 0;
let lastLookY = 0;
let playerHeight = 1.65;
const playerMoveSpeed = 7.0;

let previousFrameTime = 0;

function animate(t){
  requestAnimationFrame(animate);

  hospitalData.update(t / 1000);

  const delta = previousFrameTime
    ? Math.min((t - previousFrameTime) / 1000, 0.1)
    : 0;
  previousFrameTime = t;

  // FIRST-PERSON CAMERA AND PLAYER MOVEMENT
  camera.rotation.order = 'YXZ';
  camera.rotation.set(playerPitch, playerYaw, 0);

  if (gameStarted && !gameOver && delta > 0) {
    const forward = new THREE.Vector3(
      -Math.sin(playerYaw), 0, -Math.cos(playerYaw)
    );
    const right = new THREE.Vector3(
      Math.cos(playerYaw), 0, -Math.sin(playerYaw)
    );
    playerVelocity.set(0, 0, 0);
    playerVelocity.addScaledVector(forward, -joystickY);
    playerVelocity.addScaledVector(right, joystickX);
    if (playerVelocity.lengthSq() > 1) playerVelocity.normalize();
    camera.position.addScaledVector(playerVelocity, playerMoveSpeed * delta);
    camera.position.y = playerHeight;
  }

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

        const minX = p.mallZone ? p.mallZone.minX : p.hospitalGardenZone ? p.hospitalGardenZone.minX : currentLevel === 2 ? -13 : currentLevel === 3 ? -38 : -28;
        const maxX = p.mallZone ? p.mallZone.maxX : p.hospitalGardenZone ? p.hospitalGardenZone.maxX : currentLevel === 2 ? 13 : currentLevel === 3 ? 38 : 28;
        const minZ = p.mallZone ? p.mallZone.minZ : p.hospitalGardenZone ? p.hospitalGardenZone.minZ : currentLevel === 2 ? -7 : currentLevel === 3 ? -28 : -58;
        const maxZ = p.mallZone ? p.mallZone.maxZ : p.hospitalGardenZone ? p.hospitalGardenZone.maxZ : currentLevel === 2 ? 7 : currentLevel === 3 ? 28 : 58;

        p.panicX = THREE.MathUtils.clamp(
          p.group.position.x + Math.sin(angle) * range, minX, maxX
        );
        p.panicZ = THREE.MathUtils.clamp(
          p.group.position.z + Math.cos(angle) * range, minZ, maxZ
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
      if (currentLevel === 3 && p.mallZone) {
        const zone = p.mallZone;
        if (p.mallTargetX === undefined || Math.hypot(
          p.mallTargetX - p.group.position.x,
          p.mallTargetZ - p.group.position.z
        ) < 1.5) {
          p.mallTargetX = zone.minX + Math.random() * (zone.maxX - zone.minX);
          p.mallTargetZ = zone.minZ + Math.random() * (zone.maxZ - zone.minZ);
        }
        const dx = p.mallTargetX - p.group.position.x;
        const dz = p.mallTargetZ - p.group.position.z;
        const distance = Math.hypot(dx, dz) || 1;
        const steerX = dx / distance;
        const steerZ = dz / distance;
        p.group.position.x += steerX * move;
        p.group.position.z += steerZ * move;
        p.group.rotation.y = Math.atan2(steerX, steerZ);
      } else if (currentLevel === 2 && p.hospitalGardenNPC && p.hospitalGardenZone) {
        const zone = p.hospitalGardenZone;

        if (Math.hypot(
          p.gardenTargetX - p.group.position.x,
          p.gardenTargetZ - p.group.position.z
        ) < 1.2) {
          p.gardenTargetX = zone.minX + Math.random() * (zone.maxX - zone.minX);
          p.gardenTargetZ = zone.minZ + Math.random() * (zone.maxZ - zone.minZ);
        }

        const dx = p.gardenTargetX - p.group.position.x;
        const dz = p.gardenTargetZ - p.group.position.z;
        const distance = Math.hypot(dx, dz) || 1;
        const steerX = dx / distance;
        const steerZ = dz / distance;

        p.group.position.x += steerX * move;
        p.group.position.z += steerZ * move;
        p.group.rotation.y = Math.atan2(steerX, steerZ);
      } else {
        p.group.position.z += p.direction * move;

        const zLimit = currentLevel === 2 ? 7 : currentLevel === 3 ? 28 : 58;
        if (p.group.position.z > zLimit || p.group.position.z < -zLimit) {
          p.direction *= -1;
          p.group.position.z = THREE.MathUtils.clamp(
            p.group.position.z, -zLimit, zLimit
          );
        }

        p.group.rotation.y = p.direction > 0 ? 0 : Math.PI;
      }
    }

    // Keep Hospital garden NPCs on their outdoor paths.
    if (currentLevel === 2 && p.hospitalGardenZone) {
      p.group.position.x = THREE.MathUtils.clamp(
        p.group.position.x, p.hospitalGardenZone.minX, p.hospitalGardenZone.maxX
      );
      p.group.position.z = THREE.MathUtils.clamp(
        p.group.position.z, p.hospitalGardenZone.minZ, p.hospitalGardenZone.maxZ
      );
    }

    // Keep Mall NPCs inside their assigned perimeter corridor.
    if (currentLevel === 3 && p.mallZone) {
      p.group.position.x = THREE.MathUtils.clamp(
        p.group.position.x, p.mallZone.minX, p.mallZone.maxX
      );
      p.group.position.z = THREE.MathUtils.clamp(
        p.group.position.z, p.mallZone.minZ, p.mallZone.maxZ
      );
    }

    // Keep Airport passengers inside their terminal walking lanes.
    if (currentLevel === 4 && p.airportZone) {
      p.group.position.x = THREE.MathUtils.clamp(
        p.group.position.x, p.airportZone.minX, p.airportZone.maxX
      );
      p.group.position.z = THREE.MathUtils.clamp(
        p.group.position.z, p.airportZone.minZ, p.airportZone.maxZ
      );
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

  if (currentLevel === 4) {
    airportAnimatedParts.forEach(part => {
      if(part.flightBoard && t-part.lastUpdate>3000){
        part.lastUpdate=t;
        part.cycle++;
        const statuses=['ON TIME','BOARDING','DELAYED','GATE OPEN','FINAL CALL','LANDED'];
        const c=part.ctx;
        [[328,119],[328,157],[328,195],[830,119],[830,157],[830,195]].forEach((pos,i)=>{
          c.fillStyle='#071526';
          c.fillRect(pos[0]-4,pos[1]-25,145,30);
          const status=statuses[(part.cycle+i*2)%statuses.length];
          c.fillStyle=status==='DELAYED'?'#ff6666':'#52e39a';
          c.font='bold 19px Arial';
          c.fillText(status,pos[0],pos[1]);
        });
        part.texture.needsUpdate=true;
      }

      if (part.speed) part.object.rotation.y += delta * part.speed;
      if (part.blink && part.object.material) {
        part.object.material.emissiveIntensity =
          0.25 + (Math.sin(t * 0.006) + 1) * 0.45;
      }
      if (part.moveAxis && part.object) {
        part.object.position[part.moveAxis] =
          part.origin + Math.sin(t*0.00045+part.phase)*part.moveRange;
      }
      if (part.boarding) {
        const travel=(t*0.00045*part.speed+part.phase)%1;
        part.object.position.z=part.startZ-travel*part.distance;
        part.object.position.y=Math.abs(Math.sin(travel*Math.PI*13))*0.045;
      }
      if (part.doors) {
        const opening=(Math.sin(t*0.0011+part.phase)+1)*0.5;
        part.doors[0].position.x=-0.64-opening*0.9;
        part.doors[1].position.x=0.64+opening*0.9;
      }
      if (part.escalator) {
        part.escalator.children.forEach((step,i)=>{
          step.position.z=((i*0.58+t*0.0025+part.phase)%4.06);
        });
      }
      if (part.rain) {
        part.rain.forEach(drop=>{
          drop.position.y-=delta*15;
          if(drop.position.y<0) {
            drop.position.y=18+Math.random()*8;
            drop.position.x=-85+Math.random()*170;
            drop.position.z=27+Math.random()*42;
          }
        });
      }
    });
  }

  // MALL ESCALATOR AND LIFT ANIMATIONS
  if (currentLevel === 3) {
    mallAnimatedParts.forEach(part => {
      if (part.type === 'escalator') {
        const dx = part.x1 - part.x0;
        const dy = part.y1 - part.y0;
        part.steps.forEach((step, i) => {
          const progress = ((i / part.steps.length + t * 0.00011 + part.phase) % 1);
          step.position.set(
            part.x0 + dx * progress,
            part.y0 + dy * progress + 0.12,
            part.z
          );
          step.rotation.z = 0;
        });
      }

      if (part.type === 'lift') {
        const opening = (Math.sin(t * 0.00075 + part.phase) + 1) * 0.5;
        part.doors.forEach(door => {
          door.mesh.position.x =
            door.baseX + door.side * opening * 0.48;
        });

        if (part.cabin) {
          const travel = (Math.sin(t * 0.00035 + part.phase) + 1) * 0.5;
          part.cabin.position.y = 1.35 + travel * 12.4;
        }
      }
    });
  }

  renderer.render(scene,camera);
}

let airportAmbienceAudio = null;
let cityMarketAudio = null;
let hospitalAmbienceAudio = null;
let mallAmbienceAudio = null;
let ambienceEnabled = true;

function getLevelAmbienceAudio(level = currentLevel) {
  if (level === 4) {
    if (!airportAmbienceAudio) {
      airportAmbienceAudio = new Audio('/audio/airport-ambience.mp3');
      airportAmbienceAudio.loop = true;
      airportAmbienceAudio.volume = 0.16;
    }
    return airportAmbienceAudio;
  }

  if (level === 2) {
    if (!hospitalAmbienceAudio) {
      hospitalAmbienceAudio = new Audio('/audio/hospital-ambience.mp3');
      hospitalAmbienceAudio.loop = true;
      hospitalAmbienceAudio.volume = 0.035;
    }
    return hospitalAmbienceAudio;
  }

  if (level === 3) {
    if (!mallAmbienceAudio) {
      mallAmbienceAudio = new Audio('/audio/mall-ambience.mp3');
      mallAmbienceAudio.loop = true;
      mallAmbienceAudio.volume = 0.14;
    }
    return mallAmbienceAudio;
  }

  if (level === 1) {
    if (!cityMarketAudio) {
      cityMarketAudio = new Audio('/audio/market-ambience.mp3');
      cityMarketAudio.loop = true;
      cityMarketAudio.volume = 0.18;
    }
    return cityMarketAudio;
  }

  return null;
}

function stopAllLevelAmbience() {
  [airportAmbienceAudio, cityMarketAudio, hospitalAmbienceAudio, mallAmbienceAudio].forEach(audio => {
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  });
}

function startLevelAmbience() {
  stopAllLevelAmbience();
  if (!ambienceEnabled) {
    updateAmbienceButton();
    return;
  }

  const audio = getLevelAmbienceAudio();
  if (audio) {
    audio.play().catch(error => {
      console.warn('Level ambience playback blocked:', error);
    });
  }
  updateAmbienceButton();
}

function stopAirportAmbience() {
  if (airportAmbienceAudio) {
    airportAmbienceAudio.pause();
    airportAmbienceAudio.currentTime = 0;
  }
}

function stopCityMarketAmbience() {
  if (cityMarketAudio) {
    cityMarketAudio.pause();
    cityMarketAudio.currentTime = 0;
  }
}

function startAirportAmbience() {
  startLevelAmbience();
}

function startCityMarketAmbience() {
  startLevelAmbience();
}

function toggleAirportAmbience() {
  toggleLevelAmbience();
}

function toggleCityMarketAmbience() {
  toggleLevelAmbience();
}

function toggleLevelAmbience() {
  ambienceEnabled = !ambienceEnabled;
  if (ambienceEnabled) {
    startLevelAmbience();
  } else {
    stopAllLevelAmbience();
    updateAmbienceButton();
  }
}

function updateAmbienceButton() {
  const button = document.getElementById('airportMuteBtn');
  if (!button) return;
  button.textContent = ambienceEnabled ? '🔊 SOUND ON' : '🔇 MUTED';
  button.classList.toggle('muted', !ambienceEnabled);
}

function updateAirportMuteButton() {
  updateAmbienceButton();
}

function updateCitySoundButton() {
  updateAmbienceButton();
}

let airportAmbientContext=null;
let airportAmbientNodes=[];
let airportAmbientOn=false;

let airportEngineContext=null;
let airportEngineOn=false;
let airportEngineMaster=null;


window.addEventListener('keydown', event => {
  if(currentLevel!==4 || event.repeat) return;
  const key=event.key.toLowerCase();

  if(key==='d') {
    airportNightMode=!airportNightMode;
    sun.intensity=airportNightMode?0.22:airportDayLightIntensity;
    hemisphereLight.intensity=airportNightMode?0.48:airportDayHemiIntensity;
    scene.background.set(airportNightMode?0x101d35:0x829bad);
    scene.fog.color.set(airportNightMode?0x101d35:0x829bad);
    const airportNightLights=airportGroup.getObjectByName('Airport_Night_Floodlights');
    if(airportNightLights) airportNightLights.visible=airportNightMode;
  }

  if(key==='r') {
    const rain=airportGroup.getObjectByName('Airport_Last_Polish_Pass');
    const rainGroup=rain && rain.getObjectByName('Airport_Exterior_Rain');
    if(rainGroup) rainGroup.visible=!rainGroup.visible;
  }

  if(key==='e') {
    const AudioClass=window.AudioContext || window.webkitAudioContext;
    if(!AudioClass) return;
    if(!airportEngineContext) {
      airportEngineContext=new AudioClass();
      airportEngineMaster=airportEngineContext.createGain();
      airportEngineMaster.gain.value=0;
      airportEngineMaster.connect(airportEngineContext.destination);
      [48,55,62,110].forEach((frequency,i)=>{
        const osc=airportEngineContext.createOscillator();
        const gain=airportEngineContext.createGain();
        osc.type=i===3?'sawtooth':'sine';
        osc.frequency.value=frequency;
        gain.gain.value=[0.24,0.18,0.12,0.025][i];
        osc.connect(gain);
        gain.connect(airportEngineMaster);
        osc.start();
      });
    }
    airportEngineOn=!airportEngineOn;
    if(airportEngineContext.state==='suspended') airportEngineContext.resume();
    airportEngineMaster.gain.setTargetAtTime(
      airportEngineOn?0.12:0,
      airportEngineContext.currentTime,0.4
    );
  }

  if(key==='m' && currentLevel===4) {
    toggleAirportAmbience();
  }
});

animate(0);

window.addEventListener('keydown', event => {
  if (currentLevel !== 4 || event.repeat || event.key.toLowerCase() !== 'n') return;
  if (!('speechSynthesis' in window)) {
    console.warn('Airport announcement voice is not supported in this browser.');
    return;
  }
  window.speechSynthesis.cancel();
  const announcement = new SpeechSynthesisUtterance(
    'Attention please. Welcome to Mumbai International Airport. ' +
    'Passengers are requested to check the flight information display. ' +
    'Please keep your boarding passes and identification ready.'
  );
  announcement.lang = 'en-IN';
  announcement.rate = 0.92;
  announcement.pitch = 1;
  window.speechSynthesis.speak(announcement);
});



window.addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});
