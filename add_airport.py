from pathlib import Path

p = Path("src/main.js")
s = p.read_text()
anchor = "\n\nconst scope=document.createElement('div');"

if "function startAirportLevel4()" in s:
    raise SystemExit("Airport function already exists.")

if anchor not in s:
    raise SystemExit("Insertion point not found.")

fn = r"""
// LEVEL 4: INTERNATIONAL AIRPORT
function startAirportLevel4() {
  if (!airportLoaded) {
    console.warn('Airport is still loading. Please try again.');
    return;
  }

  currentLevel = 4;
  gameOver = false;
  heartsLeft = 3;
  completedTargets = 0;
  seconds = 300;
  gameStarted = true;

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
    p.group.position.set(
      slot.x + (Math.random() - 0.5) * 0.8,
      0,
      slot.z + (Math.random() - 0.5) * 0.8
    );

    p.baseY = 0;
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
    clue.textContent = `${i + 1}. Find the person holding a ${target.heldItemLabel}`;
    cluesEl.appendChild(clue);
  });

  document.getElementById('timer').textContent = '05:00';
  updateGameHud();

  camera.position.set(48, 32, 48);
  controls.target.set(0, 3, -14);
  controls.update();
}
"""

p.write_text(s.replace(anchor, "\n\n" + fn + anchor, 1))
print("SUCCESS: Airport Level 4 function added.")
