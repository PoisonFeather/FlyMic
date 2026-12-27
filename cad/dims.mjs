// Dimensiuni (mm) pentru microfon + bază — versiunea 2 (lansator cu zăvor tip „sear").
// Toate cotele sunt în coordonate de asamblare: baza stă pe z=0, sus la z=150.
// Rulează `npm run cad` după modificări.
export const D = {
  mic: {
    handleR: 21, // Ø42 mâner
    wall: 2.6, // grosime perete
    handleLen: 118, // z=0..118
    chamferH: 2.5, // teșitură la baza mânerului (R19 la z=0 → R21 la z=2.5)
    chamferR0: 19,
    hollowZ0: 5, // interiorul pornește de la z=5
    grooveZ0: 7, // canalul de prindere al zăvorului
    grooveZ1: 13,
    grooveRootR: 17, // adâncime 4 mm
    headCz: 152, // centrul elipsoidului capului
    headR: 30, // raza X/Y (Ø60)
    headRz: 38, // vârf la z=190
    weightR: 8, // buzunar lest în cap (se umple înainte de lipire)
    weightZ0: 152,
    weightZ1: 180,
    pinR: 0.9, // pini de aliniere pe planul de tăiere X=0
    pinLen: 7,
    pinY: 19.7, // peretele mânerului la x=0 (mijloc)
    pinZs: [40, 100],
    ringRout: 32,
    ringRin: 26.5,
    ringH: 5,
  },
  base: {
    outerR: 45, // Ø90
    h: 150,
    wall: 3.5,
    topDisc: 6, // z=144..150
    floorT: 8, // talpa separată: z=0..8
    boreR: 21.6, // ghidajul de sus Ø43.2 (z=138..150)
    chamberR: 23, // cămara Ø46 (z=8..138)
    stopZ: 138, // treapta pe care se oprește pistonul
    barrelR: 25, // tubul exterior Ø50
    barrelZ0: 8,
    towerY: 9, // blocul zăvorului: x=25..41.5, y=±9, z=70..150
    towerZ0: 70,
    slotX0: 19.5, // canalul zăvorului (deschis sus și în afară)
    slotY: 4.7, // jumătate din lățimea canalului (9.4)
    slotZ0: 78,
    bossX1: 52, // bossul butonului: x=45..52, y=±16, z=100..150
    bossY: 16,
    bossZ0: 100,
    springSeatR: 20.2, // scaun arc în talpă, adâncime 3
    springSeatDepth: 3,
    rodR: 8, // tijă de ghidare a arcului (z=8..66)
    rodH: 58,
    pistonR: 22.4, // taler în cămara R23
    pistonT: 5,
    spigotR: 17.5, // intră în mânerul microfonului (Ø35)
    spigotH: 5,
    skirtR: 16, // fustă care intră în arcul cu ID 33.6
    skirtH: 10,
  },
  sear: {
    t: 8.6, // grosimea (Y) — în canal de 9.4
    pivotX: 34,
    pivotZ: 101,
    pivotHoleR: 2.05,
    toothX0: 17.2, // vârful falcii în canalul microfonului
    toothX1: 25.2,
    toothZ0: 85.4,
    toothZ1: 90, // fața pe care stă buza superioară a canalului
    tailX1: 44,
    tailZ1: 118,
  },
  button: {
    capR: 12, // capac Ø24
    capT: 6,
    stemR: 5.9, // tijă Ø11.8 în alezajul Ø12.4
    stemLen: 12,
    pushZ: 109, // înălțimea la care împinge coada zăvorului
  },
  pin: { r: 1.95, len: 16, headR: 3.5, headT: 2 },
  // Arc de compresie (OD 38, sârmă 2.2, 16 spire): k≈310 N/m, se comprimă de la 150 la 67 mm.
  spring: { od: 38, wire: 2.2, coils: 16, freeLen: 150, armedLen: 67, releaseLen: 128 },
  // Poziții în asamblare (folosite la estimare, nu în CAD):
  placement: { pistonArmedZ: 72, micArmedBottomZ: 77, pistonStopZ: 133 },
};

export const SEG = 64;
