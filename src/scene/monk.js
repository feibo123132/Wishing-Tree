import * as THREE from 'three';
import { teaCupProfile } from './garden-props.js';
import { LIGHT_MIN, LIGHT_SPAN } from '../dapple.js';
import { SUN_DIRECTION } from '../palette.js';
import front from '../assets/monk/front.png';
import side from '../assets/monk/side.png';
import back from '../assets/monk/back.png';

const vertex = /* glsl */`
  varying vec3 local;
  varying vec3 world;
  varying vec3 normalWorld;
  void main() {
    local=position;
    world=(modelMatrix*vec4(position,1.0)).xyz;
    normalWorld=normalize(transpose(mat3(viewMatrix))*normalMatrix*normal);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
  }
`;

function monkPaint(brush, dapple) {
  const shared = { brush:{value:brush}, dapple:{value:dapple}, sun:{value:SUN_DIRECTION} };
  const maps = [
    ['frontArt',front,[301,62,466,433]],
    ['sideArt',side,[346,53,448,420]],
    ['backArt',back,[303,62,463,421]],
  ];
  const projections = Object.fromEntries(maps.map(([key]) => [key,{value:null}]));
  let ready = 0;
  const loader = new THREE.ImageLoader();
  for (const [key,url,[left,top,width,height]] of maps) {
    loader.load(url,(image) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 384;
      canvas.getContext('2d').drawImage(image,left,top,width,height,0,0,384,384);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 2;
      projections[key].value = texture;
      ready++;
    });
  }

  function pigment(light,shade,face = false) {
    return new THREE.ShaderMaterial({
      side:face ? THREE.FrontSide : THREE.DoubleSide,
      uniforms:{...shared,...(face && projections), light:{value:new THREE.Color(light)}, shade:{value:new THREE.Color(shade)}},
      defines:face ? { FACE:1 } : {}, vertexShader:vertex,
      fragmentShader:/* glsl */`
        uniform sampler2D brush;
        uniform sampler2D dapple;
        uniform vec3 light, shade, sun;
        varying vec3 local, world, normalWorld;
        #ifdef FACE
          uniform sampler2D frontArt, sideArt, backArt;
        #endif
        void main() {
          vec3 n=normalize(normalWorld)*(gl_FrontFacing?1.0:-1.0);
          vec3 grain=texture2D(brush,local.xy*.97+local.zy*.62+vec2(.28,.19)).rgb;
          vec3 fine=texture2D(brush,local.xy*2.9+local.zy*1.27).rgb;
          float facing=dot(n,sun)*.50+.50;
          float wash=smoothstep(.02,.96,facing+(grain.r-.58)*.19);
          vec3 color=mix(shade,light,.44+wash*.56);
          #ifdef FACE
            float direction=local.z/max(.01,length(local.xz));
            float frontWeight=smoothstep(.30,.62,direction);
            float backWeight=smoothstep(.28,.80,-direction);
            vec2 fr=vec2(.50+local.x/.492,.50+local.y/.465);
            vec2 si=vec2(.50-local.z/.451,.50+local.y/.458);
            vec2 ba=vec2(.50-local.x/.49,.50+(local.y+.009)/.46);
            vec4 front=texture2D(frontArt,fr);
            vec4 side=texture2D(sideArt,si);
            vec4 back=texture2D(backArt,ba);
            // One continuous face uses the frontal ink strokes. The other views supply scalp pigment.
            float sideScalp=smoothstep(.57,.68,si.x)*(1.0-smoothstep(.78,.93,length((si-.5)*2.0)));
            float backScalp=1.0-smoothstep(.79,.96,length((ba-.5)*2.0));
            float faceEdge=1.0-smoothstep(.80,.94,length((fr-.5)*2.0));
            // The illustration's silhouette ink must fade before it wraps onto the crown.
            float belowCrown=1.0-smoothstep(.116,.170,local.y);
            color=mix(color,side.rgb,belowCrown*sideScalp*smoothstep(.48,.96,side.a)*(1.0-backWeight));
            color=mix(color,back.rgb,belowCrown*backWeight*backScalp*smoothstep(.48,.96,back.a));
            color=mix(color,front.rgb,belowCrown*frontWeight*faceEdge*smoothstep(.42,.96,front.a));
            color*=.89+.11*wash;
          #endif
          vec2 ray=world.xz-world.y*sun.xz/sun.y;
          float sunPatch=texture2D(dapple,(ray-vec2(${LIGHT_MIN.toFixed(1)}))/${LIGHT_SPAN.toFixed(1)}).r;
          color*=mix(vec3(.79,.83,.9),vec3(1.09,1.05,.96),sunPatch);
          color *= .94+(grain.g*.058+fine.r*.095);
          gl_FragColor=vec4(color,1.0);
          #include <colorspace_fragment>
        }
      `,
    });
  }
  return { ready:()=>ready===maps.length,
    skin:pigment('#f4bc90','#c48464'), innerEar:pigment('#e8a47e','#b37460'),
    head:pigment('#d8b698','#ae907a',true), gold:pigment('#e8b649','#a07033'),
    vest:pigment('#829489','#4d6861'), seam:pigment('#6f887b','#4b645e'),
    cream:pigment('#f1deba','#b6a180'), binding:pigment('#bd9b72','#8b694b'),
    red:pigment('#cf7950','#9a4e37'), shoes:pigment('#71695a','#444138'),
    tea: pigment('#9abb9c','#587667'), infusion: pigment('#b68b4a','#78552c'),
  };
}

// An open or closed piece of cloth, from its hem up to the collar.
function garment(parent,material,rings,{ from=0, to=Math.PI*2, folds=.03 }={}) {
  const points=[], indices=[];
  const columns=32;
  for (const [row,[y,rx,rz,z=0]] of rings.entries()) {
    for (let i=0;i<=columns;i++) {
      const a=THREE.MathUtils.lerp(from,to,i/columns);
      const pleat=1+folds*(.63*Math.cos(a*7+row*.33)+.38*Math.sin(a*11-row*.37));
      points.push(Math.sin(a)*rx*pleat,y+Math.sin(a*5+.3)*rx*folds,z+Math.cos(a)*rz*pleat);
      if(row===rings.length-1||i===columns) continue;
      const start=row*(columns+1)+i;
      indices.push(start,start+1,start+columns+2,start,start+columns+2,start+columns+1);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,material);
  parent.add(mesh);
  return mesh;
}

function fabricStrip(parent, material, points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  const indices=[];
  for(let i=0;i<points.length-2;i+=2) indices.push(i,i+1,i+2,i+1,i+3,i+2);
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const strip=new THREE.Mesh(geometry,material);
  parent.add(strip);
  return strip;
}

function createFigure(paint) {
  const group=new THREE.Group();
  group.name='小沙弥 · 水彩立体人物';
  const body=new THREE.Group();
  group.add(body);
  const sphere=new THREE.SphereGeometry(1,24,16);
  const oval=(parent,mat,x,y,z,sx,sy,sz) => {
    const mesh=new THREE.Mesh(sphere,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    parent.add(mesh);
    return mesh;
  };
  const head=new THREE.Group();
  head.position.y=1.221;
  body.add(head);
  const skull=new THREE.SphereGeometry(1,52,36);
  const vertices=skull.attributes.position;
  for(let i=0;i<vertices.count;i++) {
    const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
    const cheek=Math.exp(-((y+.53)**2)*15)*.11;
    const nose=Math.exp(-(x*x*106+(y+.43)**2*137))*.027*Math.max(z,0)**4;
    vertices.setXYZ(i,x*.242*(1+cheek),y*.226,z*.218+nose);
  }
  skull.computeVertexNormals();
  head.add(new THREE.Mesh(skull,paint.head));
  for(const sign of [-1,1]) {
    oval(head,paint.skin,sign*.229,-.122,.022,.053,.060,.038).rotation.z=sign*-.19;
    oval(head,paint.innerEar,sign*.254,-.122,.051,.026,.027,.012).rotation.z=sign*-.32;
    oval(head,paint.skin,sign*.244,-.135,.053,.016,.018,.011);
  }
  oval(body,paint.skin,0,1.00,0,.072,.088,.062);

  garment(body,paint.gold,[[.397,.238,.155],[.485,.217,.146],[.665,.143,.104],[.807,.166,.125],
    [.944,.150,.105],[.988,.079,.071]],{folds:.049});
  const vestRings=[[.456,.265,.185],[.520,.235,.178],[.660,.169,.145],
    [.817,.185,.154],[.933,.174,.139],[1.003,.096,.083]];
  garment(body,paint.vest,vestRings,{from:.65,to:Math.PI*2-.65,folds:.043});
  fabricStrip(body,paint.seam,vestRings.flatMap(([y,,rz],i) => [
    [-.0028,y,-rz*(1-.026*Math.cos(i*.33)+.016*Math.sin(i*.37))-.002],
    [.0028,y,-rz*(1-.026*Math.cos(i*.33)+.016*Math.sin(i*.37))-.002],
  ]));
  garment(body,paint.cream,[[.970,.092,.073],[.997,.089,.079],[1.019,.075,.065]],{folds:.036});
  fabricStrip(body,paint.cream,[[-.071,1.012,.031],[-.034,1.012,.061],[-.064,.949,.094],[.013,.932,.112],
    [.000,.867,.122],[.074,.872,.112],[.029,.818,.128],[.096,.837,.112]]);
  fabricStrip(body,paint.cream,[[.054,1.015,.039],[.081,1.003,.024],[.004,.929,.110],[.073,.958,.091],
    [-.081,.833,.137],[.046,.890,.126],[-.093,.754,.128],[-.001,.750,.142]]);
  fabricStrip(body,paint.cream,[[-.036,.702,.125],[.041,.702,.128],[-.067,.578,.142],[.073,.572,.146],
    [-.107,.432,.168],[.094,.436,.169],[-.122,.370,.158],[.106,.382,.161]]);
  garment(body,paint.red,[[.680,.151,.124],[.715,.153,.127],[.744,.156,.130]],{folds:.049});
  oval(body,paint.red,.012,.705,.139,.053,.033,.025).rotation.z=.19;
  const tails=new THREE.Group();
  tails.position.set(0,.712,.139);
  body.add(tails);
  fabricStrip(tails,paint.red,[[-.018,.008,.002],[.036,.006,.010],[-.048,-.094,.033],[.019,-.106,.035],
    [-.060,-.196,.057],[.003,-.207,.065]]);
  fabricStrip(tails,paint.red,[[.015,.004,.018],[.060,.002,.013],[.026,-.111,.052],[.083,-.096,.043],
    [.041,-.159,.056],[.100,-.142,.055]]);

  const arms=[-1,1].map(sign=>{
    const arm=new THREE.Group();
    arm.position.set(sign*.154,.933,.008);
    body.add(arm);
    garment(arm,paint.gold,[[-.279,.093,.086],[-.251,.107,.092],[-.173,.097,.084],[-.058,.075,.067],[.039,.049,.045]],{folds:.10});
    garment(arm,paint.cream,[[-.295,.089,.085],[-.281,.097,.090],[-.256,.103,.093]],{folds:.078});
    // Narrow lining turns back into the sleeve rather than leaving a hollow silhouette.
    garment(arm,paint.cream,[[-.295,.089,.085],[-.282,.059,.056],[-.260,.043,.042]],{folds:.064});
    oval(arm,paint.skin,sign*.012,-.314,.031,.034,.060,.028).rotation.z=sign*.34;
    oval(arm,paint.skin,sign*-.012,-.306,.052,.015,.030,.015).rotation.z=sign*-.34;
    return arm;
  });

  const legs=[-1,1].map(sign=>{
    const pants=new THREE.Group();
    const wrap=new THREE.Group();
    const foot=new THREE.Group();
    group.add(pants,wrap,foot);
    garment(pants,paint.cream,[[-.189,.041,.042],[-.159,.074,.074],[-.101,.088,.084],[-.026,.091,.076],
      [.067,.075,.061]],{folds:.12});
    garment(wrap,paint.cream,[[-.107,.039,.045],[-.039,.042,.042],[.058,.041,.043],[.119,.043,.042]],{folds:.041});
    for(let i=0;i<3;i++) {
      const y=-.084+i*.046;
      garment(wrap,paint.binding,[[y,.0415,.046],[y+.006,.0425,.046]],{folds:.012}).rotation.x=(i%2?.14:-.14);
    }
    oval(foot,paint.binding,0,.017,.031,.068,.023,.105);
    oval(foot,paint.shoes,0,.043,.034,.066,.039,.103);
    return {sign,pants,wrap,foot};
  });
  return {group,body,head,tails,arms,legs};
}

function contactShade(brush) {
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.68,.69),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    uniforms:{brush:{value:brush}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform sampler2D brush;varying vec2 st;
      void main(){
        float edge=texture2D(brush,st*.48).r*.07;
        gl_FragColor=vec4(.062,.078,.061,(1.0-smoothstep(.02,.49,length(st-.5)+edge))*.42);
        #include <colorspace_fragment>
      }`,
  }));
  shadow.rotation.x=-Math.PI*.5;
  return shadow;
}

export function createCourtyardMonk(brush, dapple, seat) {
  const paint = monkPaint(brush, dapple);
  const actor = createFigure(paint);
  const position = new THREE.Vector3(...seat.position);
  actor.group.position.copy(position);
  actor.group.rotation.y = seat.yaw;
  const shadow = contactShade(brush);
  const group = new THREE.Group();
  shadow.position.set(position.x - .16, -.027, position.z);
  group.add(actor.group, shadow);

  const cup = new THREE.Group();
  cup.name = '小沙弥的青瓷茶盏';
  const ceramic = new THREE.LatheGeometry(teaCupProfile.map(([radius, y]) => new THREE.Vector2(radius, y)), 22);
  cup.add(new THREE.Mesh(ceramic, paint.tea));
  const tea = new THREE.Mesh(new THREE.CircleGeometry(.036, 22), paint.infusion);
  tea.rotation.x = -Math.PI / 2;
  tea.position.y = .035;
  cup.add(tea);
  actor.group.add(cup);

  for (const { sign, pants, wrap, foot } of actor.legs) {
    const x = sign * .105;
    const kneeY = .315, kneeZ = .212;
    const ankleY = .048, ankleZ = .250;
    const hipY = .501;
    pants.position.set(x, hipY, .005);
    pants.rotation.x = -Math.atan2(kneeZ - .005, hipY - kneeY);
    pants.scale.y = Math.hypot(kneeZ - .005, hipY - kneeY) / .191;
    wrap.position.set(x, (kneeY + ankleY) * .5, (kneeZ + ankleZ) * .5);
    wrap.rotation.x = -Math.atan2(ankleZ - kneeZ, kneeY - ankleY);
    wrap.scale.y = Math.hypot(ankleZ - kneeZ, kneeY - ankleY) / .226;
    foot.position.set(x, -.021, ankleZ);
    foot.rotation.y = sign * .10;
  }

  const { smoothstep, lerp } = THREE.MathUtils;
  const mouth = new THREE.Vector3(), hand = new THREE.Vector3();
  const lap = new THREE.Vector3(.14, .60, .225);
  const sleeveAxis = new THREE.Vector3(), shoulderToHand = new THREE.Vector3();
  const inverseBody = new THREE.Matrix4();
  let previousTime = -1, lifted = 0, sipping = 0, rimDistance = 0;

  function reach(arm, sign, grip) {
    shoulderToHand.copy(grip).applyMatrix4(inverseBody).sub(arm.position);
    const length = shoulderToHand.length();
    arm.scale.y = Math.sqrt(Math.max(.01, length ** 2 - .012 ** 2 - .031 ** 2)) / .314;
    sleeveAxis.set(sign * .012, -.314 * arm.scale.y, .031).normalize();
    arm.quaternion.setFromUnitVectors(sleeveAxis, shoulderToHand.normalize());
  }

  function update(time) {
    if (time === previousTime) return;
    previousTime = time;
    const moment = time % 11.8;
    const holding = smoothstep(moment, .45, 1.85) * (1 - smoothstep(moment, 7.05, 8.25));
    lifted = smoothstep(moment, 1.9, 3.45) * (1 - smoothstep(moment, 5.40, 7.0));
    sipping = smoothstep(moment, 3.55, 4.22) * (1 - smoothstep(moment, 4.85, 5.27));
    const leaning = holding * (1 - lifted);
    actor.body.position.set(.005 * Math.sin(time * 1.5), .061 + .003 * Math.cos(time * 1.65), .022 + .046 * leaning);
    actor.body.rotation.set(.058 + .122 * leaning, .057 * holding, -.014 * holding);
    actor.head.rotation.set(.036 + .08 * leaning - .134 * sipping, .063 * Math.sin(time * .62) * (1 - lifted), 0);
    actor.body.updateMatrix();
    actor.head.updateMatrix();
    inverseBody.copy(actor.body.matrix).invert();

    // The near edge of the rim meets the mouth as the tea bowl tips toward him.
    mouth.set(0, -.135, .172).applyMatrix4(actor.head.matrix).applyMatrix4(actor.body.matrix);
    cup.rotation.set(-.53 * sipping, 0, 0);
    hand.set(0, .060, -.042).applyQuaternion(cup.quaternion);
    cup.position.copy(mouth).sub(hand).lerp(seat.cup, 1 - lifted);
    rimDistance = mouth.distanceTo(hand.add(cup.position));

    hand.set(.048, .032, .004).applyQuaternion(cup.quaternion).add(cup.position).lerp(lap, 1 - holding);
    reach(actor.arms[1], 1, hand);
    hand.set(-.151, lerp(.588, .626, lifted), .23);
    reach(actor.arms[0], -1, hand);
  }

  return { group, position, update,
    info: () => ({ position: position.toArray(), referencesReady: paint.ready(), tea: {
      cup: cup.position.toArray(), rest: seat.cup.toArray(), lifted, sipping, rimDistance,
    } }),
  };
}
