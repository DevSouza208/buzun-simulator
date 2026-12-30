// Calibração fictícia do Buzun: os valores são escolhas de gameplay, não
// fichas homologadas de veículos reais. A ficha performance permanece em
// m/s²; a massa não divide de novo uma aceleração que já inclui o peso.
const base={
  mass:null,parkingAngle:33,steeringSpeed:4.8,precision:.40,steerRate:1,yawTime:1,lateralGrip:6.8,
  pedalRise:.28,driveRise:.15,brakeRise:.09,throttleLinear:.60,brakeLinear:.50,
  creepForce:1.2,rolling:.10,aero:.00053,engineBrake:.10,
  rollGain:1,pitchGain:1,heaveGain:1,suspensionRate:1,
};
const make=(...parts)=>{
  const profile=Object.assign({},base,...parts);
  // Keep each chassis distinct; restore usable steering at urban speed.
  // Nominal lateral grip is intentionally forgiving in this simulator.
  profile.steeringSpeed*=1.72;
  profile.lateralGrip*=1.62;
  profile.steerRate*=1.12;
  profile.yawTime*=.82;
  profile.parkingTangent=Math.tan(profile.parkingAngle*Math.PI/180);
  return Object.freeze(profile);
};
export const DEFAULT_HANDLING=make();
const sport={
  parkingAngle:31,steeringSpeed:5.25,precision:.32,steerRate:1.23,yawTime:.78,lateralGrip:7.7,
  pedalRise:.19,driveRise:.10,brakeRise:.065,throttleLinear:.68,brakeLinear:.57,
  rolling:.105,aero:.00047,engineBrake:.15,rollGain:.68,pitchGain:.72,heaveGain:.72,suspensionRate:1.25,
};
const suv={
  parkingAngle:34,steeringSpeed:4.35,precision:.46,steerRate:.83,yawTime:1.20,lateralGrip:5.8,
  pedalRise:.33,driveRise:.20,brakeRise:.115,throttleLinear:.54,brakeLinear:.46,
  rolling:.115,aero:.00072,engineBrake:.13,rollGain:1.22,pitchGain:1.14,heaveGain:1.12,suspensionRate:.86,
};
const utility={
  parkingAngle:34,steeringSpeed:4.1,precision:.48,steerRate:.72,yawTime:1.35,lateralGrip:4.7,
  pedalRise:.38,driveRise:.24,brakeRise:.14,throttleLinear:.50,brakeLinear:.44,
  creepForce:1.14,rolling:.13,aero:.00090,engineBrake:.18,
  rollGain:1.30,pitchGain:1.20,heaveGain:1.25,suspensionRate:.76,
};
const heavy={
  ...utility,parkingAngle:35,steeringSpeed:3.7,steerRate:.62,yawTime:1.65,lateralGrip:4.0,
  pedalRise:.46,driveRise:.30,brakeRise:.17,throttleLinear:.46,creepForce:1.1,
  rolling:.15,aero:.00115,engineBrake:.22,rollGain:1.45,pitchGain:1.30,heaveGain:1.35,suspensionRate:.68,
};
const tractor={
  ...heavy,parkingAngle:38,steeringSpeed:3.3,steerRate:.74,yawTime:1.40,lateralGrip:3.9,
  pedalRise:.35,driveRise:.24,brakeRise:.14,rolling:.22,aero:.0013,engineBrake:.25,
  rollGain:1.12,pitchGain:.90,heaveGain:1.15,suspensionRate:.78,
};
const race={
  ...sport,parkingAngle:29,steeringSpeed:5.85,precision:.30,steerRate:1.42,yawTime:.65,lateralGrip:8.5,
  pedalRise:.14,driveRise:.075,brakeRise:.055,throttleLinear:.74,brakeLinear:.62,
  rolling:.12,aero:.00050,engineBrake:.19,rollGain:.48,pitchGain:.52,heaveGain:.48,suspensionRate:1.48,
};
const kart={
  parkingAngle:26,steeringSpeed:2.8,precision:.44,steerRate:1.45,yawTime:.68,lateralGrip:6.1,
  pedalRise:.16,driveRise:.095,brakeRise:.075,throttleLinear:.68,brakeLinear:.55,
  creepForce:1.0,rolling:.12,aero:.00065,engineBrake:.16,
  rollGain:.40,pitchGain:.48,heaveGain:.38,suspensionRate:1.55,
};
// Modelos semelhantes partilham uma arquitetura; as variantes conservam
// motor/freio próprios e recebem calibração individual da resposta.
const profiles=new Map([
  ['sedan',make({mass:1250})],
  ['sedan-sports',make(sport,{mass:1320,steeringSpeed:5.2})],
  ['hatchback-sports',make(sport,{mass:1190,parkingAngle:33,steerRate:1.28,lateralGrip:7.5,pedalRise:.21})],
  ['suv',make(suv,{mass:1670})],
  ['suv-luxury',make(suv,{mass:1840,steerRate:.91,steeringSpeed:4.55,yawTime:1.12,lateralGrip:6.15,pedalRise:.30,rollGain:1.09,heaveGain:1.24})],
  ['taxi',make({mass:1410,parkingAngle:34,steerRate:.94,yawTime:1.08,pedalRise:.30,rollGain:1.12,pitchGain:1.08,suspensionRate:.94})],
  ['truck',make(suv,{mass:1880,steerRate:.78,steeringSpeed:4.15,lateralGrip:5.35,driveRise:.22,rollGain:1.28,engineBrake:.17})],
  ['truck-flat',make(utility,{mass:1950,steerRate:.81,lateralGrip:5.1,pedalRise:.36})],
  ['van',make(utility,{mass:1760,parkingAngle:35,steerRate:.79,lateralGrip:5.0,rollGain:1.23})],
  ['delivery',make(heavy,{mass:3200,steerRate:.66,lateralGrip:4.2})],
  ['delivery-flat',make(heavy,{mass:2850,steerRate:.70,lateralGrip:4.45,rollGain:1.30,brakeRise:.15})],
  ['garbage-truck',make(heavy,{mass:5150,steerRate:.58,lateralGrip:3.65,driveRise:.33,pedalRise:.48,suspensionRate:.64})],
  ['ambulance',make(utility,{mass:2450,steeringSpeed:4.45,steerRate:.90,yawTime:1.13,lateralGrip:5.4,pedalRise:.27,driveRise:.17,brakeRise:.10,rollGain:1.10})],
  ['police',make(sport,{mass:1420,parkingAngle:32,steeringSpeed:5.4,steerRate:1.18,lateralGrip:7.6,rollGain:.78})],
  ['firetruck',make(heavy,{mass:4750,parkingAngle:36,steerRate:.64,lateralGrip:3.9,brakeRise:.16,suspensionRate:.70})],
  ['tractor',make(tractor,{mass:2800})],
  ['tractor-shovel',make(tractor,{mass:3540,parkingAngle:34,steerRate:.67,steeringSpeed:2.9,lateralGrip:3.45,suspensionRate:.71})],
  ['tractor-police',make(tractor,{mass:2950,steerRate:.79,steeringSpeed:3.45,lateralGrip:4.1,pedalRise:.30})],
  ['race',make(race,{mass:1030})],
  ['race-future',make(race,{mass:1150,steeringSpeed:6.05,steerRate:1.48,yawTime:.61,lateralGrip:8.8,pedalRise:.13,rollGain:.42})],
  ['kart-oobi',make(kart,{mass:215,steerRate:1.40,lateralGrip:5.9})],
  ['kart-oodi',make(kart,{mass:225,steerRate:1.44,lateralGrip:6.0})],
  ['kart-ooli',make(kart,{mass:220,steeringSpeed:2.85,steerRate:1.48,lateralGrip:6.15})],
  ['kart-oopi',make(kart,{mass:230,steerRate:1.42,lateralGrip:5.95,brakeRise:.08})],
  ['kart-oozi',make(kart,{mass:210,steeringSpeed:2.9,steerRate:1.50,lateralGrip:6.3,pedalRise:.15})],
]);
export function vehicleHandling(vehicle){
  return profiles.get(vehicle?.id)??DEFAULT_HANDLING;
}

