// Layout authored from the player's sketch, in world metres.
export const SUBURB=Object.freeze({columns:[-735,-443,-116,10],rows:[-59,-112,-166],north:-188});
export const suburbContains=(x,z)=>x>=SUBURB.columns[0]-8&&x<=SUBURB.columns.at(-1)+9&&z<=SUBURB.rows[0]&&z>=SUBURB.north;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function suburbElevation(x,z,original){
  const weight=smooth((x+748)/13)*smooth((42-x)/32)*smooth((-59-z)/22)*smooth((z+235)/47);
  return original+(3.55+Math.max(0,-z-59)*.034-original)*weight;
}

// Urban hillside above the original suburb; the surrounding mountain stays intact.
export const hillContains=(x,z)=>x>=-645&&x<=-36&&z<=-185&&z>=-350;


// Playable northern slope, tapering at the western Ipês approach.
export const encostaContains=(x,z)=>x>=-610&&x<=60&&z<=-345&&z>=Math.max(-495,-445-(x+610)*.25);
