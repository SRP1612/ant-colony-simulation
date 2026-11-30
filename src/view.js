/* The page's shared mutable UI state (`page`): view, pause, active tool, camera animation. */
export const page={
  paused:false,
  view:'S',
  split:false,   // v1.7: surface on top, underground below, each in its own half of the canvas
  flip:null,
  simRate:1,
  tool:null,
  camAnim:null
};
