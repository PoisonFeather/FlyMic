// Dimensiuni (mm) pentru microfon + bază. Modifică aici și rulează `npm run cad`.
export const D = {
  mic: {
    handleR: 21, // Ø42 mâner
    wall: 2.6, // grosime perete
    handleLen: 118, // lungime mâner (z=0..118)
    collarZ0: 6, // gulerul sub care intră zăvorul
    collarZ1: 12,
    collarR: 24, // Ø48
    headCz: 152, // centrul elipsoidului capului
    headR: 30, // raza X/Y cap (Ø60)
    headRz: 38, // jumătate înălțime cap → vârf la 190
    weightPocketR: 9, // buzunar lest (monede / piulițe M8)
    weightPocketH: 22,
    pinR: 0.9, // pini de aliniere (pe fața de tăiere a peretelui)
    pinLen: 7,
    pinX: 19.7, // |x| al peretelui la y=0
    pinZs: [40, 100],
    ringRout: 32,
    ringRin: 26.5,
    ringH: 5,
  },
  base: {
    outerR: 47.5, // Ø95
    h: 150,
    wall: 3.2,
    floorH: 15,
    tubeR: 25.5, // interior tub de ghidaj (microfon Ø42 + guler Ø48)
    tubeWall: 3,
    rodR: 8, // tijă centrală pentru arc
    rodH: 105,
    springSeatR: 19.5, // scaun arc OD 38
    springSeatDepth: 2.5,
    windowZ0: 64,
    windowZ1: 92,
    windowW: 26,
    buttonZ: 118,
    buttonHoleR: 12.5,
    pistonR: 24,
    pistonH: 6,
  },
  latch: { armLen: 22, armW: 10, armT: 6, lipLen: 6, lipH: 12, pivotR: 2.1 },
  lever: { w: 8, t: 8, len: 46, holeR: 2.2 },
  button: { capR: 12, capT: 8, stemR: 5, stemT: 16 },
  spring: { od: 38, wire: 2, freeLen: 150, armedLen: 50 },
};

export const SEG = 64;
