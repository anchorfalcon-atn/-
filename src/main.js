import * as THREE from "three";
import "./style.css";

const canvas = document.querySelector("#game");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171d42);
scene.fog = new THREE.FogExp2(0x171d42, 0.008);

const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.1, 260);
camera.position.set(0, 9, 14);

const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:"high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

scene.add(new THREE.HemisphereLight(0xb4c7ff, 0x343149, 3.2));
const sun = new THREE.DirectionalLight(0xffd3ae, 3.8);
sun.position.set(-30, 50, 20);
scene.add(sun);

const clock = new THREE.Clock();
const keys = {};
let playing = false;
let inVehicle = null;
let cash = 1250;
let wanted = 0;
let missionCount = 0;
let heading = Math.PI;
let vehicleSpeed = 0;

// World
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(210, 210),
  new THREE.MeshStandardMaterial({ color:0x343847, roughness:.88, metalness:.12 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const roadMaterial = new THREE.MeshStandardMaterial({ color:0x45495a, roughness:.72, metalness:.15 });
for (let p=-96; p<=96; p+=24) {
  const roadA = new THREE.Mesh(new THREE.PlaneGeometry(210, 8), roadMaterial);
  roadA.rotation.x = -Math.PI / 2;
  roadA.position.set(0,.012,p);
  scene.add(roadA);
  const roadB = new THREE.Mesh(new THREE.PlaneGeometry(8,210), roadMaterial);
  roadB.rotation.x = -Math.PI / 2;
  roadB.position.set(p,.013,0);
  scene.add(roadB);

  for (let d=-96; d<96; d+=5) {
    const lineA = new THREE.Mesh(new THREE.PlaneGeometry(.12,2.4), new THREE.MeshBasicMaterial({color:0xd1b96a}));
    lineA.rotation.x=-Math.PI/2; lineA.position.set(d,.022,p); scene.add(lineA);
    const lineB = lineA.clone(); lineB.position.set(p,.023,d); scene.add(lineB);
  }
}

const buildingGeometry = new THREE.BoxGeometry(1,1,1);
const buildingColliders=[];
for (let gx=-84; gx<96; gx+=24) {
  for (let gz=-84; gz<96; gz+=24) {
    const openBlock=Math.abs(gx) < 12 && Math.abs(gz) < 12;
    if (openBlock || Math.random() < .36) {
      continue;
    }

    const w=5.5+Math.random()*5;
    const d=5.5+Math.random()*5;
    const h=5+Math.random()*16;
    const b=new THREE.Mesh(buildingGeometry,new THREE.MeshStandardMaterial({
      color:new THREE.Color().setHSL(.62,.16,.24+Math.random()*.12),
      roughness:.55, metalness:.32,
      emissive:0x080d1d,
      emissiveIntensity:.18
    }));
    b.scale.set(w,h,d);
    b.position.set(gx+(Math.random()-.5)*5,h/2,gz+(Math.random()-.5)*5);
    scene.add(b);
    buildingColliders.push({
      x:b.position.x,
      z:b.position.z,
      halfW:w/2,
      halfD:d/2,
    });

    if (h>13) {
      const neon=new THREE.Mesh(
        new THREE.PlaneGeometry(w*.55,.08),
        new THREE.MeshBasicMaterial({color:Math.random()>.5?0x55e7ff:0xff3dc8})
      );
      neon.position.set(b.position.x,h*.72,b.position.z+d/2+.02);
      scene.add(neon);
    }
  }
}

// Streetlights
for (let p=-84;p<=84;p+=24) {
  for (let q=-84;q<=84;q+=24) {
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.08,.12,4.6,8),new THREE.MeshStandardMaterial({color:0x171924,metalness:.8}));
    pole.position.set(p+4,2.3,q+4); scene.add(pole);
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(.18,8,8),new THREE.MeshBasicMaterial({color:0xffcf82}));
    bulb.position.set(p+4,4.7,q+4); scene.add(bulb);
  }
}

// Player
const player = new THREE.Group();
const playerBody = new THREE.Mesh(new THREE.CapsuleGeometry(.42,1.05,5,10),new THREE.MeshStandardMaterial({color:0x29324d,roughness:.55,metalness:.2}));
playerBody.position.y=1; player.add(playerBody);
const playerHead=new THREE.Mesh(new THREE.SphereGeometry(.34,12,8),new THREE.MeshStandardMaterial({color:0xc69b7c,roughness:.7}));
playerHead.position.y=2.05; player.add(playerHead);
const jacket=new THREE.Mesh(new THREE.BoxGeometry(.78,.58,.38),new THREE.MeshStandardMaterial({color:0x76dcff,roughness:.45,emissive:0x0b3a55,emissiveIntensity:.7}));
jacket.position.set(0,1.18,.1); player.add(jacket);
player.position.set(0,0,8);
scene.add(player);

function createCar(color=0xe74f62, police=false) {
  const car=new THREE.Group();
  const paint=new THREE.MeshStandardMaterial({color,roughness:.32,metalness:.65});
  const base=new THREE.Mesh(new THREE.BoxGeometry(2.1,.55,4.2),paint); base.position.y=.55; car.add(base);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.72,.62,2),new THREE.MeshStandardMaterial({color:police?0xdce5ef:0x18243a,roughness:.15,metalness:.7}));
  cabin.position.set(0,1.05,-.2); car.add(cabin);
  for (const x of [-1.05,1.05]) for (const z of [-1.25,1.25]) {
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.28,12),new THREE.MeshStandardMaterial({color:0x090a0c,roughness:.8}));
    wheel.rotation.z=Math.PI/2; wheel.position.set(x,.42,z); car.add(wheel);
  }
  car.userData.speed=0;
  car.userData.police=police;
  car.userData.stolen=false;
  scene.add(car);
  return car;
}

const playerCar=createCar(0xe6aa3a); playerCar.position.set(10,0,8); playerCar.rotation.y=Math.PI;
const traffic=[];
const roadPositions=[-96,-72,-48,-24,0,24,48,72,96];
for (let i=0;i<18;i++) {
  const horizontal=i%2===0;
  const car=createCar([0x3b82b0,0xe9ecef,0x8d4f77,0x4da167][i%4]);
  car.position.set(
    horizontal?(i%2?88:-88):roadPositions[(i*5)%roadPositions.length],
    0,
    horizontal?roadPositions[(i*7)%roadPositions.length]: (i%2?88:-88)
  );
  car.rotation.y=horizontal?(car.position.x<0?0:Math.PI):(car.position.z<0?Math.PI/2:-Math.PI/2);
  car.userData.traffic=true; car.userData.speed=5+Math.random()*3;
  traffic.push(car);
}

// Police units
const police=[];
for (let i=0;i<3;i++) {
  const car=createCar(0x263f78,true);
  car.position.set(-55+i*18,0,-48);
  police.push(car);
}

// Pedestrians
const pedestrians=[];
for (let i=0;i<14;i++) {
  const npc=new THREE.Group();
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.25,.65,4,8),new THREE.MeshStandardMaterial({color:new THREE.Color().setHSL(Math.random(),.45,.48)}));
  torso.position.y=.85; npc.add(torso);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.2,8,6),new THREE.MeshStandardMaterial({color:0xb98569}));
  head.position.y=1.55; npc.add(head);
  npc.position.set((Math.random()-.5)*150,0,(Math.random()-.5)*150);
  npc.userData.heading=Math.random()*Math.PI*2;
  scene.add(npc); pedestrians.push(npc);
}

// Mission packages
const crates=[];
const cratePositions=[[48,0,-72],[-72,0,48],[72,0,72],[-48,0,-24],[24,0,24]];
for (const [x,,z] of cratePositions) {
  const crate=new THREE.Group();
  const box=new THREE.Mesh(new THREE.BoxGeometry(1.6,1.1,1.1),new THREE.MeshStandardMaterial({color:0x4a6a42,roughness:.6,metalness:.2}));
  box.position.y=.55; crate.add(box);
  const glow=new THREE.Mesh(new THREE.TorusGeometry(.95,.035,6,24),new THREE.MeshBasicMaterial({color:0xd9ff62}));
  glow.rotation.x=Math.PI/2; glow.position.y=.1; crate.add(glow);
  crate.position.set(x,0,z); crate.userData.collected=false;
  scene.add(crate); crates.push(crate);
}

function showMessage(text) {
  const el=document.querySelector("#message");
  el.textContent=text; el.classList.add("show");
  clearTimeout(showMessage.timeout);
  showMessage.timeout=setTimeout(()=>el.classList.remove("show"),1000);
}

function updateWanted() {
  document.querySelector("#wantedStars").textContent="★".repeat(wanted)+"☆".repeat(5-wanted);
}

function updateMission() {
  document.querySelector("#missionCount").textContent=`${missionCount}/5`;
  if (missionCount>=5) {
    document.querySelector("#missionText").innerHTML="任务完成：<b>已安全撤离</b>";
    document.querySelector("#missionDistance").textContent="报酬已到账";
  }
}

function nearestVehicle() {
  const list=[playerCar,...traffic,...police];
  let nearest=null,dist=999;
  for (const car of list) {
    const d=car.position.distanceTo(player.position);
    if(d<dist){dist=d;nearest=car;}
  }
  return dist<5?nearest:null;
}

function enterVehicle() {
  if(inVehicle) {
    player.position.copy(inVehicle.position).add(new THREE.Vector3(Math.cos(inVehicle.rotation.y)*3,0,Math.sin(inVehicle.rotation.y)*3));
    resolveBuildingCollision(player.position,.65);
    player.position.x=THREE.MathUtils.clamp(player.position.x,-102,102);
    player.position.z=THREE.MathUtils.clamp(player.position.z,-102,102);
    player.visible=true; inVehicle=null; vehicleSpeed=0; showMessage("下车");
  } else {
    const car=nearestVehicle();
    if(car) {
      inVehicle=car; car.userData.stolen=true; player.visible=false;
      if(!car.userData.police) wanted=Math.min(5,wanted+1);
      updateWanted(); showMessage("车辆已盗用");
    }
  }
}

document.querySelector("#startButton").addEventListener("click",()=>{
  playing=true; document.querySelector("#menu").classList.add("hidden"); showMessage("自由活动");
});
window.addEventListener("keydown",e=>{
  keys[e.code]=true;
  if(e.code==="KeyE"&&playing&&!e.repeat) enterVehicle();
  if(e.code==="Enter"&&!playing) document.querySelector("#startButton").click();
});
window.addEventListener("keyup",e=>{keys[e.code]=false;});

window.addEventListener("resize",()=>{
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight);
});

document.querySelector("#leftButton").addEventListener("pointerdown",()=>{keys.KeyA=true});
document.querySelector("#leftButton").addEventListener("pointerup",()=>{keys.KeyA=false});
document.querySelector("#rightButton").addEventListener("pointerdown",()=>{keys.KeyD=true});
document.querySelector("#rightButton").addEventListener("pointerup",()=>{keys.KeyD=false});

function updateMap() {
  const map=document.querySelector("#map");
  const ctx=map.getContext("2d");
  ctx.clearRect(0,0,180,180);
  ctx.fillStyle="#111522"; ctx.fillRect(0,0,180,180);
  ctx.strokeStyle="#323746"; ctx.lineWidth=7;
  const focus=inVehicle?inVehicle.position:player.position;
  for(let p=-96;p<=96;p+=24){
    ctx.beginPath(); ctx.moveTo(90+(p-focus.x)*.7,0); ctx.lineTo(90+(p-focus.x)*.7,180); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0,90+(p-focus.z)*.7); ctx.lineTo(180,90+(p-focus.z)*.7); ctx.stroke();
  }
  ctx.fillStyle="#d9ff62";
  for(const crate of crates) if(!crate.userData.collected){
    ctx.beginPath();ctx.arc(90+(crate.position.x-focus.x)*.7,90+(crate.position.z-focus.z)*.7,3,0,Math.PI*2);ctx.fill();
  }
  ctx.fillStyle="#55e7ff";
  ctx.beginPath();ctx.arc(90,90,4,0,Math.PI*2);ctx.fill();
}

function resolveBuildingCollision(position,radius) {
  let collided=false;
  position.x=THREE.MathUtils.clamp(position.x,-102,102);
  position.z=THREE.MathUtils.clamp(position.z,-102,102);

  for(const building of buildingColliders) {
    const closestX=THREE.MathUtils.clamp(position.x,building.x-building.halfW,building.x+building.halfW);
    const closestZ=THREE.MathUtils.clamp(position.z,building.z-building.halfD,building.z+building.halfD);
    let dx=position.x-closestX;
    let dz=position.z-closestZ;
    let distanceSq=dx*dx+dz*dz;
    if(distanceSq < radius*radius) {
      collided=true;
      if(distanceSq>.0001) {
        const distance=Math.sqrt(distanceSq);
        const push=radius-distance+.02;
        position.x+=dx/distance*push;
        position.z+=dz/distance*push;
      } else {
        const left=position.x-(building.x-building.halfW);
        const right=(building.x+building.halfW)-position.x;
        const top=position.z-(building.z-building.halfD);
        const bottom=(building.z+building.halfD)-position.z;
        const min=Math.min(left,right,top,bottom);
        if(min===left) position.x=building.x-building.halfW-radius;
        else if(min===right) position.x=building.x+building.halfW+radius;
        else if(min===top) position.z=building.z-building.halfD-radius;
        else position.z=building.z+building.halfD+radius;
      }
    }
  }
  position.x=THREE.MathUtils.clamp(position.x,-102,102);
  position.z=THREE.MathUtils.clamp(position.z,-102,102);
  return collided;
}

function animate() {
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.033);
  const active=inVehicle?inVehicle:player;

  if(playing) {
    if(inVehicle) {
      const previousPosition=inVehicle.position.clone();
      const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
      vehicleSpeed=THREE.MathUtils.lerp(vehicleSpeed,forward*18,.09);
      if(forward===0) vehicleSpeed*=.985;
      if(keys.KeyA||keys.ArrowLeft) inVehicle.rotation.y+=dt*1.5*(vehicleSpeed>=0?1:-1);
      if(keys.KeyD||keys.ArrowRight) inVehicle.rotation.y-=dt*1.5*(vehicleSpeed>=0?1:-1);
      inVehicle.position.x+=Math.sin(inVehicle.rotation.y)*vehicleSpeed*dt;
      inVehicle.position.z+=Math.cos(inVehicle.rotation.y)*vehicleSpeed*dt;
      inVehicle.position.x=THREE.MathUtils.clamp(inVehicle.position.x,-102,102);
      inVehicle.position.z=THREE.MathUtils.clamp(inVehicle.position.z,-102,102);
      if(resolveBuildingCollision(inVehicle.position,2.15)) {
        inVehicle.position.copy(previousPosition);
        vehicleSpeed*=-.18;
      }
      heading=inVehicle.rotation.y;
    } else {
      const input=new THREE.Vector3(
        (keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),
        0,
        (keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0)
      );
      if(input.lengthSq()>0) {
        const previousPosition=player.position.clone();
        input.normalize();
        const cameraAngle=Math.atan2(camera.position.x-player.position.x,camera.position.z-player.position.z);
        const dx=input.x*Math.cos(cameraAngle)-input.z*Math.sin(cameraAngle);
        const dz=input.z*Math.cos(cameraAngle)+input.x*Math.sin(cameraAngle);
        const speed=(keys.ShiftLeft||keys.ShiftRight)?11:6;
        player.position.x+=dx*speed*dt;
        player.position.z+=dz*speed*dt;
        heading=Math.atan2(dx,dz);
        player.rotation.y=heading;
        if(resolveBuildingCollision(player.position,.65)) {
          player.position.copy(previousPosition);
          resolveBuildingCollision(player.position,.65);
        }
      }
      player.position.x=THREE.MathUtils.clamp(player.position.x,-102,102);
      player.position.z=THREE.MathUtils.clamp(player.position.z,-102,102);
      resolveBuildingCollision(player.position,.65);
    }

    for(const npc of pedestrians) {
      const previousPosition=npc.position.clone();
      npc.position.x+=Math.sin(npc.userData.heading)*dt*1.1;
      npc.position.z+=Math.cos(npc.userData.heading)*dt*1.1;
      if(resolveBuildingCollision(npc.position,.32)) {
        npc.position.copy(previousPosition);
        npc.userData.heading+=Math.PI*.65+Math.random()*Math.PI*.7;
      }
      if(Math.abs(npc.position.x)>100||Math.abs(npc.position.z)>100) npc.userData.heading+=Math.PI;
      npc.rotation.y=npc.userData.heading;
      if(active.position.distanceTo(npc.position)<(inVehicle?2.2:.7)) {
        const push=npc.position.clone().sub(active.position).setY(0);
        if(push.lengthSq()>.0001) {
          push.normalize();
          npc.position.addScaledVector(push,inVehicle?0.18:0.08);
          resolveBuildingCollision(npc.position,.32);
        }
        if(inVehicle&&Math.abs(vehicleSpeed)>8) {
          vehicleSpeed*=.65;
          wanted=Math.min(5,wanted+1); updateWanted(); showMessage("警察已通缉");
        }
      }
    }

    for(const car of traffic) {
      const previousPosition=car.position.clone();
      const a=car.rotation.y;
      car.position.x+=Math.sin(a)*car.userData.speed*dt;
      car.position.z+=Math.cos(a)*car.userData.speed*dt;
      if(resolveBuildingCollision(car.position,2.15)||car.position.length()>110){
        car.position.copy(previousPosition);
        car.rotation.y+=Math.PI;
      }
      if(inVehicle&&inVehicle!==car&&inVehicle.position.distanceTo(car.position)<2.8) {
        car.position.copy(previousPosition);
        vehicleSpeed*=-.25;
      }
    }

    if(wanted>0) {
      for(const car of police) {
        const previousPosition=car.position.clone();
        const dx=active.position.x-car.position.x,dz=active.position.z-car.position.z;
        car.rotation.y=Math.atan2(dx,dz);
        car.position.x+=Math.sin(car.rotation.y)*dt*(8+wanted*2);
        car.position.z+=Math.cos(car.rotation.y)*dt*(8+wanted*2);
        if(resolveBuildingCollision(car.position,2.15)) {
          car.position.copy(previousPosition);
          car.rotation.y+=Math.PI*.5;
        }
        if(inVehicle&&car.position.distanceTo(inVehicle.position)<3.1) {
          car.position.copy(previousPosition);
          vehicleSpeed*=.35;
        }
        if(active.position.distanceTo(car.position)<3.2&&wanted>0) {
          wanted=Math.max(0,wanted-.08); updateWanted();
        }
      }
    }

    for(const crate of crates) {
      if(!crate.userData.collected) {
        crate.rotation.y+=dt;
        if(active.position.distanceTo(crate.position)<2.1) {
          crate.userData.collected=true; crate.visible=false;
          missionCount++; cash+=800;
          document.querySelector("#cash").textContent=cash.toLocaleString();
          updateMission(); showMessage(missionCount===5?"任务完成":"货物已收集");
        }
      }
    }
  }

  let nearest=crates.find(c=>!c.userData.collected);
  if(nearest) {
    const d=Math.round(active.position.distanceTo(nearest.position));
    document.querySelector("#missionDistance").textContent=`目标距离 ${d}m`;
  }

  const target=active.position.clone();
  const cameraAngle=inVehicle?inVehicle.rotation.y:heading;
  const targetCamera=target.clone().add(new THREE.Vector3(-Math.sin(cameraAngle)*10,7,-Math.cos(cameraAngle)*10));
  camera.position.lerp(targetCamera,playing?1-Math.pow(.001,dt):.02);
  camera.lookAt(target.x,target.y+1.2,target.z);
  updateMap();
  renderer.render(scene,camera);
}

updateWanted();
updateMap();
animate();
