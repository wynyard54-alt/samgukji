// 소패 전용 입체 지도. 월드의 X/Z는 지도 칸 단위, Y는 높이.
const SopaeView = (() => {
  let loading;
  async function loadLibrary() {
    const original = FieldAssets.get('sopae_overview');
    await Promise.all([loadThree(), original.decode?.().catch(()=>{})]);
  }
  function loadThree() {
    if (window.THREE) return Promise.resolve();
    if (!loading) loading = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = 'js/vendor/three.r160.min.js';
      script.onload = resolve;
      script.onerror = () => { loading = null; reject(new Error('Three.js load failed')); };
      document.head.append(script);
    });
    return loading;
  }

  function create(canvas, onLoss) {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false});
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = T.PCFShadowMap;
    canvas.addEventListener('webglcontextlost',onLoss,{once:true});
    const scene = new T.Scene();
    scene.background = new T.Color(0xffe4bb);
    scene.fog = new T.FogExp2(0xffe2bd,.016);
    const camera = new T.PerspectiveCamera(40,1,.2,105);
    const sunlight = new T.DirectionalLight(0xffe8c2,2.24);
    sunlight.position.set(2,30,24);
    sunlight.target.position.set(20,0,13);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(1536,1536);
    Object.assign(sunlight.shadow.camera,{left:-26,right:26,top:23,bottom:-23,near:1,far:76});
    sunlight.shadow.bias = -.0004;
    sunlight.shadow.normalBias = .024;
    scene.add(sunlight,sunlight.target,new T.HemisphereLight(0xe3eeff,0x947574,1.39));

    // 고정 장식은 형태별로 묶어서 그린다. 파괴되는 성곽만 별도로 갱신한다.
    // 단색 면에 원화처럼 밝은 윗모서리와 짙은 접합부를 넣는다.
    function surface(kind) {
      const art = document.createElement('canvas');
      art.width = art.height = 128;
      const brush = art.getContext('2d');
      const shade = brush.createLinearGradient(0,0,0,128);
      shade.addColorStop(0,'#fff');
      shade.addColorStop(.09,'#eee8dc');
      shade.addColorStop(.72,'#dacfc1');
      shade.addColorStop(1,'#a38f80');
      brush.fillStyle = shade;
      brush.fillRect(0,0,128,128);
      for(let i=0;i<950;i++) {
        brush.fillStyle = random()<.5 ? '#4b321d26' : '#fff6db50';
        brush.fillRect(random()*128,random()*128,1+random()*6,1+random()*3);
      }
      if (kind==='leaves') {
        brush.fillStyle='#685e4b';
        brush.fillRect(0,0,128,128);
        for(let i=0;i<300;i++) {
          const x=random()*128,y=random()*128;
          brush.fillStyle=['#86785f','#a29a7f','#c1b992','#f2e6bf'][i%4];
          brush.beginPath();
          brush.ellipse(x,y,7,3.5,random()*Math.PI,0,2*Math.PI);
          brush.fill();
        }
      } else {
        brush.lineWidth=6;
        brush.strokeStyle='#422b1e75';
        brush.strokeRect(0,0,128,128);
        brush.fillStyle='#fff6d6be';
        brush.fillRect(3,3,122,3);
      }
      const map = new T.CanvasTexture(art);
      map.colorSpace = T.SRGBColorSpace;
      return new T.MeshLambertMaterial({map,flatShading:true});
    }
    const shapes = {
      box:new T.BoxGeometry(), stone:new T.DodecahedronGeometry(.5),
      pole:new T.CylinderGeometry(.5,.5,1,8), cone:new T.ConeGeometry(.5,1,8),
    };
    let seed = 198;
    function random() {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed / 4294967296;
    }
    const material = surface('masonry');
    const leaves = surface('leaves');
    shapes.leaves = shapes.stone;
    const batches = new Map();
    const transform = new T.Object3D();
    function part(shape,x,y,z,w,h,d,color,rx=0,ry=0,rz=0) {
      transform.position.set(x,y,z);
      transform.rotation.set(rx,ry,rz);
      transform.scale.set(w,h,d);
      transform.updateMatrix();
      if (!batches.has(shape)) batches.set(shape,[]);
      batches.get(shape).push([transform.matrix.clone(),new T.Color(color)]);
    }
    function box(...args) { part('box',...args); }
    function flush(group) {
      for (const [shape,items] of batches) {
        const mesh = new T.InstancedMesh(shapes[shape],shape==='leaves' ? leaves : material,items.length);
        items.forEach(([matrix,color],index)=>{
          mesh.setMatrixAt(index,matrix);
          mesh.setColorAt(index,color);
        });
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
      batches.clear();
    }

    function landscape() {
      const art = document.createElement('canvas');
      art.width = 2048;
      art.height = 1536;
      const brush = art.getContext('2d');
      brush.scale(32,32);
      brush.translate(12,10);
      brush.fillStyle = '#697342';
      brush.fillRect(-12,-10,64,48);
      function patch(x,z,rx,rz,color) {
        brush.fillStyle = color;
        brush.beginPath();
        brush.ellipse(x,z,rx,rz,0,0,Math.PI*2);
        brush.fill();
      }
      for(let i=0;i<5000;i++) {
        patch(random()*64-12,random()*48-10,random()*2,random(),i%2?'#dec27438':'#314d3238');
      }
      brush.fillStyle='#ac8451';
      brush.fillRect(5.5,4,29,14);
      for(let i=0;i<900;i++) {
        const north = i%3===0;
        patch((north?9:20)+(random()-.5)*(north?1.8:3.8),north?random()*9-4:17+random()*18,
          random()*.9,random()*1.8,'#c7a16975');
      }
      for(let i=0;i<65000;i++) {
        const x=random()*46-3, z=random()*32-2;
        patch(x,z,.02+random()*.12,.02+random()*.06,i%2?'#452d1924':'#ffe7a636');
      }
      // 원본에서 건물과 인물이 없는 돌길·풀밭만 떼어 반전 반복한다.
      const original = FieldAssets.get('sopae_overview');
      function terrain(source,x,z,w,d,opacity) {
        if (!FieldAssets.ready(original)) return;
        const [sx,sy,sw,sh] = source;
        const tileW=sw/37.5, tileH=sh/37.5;
        brush.save();
        brush.beginPath();
        brush.rect(x,z,w,d);
        brush.clip();
        brush.globalAlpha=opacity;
        for(let row=0;row*tileH<d;row++) {
          for(let col=0;col*tileW<w;col++) {
            brush.save();
            brush.translate(x+(col+col%2)*tileW,z+(row+row%2)*tileH);
            brush.scale(col%2?-1:1,row%2?-1:1);
            brush.drawImage(original,sx,sy,sw,sh,0,0,tileW+.02,tileH+.02);
            brush.restore();
          }
        }
        brush.restore();
      }
      const paving=[659,406,106,130], grass=[562,828,62,54];
      terrain(grass,-9,-9,58,45,.53);
      terrain(paving,5.5,4,29,14,.96);
      terrain(paving,18,17,4,17,.78);
      terrain(paving,8,-6,2,11,.85);
      for (const [x,z,w,h] of [[13,8,4,2.8],[20,8,5.8,3.3],[27,7,4,3],[10,14,4,3],
        [23,13.6,2,1.1],[27,14,3.8,1.65],[17.4,17.8,1,.63],[22.6,17.8,1,.63]]) {
        brush.save();
        brush.translate(x,z);
        brush.scale(w,h);
        const shadow=brush.createRadialGradient(0,0,.44,0,0,1);
        shadow.addColorStop(0,'#2c1b10b0');
        shadow.addColorStop(1,'#27160700');
        brush.fillStyle=shadow;
        brush.fillRect(-1,-1,2,2);
        brush.restore();
      }
      for(let row=0;row<8;row++) {
        brush.fillStyle=row%2?'#87612d':'#9c783b';
        brush.fillRect(2,20+row*.55,10,.52);
      }
      const texture = new T.CanvasTexture(art);
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(),4);
      const ground = new T.Mesh(new T.PlaneGeometry(64,48),new T.MeshLambertMaterial({map:texture}));
      ground.rotation.x=-Math.PI/2;
      ground.position.set(20,0,14);
      ground.receiveShadow=true;
      scene.add(ground);
    }

    const timber=0x794322, gold=0xe0a64e, tile=0x292e36;
    // 등불은 깊이 검사를 받는 작은 빛 번짐으로 처리해 벽 너머에 비치지 않게 한다.
    const glow=document.createElement('canvas');
    glow.width=glow.height=64;
    const light=glow.getContext('2d');
    const halo=light.createRadialGradient(32,32,0,32,32,32);
    halo.addColorStop(0,'#ffcc70ef');
    halo.addColorStop(.22,'#ff833f85');
    halo.addColorStop(.55,'#ff72241d');
    halo.addColorStop(1,'#ff600000');
    light.fillStyle=halo;
    light.fillRect(0,0,64,64);
    const lamp=new T.SpriteMaterial({map:new T.CanvasTexture(glow),blending:T.AdditiveBlending,depthWrite:false});
    function lantern(x,y,z) {
      const flame=new T.Sprite(lamp);
      flame.position.set(x,y,z+.21);
      flame.scale.setScalar(1.22);
      scene.add(flame);
      part('pole',x,y,z,.3,.42,.3,0xc73112);
      part('stone',x,y,z,.37,.39,.37,0xff5330);
      part('pole',x,y-.37,z,.06,.18,.06,gold);
      for(const dy of [-.22,.22]) part('pole',x,y+dy,z,.21,.06,.21,gold);
      box(x,y-.35,z,.035,.23,.035,0xcc4823);
    }
    // 겹처마를 이루는 기와 골은 양 끝에서 위로 솟는다.
    function roof(x,y,z,w,d) {
      const count=Math.ceil(w/.155);
      for(let i=0;i<count;i++) {
        const offset=(i+.5)/count-.5;
        const rise=Math.pow(Math.abs(offset)*2,6)*w*.058;
        for(const side of [-1,1]) {
          const pitch=.39;
          const length=d/2/Math.cos(pitch);
          box(x+offset*w,y+rise+d*.1,z+side*d/4,w/count+.004,.14,length,
            i%3===0?0x373c43:tile,side*pitch);
          box(x+offset*w,y+rise+.084+d*.1,z+side*d/4,.034,.035,length,0x686763,side*pitch);
          box(x+offset*w,y+rise-.09,z+side*d/2,w/count+.005,.1,.11,0x422c24);
          box(x+offset*w,y+rise-.147,z+side*d/2,w/count+.005,.035,.12,gold);
        }
      }
      box(x,y+d*.21+.09,z,w*.97,.18,.23,0x221e1b);
      for(const side of [-1,1]) {
        box(x+side*w*.475,y+d*.21+.2,z,.16,.52,.2,gold,0,0,-side*.45);
      }
    }
    const scenery = [];
    function obstacle(x,z,w,d,h,base=0) {
      scenery.push(new T.Box3(new T.Vector3(x-w/2,base,z-d/2),new T.Vector3(x+w/2,h,z+d/2)));
    }
    function hall(x,z,w,d,official=false) {
      const h=official?2.65:2.05;
      obstacle(x,z,w,d,h+.5);
      obstacle(x,z,w+.66,d+.66,h+.6,h-.1);
      box(x,.18,z,w,.36,d,0x948778);
      box(x,h/2+.23,z,w-.85,h-.4,d-.9,0xd6ae79);
      const front=z+d/2;
      box(x,h-.2,z,w,.34,d,timber);
      box(x,h-.33,front,w,.05,.14,gold);
      for(let i=0;i<=6;i++) {
        const px=x+(i-3)*(w-.5)/6;
        part('pole',px,h/2,front-.12,.17,h,.17,timber);
        box(px,.33,front-.12,.29,.25,.29,0xb8a589);
        if(i===6) continue;
        const cx=px+(w-.5)/12;
        const door=i===2||i===3;
        box(cx,door?1:1.25,front-.44,w/7,door?1.68:.92,.12,door?0x653125:0x3f3934);
        for(let j=-2;j<=2;j++) box(cx+j*w/36,1.26,front-.363,.035,.94,.038,0xc1915a);
        for(const dy of [.86,1.27,1.68]) box(cx,dy,front-.35,w/7,.04,.04,timber);
      }
      for(const side of [-1,1]) {
        lantern(x+side*w*.31,h-.69,front+.06);
        for (const dx of [.14,.29,.445]) {
          const px=x+side*w*dx;
          part('pole',px,h-.23,front-.12,.24,.08,.24,gold);
          part('pole',px,.51,front-.12,.22,.1,.22,0x38291d);
        }
      }
      for(let i=0;i<3;i++) box(x,.065+i*.1,front+.21-i*.14,w*.36,.12,.4,0xc5b59a);
      roof(x,h,z,w+.8,d+.76);
      if(official) {
        box(x,h+1.05,z,w*.59,1.48,d*.59,timber);
        for(let j=-5;j<=5;j++) box(x+j*.44,h+1.4,z+d*.298,.31,.59,.08,0xffce74);
        roof(x,h+1.78,z,w*.7,d*.76);
        box(x,h-.31,front+.09,1.48,.49,.12,0x263c39);
        for(const n of [-1,1]) box(x+n*.61,h-.31,front+.16,.045,.41,.04,gold);
      }
    }
    function tree(x,z,size,pink=false) {
      const detailed = pink || (x>0 && x<40 && z>0 && z<28);
      if (detailed) obstacle(x,z,size*.84,size*.74,size*1.2,size*.56);
      const palette=pink?[0xff8299,0xffb6d2,0xffccdc]:[0x344e33,0x748441,0xaebd53];
      part('pole',x,size*.4,z,.12*size,size*.8,.12*size,0x55382a);
      for(let j=0;j<(detailed?68:9);j++) {
        const a=j*2.4, r=size*Math.sqrt(random())*.38;
        const leaf = detailed ? .15+random()*.19 : .55;
        part('leaves',x+Math.sin(a)*r,size*(.97-r/size*.82+random()*.19),z+Math.cos(a)*r,
          size*leaf,size*leaf*.74,size*leaf*.95,palette[Math.floor(random()*3)],0,a);
      }
    }
    function flag(x,z) {
      obstacle(x+.49,z,.96,.05,3.64,2.04);
      part('pole',x,1.95,z,.075,3.9,.075,0x553729);
      part('cone',x,4,z,.18,.37,.18,gold);
      box(x+.44,3.63,z,1.12,.04,.05,gold);
      box(x+.49,2.91,z,.96,1.38,.045,0x9d3223);
      box(x+.49,2.93,z+.03,.48,.48,.03,gold,0,0,.785);
      box(x+.49,2.93,z+.05,.32,.32,.03,0x922f24,0,0,.785);
      for(let i=0;i<4;i++) box(x+.115+i*.24,2.16,z,.17,.27,.04,0x94251f);
    }
    landscape();
    hall(13,7.45,5.6,4.45);
    hall(20.35,7.4,8.2,4.5,true);
    hall(27.5,7,4.6,3.72);
    hall(10,13.94,5.7,3.6);
    tree(23.6,13.45,2.4);
    tree(15.6,9,2.9,true);
    tree(7.8,13.3,2.65,true);
    for(const [x,z] of [[10,9.55],[14.3,9.55],[25,8.4],[29.1,8.4],[11.5,15.6],[8,15.6],[23.5,13.5]]) {
      for(let i=0;i<18;i++) {
        const px=x+random()*1.1, pz=z+random()*.38;
        part('leaves',px,.19,pz,.52,.31+random()*.34,.46,[0x466334,0x729340,0x718348][i%3]);
        part('stone',px,.42,pz,.13,.15,.14,i%2?0xf4b548:0xffdbad);
      }
    }
    // 낮은 관목과 목책으로 건물 기단과 마당의 경계를 부드럽게 잇는다.
    for (const [x,z,length] of [[10.3,9.6,4.4],[25.5,8.65,3.8],[8.3,15.5,2.2],[26,13.1,3.3]]) {
      for(let j=0;j<length;j+=.7) part('pole',x+j,.42,z,.11,.84,.11,0x653e20);
      for(const y of [.29,.58]) box(x+length/2,y,z,length,.085,.08,0x875229);
    }
    for(const [x,z] of [[16.7,9.4],[23.85,9.35],[22.5,13.75],[24,13.6],[25.1,14.5],
      [29.7,14.3],[7.3,12.5],[12.65,15.5],[15.6,8.9],[10.4,8.9],[29.1,8.45]]) {
      for(let j=0;j<26;j++) {
        const px=x+random()*1.26-.63, pz=z+random()*.8-.4;
        part('leaves',px,.21+random()*.32,pz,.57,.6,.51,[0x385a35,0x799437,0xa2ae4b][j%3]);
        if(j%3===0) part('stone',px,.61,pz,.09,.12,.1,0xffdf89);
      }
    }
    obstacle(27.5,14,5,1.9,2,1.55);
    for (let i=0;i<60;i++) {
      const x=18+random()*4;
      const z=10+random()*7;
      box(x,.012,z,.05,.015,.12,i%2?0xdf7a44:0xa38444,0,random()*3);
    }
    part('pole',22.5,.27,13.5,.94,.54,.94,0x918477);
    part('pole',22.5,.55,13.5,.7,.02,.7,0x314a4d);
    for(const side of [-1,1]) {
      flag(20+side*2.9,9.75);
      flag(19.51+side*3.7,17.8);
    }
    for(let i=0;i<3;i++) {
      const x=25.8+i*1.65;
      for(const side of [-1,1]) box(x+side*.72,.92,14,.07,1.84,.07,timber);
      box(x,.48,14.52,1.57,.96,.69,0x8e512f);
      for(let j=0;j<7;j++) {
        box(x+(j-3)*.24,1.87,14,.24,.09,1.95,j%2?[0xd7a35c,0x9fa571,0xbf6648][i]:[0xb57937,0x818c54,0x9f4934][i],.15);
        part('stone',x+(j-3)*.19,1.03,14.6,.24,.22,.26,[0xb73b20,0xe8a221,0x819339][i]);
      }
    }
    for(let i=0;i<220;i++) {
      const x=random()*54-7, z=random()*38-6;
      if ((x>0 && x<40 && z>0 && z<28) || (x>6 && x<11 && z<0) || (x>17 && x<23 && z>26)) continue;
      tree(x,z,1.7+random()*3);
    }
    for(let i=0;i<36;i++) {
      part('cone',random()*80-20,0,-9-random()*15,9+random()*12,5+random()*12,12,0x647667);
    }
    for(let i=0;i<1800;i++) {
      const x=random()*40,z=random()*28;
      if(x>4 && x<36 && z>3 && z<19 || z>17 && x>17 && x<23 || z<5 && x>7 && x<11) continue;
      part('cone',x,.09,z,.09,.15+random()*.21,.13,random()<.3?0xf2bb52:0x89933c,0,0,random()-.5);
    }
    for(let i=0;i<8;i++) part('stone',31+random()*2,-.14,25+random()*2,2,.36,2,0x568b89);
    flush(scene);

    const fort = new T.Group();
    scene.add(fort);
    const blocks = [];
    const doors = new T.Group();
    scene.add(doors);
    // 두 문짝의 경첩은 양쪽 성벽에 고정한다. 파괴된 칸의 판재만 제외한다.
    function buildDoors(cells) {
      for (const child of doors.children) child.dispose();
      doors.clear();
      for (const id of new Set(cells.filter(c=>c.gate).map(c=>c.gate))) {
        const north=id==='north-gate';
        const center=north ? 9 : 20;
        const half=north ? 1 : 2;
        for (const side of [-1,1]) {
          const hinge=center+side*half;
          const panels=cells.filter(c=>c.gate===id && (c.x+.5-center)*side>0);
          if (!panels.length) continue;
          for(const {x} of panels) {
            const dx=x-hinge;
            for(let j=0;j<5;j++) {
              box(dx+.1+j*.2,.92,0,.193,1.82,.15,j%2 ? 0x73341f : 0x88472a);
            }
            for(const y of [.22,.86,1.61]) {
              box(dx+.5,y,0,1,.105,.205,0x392a24);
              for(const u of [.14,.5,.86]) box(dx+u,y,0,.052,.052,.24,gold);
            }
            if (Math.abs(x+.5-center)<1) {
              box(-side*(half-.045),.92,0,.09,1.84,.21,0x44251e);
              box(-side*(half-.19),1.11,0,.17,.17,.235,gold,0,0,.785);
            }
          }
          flush(doors);
          const leaf=doors.children.at(-1);
          leaf.position.set(hinge,0,panels[0].y+.5);
          leaf.castShadow=false;
          leaf.userData={id,angle:side*(north?-1:1)*Math.PI*.49};
        }
      }
    }
    const heights = new Map();
    let lastLayout, lastView, gateAngles;
    function rebuild(cells) {
      buildDoors(cells);
      for(const child of fort.children) child.dispose();
      fort.clear();
      blocks.length=0;
      heights.clear();
      for(const {x,y:z,gate} of cells) {
        const h=gate?1.84:1.94;
        if (!gate) heights.set(z*40+x,h);
        blocks.push({x,y:z,gate,box:new T.Box3(new T.Vector3(x,0,z+(gate ? .41 : 0)),new T.Vector3(x+1,gate?h:h+.3,z+(gate ? .59 : 1)))});
        const cx=x+.5, cz=z+.5;
        if(!gate) {
          box(cx,.95,cz,.995,1.9,.995,0xa89c88);
          for(let j=0;j<5;j++) {
            const side=z===4||z===17;
            const count=j%2 ? 3 : 2;
            for(let k=0;k<count;k++) {
              const length = count===2 || k===1 ? .5 : .25;
              const p = count===2 ? k*.5+.25 : .125+.375*k;
              box(side?x+p:cx,.18+j*.36,side?cz:z+p,side ? length-.01 : 1.012,.34,side ? 1.012 : length-.01,
                [0xa18d75,0xcdb698,0xba9f7a][(x+z+j+k)%3]);
            }
          }
          box(cx,1.85,cz,1,.18,1.07,0xe1cbab);
          for(let i=0;i<2;i++) {
            if(z===4||z===17) box(x+.22+i*.5,2.1,cz+(z===4?-.39:.39),.32,.33,.21,0xe1c49e);
            else box(cx+(x<20?-.39:.39),2.1,z+.22+i*.5,.21,.33,.32,0xe1c49e);
          }
        }
      }
      flush(fort);
      renderer.shadowMap.needsUpdate=true;
    }

    // 조작 장수 주변만 한 번 더 그려 앞쪽 구조물 너머의 길과 뒤편 성곽을 비춘다.
    // 겹겹의 기와와 벽돌을 한 번에 합성해 부품 수에 따라 투명도가 달라지지 않는다.
    const cut = {value:new T.Vector2(100,100)};
    for (const mat of [material,leaves]) {
      mat.onBeforeCompile = shader => {
        shader.uniforms.townCut=cut;
        shader.vertexShader='varying vec3 townPos;\n'+shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n townPos=(modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;');
        shader.fragmentShader='varying vec3 townPos; uniform vec2 townCut;\n'+shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\n if(townPos.z > townCut.x && townPos.y > townCut.y) discard;');
      };
    }
    const clearView=new T.WebGLRenderTarget(256,256);
    const layer=new T.Scene();
    const lens=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      transparent:true,depthTest:false,depthWrite:false,
      uniforms:{image:{value:clearView.texture},strength:{value:0}},
      vertexShader:'varying vec2 pos; void main(){pos=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`varying vec2 pos;
        uniform sampler2D image;
        uniform float strength;
        void main(){
          float edge=smoothstep(.17,.49,length(pos-.5));
          gl_FragColor=vec4(texture2D(image,pos).rgb,strength*(1.-edge));
          #include <colorspace_fragment>
        }`
    }));
    layer.add(veil);
    function reveal(x,z,amount,battle) {
      const base=level(x,z);
      const center=project(x,z,base+.62);
      const size=Math.round(canvas.height*(battle ? .58 : .72));
      const left=Math.round(center.x*canvas.width/width-size/2);
      const top=Math.round(center.y*canvas.height/height-size/2);
      if(left+size<=0 || top+size<=0 || left>=canvas.width || top>=canvas.height) return;
      cut.value.set(z-.42,base+.035);
      camera.setViewOffset(canvas.width,canvas.height,left,top,size,size);
      renderer.setRenderTarget(clearView);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      camera.clearViewOffset();
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
      cut.value.set(100,100);
      veil.material.uniforms.strength.value=.8*amount;
      renderer.autoClear=false;
      renderer.setViewport(left,canvas.height-top-size,size,size);
      renderer.render(layer,lens);
      renderer.setViewport(0,0,canvas.width,canvas.height);
      renderer.autoClear=true;
    }
    let width,height;
    function draw(cx,cz,w,h,battle,cells,openings,focus,updateCover) {
      const layout=cells.map(c=>c.y*40+c.x).join(',');
      gateAngles=openings;
      if(layout!==lastLayout) {
        rebuild(cells);
        lastLayout=layout;
        lastView=null;
      }
      if(width!==w || height!==h) {
        width=w;
        height=h;
        const scale=Math.min(1,1440/w,900/h);
        renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
      }
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
      const distance=(battle?16:11.9)*Math.max(1,1.55/camera.aspect);
      const pitch=(battle?52:29)*Math.PI/180;
      const yaw=Math.sin((cx-20)*.12)*.12;
      const arm=distance*Math.cos(pitch);
      const aim=battle ? .84 : 1.24;
      camera.position.set(cx+arm*Math.sin(yaw),aim+distance*Math.sin(pitch),cz+arm*Math.cos(yaw));
      camera.lookAt(cx,aim,cz);
      for (const door of doors.children) {
        door.rotation.y=door.userData.angle*openings[door.userData.id];
      }
      const blocked=focus && [.12,.65,1.16].some(h=>obscured(focus.x,focus.z,h));
      const amount=updateCover(blocked);
      const view=[cx,cz,w,h,battle,focus?.x,focus?.z,amount,...Object.values(openings)].join(',');
      if(view===lastView) return;

      renderer.render(scene,camera);
      if(focus && amount) reveal(focus.x,focus.z,amount,battle);
      lastView=view;
    }
    const point = new T.Vector3();
    function project(x,z,y=0) {
      point.set(x,y,z).project(camera);
      return {x:(point.x+1)*width/2,y:(1-point.y)*height/2};
    }
    function level(x,z) {
      if (x<0 || x>=40 || z<0 || z>=28) return 0;
      return heights.get(Math.floor(z)*40+Math.floor(x)) || 0;
    }
    const ray = new T.Raycaster();
    const floor = new T.Plane(new T.Vector3(0,1,0),0);
    function pick(x,y) {
      ray.setFromCamera({x:x*2/width-1,y:1-y*2/height},camera);
      let best=Infinity, hit;
      for(const block of blocks) {
        if(ray.ray.intersectBox(block.box,point)) {
          const distance=point.distanceToSquared(camera.position);
          if(distance<best) { best=distance; hit=block; }
        }
      }
      if(hit) return {x:hit.x,y:hit.y,facility:true};
      if(ray.ray.intersectPlane(floor,point)) return {x:Math.floor(point.x),y:Math.floor(point.z)};
    }
    function obscured(x,z,height=.68) {
      const foot = new T.Vector3(x,level(x,z)+height,z);
      const toward = foot.clone().sub(camera.position);
      const distance = toward.length();
      ray.ray.set(camera.position,toward.normalize());
      function between(box) {
        return ray.ray.intersectBox(box,point) && point.distanceTo(camera.position)<distance-.08;
      }
      return scenery.some(between) || blocks.some(block=>(!block.gate || gateAngles[block.gate]<.45) && between(block.box));
    }
    return {draw,project,pick,level,obscured};
  }
  return {loadLibrary,create};
})();
