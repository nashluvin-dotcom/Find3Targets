from pathlib import Path

src = Path("public/hospital_escape.html").read_text()

def extract_function(name):
    start = src.find("function " + name + "(")
    if start < 0:
        raise SystemExit("Missing function: " + name)
    brace = src.find("{", start)
    depth = 0
    for i in range(brace, len(src)):
        if src[i] == "{":
            depth += 1
        elif src[i] == "}":
            depth -= 1
            if depth == 0:
                return src[start:i+1]
    raise SystemExit("Unclosed function: " + name)

sign = extract_function("createSign")
build_start = src.find("// --- Build Multi-Storey Hospital ---")
build_end = src.find("// --- Characters (68 Unique NPCs) ---")

if build_start < 0 or build_end < 0:
    raise SystemExit("Hospital environment boundaries not found")

build = src[build_start:build_end].replace("scene.add(", "hospital.add(")

header = """import * as THREE from 'three';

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

"""
footer = """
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
"""

Path("src/hospital.js").write_text(header + sign + "\n\n" + build + footer)
print("SUCCESS: src/hospital.js created")
print("NPC/gameplay code excluded")
