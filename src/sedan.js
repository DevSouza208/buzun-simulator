import * as T from 'three';

// Metres, +X right, -Z forward. Each finish is batched, including the cabin.
function batch(){
  const points=[],colors=[],c=new T.Color();
  function tri(color,a,b,d){
    c.setHex(color);
    for(const p of [a,b,d]){points.push(...p);colors.push(c.r,c.g,c.b)}
  }
  function quad(color,a,b,d,e){tri(color,a,b,d);tri(color,a,d,e)}
  function box(color,x,y,z,w,h,l,tilt=0){
    const co=Math.cos(tilt),si=Math.sin(tilt);
    const p=Array.from({length:8},(_,i)=>{
      const dy=(i&2?.5:-.5)*h,dz=(i&4?.5:-.5)*l;
      return [x+(i&1?.5:-.5)*w,y+dy*co-dz*si,z+dz*co+dy*si];
    });
    for(const face of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])
      quad(color,...face.map(i=>p[i]));
  }
  function mesh(name,parent){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const m=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    m.name=name;m.castShadow=m.receiveShadow=true;parent.add(m);
    return m;
  }
  return {tri,quad,box,mesh};
}

const paint=0xe94322,lip=0xff6233,dark=0x171f2b,rubber=0x14171d,alloy=0xb4c3c9;
function wheel(parent,side,z){
  const rim=batch(),radius=.321;
  const point=(i,r,x)=>[side*x,r*Math.cos(Math.PI*i/10),r*Math.sin(Math.PI*i/10)];
  const profile=[[-.133,.20],[-.133,.28],[-.105,radius],[.104,radius],[.137,.287],
    [.137,.219],[.143,.206],[.127,.191],[.116,.19],[.116,0]];
  const tones=[dark,rubber,0x272932,0x22242a,rubber,alloy,0x697782,0x252c35,0x303644];
  for(let i=0;i<20;i++){
    for(let k=0;k<profile.length-1;k++){
      const [a,r]=profile[k],[b,t]=profile[k+1];
      if(t===0)rim.tri(tones[k],point(i,r,a),point(i+1,r,a),point(i,0,b));
      else rim.quad(tones[k],point(i,r,a),point(i+1,r,a),point(i+1,t,b),point(i,t,b));
    }
    if(i%4===0){
      rim.quad(0xe4ebec,point(i-1,.045,.147),point(i+.95,.045,.147),
        point(i+1.05,.202,.141),point(i-.03,.202,.141));
      rim.quad(0x788794,point(i-.03,.202,.141),point(i-1,.045,.147),
        point(i-1,.045,.119),point(i-.03,.202,.119));
    }
    rim.tri(0x566574,point(i,.059,.15),point(i+1,.059,.15),point(i,0,.153));
    rim.tri(alloy,point(i,.029,.155),point(i+1,.029,.155),point(i,0,.155));
  }
  const object=rim.mesh('wheel-'+(z<0?'front':'back')+'-'+(side<0?'left':'right'),parent);
  object.rotation.order='YXZ';
  object.position.set(side*.731,radius,z);
  return {object,radius};
}

export function createSedan(profile){
  const car=new T.Group(),shell=new T.Group();
  car.userData.coachbuilt=true;car.name=profile.id;shell.name='coachwork';car.add(shell);
  const panels=batch(),trim=batch(),glass=batch(),detail=batch(),cabin=batch();
  const ax=profile.wheelbase*.5;
  const sides=[-1,1];
  // Section contours: depth, half-width, belt height and crown.
  const sections=[[-1.578,.738,.735,.806],[-1.44,.855,.77,.862],[-.95,.87,.845,.928],
    [-.78,.86,.86,.94],[.86,.86,.89,.975],[1.14,.87,.89,.965],[1.5,.844,.86,.937],[1.635,.758,.828,.897]];
  const section=([z,w,h,top],s)=>[[s*w,h,z],[s*(w-.095),top-.021,z],[s*(w-.26),top,z],[0,top+.008,z]];
  const belt=z=>{
    const i=Math.max(1,sections.findIndex(q=>q[0]>=z));
    const a=sections[i-1],b=sections[i],t=(z-a[0])/(b[0]-a[0]);
    return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  };
  trim.box(dark,0,.335,0,1.33,.26,3.03);
  for(const s of sides){
    for(let i=1;i<sections.length;i++){
      const a=section(sections[i-1],s),b=section(sections[i],s);
      for(let k=0;k<3;k++)panels.quad(k===0?lip:paint,a[k],b[k],b[k+1],a[k+1]);
    }
    const path=[[-1.578,.265],[-1.44,.21]];
    for(const center of [-ax,ax]){
      path.push([center-.385,.21]);
      for(let i=0;i<=10;i++){
        const a=Math.PI*i/10;
        path.push([center-.385*Math.cos(a),.325+.385*Math.sin(a)]);
      }
      path.push([center+.385,.21]);
    }
    path.push([1.5,.22],[1.635,.27]);
    const rows=path.map(([z,y])=>{
      const [w,h]=belt(z);
      return [[s*w,h,z],[s*(w+.008),h-.048,z],[s*(w-.017),y,z],[s*.575,y,z]];
    });
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      if(a[0][2]!==b[0][2])panels.quad(0xcd321e,a[0],a[1],b[1],b[0]);
      if(a[0][2]===b[0][2])panels.tri(paint,a[1],a[2],b[2]);
      else panels.quad(paint,a[1],a[2],b[2],b[1]);
      trim.quad(dark,a[2],a[3],b[3],b[2]);
    }
    trim.box(dark,s*.837,.236,0,.066,.078,.935);
    detail.box(alloy,s*.87,.26,0,.012,.014,.89);
    for(const z of [-.145,.57])detail.box(0xeed5ba,s*.872,.766,z,.036,.033,.154);
    for(const z of [.065,.666,-.693]){
      const bottom=Math.abs(z)<.2?.251:.69;
      detail.box(0x912921,s*.865,(.85+bottom)/2,z,.012,.85-bottom,.011);
    }
    // Greenhouse tapers inward. The door glass leaves room for real pillars.
    const a=[s*.775,.923,-.842],b=[s*.616,1.445,-.265],
      c=[s*.616,1.446,.574],d=[s*.776,.951,1.19];
    const side=(y,z)=>[s*(.77-(y-.94)*.30),y,z];
    const e=side(.965,-.735),f=side(1.397,-.242),g=side(1.397,.527),h=side(.974,1.005);
    panels.quad(paint,a,b,f,e);panels.quad(paint,b,c,g,f);
    panels.quad(paint,c,d,h,g);panels.quad(paint,d,a,e,h);
    glass.quad(0x517889,e,f,g,h);
    const jamb=(y,z)=>{const p=side(y,z);p[0]+=s*.009;return p};
    trim.quad(dark,jamb(.965,.035),jamb(1.4,.043),jamb(1.4,.125),jamb(.965,.126));
    trim.quad(dark,jamb(.975,.74),jamb(1.397,.465),jamb(1.397,.493),jamb(.975,.775));
    trim.box(dark,s*.775,.95,.124,.026,.035,1.724,-.012);
    detail.box(alloy,s*.79,.961,.124,.009,.012,1.716,-.012);
    trim.box(dark,s*.811,1.006,-.587,.156,.047,.073);
    panels.box(paint,s*.894,1.048,-.592,.157,.094,.132);
    detail.box(alloy,s*.897,1.046,-.522,.123,.066,.011);
    panels.quad(paint,b,c,[0,1.5,.574],[0,1.5,-.265]);
    glass.quad(0x7296a6,a,b,[0,1.5,-.265],[0,.949,-.842]);
    glass.quad(0x547b89,c,d,[0,.972,1.19],[0,1.5,.574]);
    for(const z of [-.095,.518]){
      cabin.box(0x273441,s*.346,1.021,z,.473,.361,.129,.14);
      cabin.box(0x3c4854,s*.346,1.255,z+.041,.271,.147,.125);
    }
    // Swept lamps wrap onto the quarter panels.
    for(const end of [-1,1]){
      const front=end<0,z=front?-1.578:1.635,y=front?.635:.718;
      trim.box(dark,s*.538,y,z,.415,.163,.046);
      trim.box(front?0xdde9e9:0xa0081e,s*.538,y,z+end*.026,.374,.121,.024);
      detail.box(front?0xffffff:0xff3942,s*.538,y+.036,z+end*.04,.364,.024,.006);
      detail.box(front?0xffbd55:0xf72929,s*.702,y,z+end*.04,.036,.114,.006);
      trim.quad(front?0xc1d4d8:0xc61e30,[s*.735,y-.057,z+end*.017],[s*.735,y+.072,z+end*.017],
        [s*.862,y+.081,front?-1.429:1.47],[s*.862,y-.006,front?-1.429:1.47]);
    }
    detail.box(0x8b101b,s*.58,.348,1.653,.205,.038,.025);
    detail.box(alloy,s*.517,.241,1.65,.184,.086,.055);
    detail.box(0x141921,s*.517,.241,1.681,.145,.057,.01);
  }
  // Steering ring above the dashboard and a small roof aerial.
  const ring=(i,r)=>[-.34+r*Math.sin(i*Math.PI/6),1.102+r*Math.cos(i*Math.PI/6),-.387+.38*r*Math.cos(i*Math.PI/6)];
  for(let i=0;i<12;i++)cabin.quad(dark,ring(i,.155),ring(i,.133),ring(i+1,.133),ring(i+1,.155));
  cabin.box(dark,-.34,1.101,-.382,.275,.032,.035);
  detail.box(dark,0,1.548,.388,.042,.12,.062,.5);
  detail.box(dark,0,1.503,.389,.084,.033,.208);
  cabin.box(dark,0,.957,-.574,1.404,.146,.279);
  cabin.box(dark,0,.974,.879,1.385,.066,.451);
  cabin.box(0x161a22,0,1.34,-.302,.217,.063,.047);
  for(const end of [-1,1]){
    const front=end<0,z=front?-1.578:1.635;
    const row=section(front?sections[0]:sections.at(-1),1);
    const h=front?.735:.828;
    panels.box(paint,0,(h+.25)/2,z-end*.028,row[0][0]*2,h-.25,.056);
    for(const s of sides)for(let i=0;i<3;i++){
      const [x,y]=row[i],[xx,yy]=row[i+1];
      panels.quad(paint,[s*x,y,z],[s*xx,yy,z],[s*xx,h-.001,z],[s*x,h-.001,z]);
    }
    trim.box(dark,0,.278,z,1.45,.107,.074);
    trim.box(dark,0,front?.63:.72,z,.719,front?.165:.134,.045);
    detail.box(alloy,0,front?.637:.728,z+end*.029,.088,.047,.013);
    trim.box(dark,0,.475,z,.498,.16,.026);
    detail.box(0xf5efdc,0,.475,z+end*.018,.434,.127,.016);
    detail.box(0x256497,0,.526,z+end*.029,.433,.026,.006);
    // Readable miniature BUZUN plate, without font or texture requests.
    const letters=[['110','101','110','101','110'],['101','101','101','101','111'],
      ['111','001','010','100','111'],['101','101','101','101','111'],['1001','1101','1011','1001','1001']];
    letters.forEach((rows,k)=>rows.forEach((line,j)=>{
      for(let i=0;i<line.length;i++)if(line[i]==='1'){
        const x=end*((k-2)*.076+(i-1.15)*.016);
        const y=.46+(.5-j/4)*.054;
        const p=z+end*.028;
        detail.quad(dark,[x-.008,y-.0068,p],[x+.008,y-.0068,p],[x+.008,y+.0068,p],[x-.008,y+.0068,p]);
      }
    }));
  }
  for(let k=0;k<3;k++)detail.box(0x647480,0,.578+k*.047,-1.604,.627,.011,.006);
  for(const s of sides){
    detail.box(0xeb382b,s*.214,.747,1.662,.287,.018,.012);
    detail.box(0x561727,s*.53,.708,1.675,.31,.016,.004);
    detail.box(dark,s*.572,.383,-1.61,.163,.116,.028);
    detail.box(0xe8f1f0,s*.572,.379,-1.629,.095,.025,.01);
    detail.box(dark,s*.427,.952,-.901,.54,.017,.028);
    detail.box(dark,s*.374,.965,1.198,.712,.026,.026);
  }
  trim.box(dark,0,.383,-1.585,1.273,.11,.04);
  panels.box(lip,0,.914,1.555,1.453,.045,.177);
  detail.box(0xb91b20,0,1.013,1.132,.344,.033,.048);
  const body=panels.mesh('sedan-paint',shell);
  body.userData.paint=true;
  trim.mesh('trim',shell);
  detail.mesh('brightwork',shell).userData.detail=true;
  cabin.mesh('interior',shell).userData.detail=true;
  const windows=glass.mesh('glass',shell);
  windows.material.transparent=true;windows.material.opacity=.61;windows.material.depthWrite=false;
  windows.material.forceSinglePass=true;windows.castShadow=false;
  const rollingWheels=[];
  for(const z of [-ax,ax])for(const s of sides)rollingWheels.push(wheel(car,s,z));
  Object.assign(car.userData,{shell,rollingWheels,frontWheels:rollingWheels.slice(0,2).map(w=>w.object)});
  return car;
}
