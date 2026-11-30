/* Temperatures: the sim works in °C (its tables and rules are written that way); everything the player reads is °F (v1.6). */
export const degF=c=>Math.round(c*1.8+32);
export const fmtDeg=c=>degF(c)+'°F';
