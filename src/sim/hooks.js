/* sim -> page hooks: the simulation calls these instead of touching the page (toasts, sound, haptics, terrain colours,
   camera, inspector, goal cards, alerts), so it can run with no page at all: in Node for tests, later in a Web Worker.
   They do nothing until the page installs its own at boot (see "the page's side of the sim hooks"). */
export const hooks={toast(){},buzz(){},audio:{play(){}},look(){},alloc(){},paintSurface(){},paintUnder(){},paintCell(){},aspect:()=>680/390,
  newColony(){},restored(){},cams:()=>undefined,goalsReset(){},goalsSync(){},goalsChanged(){},goalReached(){},alerts(){}};
