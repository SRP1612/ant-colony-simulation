/* Page handles: $, the canvas and its stage, HTML escaping. */
export const $=s=>document.querySelector(s);
export const cv=$('#cv'),ctx=cv.getContext('2d'),stage=$('#stage');
export const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){

}
