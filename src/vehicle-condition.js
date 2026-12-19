import {chunkAt,chunkKey} from './chunks.js?v=0.0.81';

// Gameplay values in km/h and seconds. Use the first axle to reach the hump.
export function humpAtAxle(state,index){
  if(!index?.size)return null;
  const offset=(state.vehicle?.wheelbase??2)*.5*Math.sign(state.speed);
  const x=state.x+Math.sin(state.yaw)*offset,z=state.z-Math.cos(state.yaw)*offset;
  const c=chunkAt(x,z);
  const local=index.get(chunkKey(c.x,c.z));
  if(!local)return null;
  for(const h of local){
    const dx=x-h.x,dz=z-h.z;
    if(Math.abs(dx*h.tx+dz*h.tz)<=h.halfLength &&
       Math.abs(dz*h.tx-dx*h.tz)<=h.half)return h;
  }
  return null;
}

export function createCondition(){
  let health=100,stress=0,contact=null,clear=0;
  let message='',duration=0;
  function damage(amount,label){
    health=Math.max(0,health-amount);
    message=label;
    duration=1.65;
  }
  return {
    get health(){return health},
    get broken(){return health<=0},
    get power(){return health===0?0:Math.min(1,.55+.009*health)},
    get warning(){
      if(duration>0)return message;
      if(stress>=5)return 'Motor em desgaste';
      if(stress>=2)return 'Alivie o acelerador';
      return '';
    },
    impact(kph){
      if(kph<4||!health)return;
      damage(Math.min(100,.55+.0095*(kph-4)**2),'Batida');
    },
    // Keep contact through small interruptions at the edge of a hump.
    step(dt,kph,atLimit,hump){
      if(!health)return false;
      duration=Math.max(0,duration-dt);
      stress=atLimit?Math.min(5,stress+dt):Math.max(0,stress-3*dt);
      if(atLimit&&stress>=5)health=Math.max(0,health-1.5*dt);
      if(!hump){
        clear+=dt;
        if(clear>.4)contact=null;
        return false;
      }
      clear=0;
      if(contact===hump)return false;
      contact=hump;
      if(kph>20)damage(Math.min(35,.1*(kph-20)+.005*(kph-20)**2),'Lombada');
      return kph>6;
    }
  };
}

export function immobilize(player){
  player.speed=player.driveAcceleration=player.longitudinalAcceleration=player.yawRate=0;
  player.gear='P';
}
