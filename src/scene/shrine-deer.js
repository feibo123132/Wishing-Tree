import { CylinderGeometry, Group, InstancedMesh, Mesh, Object3D, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

export function createShrineDeer(heightAt, materials) {
  const group = new Group();
  group.name = '林间梅花鹿';
  const sphere = new SphereGeometry(1, 12, 9);
  const legBone = new CylinderGeometry(.65, 1, 1, 7);
  const vertical = new Vector3(0,1,0);
  const planeNormal = new Vector3(0,0,1);
  const groundNormal = new Vector3();
  const shadowGeometry = new PlaneGeometry(1,1);
  const shadowPaint = new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 st;
      void main() { st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 st;
      void main() {
        float shadow=1.0-smoothstep(.02,.49,length(st-.5));
        gl_FragColor=vec4(.022,.037,.036,shadow*.43);
        #include <colorspace_fragment>
      }`,
  });

  function paint(source, colors) {
    const material = source.clone();
    const paintNames = ['uShade','uBlue','uLight','uGold'];
    for (const [key, uniform] of Object.entries(source.uniforms)) {
      material.uniforms[key] = paintNames.includes(key)
        ? { value: uniform.value.clone().set(colors[paintNames.indexOf(key)]) } : uniform;
    }
    return material;
  }
  const coat = paint(materials.timber,['#75442b','#94644c','#d69857','#ecae68']);
  const fur = paint(materials.paper,['#99876b','#b0a18a','#e7d4a6','#f7dfb2']);
  const hoof = paint(materials.tile,['#292623','#34352d','#625344','#766352']);
  const nose = paint(materials.timber,['#271f24','#3f3436','#6e4d45','#856456']);

  function ellipsoid(parent, material, position, radii, tilt = 0) {
    const part = new Mesh(sphere,material);
    part.position.set(...position);
    part.scale.set(...radii);
    part.rotation.x = tilt;
    parent.add(part);
    return part;
  }

  function bone(parent, material, a, b, radius) {
    const start = new Vector3(...a);
    const direction = new Vector3(...b).sub(start);
    const leg = new Mesh(legBone,material);
    leg.position.copy(start).addScaledVector(direction,.5);
    leg.scale.set(radius,direction.length(),radius);
    leg.quaternion.setFromUnitVectors(vertical,direction.normalize());
    parent.add(leg);
  }

  function deer(scale,phase,radius) {
    const body = new Group();
    body.scale.setScalar(scale);
    ellipsoid(body,coat,[0,.97,-.08],[.239,.286,.53]);
    ellipsoid(body,coat,[0,.99,.29],[.211,.289,.27]);
    ellipsoid(body,fur,[0,.935,-.476],[.197,.198,.141]);
    const tail = ellipsoid(body,coat,[0,.99,-.60],[.076,.161,.054],-.86);
    ellipsoid(body,fur,[0,.805,-.08],[.202,.144,.403]);
    const spots = new InstancedMesh(sphere,fur,26);
    const dab = new Object3D();
    let index=0;
    for (const side of [-1,1]) for(let i=0;i<13;i++) {
      const row = Math.floor(i/5);
      const z = -.39 + (i%5)*.144 + (row%2)*.06;
      const y = 1.15 - row*.076 + Math.sin(i*8.1)*.017;
      const x = .241*Math.sqrt(Math.max(.05,1-((y-.97)/.286)**2-((z+.08)/.53)**2));
      dab.position.set(side*x,y,z);
      dab.scale.set(.014,.019+(i%4)*.002,.020+(i%3)*.003);
      dab.updateMatrix();
      spots.setMatrixAt(index++,dab.matrix);
    }
    body.add(spots);
    const neck = new Group();
    neck.position.set(0,1.05,.32);
    body.add(neck);
    ellipsoid(neck,coat,[0,.24,.115],[.129,.33,.149],.43);
    ellipsoid(neck,fur,[0,.185,.215],[.087,.22,.062],.37);
    ellipsoid(neck,coat,[0,.451,.263],[.112,.147,.172],.22);
    ellipsoid(neck,coat,[0,.402,.391],[.084,.067,.120],.14);
    ellipsoid(neck,nose,[0,.425,.491],[.064,.043,.051]);
    const ears=[];
    for(const side of [-1,1]) {
      ellipsoid(neck,nose,[side*.100,.474,.323],[.022,.024,.023]);
      const ear=ellipsoid(neck,coat,[side*.113,.575,.209],[.052,.151,.043],-.18);
      ear.rotation.z=-side*.66;
      const lining=ellipsoid(ear,fur,[0,.06,.64],[.70,.74,.37]);
      lining.rotation.x=.07;
      ears.push(ear);
    }
    const legs=[];
    for (const front of [-1,1]) for(const side of [-1,1]) {
      const pivot = new Group();
      pivot.position.set(side*.142,.879,front===1 ? .304 : -.343);
      const knee=[0,-.38,front===1 ? -.006 : -.103];
      const ankle=[0,-.793,front===1 ? .037 : -.036];
      bone(pivot,coat,[0,.028,0],knee,.069);
      bone(pivot,coat,knee,ankle,.035);
      ellipsoid(pivot,hoof,[0,-.834,ankle[2]+.018],[.040,.047,.067]);
      body.add(pivot);
      legs.push(pivot);
    }
    const shadow = new Mesh(shadowGeometry,shadowPaint);
    shadow.scale.set(.91*scale,1.77*scale,1);
    group.add(body,shadow);
    return { body, neck, tail, ears, legs, shadow, phase, radius };
  }

  const herd = [deer(1,0,3.08),deer(.83,2.7,2.52)];
  return {
    group, count:herd.length,
    update(time) {
      for (const animal of herd) {
        const { body, neck, tail, ears, legs, shadow, phase, radius } = animal;
        const interval = time * .132 + phase;
        const progress = interval - .97*Math.sin(interval);
        const walking = .18 + .82*(.5-.5*Math.cos(interval));
        const x = -11.25 + radius * Math.sin(progress);
        const z = 8.45 + phase*.9 + radius*.73 * Math.cos(progress);
        const ground = heightAt(x,z);
        body.position.set(x,ground+.009+.022*Math.sin(progress*30)*walking,z);
        body.rotation.y=Math.atan2(Math.cos(progress),-.73*Math.sin(progress));
        shadow.position.set(x,ground+.021,z);
        groundNormal.set(heightAt(x-.20,z)-heightAt(x+.20,z),.40,heightAt(x,z-.20)-heightAt(x,z+.20)).normalize();
        shadow.quaternion.setFromUnitVectors(planeNormal,groundNormal);
        shadow.rotateZ(-body.rotation.y);
        for (const [index, leg] of legs.entries()) {
          const cadence = index===0 || index===3 ? 0 : Math.PI;
          leg.rotation.x = Math.sin(progress*30+cadence)*.48*walking;
        }
        neck.rotation.x = .82*(1-walking)**3 + Math.sin(interval*4+phase)*.06;
        neck.rotation.y = Math.sin(interval*1.68+phase)*.21;
        tail.rotation.z = Math.sin(interval*7)*.19;
        ears[0].rotation.y = Math.sin(interval*5)*.30;
        ears[1].rotation.y = Math.sin(interval*4+1)*.29;
      }
    },
  };
}
