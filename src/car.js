import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

function box(parent, size, position, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size),
    new THREE.MeshLambertMaterial({ color }));
  mesh.position.set(...position);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createCar() {
  const car = new THREE.Group();
  const shell = new THREE.Group();
  const wheelRoot=new THREE.Group();
  wheelRoot.scale.setScalar(.78);
  car.add(shell,wheelRoot);
  const frontWheels = [],rollingWheels=[];
  const detail=(...args)=>{
    const object=box(shell,...args);
    object.userData.detail=true;
    return object;
  };
  // Carro original do Buzun, apontando para -Z. Escala visual de 0,78.
  box(shell, [2.10, .65, 4.38], [0, .95, .04], '#cdec68');
  box(shell, [1.86, .68, 2.38], [0, 1.60, .26], '#d9f38d');
  box(shell, [1.93, .15, 2.47], [0, 1.99, .20], '#bbdb64');
  box(shell, [1.70, .49, .05], [0, 1.61, -.95], '#3f6573');
  box(shell, [1.72, .47, .06], [0, 1.62, 1.44], '#517684');
  for (const sx of [-1, 1]) {
    box(shell, [.10, .09, 2.28], [sx * .94, 1.63, .25], '#476978');
    for(const z of [-.36,.78]){
      detail([.035,.48,.98],[sx*.947,1.61,z],'#416578');
      detail([.035,.045,.2],[sx*1.06,1.12,z+.31],'#3b4246');
    }
    detail([.15,.12,.24],[sx*1.11,1.5,-.66],'#364956');
    for (const sz of [-1.44, 1.44]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.43, .43, .25, 12),
        new THREE.MeshLambertMaterial({ color: '#182934', flatShading: true }));
      wheel.rotation.z = Math.PI / 2;
      const pivot = new THREE.Group();
      pivot.position.set(sx * 1.02, .43, sz);
      wheel.castShadow = true;
      pivot.add(wheel);
      pivot.rotation.order='YXZ';
      wheelRoot.add(pivot);
      rollingWheels.push({object:pivot,radius:.43*.78});
      for(let i=0;i<3;i++){
        const spoke=box(pivot,[.026,.052,.36],[sx*.14,0,0],'#d7e1e3');
        spoke.rotation.x=i*Math.PI/3;spoke.userData.detail=true;
      }
      if (sz < 0) frontWheels.push(pivot);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.20, .20, .27, 10),
        new THREE.MeshLambertMaterial({ color: '#91a4a8' }));
      cap.rotation.z = Math.PI / 2;
      pivot.add(cap);
    }
    box(shell, [.42, .19, .08], [sx * .70, 1.03, -2.18], '#fff5d0');
    box(shell, [.40, .19, .08], [sx * .70, 1.02, 2.26], '#e26d61');
    box(shell, [.18, .20, .40], [sx * 1.10, 1.49, -.64], '#375560');
  }
  box(shell, [1.80, .19, .08], [0, .72, -2.20], '#273f4a');
  box(shell, [1.86, .22, .08], [0, .71, 2.28], '#3a4950');
  for(let i=0;i<5;i++)detail([.84,.032,.045],[0,.86+i*.071,-2.168],'#283336');
  detail([.51,.15,.04],[0,.96,2.247],'#f6f0da');
  car.userData.rollingWheels=rollingWheels;
  shell.scale.setScalar(.78);
  car.userData.shell = shell;
  car.userData.frontWheels = frontWheels;
  return car;
}
