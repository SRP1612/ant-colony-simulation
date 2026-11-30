/* The page's settings storage: S is loaded from localStorage here, before anything else reads it, and stored again
   whenever it changes (saveS in config.js). The sim never touches localStorage, so it can run in a worker. */
import {cleanS,onSaveS,S} from './config.js';
try{Object.assign(S,JSON.parse(localStorage.getItem('antsim-v1')||'{}'))}catch(e){}
cleanS();
onSaveS(s=>{try{localStorage.setItem('antsim-v1',JSON.stringify(s))}catch(e){}});
