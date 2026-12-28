// Bar da Esquina: original single-storey coastal corner café/bar.
// +Z faces the Orla, +X faces the Avenida da Luz intersection.
export const BAR_STATION=550;
export const BAR_SETBACK=21;
const TABLE_X=[-7.6,-4,4,7.6];
export const cornerBar={
  id:'bar-da-esquina',name:'Bar da Esquina',category:'commercial',modular:true,
  width:22,depth:20,height:5.2,frontYaw:0,
  entrances:[{x:0,z:2.55,width:3,sill:.10,kind:'pedestrian'}],
  // Patio itself is walkable, only the actual building and furnishings collide.
  collisionRects:[[0,-3.65,21.2,12.3],...TABLE_X.map(x=>[x,6.65,2.8,2.8]),
    [-10.40,6.0,.24,.24],[10.40,6.0,.24,.24]]
};
export const barSignBoards=[
  {x:0,y:3.86,z:2.82,width:13.9,height:1.25,yaw:0},
  {x:10.79,y:3.57,z:-3.5,width:9.2,height:.93,yaw:Math.PI/2}
];
export function cornerBarFacade(box){
  const cream=0xe6d6b3,green=0x31584b,wood=0x744b36,red=0x9f4234,
    glass=0x345b60,metal=0x353d37,tile=0xbcb19c,light=0xffdf9b;
  // Terracotta roof, simple low-rise neighborhood architecture and paved patio.
  box(0,1.98,-3.65,21.2,3.96,12.3,cream);
  box(0,4.18,-3.65,21.85,.44,12.8,red);
  box(0,4.65,-3.65,20.8,.50,11.7,red);
  box(0,4.95,-3.65,20.35,.10,11.3,wood);
  box(0,.055,6.20,21.85,.11,7.5,tile);
  // Street-facing windows and dark timber frames around the wide entrance.
  for(const side of [-1,1]){
    const x=side*6.15;
    box(x,1.64,2.54,8.1,2.72,.11,wood);
    box(x,1.71,2.64,7.70,2.26,.15,glass,1);
    for(const d of [-2.5,0,2.5])box(x+d,1.7,2.75,.13,2.42,.12,wood,2);
    box(x,.50,2.74,7.8,.14,.16,wood);
    // Small exterior service counter and display silhouettes behind glass.
    box(x,.87,2.77,7.4,.12,.18,cream,2);
    for(let i=0;i<5;i++)box(x+(i-2)*1.37,1.14,2.80,.29,.38,.035,[0xbf9d62,0xdbc6a3,0x70917a][i%3],2);
  }
  box(0,1.55,2.62,3.2,2.95,.18,wood);
  box(0,1.54,2.74,2.82,2.72,.10,glass,1);
  box(0,1.54,2.80,.09,2.74,.07,wood,2);
  for(const x of [-.25,.25])box(x,1.45,2.81,.07,.40,.06,cream,2);
  // Two facade signs and striped retractable awning over outdoor tables.
  box(0,3.86,2.62,21.4,1.37,.30,green);
  box(10.60,3.57,-3.50,.30,1.05,10.2,green);
  for(let i=0;i<24;i++){
    const x=(i-11.5)*.875;
    box(x,3.14,4.24,.875,.14,3.52,i%2?cream:red,0,.12);
    box(x,2.83,5.99,.875,.30,.08,i%2?cream:red);
  }
  for(const x of [-10.4,10.4])box(x,1.50,6.0,.12,3,.12,metal);
  // Side glazing opens the facade visually toward the diagonal avenue.
  for(const z of [-7.5,-3.5,.2]){
    box(10.62,1.68,z,.12,2.62,3.35,wood);
    box(10.70,1.74,z,.11,2.25,3.0,glass,1);
    box(10.78,1.74,z,.10,2.35,.10,wood,2);
  }
  // Warm wall sconces under the awning, no extra point lights.
  for(const x of [-9.6,-2.1,2.1,9.6]){
    box(x,2.98,2.78,.24,.35,.18,metal);
    box(x,2.90,2.90,.19,.19,.08,light,2);
  }
  // Four small outdoor tables; central passage stays unobstructed.
  for(const [i,x] of TABLE_X.entries()){
    const z=6.65,chair=i%2?green:red;
    box(x,.45,z,.16,.68,.16,metal,0,0,'round');
    box(x,.79,z,1.18,.13,1.18,wood,0,0,'round');
    box(x,.17,z,.58,.12,.58,metal,0,0,'round');
    for(const [dx,dz,yaw] of [[-.96,0,-Math.PI/2],[.96,0,Math.PI/2],[0,-.96,Math.PI],[0,.96,0]]){
      const cx=x+dx,cz=z+dz;
      box(cx,.47,cz,.47,.12,.47,chair,0,0,'box',0,yaw);
      box(cx,.24,cz,.31,.43,.31,metal);
      box(cx+Math.sin(yaw)*.20,.75,cz+Math.cos(yaw)*.20,.47,.46,.08,chair,0,0,'box',0,yaw);
    }
  }
}
