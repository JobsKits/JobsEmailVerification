// 只有第一帧成功后才替换原稿，WebGL 和模块下载失败均保留原来的 SVG。
(() => {
  'use strict';
  const button = document.getElementById('envelope');
  const canvas = button.querySelector('canvas');
  const art = button.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = x => Math.max(-1, Math.min(1,x));
  const ease = (a,b,x) => {
    const t = Math.max(0, Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
  };

  function printCard() {
    const paper = document.createElement('canvas');
    paper.width = 1040;
    paper.height = 656;
    const c = paper.getContext('2d');
    c.scale(4,4);
    const gradient = c.createLinearGradient(0,0,16,164);
    gradient.addColorStop(0,'#ffffff');
    gradient.addColorStop(.64,'#fffdf7');
    gradient.addColorStop(1,'#ffdcbc');
    c.fillStyle = gradient;
    c.fillRect(0,0,260,164);
    c.lineCap = c.lineJoin = 'round';
    function stroke(points,color,width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (const [x,y] of points) c.lineTo(x,y);
      c.stroke();
    }
    c.fillStyle = '#ff572a';
    c.beginPath();
    c.roundRect(23,20,29,20,4);
    c.fill();
    stroke([[27,25],[37.5,32],[48,25]],'#fff',2.4);
    stroke([[60,26],[129,26]],'#9eadaa',4);
    stroke([[60,34],[108,34]],'#9eadaa',4);
    for (let row=0;row<3;row++) {
      stroke(Array.from({length:57},(_,i)=>[183+i,24+row*7-2.4*Math.sin(i*Math.PI/14)]),'#b3bfbc',1.7);
    }
    c.setLineDash([4,5]);
    stroke([[19,53],[241,53]],'#d9cec0',1.3);
    c.setLineDash([]);
    c.fillStyle = '#1c302f';
    c.font = 'bold 42px Menlo, Consolas, monospace';
    c.textAlign = 'center';
    [...'728406'].forEach((number,i) => c.fillText(number,43+i*30+(i>=3?24:0),99));
    stroke([[65,119],[195,119]],'#f5d6c4',5);
    return paper;
  }

  function createModel(T,scene) {
    const group = (parent) => {
      const obj = new T.Group();
      parent.add(obj);
      return obj;
    };
    const mail = group(scene);
    const flap = group(mail);
    const card = group(mail);
    const seal = group(mail);
    const shadow = group(scene);
    function rounded(width,height,radius) {
      const x=width/2, y=height/2, r=radius;
      const s=new T.Shape();
      s.moveTo(-x+r,-y);
      s.lineTo(x-r,-y);
      s.quadraticCurveTo(x,-y,x,-y+r);
      s.lineTo(x,y-r);
      s.quadraticCurveTo(x,y,x-r,y);
      s.lineTo(-x+r,y);
      s.quadraticCurveTo(-x,y,-x,y-r);
      s.lineTo(-x,-y+r);
      s.quadraticCurveTo(-x,-y,-x+r,-y);
      return s;
    }
    // 单独给纸张切边和正面着色，斜视时仍能看清每一层折叠。
    function piece(parent,shape,z,depth,bevel,colors,edge) {
      const geo = new T.ExtrudeGeometry(shape,{
        depth,curveSegments:20,bevelSegments:4,bevelSize:bevel,bevelThickness:bevel
      });
      geo.computeBoundingBox();
      const {min,max} = geo.boundingBox;
      const {position,uv} = geo.attributes;
      const top=new T.Color(colors[0]), bottom=new T.Color(colors[1]);
      const tint = new T.Color(), values = [];
      for (let i=0;i<position.count;i++) {
        const u=(position.getX(i)-min.x)/(max.x-min.x);
        const v=(position.getY(i)-min.y)/(max.y-min.y);
        uv.setXY(i,u,v);
        tint.copy(bottom).lerp(top,.74*v+.26*(1-u)).toArray(values,i*3);
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(values,3));
      const front = new T.MeshBasicMaterial({vertexColors:true});
      const side = new T.MeshStandardMaterial({color:edge,roughness:.52});
      const mesh=new T.Mesh(geo,[front,side]);
      mesh.position.z=z;
      parent.add(mesh);
      return mesh;
    }
    function line(parent,points,r,color) {
      const material=new T.MeshStandardMaterial({color,roughness:.54});
      const cap=new T.SphereGeometry(r,18,12);
      const vecs=points.map(p=>new T.Vector3(...p));
      for(let i=0;i<vecs.length;i++){
        const joint=new T.Mesh(cap,material);
        joint.position.copy(vecs[i]);
        parent.add(joint);
        if (!i) continue;
        const path=new T.LineCurve3(vecs[i-1],vecs[i]);
        parent.add(new T.Mesh(new T.TubeGeometry(path,1,r,16,false),material));
      }
    }
    // 接触阴影由局部几何投影近似，不需要每帧生成整幅 shadow map。
    function shade(parent,x,y,z,width,height,opacity,color) {
      const map=document.createElement('canvas');
      map.width=map.height=128;
      const c=map.getContext('2d');
      const g=c.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,'#fff');
      g.addColorStop(.58,'rgba(255,255,255,.55)');
      g.addColorStop(1,'rgba(255,255,255,0)');
      c.fillStyle=g;
      c.fillRect(0,0,128,128);
      const material=new T.MeshBasicMaterial({color,map:new T.CanvasTexture(map),transparent:true,depthWrite:false,opacity});
      const mesh=new T.Mesh(new T.PlaneGeometry(width,height),material);
      mesh.position.set(x,y,z);
      parent.add(mesh);
      return mesh;
    }

    piece(mail,rounded(316,182,15),-17,7,3,['#dd4512','#9e2710'],'#ed5021').position.y=-58;
    const lid=new T.Shape();
    lid.moveTo(-159,0);
    lid.quadraticCurveTo(-157,10,-144,20);
    lid.lineTo(-21,112);
    lid.quadraticCurveTo(0,128,21,112);
    lid.lineTo(144,20);
    lid.quadraticCurveTo(157,10,159,0);
    lid.lineTo(-159,0);
    piece(flap,lid,-2,3,2,['#ff8b49','#ff4b16'],'#ff894e');
    const inset = piece(flap,lid,1,1,.6,['#de541f','#bc300b'],'#e04b18');
    inset.scale.set(.92,.86,1);
    const sheet=piece(card,rounded(256,160,12),0,3,1.8,['#fff','#fff'],'#ffedda');
    const texture=new T.CanvasTexture(printCard());
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    sheet.material[0].map=texture;
    const folds=new T.Shape();
    folds.moveTo(-159,32);
    folds.lineTo(0,-70);
    folds.lineTo(159,32);
    folds.lineTo(159,-132);
    folds.quadraticCurveTo(159,-150,141,-150);
    folds.lineTo(-141,-150);
    folds.quadraticCurveTo(-159,-150,-159,-132);
    piece(mail,folds,4,3,1.85,['#ff974e','#ed3908'],'#ff8146');
    line(mail,[[-159,32,9],[0,-70,9],[159,32,9]],1.2,'#ffb379');
    const pocket=new T.Shape();
    pocket.moveTo(-155,-143);
    pocket.lineTo(-16,-39);
    pocket.quadraticCurveTo(0,-27,16,-39);
    pocket.lineTo(155,-143);
    pocket.quadraticCurveTo(151,-150,140,-150);
    pocket.lineTo(-140,-150);
    pocket.quadraticCurveTo(-151,-150,-155,-143);
    piece(mail,pocket,9,1,1,['#df420e','#c5350b'],'#e3410f').position.y=4;
    piece(mail,pocket,11,2,1.2,['#ff7631','#ff420f'],'#ff975b');

    const badge=new T.Shape();
    badge.moveTo(0,59);
    badge.quadraticCurveTo(23,46,50,43);
    badge.lineTo(50,9);
    badge.quadraticCurveTo(50,-37,0,-62);
    badge.quadraticCurveTo(-50,-37,-50,9);
    badge.lineTo(-50,43);
    badge.quadraticCurveTo(-23,46,0,59);
    piece(seal,badge,-6,8,3,['#fffcf0','#ffebce'],'#ffedce');
    const layer=(scale,z,colors,edge)=>{
      const panel=piece(seal,badge,z,1.8,.95,colors,edge);
      panel.scale.set(scale,scale,1);
    };
    layer(.91,4,['#334847','#112020'],'#233939');
    layer(.79,6,['#7a9389','#485f5c'],'#415351');
    layer(.76,8,['#304442','#0a191a'],'#253b3a');
    line(seal,[[-22,1,14],[-6,-15,14],[23,16,14]],5,'#8cf3c7');
    const contact=shade(mail,0,0,15,154,162,.32,'#5d1302');
    shade(shadow,0,0,0,328,32,.17,'#713318');

    return (closed,yaw,pitch,hover) => {
      const slide=ease(0,.41,closed), fold=ease(.33,.81,closed), stamp=ease(.62,1,closed);
      mail.rotation.set(-.08+pitch*.28,-.23+yaw*.52,.14-.21*closed+.04*yaw,'YXZ');
      mail.position.set(-8+8*closed,-1+52*closed+hover*3,0);
      card.rotation.z=-.096*(1-slide);
      card.position.set(-2,34-94*slide+8*hover*(1-slide),-4);
      flap.position.set(0,33,-13+32*ease(.1,.55,fold));
      flap.rotation.x=fold*Math.PI;
      seal.position.set(142*(1-stamp),-103+73*stamp,36+20*Math.sin(stamp*Math.PI));
      seal.rotation.set(.12*(1-stamp),.25*(1-stamp),-.29+.36*stamp);
      contact.position.set(seal.position.x-4,seal.position.y-9,15+9*stamp);
      shadow.position.set(6,-167+49*closed,-24);
    };
  }

  function mount(T,context) {
    const scene=new T.Scene();
    const camera=new T.PerspectiveCamera(2*Math.atan(205/1000)*180/Math.PI,560/410,1,1850);
    camera.position.z=1000;
    const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
    scene.add(new T.HemisphereLight(0xfff9f1,0xffe4cd,1.92));
    const sun=new T.DirectionalLight(0xffffff,1.95);
    sun.position.set(-4,7,6);
    scene.add(sun);
    const pose=createModel(T,scene);
    const events=new AbortController();
    const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal});
    let width=0, frame=0, previous=0, visible=true;
    let drag, dragged=false, started=false;
    const current={closed:0,yaw:0,pitch:0,hover:0};
    const goal={...current};
    function request() {
      if (!frame && visible && !document.hidden) frame=requestAnimationFrame(draw);
    }
    function draw(now) {
      frame=0;
      const dt=previous?Math.max(.001,Math.min(.05,(now-previous)/1000)):.016;
      const speed=reduced.matches?1:1-Math.exp(-16*dt);
      let moving=false;
      for (const key of Object.keys(goal)) {
        const diff=goal[key]-current[key];
        const step=key==='closed'&&!reduced.matches?clamp(diff/(dt*1.4))*dt*1.4:diff*speed;
        current[key] += step;
        if(Math.abs(goal[key]-current[key])<.001)current[key]=goal[key];
        else moving=true;
      }
      if (canvas.clientWidth && width!==canvas.clientWidth) {
        width=canvas.clientWidth;
        renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
        renderer.setSize(width,Math.round(width*410/560),false);
      }
      pose(current.closed,current.yaw,current.pitch,current.hover);
      renderer.render(scene,camera);
      if (!started) {
        started=true;
        art.classList.add('in-3d');
        button.hidden=false;
        request();
      }
      previous=moving?now:0;
      if(moving)request();
    }
    function label() {
      button.setAttribute('aria-label',window.JobsUI.t(goal.closed?'openEnvelope':'closeEnvelope'));
    }
    function center() {
      goal.pitch=goal.yaw=goal.hover=0;
      request();
    }
    on(window,'jobs-language',label);
    on(button,'pointerdown',e=>{
      if(!e.isPrimary || e.button!==0)return;
      drag={x:e.clientX,y:e.clientY,id:e.pointerId,yaw:goal.yaw,pitch:goal.pitch};
      dragged=false;
      button.setPointerCapture(e.pointerId);
    });
    on(button,'pointermove',e=>{
      if(!e.isPrimary)return;
      if(drag && drag.id===e.pointerId) {
        const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
        if(Math.hypot(dx,dy)>5)dragged=true;
        if(dragged) {
          goal.yaw=clamp(drag.yaw+dx/button.clientWidth*4);
          goal.pitch=clamp(drag.pitch+dy/button.clientHeight*3);
        }
      } else if(e.pointerType!=='touch'&&!reduced.matches) {
        const rect=button.getBoundingClientRect();
        goal.yaw=(e.clientX-rect.left)/rect.width-.5;
        goal.pitch=(e.clientY-rect.top)/rect.height-.5;
        goal.hover=1;
      }
      request();
    });
    on(button,'lostpointercapture',()=>{drag=null;center();});
    on(button,'pointerleave',()=>{if(!drag)center();});
    on(button,'blur',center);
    on(button,'click',e=>{
      if(e.detail && dragged)return;
      goal.closed=1-goal.closed;
      label();
      center();
    });
    on(button,'keydown',e=>{
      const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
      if(e.key==='Escape')return center();
      if(!Object.hasOwn(keys,e.key))return;
      e.preventDefault();
      const [x,y]=keys[e.key];
      goal.yaw=clamp(goal.yaw+x*.4);
      goal.pitch=clamp(goal.pitch+y*.4);
      request();
    });
    const resize=new ResizeObserver(request);
    const visibility=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if (visible) request();
    });
    resize.observe(art);
    visibility.observe(art);
    on(document,'visibilitychange',request);
    on(reduced,'change',center);
    function dispose(){
      cancelAnimationFrame(frame);
      events.abort();
      resize.disconnect();
      visibility.disconnect();
      button.hidden=true;
      art.classList.remove('in-3d');
      scene.traverse(object=>{
        object.geometry?.dispose();
        for (const material of [object.material].flat()) {
          material?.map?.dispose();
          material?.dispose();
        }
      });
      renderer.dispose();
    }
    on(window,'pagehide',e=>{if(!e.persisted)dispose();});
    on(window,'pageshow',request);
    on(canvas,'webglcontextlost',dispose);
    label();
    request();
  }

  async function start() {
    try {
      const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
      if (!context) return;
      const T=await import('./three.module.min.js');
      if(!context.isContextLost())mount(T,context);
    } catch { /* 保留静态插图和所有文档功能。 */ }
  }
  start();
})();
