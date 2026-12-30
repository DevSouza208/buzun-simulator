import {miranteLandmarks} from './mirante-landmarks.js?v=0.0.185';
import {skyline} from './diagonal.js?v=0.0.185';
import {CITY_MODELS} from './city-models.js?v=0.0.185';
import {towers,floresBakery} from './orla.js?v=0.0.185';
import {cathedral} from './cathedral.js?v=0.0.185';
import {mall} from './mall.js?v=0.0.185';
import {cornerBar} from './corner-bar.js?v=0.0.185';
import {residentialModels,suburbanModels} from './residential.js?v=0.0.185';
export const ORLA_CATALOG=[...CITY_MODELS,...towers,...skyline,cathedral,mall,cornerBar,...residentialModels,...suburbanModels,floresBakery,...miranteLandmarks];



