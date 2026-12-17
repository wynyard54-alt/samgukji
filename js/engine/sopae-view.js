// 소패 전용 입체 지도. 월드의 X/Z는 지도 칸 단위, Y는 높이.
const SopaeView = (() => {
  let loading;
  function loadLibrary() {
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
    scene.fog = new T.FogExp2(0xffdfb6,.021);
    const camera = new T.PerspectiveCamera(40,1,.2,105);
    const sunlight = new T.DirectionalLight(0xffe2b2,2.25);
    sunlight.position.set(2,30,24);
    sunlight.target.position.set(20,0,13);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(1536,1536);
    Object.assign(sunlight.shadow.camera,{left:-26,right:26,top:23,bottom:-23,near:1,far:76});
    sunlight.shadow.bias = -.0004;
    sunlight.shadow.normalBias = .024;
    scene.add(sunlight,sunlight.target,new T.HemisphereLight(0xfff4e2,0xa78b85,1.85));

    // 고정 장식은 형태별로 묶어서 그린다. 파괴되는 성곽만 별도로 갱신한다.
    const material = new T.MeshLambertMaterial({flatShading:true});
    const shapes = {
      box:new T.BoxGeometry(), stone:new T.DodecahedronGeometry(.5),
      pole:new T.CylinderGeometry(.5,.5,1,8), cone:new T.ConeGeometry(.5,1,8),
    };
    let seed = 198;
    function random() {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed / 4294967296;
    }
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
        const mesh = new T.InstancedMesh(shapes[shape],material,items.length);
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
      brush.fillStyle = '#82914e';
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
      brush.fillStyle='#c6a26b';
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
      function paving(x,z,w,d) {
        brush.fillStyle='#856e55';
        brush.fillRect(x,z,w,d);
        for(let row=0;row<d*4;row++) {
          for(let col=0;col<w*2;col++) {
            brush.fillStyle=['#b59b78','#bda481','#c5ae8b','#bca27c'][Math.floor(random()*4)];
            brush.fillRect(x+col*.5+.01,z+row*.25+.01,.48,.23);
          }
        }
      }
      paving(18,9,4,9);
      paving(7,10,26,2);
      paving(8,4,2,6);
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

    const timber=0x753727, gold=0xd79b47, tile=0x304455;
    function lantern(x,y,z) {
      part('pole',x,y,z,.28,.42,.28,0xb92e16);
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
            i%3===0?0x394d5b:tile,side*pitch);
          box(x+offset*w,y+rise+.084+d*.1,z+side*d/4,.034,.035,length,0x506474,side*pitch);
          box(x+offset*w,y+rise-.09,z+side*d/2,w/count+.005,.1,.11,0x422c24);
          box(x+offset*w,y+rise-.147,z+side*d/2,w/count+.005,.035,.12,gold);
        }
      }
      box(x,y+d*.21+.09,z,w*.97,.18,.23,0x243444);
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
      box(x,h/2+.23,z,w-.85,h-.4,d-.9,0xe2c89c);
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
      for(const side of [-1,1]) lantern(x+side*w*.31,h-.69,front+.06);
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
      if (pink) obstacle(x,z,size*.84,size*.74,size*1.2,size*.56);
      const palette=pink?[0xc46466,0xe48782,0xffb6a0]:[0x485f35,0x6d813d,0x99a449];
      part('pole',x,size*.4,z,.12*size,size*.8,.12*size,0x55382a);
      for(let j=0;j<(pink?65:7);j++) {
        const a=j*2.4, r=(j%3)*size*.148;
        const leaf = pink ? .24+random()*.23 : .62;
        part('stone',x+Math.sin(a)*r,size*(.94-r/size+random()*.12),z+Math.cos(a)*r,
          size*leaf,size*leaf*.74,size*leaf*.95,palette[j%3],0,a);
      }
    }
    function flag(x,z) {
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
    tree(23.6,13.45,2.65,true);
    tree(15.6,9,2.9,true);
    tree(7.8,13.3,2.65,true);
    for(const [x,z] of [[10,9.55],[14.3,9.55],[25,8.4],[29.1,8.4],[11.5,15.6],[8,15.6],[23.5,13.5]]) {
      for(let i=0;i<18;i++) {
        const px=x+random()*1.1, pz=z+random()*.38;
        part('stone',px,.19,pz,.52,.31+random()*.34,.46,[0x466334,0x729340,0x718348][i%3]);
        part('stone',px,.42,pz,.13,.15,.14,i%2?0xf4b548:0xffdbad);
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
      flag(20+side*2.64,17.8);
    }
    for(let i=0;i<3;i++) {
      const x=25.8+i*1.65;
      for(const side of [-1,1]) box(x+side*.72,.92,14,.07,1.84,.07,timber);
      box(x,.48,14.52,1.57,.96,.69,0x8e512f);
      for(let j=0;j<7;j++) {
        box(x+(j-3)*.24,1.87,14,.24,.09,1.95,j%2?0xf3d597:[0x9d3120,0x356469,0xcd8335][i],.15);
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
    const heights = new Map();
    let lastLayout, lastView;
    function rebuild(cells) {
      for(const child of fort.children) child.dispose();
      fort.clear();
      blocks.length=0;
      heights.clear();
      for(const {x,y:z,gate} of cells) {
        const h=gate?1.56:1.94;
        heights.set(z*40+x,h);
        blocks.push({x,y:z,box:new T.Box3(new T.Vector3(x,0,z),new T.Vector3(x+1,h+.3,z+1))});
        const cx=x+.5, cz=z+.5;
        if(gate) {
          box(cx,h/2,cz,1,h,.92,0x793421);
          for(let i=0;i<4;i++) {
            box(x+i*.25+.12,h/2,cz,.22,h,.95,0x973f26);
            for(const dy of [.38,1.16]) box(x+i*.25+.12,dy,cz,.07,.07,1.01,gold);
          }
          box(cx,1.57,cz,1,.16,1.12,0x51342c);
        } else {
          box(cx,.95,cz,.995,1.9,.995,0xa89c88);
          for(let j=0;j<5;j++) {
            const side=z===4||z===17;
            const offset=(j%2)*.012;
            for(let k=0;k<2;k++) {
              const p=(k*.5+offset)%1+.245;
              box(side?x+p:cx,.18+j*.36,side?cz:z+p,side?.48:1.012,.34,side?1.012:.48,
                [0x9a9181,0xb4a898,0xaba08d][(x+z+j+k)%3]);
            }
          }
          box(cx,1.85,cz,1,.18,1.07,0xc2b49a);
          for(let i=0;i<2;i++) {
            if(z===4||z===17) box(x+.22+i*.5,2.1,cz+(z===4?-.39:.39),.32,.33,.21,0xb9ad9c);
            else box(cx+(x<20?-.39:.39),2.1,z+.22+i*.5,.21,.33,.32,0xb9ad9c);
          }
        }
      }
      flush(fort);
      renderer.shadowMap.needsUpdate=true;
    }

    let width,height;
    function draw(cx,cz,w,h,battle,cells) {
      const layout=cells.map(c=>c.y*40+c.x).join(',');
      if(layout!==lastLayout) {
        rebuild(cells);
        lastLayout=layout;
        lastView=null;
      }
      const view=[cx,cz,w,h,battle].join(',');
      if(view===lastView) return;
      if(width!==w || height!==h) {
        width=w;
        height=h;
        const scale=Math.min(1,1440/w,900/h);
        renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
      }
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
      const distance=(battle?16:13.5)*Math.max(1,1.55/camera.aspect);
      const pitch=(battle?52:32)*Math.PI/180;
      const yaw=Math.sin((cx-20)*.12)*.16;
      const arm=distance*Math.cos(pitch);
      const aim=battle ? .84 : 1.48;
      camera.position.set(cx+arm*Math.sin(yaw),aim+distance*Math.sin(pitch),cz+arm*Math.cos(yaw));
      camera.lookAt(cx,aim,cz);
      renderer.render(scene,camera);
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
    function obscured(x,z) {
      const foot = new T.Vector3(x,level(x,z)+.68,z);
      const toward = foot.clone().sub(camera.position);
      const distance = toward.length();
      ray.ray.set(camera.position,toward.normalize());
      function between(box) {
        return ray.ray.intersectBox(box,point) && point.distanceTo(camera.position)<distance-.08;
      }
      return scenery.some(between) || blocks.some(block=>between(block.box));
    }
    return {draw,project,pick,level,obscured};
  }
  return {loadLibrary,create};
})();
