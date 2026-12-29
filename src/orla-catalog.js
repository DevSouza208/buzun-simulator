import {skyline} from './diagonal.js?v=0.0.161';
import {CITY_MODELS} from './city-models.js?v=0.0.161';
import {towers} from './orla.js?v=0.0.161';
import {cathedral} from './cathedral.js?v=0.0.161';
import {mall} from './mall.js?v=0.0.161';
import {cornerBar} from './corner-bar.js?v=0.0.161';
import {residentialModels,suburbanModels} from './residential.js?v=0.0.161';
export const ORLA_CATALOG=[...CITY_MODELS,...towers,...skyline,cathedral,mall,cornerBar,...residentialModels,...suburbanModels];


