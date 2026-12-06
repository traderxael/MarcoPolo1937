export const DECK_TOP = 6.6;
export const WANPING_TOP = 11.4;
export const REC_KEY = 'mp1937_records_v1';

export const MODEL_URLS = {
  enemy: './models/soldado_japones.glb',
  lion: './models/leon_piedra.glb',
  rifle: './models/fusil_chiang.glb',
  pistol: './models/mauser_c96_ref.glb',
  sword: './models/dadao_ref.glb',
  chinese: './models/soldado_chino.glb',
  gate: './models/torre_wanping.glb'
};

export const CHINESE_UNITS = {
  nra29: {
    id: 'nra29',
    assetKey: 'chinese',
    badge: '29.º EJÉRCITO · 37.ª DIV. · JUL 1937',
    uniform: 'Guerrera gris-azul Zhongshan, casco Brodie M27, polainas y sable Dadao',
    sleeveHex: 0x5c6773,
    cuffHex: 0x48525c,
    hasDadaoBack: true
  },
  route8: {
    id: 'route8',
    assetKey: 'chinese_8route',
    badge: '8.º EJÉRCITO DE RUTA · 18GA (八路军)',
    uniform: 'Uniforme gris-azul claro de algodón, gorra de campaña y brazalete 18GA',
    sleeveHex: 0x677586,
    cuffHex: 0x525e6e,
    hasDadaoBack: false
  },
  centralM35: {
    id: 'centralM35',
    assetKey: 'chinese_m35',
    badge: 'EJÉRCITO NACIONAL · DIVISIONES CENTRALES (M35)',
    uniform: 'Uniforme caqui-ocre Zhongshan y casco de acero M35 con Sol Blanco',
    sleeveHex: 0x7a6d49,
    cuffHex: 0x615639,
    hasDadaoBack: false
  }
};

export function getChineseUnitForTheater(theater = 'bridge', wave = 0) {
  if (theater === 'pingxingguan' || theater === 'shanxi_rail') {
    return {
      ...CHINESE_UNITS.route8,
      badge: theater === 'pingxingguan'
        ? '8.º EJÉRCITO DE RUTA · 115.ª DIV. · SEP 1937'
        : '8.º EJÉRCITO DE RUTA · 105 REG. · AGO 1940'
    };
  }
  if (theater === 'shanghai' || theater === 'taierzhuang' || theater === 'changsha' || theater === 'victory1945') {
    const label = theater === 'shanghai'
      ? '88.ª DIV. · 524.º REG. («800 HÉROES») · OCT 1937'
      : theater === 'taierzhuang'
        ? '5.ª ZONA DE GUERRA · TAI\'ERZHUANG · ABR 1938'
        : theater === 'changsha'
          ? '9.ª ZONA DE GUERRA · CHANGSHA · 1941–42'
          : 'CONTRAOFENSIVA NACIONAL · HUNAN 1945';
    return { ...CHINESE_UNITS.centralM35, badge: label };
  }
  const bridgeLabel = wave === 2
    ? '29.º EJÉRCITO · ESCUADRÓN DADAO (大刀队) · 9 JUL 1937'
    : '29.º EJÉRCITO · 219.º REG. · LUGOUQIAO · JUL 1937';
  return { ...CHINESE_UNITS.nra29, badge: bridgeLabel };
}

export const DIFFS = {
  easy: { enemyDmg: 0.70, enemyHp: 0.85, supplyCd: 11, label: 'Recluta' },
  normal: { enemyDmg: 1.00, enemyHp: 1.00, supplyCd: 15, label: 'Soldado' },
  hard: { enemyDmg: 1.35, enemyHp: 1.20, supplyCd: 19, label: 'Veterano 1937' }
};

export const WEAPONS = {
  rifle: { name: '中正式步枪 · Fusil Automático', short: 'Fusil', clip: 30, reserve: 120, initReserve: 120, ammo: 30, dmg: 34, rate: 0.165, reload: 1.65, spread: 0.012, melee: false, auto: true, adsFov: 50, adsThirdFov: 58, baseX: 0 },
  pistol: { name: '毛瑟 C96 · Mauser C96', short: 'Mauser C96', clip: 10, reserve: 40, initReserve: 40, ammo: 10, dmg: 40, rate: 0.24, reload: 1.25, spread: 0.018, melee: false, auto: false, adsFov: 60, adsThirdFov: 64, baseX: 0 },
  sword: { name: '大刀 · Dadao', short: 'Dadao', clip: 1, reserve: 0, initReserve: 0, ammo: 1, dmg: 120, rate: 0.60, reload: 0, spread: 0, melee: true, auto: true, adsFov: 74, adsThirdFov: 74, baseX: 0 },
  mp18: { name: '伯格曼 MP-18 · Subfusil', short: 'MP-18', clip: 32, reserve: 128, initReserve: 128, ammo: 32, dmg: 24, rate: 0.095, reload: 1.5, spread: 0.024, melee: false, auto: true, adsFov: 56, adsThirdFov: 62, baseX: 0 }
};

export const INVENTORY_MAX_SLOTS = 12;

export const INVENTORY_ITEMS = [
  {
    id: 'rifle', cat: 'weapon', zh: '中正式步枪', name: 'Fusil Chiang Kai-shek', short: 'Fusil',
    hotkey: '1', icon: 'rifle', color: '#e8c87a', droppable: false,
    desc: 'Fusil automático principal de 7,92 mm con bayoneta calada.',
    lore: 'Copia china del Mauser Standardmodell de 7,92 mm, arma estándar del 219.º Regimiento en Lugouqiao.'
  },
  {
    id: 'pistol', cat: 'weapon', zh: '毛瑟 C96', name: 'Pistola Mauser C96', short: 'Mauser',
    hotkey: '2', icon: 'pistol', color: '#e8c87a', droppable: false,
    desc: 'Arma secundaria semiautomática de alta precisión y recarga veloz.',
    lore: 'Pistola semiautomática de 7,63 mm muy valorada por oficiales y vanguardias del 29.º Ejército.'
  },
  {
    id: 'sword', cat: 'weapon', zh: '大刀', name: 'Espada Dadao', short: 'Dadao',
    hotkey: '3', icon: 'sword', color: '#e8c87a', droppable: false,
    desc: 'Combate cuerpo a cuerpo letal; Clic der. / [Q] ejecuta parry contra bayonetas y katanas.',
    lore: 'Sable pesado del Escuadrón de Dadao (大刀队); clic derecho o [Q] ejecuta parry contra bayonetas y katanas.'
  },
  {
    id: 'mp18', cat: 'weapon', zh: '伯格曼 MP-18', name: 'Subfusil MP-18', short: 'MP-18',
    hotkey: '4', icon: 'mp18', color: '#e8c87a', droppable: false,
    desc: 'Alta cadencia de disparo a corta distancia; mejorable en la Tienda de Supervivencia.',
    lore: 'Subfusil de 9 mm fabricado en arsenales chinos; devastador a corta distancia y mejorable en Supervivencia.'
  },
  {
    id: 'grenade', cat: 'tactical', zh: '二四式手榴弹', name: 'Granada Tipo 24', short: 'Granada',
    hotkey: 'G', maxStack: 4, icon: 'grenade', color: '#ff8a4c', droppable: false,
    desc: 'Explosivo de palo con onda expansiva eficaz contra infantería, sacos y orugas de tanqueta.',
    lore: 'Granada de mango estándar producida en China en 1937.'
  },
  {
    id: 'molotov', cat: 'tactical', zh: '燃烧瓶', name: 'Cóctel Molotov', short: 'Molotov',
    hotkey: 'X', maxStack: 4, icon: 'molotov', color: '#ff6e2a', droppable: false,
    desc: 'Crea una zona incendiaria de 6,5 s que daña continuamente a infantería y vehículos blindados.',
    lore: 'Arma incendiaria improvisada contra posiciones y blindados ligeros.'
  },
  {
    id: 'bandage', cat: 'tactical', zh: '急救绷带', name: 'Vendaje de Campaña', short: 'Vendaje',
    hotkey: 'H', maxStack: 4, icon: 'bandage', color: '#7dffb3', droppable: false,
    desc: 'Aplica primeros auxilios inmediatos (+38 salud).',
    lore: 'Botiquín individual de gasa esterilizada de la 37.ª División.'
  },
  {
    id: 'mortar', cat: 'tactical', zh: '迫击炮支援', name: 'Mortero Aliado', short: 'Mortero',
    hotkey: 'B', maxStack: 3, icon: 'mortar', color: '#6ad8ff', droppable: false,
    desc: 'Solicita una salva de 3 proyectiles sobre el sector bajo tu punto de mira.',
    lore: 'Fuego de apoyo coordinado por las baterías de campaña chinas.'
  },
  {
    id: 'ration', cat: 'supply', zh: '行军干粮', name: 'Ración de Campaña', short: 'Ración',
    maxStack: 4, icon: 'ration', color: '#7dffb3', droppable: true,
    desc: 'Restaura +25 salud y +15 blindaje al instante.',
    lore: 'Galletas secas y arroz comprimido de las trincheras de campaña.'
  },
  {
    id: 'plate', cat: 'supply', zh: '钢盔护板', name: 'Placa de Blindaje', short: 'Blindaje',
    maxStack: 3, icon: 'plate', color: '#56d8ff', droppable: true,
    desc: 'Refuerza +35 puntos de blindaje táctico (máx. 50).',
    lore: 'Acero templado de repuesto para absorber metralla y fuego de fusil.'
  },
  {
    id: 'ammo_pouch', cat: 'supply', zh: '备用弹药袋', name: 'Cartuchera de Munición', short: 'Munición',
    maxStack: 4, icon: 'ammo', color: '#ffd447', droppable: true,
    desc: 'Repone +30 reserva de Fusil, +15 Mauser C96 y +32 MP-18.',
    lore: 'Peines de latón de 7,92 mm y cargadores extra recogidos en el frente.'
  },
  {
    id: 'flare_kit', cat: 'supply', zh: '照明信号弹', name: 'Bengala Táctica', short: 'Bengala',
    maxStack: 3, icon: 'flare', color: '#ffe89e', droppable: true,
    desc: 'Ilumina todo el campo de batalla durante 14 s y otorga +50 pts de reconocimiento.',
    lore: 'Bengala de magnesio usada para delatar infiltraciones nocturnas.'
  },
  {
    id: 'adrenaline', cat: 'supply', zh: '行军热茶', name: 'Tónico del 29.º Ejército', short: 'Tónico',
    maxStack: 3, icon: 'tonic', color: '#95f5a5', droppable: true,
    desc: 'Durante 12 s otorga +20% velocidad de movimiento y +35% velocidad de recarga.',
    lore: 'Infusión estimulante repartida antes de los contraataques nocturnos.'
  },
  {
    id: 'intel_doc', cat: 'supply', zh: '日军情报', name: 'Documento Táctico', short: 'Intelig.',
    maxStack: 3, icon: 'intel', color: '#ff9c5b', droppable: false,
    desc: 'Transmite órdenes interceptadas al mando (+250 PTS y despacho por radio).',
    lore: 'Mapas de despliegue y códigos recuperados de oficiales enemigos o vehículos.'
  }
];

export const ENEMY_ROLES = {
  rifleman: { tint: 0x8f9478, hp: 100, speed: 3.3, stopDistBase: 15, fireRate: 1.45, scale: 1.0, pts: 100, label: 'Fusilero japonés' },
  charger: { tint: 0x64704b, hp: 85, speed: 4.9, stopDistBase: 1.85, fireRate: 1.0, scale: 1.0, pts: 120, label: 'Asaltante japonés' },
  officer: { tint: 0x7a5642, hp: 155, speed: 3.7, stopDistBase: 2.4, fireRate: 0.95, scale: 1.06, pts: 200, label: 'Oficial con katana' },
  sniper: { tint: 0x4d5648, hp: 95, speed: 3.0, stopDistBase: 30, fireRate: 2.6, scale: 0.96, pts: 160, label: 'Francotirador imperial' },
  grenadier: { tint: 0x6e684e, hp: 110, speed: 3.1, stopDistBase: 20, fireRate: 4.6, scale: 1.02, pts: 150, label: 'Granadero Tipo 97' },
  mortar: { tint: 0x585b4f, hp: 120, speed: 2.5, stopDistBase: 34, fireRate: 5.8, scale: 1.04, pts: 190, label: 'Morterista japonés' },
  machinegunner: { tint: 0x5c533c, hp: 145, speed: 2.65, stopDistBase: 22, fireRate: 2.9, scale: 1.04, pts: 185, label: 'Artillero Tipo 11' }
};

export const SQUAD_ORDERS = {
  cover: { label: 'Fuego de cobertura', zh: '火力压制', fireRate: 1.45 },
  advance: { label: 'Avanzar al parapeto', zh: '向前推进', fireRate: 1.85 },
  hold: { label: 'Mantener posición', zh: '坚守阵地', fireRate: 2.05 },
  focus: { label: 'Concentrar fuego', zh: '集中火力', fireRate: 1.55 }
};

export const SHOP_ITEMS = [
  { id: 'armor50', title: 'Casco / Blindaje +50', desc: 'Refuerza el blindaje táctico al máximo', cost: 350, repeatable: true },
  { id: 'mp18', title: 'Subfusil MP-18 + Munición', desc: 'Desbloquea o mejora el MP-18 [4] (+15% daño)', cost: 550, repeatable: true },
  { id: 'molotov2', title: 'Cócteles Molotov (+2)', desc: 'Fuego continuo contra infantería y orugas', cost: 300, repeatable: true },
  { id: 'mortar1', title: 'Apoyo de Mortero (+1)', desc: 'Salva aliada [B] sobre coordenadas del puente', cost: 650, repeatable: true },
  { id: 'pack', title: 'Suministros Completos', desc: 'Salud +50, munición llena, +2 granadas y +2 vendajes', cost: 250, repeatable: true }
];

export const MEDALS = [
  { id: 'first_blood', title: '守桥哨兵 · Centinela', desc: 'Abate a tu primer atacante' },
  { id: 'headshot5', title: '神射手 · Tiro Preciso', desc: 'Logra 5 tiros a la cabeza' },
  { id: 'dadao_parry', title: '大刀壮士 · Escuadrón Dadao', desc: 'Desvía o remata un asalto con Dadao' },
  { id: 'tank_hunter', title: '摧毁装甲 · Cazatanques', desc: 'Destruye la Tanqueta Tipo 94 Te-Ke' },
  { id: 'wanping_hero', title: '卢沟忠魂 · Héroe de Wanping', desc: 'Defiende Lugouqiao hasta el repliegue de julio de 1937' },
  { id: 'pingxingguan_victor', title: '平型关大捷 · León de Shanxi', desc: 'Emboscada victoriosa en el Paso de Pingxingguan (sep 1937)' },
  { id: 'sihang_hero', title: '四行壮士 · 800 Héroes', desc: 'Resiste y completa la Batalla de Shanghái (Almacén Sihang)' },
  { id: 'hundred_regiments', title: '百团大战 · Cien Regimientos', desc: 'Sabotea la línea ferroviaria Zhengtai (ago 1940)' },
  { id: 'china_liberated', title: '抗战胜利 · Liberación 1945', desc: 'Completa toda la Campaña Histórica 1937–1945 hasta la victoria' },
  { id: 'survivor_w5', title: '百折不挠 · Resistencia', desc: 'Alcanza la Oleada 5 en Supervivencia' },
  { id: 'grenade_return', title: '反手一击 · Devolución Mortal', desc: 'Devuelve una granada Tipo 97 enemiga con [E]' },
  { id: 'combat_medic', title: '战地救护 · Médico de Trinchera', desc: 'Reanima a un compañero herido del escuadrón con [E]' },
  { id: 'bayonet_charge', title: '刺刀见红 · Bayoneta Calada', desc: 'Abate a un enemigo con estocada rápida de bayoneta [F]' }
];

export const COMMANDER_PORTRAITS = [
  { id: 'ji_xingwen', name: 'CORONEL JI XINGWEN (吉星文)', unit: '219.º Regimiento · 29.º Ejército', accent: '#596b4d', badge: '29军' },
  { id: 'jin_zhenzhong', name: 'MAYOR JIN ZHENZHONG (金振中)', unit: 'Batallón Defensor de Lugouqiao', accent: '#5d6c52', badge: '宛平' },
  { id: 'dadao_captain', name: 'ESCUADRÓN DADAO (大刀队)', unit: 'Vanguardia Nocturna · 37.ª División', accent: '#7c3424', badge: '大刀' },
  { id: 'qin_dechun', name: 'GRAL. QIN DECHUN · TONG LINGE', unit: 'Defensa de Beiping y Nanyuan', accent: '#56644c', badge: '忠魂' },
  { id: 'lin_biao', name: '115.ª DIVISIÓN · 8.º EJÉRCITO', unit: 'Paso de Pingxingguan · Shanxi', accent: '#4a5a68', badge: '八路' },
  { id: 'xie_jinyuan', name: 'TTE. COR. XIE JINYUAN (谢晋元)', unit: '88.ª Div. · «800 Héroes» de Sihang', accent: '#5c6648', badge: '八百' },
  { id: 'li_zongren', name: 'GRAL. LI ZONGREN (李宗仁)', unit: '5.ª Zona de Guerra · Gran Canal', accent: '#635c44', badge: '台儿庄' },
  { id: 'peng_dehuai', name: 'GRAL. PENG DEHUAI (彭德怀)', unit: 'Ofensiva de los Cien Regimientos', accent: '#465664', badge: '百团' },
  { id: 'xue_yue', name: 'GRAL. XUE YUE (薛岳)', unit: '9.ª Zona de Guerra · Changsha', accent: '#4f5d47', badge: '天炉' },
  { id: 'wang_yaowu', name: 'GRAL. WANG YAOWU · LIBERACIÓN', unit: 'Hunan Occidental · Victoria 1945', accent: '#7a2b20', badge: '胜利' }
];

export const CHAPTER_ATMOSPHERE = [
  { skyTop: 0x060b18, skyHor: 0x141d34, fog: 0x0d1424, moon: 0xc8d6ff, fogDens: 0.0046, glow: 0x1b2742, wet: false, gradeTint: 0xaec4ec, gradeSat: 0.94 }, // 0 Lugouqiao
  { skyTop: 0x121528, skyHor: 0x3c2c38, fog: 0x16192b, moon: 0xd8dcff, fogDens: 0.0052, glow: 0x523224, wet: false, gradeTint: 0xd4c2d8, gradeSat: 0.98 }, // 1 Wanping
  { skyTop: 0x040914, skyHor: 0x0e1828, fog: 0x080f1c, moon: 0x9eb8ec, fogDens: 0.0062, glow: 0x14223a, wet: true,  gradeTint: 0x9ab8e4, gradeSat: 0.88 }, // 2 Railway night rain
  { skyTop: 0x1d1118, skyHor: 0x5c2b22, fog: 0x26171d, moon: 0xffc2a8, fogDens: 0.0050, glow: 0x7a321c, wet: false, gradeTint: 0xf4bfa4, gradeSat: 1.02 }, // 3 Nanyuan
  { skyTop: 0x252a36, skyHor: 0x786248, fog: 0x3a3228, moon: 0xffe4b8, fogDens: 0.0044, glow: 0x8c6838, wet: false, gradeTint: 0xf0d6ae, gradeSat: 0.96 }, // 4 Pingxingguan Shanxi
  { skyTop: 0x0c0910, skyHor: 0x6b2218, fog: 0x241212, moon: 0xffb080, fogDens: 0.0052, glow: 0x9e3418, wet: false, gradeTint: 0xffb89a, gradeSat: 1.06 }, // 5 Shanghai Sihang
  { skyTop: 0x2c3b4c, skyHor: 0x9c7b52, fog: 0x4a3d30, moon: 0xffe3b0, fogDens: 0.0040, glow: 0xc98c44, wet: false, gradeTint: 0xf5d6a8, gradeSat: 1.04 }, // 6 Taierzhuang
  { skyTop: 0x0a101a, skyHor: 0x342420, fog: 0x18151c, moon: 0xffc89a, fogDens: 0.0048, glow: 0xa43a1a, wet: false, gradeTint: 0xebbca2, gradeSat: 0.95 }, // 7 Zhengtai 100 Regiments
  { skyTop: 0x0b161c, skyHor: 0x263b3e, fog: 0x162428, moon: 0xb8d4dc, fogDens: 0.0064, glow: 0x2a4d4c, wet: true,  gradeTint: 0xa6cfd2, gradeSat: 0.86 }, // 8 Changsha rain
  { skyTop: 0x182644, skyHor: 0xd48546, fog: 0x3c2c26, moon: 0xffe6b8, fogDens: 0.0038, glow: 0xf09a44, wet: false, gradeTint: 0xffe0aa, gradeSat: 1.12 }  // 9 Victory 1945
];

export const WAVES = [5, 7, 8, 10];
export const CHAPTER_TITLES = [
  '7 JUL 1937 · Lugouqiao: El pretexto del soldado perdido',
  '8 JUL 1937 · Bombardeo de Wanping (Almenas)',
  '9 JUL 1937 · Contraataque en el Puente Ferroviario',
  '28 JUL 1937 · Ruptura de la tregua y Nanyuan',
  '25 SEP 1937 · Pingxingguan: Emboscada en Shanxi',
  'OCT 1937 · Shanghái: Calles en ruinas y Almacén Sihang',
  'ABR 1938 · Tai\'erzhuang: Primera Gran Victoria',
  'AGO 1940 · Cien Regimientos: Línea Ferroviaria Zhengtai',
  '1941–1942 · Changsha: La Trampa de Fuego (Tianlu)',
  '1945 · Hunan Occidental: Contraofensiva y Victoria Final'
];

export const TACTICAL_BRIEFINGS = [
  {
    opCode: 'OPERACIÓN LUGOUQIAO · ACTO I',
    date: '7 DE JULIO DE 1937 · 23:40',
    location: 'PUENTE DE MARCO POLO, BEIPING',
    unit: '219.º REGIMIENTO · 29.º EJÉRCITO',
    theater: 'bridge',
    title: 'EXPEDIENTE · 7 DE JULIO DE 1937 (LUGOUQIAO)',
    caption: 'Maniobras japonesas junto al extremo oeste de Lugouqiao. El coronel Ji Xingwen ordena bloquear la calzada e impedir el registro armado de Wanping.',
    objectives: ['Contener el primer asalto sobre la calzada', 'Resistir en las barricadas de Wanping']
  },
  {
    opCode: 'OPERACIÓN WANPING · ACTO II',
    date: '8 DE JULIO DE 1937 · 04:50',
    location: 'PUERTA Y ALMENAS DE WANPING',
    unit: 'BATALLÓN DEL MAYOR JIN ZHENZHONG',
    theater: 'bridge',
    title: 'EXPEDIENTE · 8 DE JULIO DE 1937 (ALMENAS)',
    caption: 'La artillería del coronel Mutaguchi golpea Wanping al alba. Sube por la rampa sureste a las almenas de piedra y silencia el nido de ametralladora en el puente.',
    objectives: ['Subir a las almenas superiores de Wanping', 'Destruir el nido de ametralladora enemigo', 'Abatir la oleada japonesa del amanecer']
  },
  {
    opCode: 'OPERACIÓN DADAO · ACTO III',
    date: '9 DE JULIO DE 1937 · 01:15',
    location: 'PUENTE FERROVIARIO NORTE, YONGDING',
    unit: 'ESCUADRÓN DE DADAO (大刀队)',
    theater: 'bridge',
    title: 'EXPEDIENTE · 9 DE JULIO DE 1937 (PUENTE FERROVIARIO)',
    caption: 'Tormenta nocturna y bengalas sobre el Yongding. Infiltrados nipones avanzan por el puente ferroviario paralelo: sabotea su depósito en las vías [E] y carga con el Dadao.',
    objectives: ['Rechazar la infiltración en las vías del norte', 'Volar el depósito de munición ferroviario [E]', 'Liderar el contraataque nocturno del Dadao']
  },
  {
    opCode: 'OPERACIÓN NANYUAN · ACTO IV',
    date: '28 DE JULIO DE 1937 · 06:10',
    location: 'EXTREMO OESTE Y MURALLA DE WANPING',
    unit: 'RETAGUARDIA DE BEIPING · 29.º EJÉRCITO',
    theater: 'bridge',
    title: 'EXPEDIENTE · 28 DE JULIO DE 1937 (NANYUAN)',
    caption: 'Japón rompe la tregua trayendo divisiones de Manchuria con blindados Tipo 94 Te-Ke. Sostén la última línea tras el sacrificio de los generales Tong Linge y Zhao Dengyu.',
    objectives: ['Contener la ofensiva general de Manchuria', 'Destruir la Tanqueta Tipo 94 Te-Ke y cubrir Beiping']
  },
  {
    opCode: 'OPERACIÓN PINGXINGGUAN · ACTO V',
    date: '25 DE SEPTIEMBRE DE 1937',
    location: 'PASO MONTAÑOSO DE PINGXINGGUAN, SHANXI',
    unit: 'FRENTE UNIDO · 115.ª DIVISIÓN DEL 8.º EJÉRCITO',
    theater: 'pingxingguan',
    title: 'EXPEDIENTE · PINGXINGGUAN 1937 (EMBOSCADA)',
    caption: 'En el desfiladero bajo la Gran Muralla interior, una columna de suministros de la 5.ª División nipona cae en la emboscada china: primera gran victoria táctica del Frente Unido.',
    objectives: ['Despejar la vanguardia japonesa en el desfiladero', 'Sabotear ambos camiones imperiales Tipo 94 [E]', 'Destruir el nido de ametralladora en la cresta oeste']
  },
  {
    opCode: 'OPERACIÓN SIHANG · ACTO VI',
    date: '27–30 DE OCTUBRE DE 1937',
    location: 'ORILLA DEL RÍO SUZHOU, SHANGHÁI',
    unit: '88.ª DIVISIÓN · 524.º REGIMIENTO («800 HÉROES»)',
    theater: 'shanghai',
    title: 'EXPEDIENTE · SHANGHÁI 1937 (ALMACÉN SIHANG)',
    caption: 'El teniente coronel Xie Jinyuan atrinchera a los «800 Héroes» tras el tranvía calcinado y los muros de Sihang para cubrir la retirada del ejército y las fábricas hacia el interior.',
    objectives: ['Despejar el bulevar frente al almacén', 'Destruir el nido de ametralladora nipón', 'Sabotear el cañón de asedio de 75 mm [E]', 'Rechazar el asalto final acorazado']
  },
  {
    opCode: 'OPERACIÓN GRAN CANAL · ACTO VII',
    date: 'MARZO–ABRIL DE 1938',
    location: 'CIUDAD AMURALLADA DE TAI\'ERZHUANG',
    unit: '5.ª ZONA DE GUERRA · GRAL. LI ZONGREN',
    theater: 'taierzhuang',
    title: 'EXPEDIENTE · TAI\'ERZHUANG 1938 (PRIMERA GRAN VICTORIA)',
    caption: 'Los ejércitos chinos cercan a las divisiones imperiales entre las casas patio de ladrillo de Shandong. Destruye sus dos polvorines [E] y asegura el Gran Canal.',
    objectives: ['Romper el cerco japonés en las callejuelas', 'Sabotear ambos depósitos de munición [E]', 'Sostener la plaza del Gran Canal hasta el triunfo']
  },
  {
    opCode: 'OPERACIÓN CIEN REGIMIENTOS · ACTO VIII',
    date: 'AGOSTO–DICIEMBRE DE 1940',
    location: 'LÍNEA FERROVIARIA ZHENGTAI, SHANXI',
    unit: 'OFENSIVA DE LOS CIEN REGIMIENTOS · GRAL. PENG DEHUAI',
    theater: 'shanxi_rail',
    title: 'EXPEDIENTE · LÍNEA ZHENGTAI 1940 (SABOTAJE FÉRREO)',
    caption: 'Más de cien regimientos golpean simultáneamente ferrocarriles, puentes y fortines japoneses en el norte de China. Neutraliza el fortín cilíndrico y dinamita las vías [E].',
    objectives: ['Neutralizar el nido del fortín ferroviario', 'Volar desvío férreo y vagón de munición [E]', 'Aplastar la columna de socorro imperial']
  },
  {
    opCode: 'OPERACIÓN TIANLU · ACTO IX',
    date: '1941–1942',
    location: 'TRINCHERAS DEL RÍO MILUO, CHANGSHA',
    unit: '9.ª ZONA DE GUERRA · GRAL. XUE YUE',
    theater: 'changsha',
    title: 'EXPEDIENTE · CHANGSHA (TRAMPA DE FUEGO)',
    caption: 'El general Xue Yue atrae al enemigo al «Círculo de la Muerte» bajo lluvia monzónica para aniquilar su ofensiva hacia el corazón chino de Chongqing.',
    objectives: ['Eliminar la vanguardia imperial en las trincheras', 'Sabotear la batería de morteros enemigos [E]', 'Cerrar la trampa de Changsha manteniendo la línea']
  },
  {
    opCode: 'OPERACIÓN VICTORIA · ACTO X',
    date: 'ABRIL–OCTUBRE DE 1945',
    location: 'PASO DE HUNAN OCCIDENTAL · PLAZA FINAL',
    unit: 'CONTRAOFENSIVA NACIONAL · LIBERACIÓN DE CHINA',
    theater: 'victory1945',
    title: 'EXPEDIENTE · HUNAN 1945 (EXPULSIÓN Y VICTORIA)',
    caption: 'Tras ocho años de resistencia inquebrantable, el Ejército Chino lanza la gran contraofensiva final. Rompe las últimas casamatas japonesas e iza la bandera bajo el Arco de la Victoria.',
    objectives: ['Asaltar la última línea fortificada japonesa', 'Demoler el búnker de mando imperial [E]', 'Destruir el último blindado Tipo 94', 'Izar la Bandera de la Victoria de 1945 [E]']
  }
];

export const CAMPAIGN_MISSIONS = [
  {
    id: 0, theater: 'bridge', mapNodeIdx: 0, spawnStart: [34, 0],
    storyStart: ['CRÓNICA · 7 JUL 1937 · 22:40', 'Durante maniobras nocturnas, el mayor japonés Ichiki Kiyonao alega la desaparición del soldado Shimura Kikujiro y exige registrar Wanping. El coronel Ji Xingwen (219.º Reg., 29.º Ejército) cierra el puente.'],
    storyMid: ['CRÓNICA · 23:40 · EL PRETEXTO', 'Shimura regresó ileso a su compañía tras ~20 minutos, pero el mando del Ejército de Guarnición de China mantuvo el ultimátum y abrió fuego sobre Lugouqiao.'],
    phases: [
      {
        id: 'lq_p1', type: 'clear_sector', label: 'Rechazar la columna de Ichiki en la calzada', spawn: { count: 5, roles: ['rifleman', 'rifleman', 'charger', 'rifleman', 'rifleman'] }, squad: [[36, 3.2], [29, -2.1]],
        intro: ['CORONEL JI XINGWEN (吉星文)', '¡El batallón de Ichiki abre fuego sin respetar las negociaciones! ¡29.º Ejército, defiendan cada losa de Lugouqiao!']
      },
      {
        id: 'lq_p2', type: 'hold_timer', label: 'Sostener las barricadas de Wanping (16 s)', dur: 16, spawn: { count: 4, roles: ['rifleman', 'charger', 'rifleman', 'officer'] }, squad: [[32, 3.0], [26, -2.0]],
        intro: ['MAYOR JIN ZHENZHONG (金振中)', '¡Inteligencia confirma que Shimura ya volvió sano a sus filas, pero siguen atacando! ¡Aguanten la puerta oeste!']
      }
    ]
  },
  {
    id: 1, theater: 'bridge', mapNodeIdx: 0, spawnStart: [58, 1.5],
    storyStart: ['CRÓNICA · 8 JUL 1937 · 04:50', 'El coronel Renya Mutaguchi ordena el bombardeo con piezas Tipo 38 de 75 mm sobre Wanping. El mayor Jin Zhenzhong resulta herido dos veces, pero sigue dirigiendo el fuego.'],
    storyMid: ['CRÓNICA · ALMENAS DE WANPING', 'Pese a la superioridad artillera japonesa, los defensores en uniforme gris-azul del 29.º Ejército conservan la cabeza de puente al alba.'],
    phases: [
      {
        id: 'wp_p1', type: 'reach_zone', label: 'Subir por la rampa a las almenas de Wanping', target: { id: 'wp_ramp', type: 'waypoint', x: 70.5, y: WANPING_TOP, z: 3.2, radius: 3.5, label: 'ALMENAS WANPING' },
        spawn: { count: 3, roles: ['rifleman', 'mortar', 'rifleman'] }, squad: [[41, 3.5], [31, -2.1]],
        intro: ['MAYOR JIN ZHENZHONG (金振中)', '¡Los obuses golpean la puerta! Sube por la rampa de piedra hasta las almenas superiores (◆) para ganar altura de tiro.']
      },
      {
        id: 'wp_p2', type: 'destroy_nest', label: 'Destruir el nido de ametralladora en el puente', target: { id: 'wp_mg', type: 'mg_nest', x: -8, y: DECK_TOP, z: 1.5, hp: 150, label: 'NIDO MG PUENTE' },
        spawn: { count: 4, roles: ['rifleman', 'sniper', 'charger', 'mortar'] }, squad: [[36, 3.2], [26, -2.1]],
        intro: ['OBSERVADOR DE WANPING', '¡Fuego cruzado desde la calzada! Silencia el nido de ametralladora japonés con fuego concentrado, granadas o mortero [B].']
      },
      {
        id: 'wp_p3', type: 'clear_sector', label: 'Abatir el asalto de infantería al alba', spawn: { count: 5, roles: ['rifleman', 'charger', 'sniper', 'officer', 'rifleman'] }, squad: [[32, 3.2], [24, -2.0]],
        intro: ['PUESTO DE MANDO · WANPING', '¡El mayor Jin Zhenzhong sigue en pie pese a sus heridas! Limpien los últimos asaltantes de la orilla oeste.']
      }
    ]
  },
  {
    id: 2, theater: 'bridge', mapNodeIdx: 0, spawnStart: [46, -12.5],
    storyStart: ['CRÓNICA · 9 JUL 1937', 'Bajo una tormenta nocturna, el legendario Escuadrón de Dadao (大刀队) lanza un contraataque relámpago sobre el puente ferroviario.'],
    storyMid: ['CRÓNICA · PUENTE FERROVIARIO', 'Armados con fusiles, granadas de palo y pesados sables dadao, recuperan temporalmente el extremo occidental bajo el aguacero.'],
    phases: [
      {
        id: 'rb_p1', type: 'clear_sector', label: 'Rechazar infiltrados en el Puente Ferroviario', spawn: { count: 5, lane: 'rail', roles: ['rifleman', 'charger', 'grenadier', 'charger', 'rifleman'] }, squad: [[36, -12.8], [26, -2.1]],
        intro: ['CAPITÁN DEL ESCUADRÓN DADAO', '¡Se infiltran por las vías del norte bajo la tormenta! Despeja la pasarela ferroviaria antes de cruzar.']
      },
      {
        id: 'rb_p2', type: 'sabotage', label: 'Volar depósito avanzado en las vías [E]', target: { id: 'rb_ammo', type: 'sabotage', x: -26, y: DECK_TOP, z: -13.1, label: 'DEPÓSITO VÍAS' },
        spawn: { count: 4, lane: 'rail', roles: ['charger', 'rifleman', 'grenadier', 'sniper'] }, squad: [[14, -12.5], [18, -2.1]],
        intro: ['VANGUARDIA DEL 29.º EJÉRCITO', '¡Han apilado munición al final del puente de hierro! Avanza por las vías y planta las cargas explosivas [E].']
      },
      {
        id: 'rb_p3', type: 'clear_sector', label: 'Contraataque nocturno del Escuadrón Dadao', spawn: { count: 5, roles: ['charger', 'officer', 'charger', 'grenadier', 'rifleman'] }, squad: [[12, 2.5], [10, -2.1]],
        intro: ['¡A LA CARGA! · 大刀队', '¡Alistad el Dadao [3] y Molotov [X]! Rechacen el contraataque enemigo hasta la otra orilla del Yongding.']
      }
    ]
  },
  {
    id: 3, theater: 'bridge', mapNodeIdx: 0, spawnStart: [34, 0],
    storyStart: ['CRÓNICA · 28 JUL 1937', 'Rotas las falsas treguas, divisiones japonesas y blindados ligeros asaltan Beiping. Cubre el repliegue antes de que la guerra se extienda por toda China.'],
    storyMid: ['CRÓNICA · REPLIEGUE DEL NORTE', 'Beiping y Tianjin caen a finales de julio tras el sacrificio de los generales Tong Linge y Zhao Dengyu, pero la resistencia continúa por todo el país.'],
    phases: [
      {
        id: 'ny_p1', type: 'clear_sector', label: 'Contener la ofensiva general de Manchuria', spawn: { count: 6, roles: ['rifleman', 'charger', 'machinegunner', 'grenadier', 'sniper', 'officer'] }, squad: [[34, 3.0], [26, -2.0]],
        intro: ['GENERAL QIN DECHUN (秦德纯)', '¡Japón rompió la tregua con refuerzos de Manchuria y Corea! ¡Mantengan el puente mientras evacuamos Beiping!']
      },
      {
        id: 'ny_p2', type: 'hold_boss', label: 'Destruir la Tanqueta Tipo 94 y cubrir Beiping', spawn: { count: 5, roles: ['rifleman', 'charger', 'grenadier', 'officer', 'sniper'], tankette: true }, squad: [[28, 3.2], [22, -2.2]],
        intro: ['RADIO DE CAMPAÑA · NANYUAN', '¡Tong Linge y Zhao Dengyu han caído en Nanyuan! ¡Destruye esa Tanqueta Tipo 94 Te-Ke para cubrir la retirada hacia el sur!']
      }
    ]
  },
  {
    id: 4, theater: 'pingxingguan', mapNodeIdx: 1, spawnStart: [44, 0],
    storyStart: ['CRÓNICA · 25 SEP 1937 · PINGXINGGUAN (SHANXI)', 'Bajo lluvia helada, la 115.ª División del 8.º Ejército de Ruta (Lin Biao y Nie Rongzhen) embosca en la garganta de Qiaogou a la columna logística de la 5.ª División japonesa de Itagaki.'],
    storyMid: ['CRÓNICA · VICTORIA EN SHANXI', 'Más de 100 camiones destruidos y cientos de bajas niponas: la primera victoria táctica del Frente Unido chino rompe el aura de invencibilidad invasora.'],
    phases: [
      {
        id: 'px_p1', type: 'clear_sector', label: 'Emboscar la vanguardia japonesa en el desfiladero', spawn: { count: 6, roles: ['rifleman', 'charger', 'rifleman', 'grenadier', 'charger', 'officer'] }, squad: [[36, 4.5], [32, -4.5]],
        intro: ['MANDO DE LA 115.ª DIVISIÓN', '¡Fuego desde las alturas de la Gran Muralla! Eliminen a la escolta atrapada en el fondo del paso de Pingxingguan.']
      },
      {
        id: 'px_p2', type: 'sabotage_dual', label: 'Sabotear el convoy de camiones Tipo 94 [E]',
        targets: [
          { id: 'px_truck1', type: 'sabotage', x: -14, y: DECK_TOP, z: -4.2, label: 'CAMIÓN NORTE' },
          { id: 'px_truck2', type: 'sabotage', x: -28, y: DECK_TOP, z: 4.5, label: 'CAMIÓN SUR' }
        ],
        spawn: { count: 5, roles: ['rifleman', 'charger', 'sniper', 'grenadier', 'officer'] }, squad: [[12, 5.0], [10, -5.0]],
        intro: ['ESCUADRÓN DE ASALTO · SHANXI', '¡Sus camiones de municiones bloquean la garganta! Acércate y vuela los dos transportes Tipo 94 [E].']
      },
      {
        id: 'px_p3', type: 'destroy_nest', label: 'Destruir el nido de ametralladora en la cresta', target: { id: 'px_mg', type: 'mg_nest', x: -34, y: DECK_TOP, z: -2.0, hp: 165, label: 'NIDO CRESTA' },
        spawn: { count: 4, roles: ['rifleman', 'charger', 'mortar', 'officer'] }, squad: [[0, 4.0], [-2, -4.0]],
        intro: ['OBSERVADOR EN LA ATALAYA', '¡Un nido pesado cubre la salida oeste del paso! Destrúyelo para sellar la victoria de Pingxingguan.']
      }
    ]
  },
  {
    id: 5, theater: 'shanghai', mapNodeIdx: 2, spawnStart: [46, 0],
    storyStart: ['CRÓNICA · 26–30 OCT 1937 · ALMACÉN SIHANG (SHANGHÁI)', 'Equipados con cascos M35, unos 420 soldados del 524.º Reg. de la 88.ª División —los «800 Héroes» de Xie Jinyuan— resisten frente al río Suzhou para cubrir la retirada de Shanghái.'],
    storyMid: ['CRÓNICA · LA BANDERA DE YANG HUIMIN', 'La noche del 28 de octubre la joven guía Yang Huimin cruzó a nado el río Suzhou llevando la bandera nacional, izada al alba sobre Sihang ante miles de civiles.'],
    phases: [
      {
        id: 'sh_p1', type: 'clear_sector', label: 'Despejar el bulevar inicial de avanzadillas', spawn: { count: 6, roles: ['rifleman', 'charger', 'machinegunner', 'sniper', 'rifleman', 'grenadier'] }, squad: [[40, 4], [36, -4]],
        intro: ['TENIENTE CORONEL XIE JINYUAN', '¡Aseguren el bulevar frente al Almacén Sihang! Eliminen a la vanguardia japonesa antes de su bombardeo.']
      },
      {
        id: 'sh_p2', type: 'destroy_nest', label: 'Destruir el nido de ametralladora nipón', spawn: { count: 4, roles: ['rifleman', 'charger', 'grenadier', 'officer'] },
        target: { id: 'sh_mg', type: 'mg_nest', x: -4, y: DECK_TOP, z: -3, hp: 160, label: 'NIDO MG' }, squad: [[28, 3.5], [24, -3.5]],
        intro: ['OBSERVADOR · SIHANG', '¡Una ametralladora pesada bloquea el cruce! Acribíllala con fusil, granadas o cócteles Molotov [X].']
      },
      {
        id: 'sh_p3', type: 'sabotage', label: 'Plantar explosivos [E] en el cañón de 75 mm', spawn: { count: 4, roles: ['rifleman', 'charger', 'sniper', 'officer'] },
        target: { id: 'sh_cannon', type: 'sabotage', x: -24, y: DECK_TOP, z: 4.5, hp: 100, label: 'CAÑÓN 75mm' }, squad: [[10, 4], [8, -4]],
        intro: ['ESCUADRÓN DE DEMOLICIÓN', '¡Silencien ese cañón de asedio! Acércate a la pieza marcada ◆ y pulsa [E] para plantar las cargas.']
      },
      {
        id: 'sh_p4', type: 'hold_boss', label: 'Repeler el asalto final y destruir la tanqueta', spawn: { count: 5, roles: ['rifleman', 'charger', 'machinegunner', 'officer', 'rifleman'], tankette: true }, squad: [[22, 4], [18, -4]],
        intro: ['MANDO DEL 524.º REGIMIENTO', '¡Cargas colocadas! La división nipona lanza su blindado contra Sihang. ¡Aguanten la línea!']
      }
    ]
  },
  {
    id: 6, theater: 'taierzhuang', mapNodeIdx: 3, spawnStart: [46, 0],
    storyStart: ['CRÓNICA · MAR–ABR 1938 · TAI\'ERZHUANG (GRAN CANAL)', 'Las fuerzas chinas del Gral. Li Zongren y Sun Lianzhong cercan a elementos de la 5.ª y 10.ª Divisiones imperiales japonesas en feroces combates casa por casa.'],
    storyMid: ['CRÓNICA · PRIMERA GRAN VICTORIA', 'Más de 10 000 bajas japonesas rompen el mito de su invencibilidad y alientan la resistencia en toda China.'],
    phases: [
      {
        id: 'tz_p1', type: 'clear_sector', label: 'Romper el cerco en las callejuelas de Tai\'erzhuang', spawn: { count: 6, roles: ['rifleman', 'charger', 'machinegunner', 'officer', 'charger', 'grenadier'] }, squad: [[38, 4.5], [34, -4.5]],
        intro: ['GENERAL LI ZONGREN (李宗仁)', '¡No daremos un paso atrás en el Gran Canal! Abran paso a través de los muros en ruinas.']
      },
      {
        id: 'tz_p2', type: 'sabotage_dual', label: 'Sabotear ambos depósitos de artillería [E]', spawn: { count: 5, roles: ['rifleman', 'sniper', 'charger', 'mortar', 'officer'] },
        targets: [
          { id: 'tz_a', type: 'sabotage', x: -14, y: DECK_TOP, z: -7.5, label: 'DEPÓSITO NORTE' },
          { id: 'tz_b', type: 'sabotage', x: -28, y: DECK_TOP, z: 7.5, label: 'DEPÓSITO SUR' }
        ],
        squad: [[14, 5], [12, -5]],
        intro: ['CAPITÁN CHI FENGCHENG', '¡Vuelen sus dos polvorines [E] en los callejones norte y sur para cortar toda munición enemiga!']
      },
      {
        id: 'tz_p3', type: 'hold_timer', label: 'Asegurar la plaza del Gran Canal (18 s)', dur: 18, spawn: { count: 4, roles: ['rifleman', 'charger', 'grenadier', 'officer'] }, squad: [[20, 4], [20, -4]],
        intro: ['VOZ DE LA VICTORIA · 1938', '¡Nuestros flancos cierran la pinza sobre Tai\'erzhuang! Sostengan la plaza durante la ofensiva final.']
      }
    ]
  },
  {
    id: 7, theater: 'shanxi_rail', mapNodeIdx: 4, spawnStart: [46, 0],
    storyStart: ['CRÓNICA · 20 AGO 1940 · OFENSIVA DE LOS CIEN REGIMIENTOS', '105 regimientos del 8.º Ejército de Ruta coordinados por el Gral. Peng Dehuai golpean simultáneamente el ferrocarril Zhengtai, minas de Jingxing y fortines de ladrillo en Shanxi.'],
    storyMid: ['CRÓNICA · RUPTURA DEL BLOQUEO', 'Más de 470 km de vías férreas, puentes y guarniciones fueron destruidos, paralizando la logística japonesa en el norte de China.'],
    phases: [
      {
        id: 'hr_p1', type: 'destroy_nest', label: 'Neutralizar el nido del fortín ferroviario', target: { id: 'hr_mg', type: 'mg_nest', x: -6, y: DECK_TOP, z: -3.5, hp: 170, label: 'FORTÍN VÍA' },
        spawn: { count: 5, roles: ['rifleman', 'charger', 'sniper', 'grenadier', 'officer'] }, squad: [[36, 4.2], [32, -4.2]],
        intro: ['GENERAL PENG DEHUAI (彭德怀)', '¡Comienza la Ofensiva de los Cien Regimientos! Silencia el nido del fortín para acercarte a la vía Zhengtai.']
      },
      {
        id: 'hr_p2', type: 'sabotage_dual', label: 'Volar desvío férreo y vagón de munición [E]',
        targets: [
          { id: 'hr_rail1', type: 'sabotage', x: -24, y: DECK_TOP, z: 0.0, label: 'DESVÍO ZHENGTAI' },
          { id: 'hr_rail2', type: 'sabotage', x: -35, y: DECK_TOP, z: -5.5, label: 'VAGÓN MUNICIÓN' }
        ],
        spawn: { count: 5, roles: ['rifleman', 'charger', 'mortar', 'grenadier', 'officer'] }, squad: [[10, 4.5], [8, -4.5]],
        intro: ['ZAPADORES · SHANXI', '¡Corten el ferrocarril! Planta cargas [E] en el desvío central y en el vagón de municiones imperial.']
      },
      {
        id: 'hr_p3', type: 'clear_sector', label: 'Aplastar la columna de socorro imperial', spawn: { count: 6, roles: ['rifleman', 'machinegunner', 'grenadier', 'sniper', 'officer', 'charger'] }, squad: [[0, 4.0], [-4, -4.0]],
        intro: ['VANGUARDIA DEL NORTE', '¡Refuerzos nipones acuden junto al fortín en llamas! Acaben con la columna antes de replegarse.']
      }
    ]
  },
  {
    id: 8, theater: 'changsha', mapNodeIdx: 5, spawnStart: [44, 0],
    storyStart: ['CRÓNICA · DIC 1941 – ENE 1942 · TERCERA BATALLA DE CHANGSHA', 'El general Xue Yue aplica la táctica Tianlu («Trampa de Fuego») atrayendo al 11.º Ejército japonés al valle fangoso del río Miluo y cortando sus suministros.'],
    storyMid: ['CRÓNICA · PRIMERA GRAN VICTORIA ALIADA TRAS PEARL HARBOR', 'Aislados entre trincheras inundadas y fuego cruzado, los invasores sufren más de 50 000 bajas y retroceden derrotados.'],
    phases: [
      {
        id: 'cs_p1', type: 'clear_sector', label: 'Abatir la vanguardia en las trincheras de Miluo', spawn: { count: 7, roles: ['rifleman', 'charger', 'sniper', 'machinegunner', 'grenadier', 'charger', 'officer'] }, squad: [[36, 4.5], [32, -4.5]],
        intro: ['GENERAL XUE YUE (薛岳)', '¡Atraigan sus columnas hacia el río Miluo y golpeen sin tregua desde las trincheras!']
      },
      {
        id: 'cs_p2', type: 'sabotage', label: 'Inutilizar la batería de morteros enemigos [E]', spawn: { count: 5, roles: ['mortar', 'rifleman', 'charger', 'sniper', 'officer'] },
        target: { id: 'cs_mortar', type: 'sabotage', x: -24, y: DECK_TOP, z: -4.5, label: 'BATERÍA MORTEROS' }, squad: [[12, 4.5], [10, -4.5]],
        intro: ['OBSERVADOR · 9.ª ZONA DE GUERRA', '¡Localizada la batería de morteros japonesa! Filtra por la trinchera norte y plántale cargas [E].']
      },
      {
        id: 'cs_p3', type: 'hold_timer', label: 'Cerrar la Trampa de Fuego bajo la lluvia (20 s)', dur: 20, spawn: { count: 5, roles: ['rifleman', 'charger', 'grenadier', 'officer', 'sniper'] }, squad: [[18, 4.5], [16, -4.5]],
        intro: ['MANDO DE CHANGSHA', '¡El cerco Tianlu se ha cerrado! Sostengan las barricadas mientras las divisiones aliadas destruyen la retirada nipona.']
      }
    ]
  },
  {
    id: 9, theater: 'victory1945', mapNodeIdx: 6, spawnStart: [46, 0],
    storyStart: ['CRÓNICA · ABR–OCT 1945 · HUNAN OCCIDENTAL (ZHIJIANG)', 'Tras ocho años de resistencia total y más de 20 millones de víctimas, el Ejército Chino derrota la última ofensiva nipona en Hunan Occidental y avanza hacia la liberación.'],
    storyMid: ['CRÓNICA · 10 DE OCTUBRE DE 1945 · PALACIO TAIHEDIAN (BEIPING)', 'Las fuerzas invasoras se rinden en todos los teatros; el 10 de octubre de 1945 se firma oficialmente la capitulación del norte de China en la Ciudad Prohibida.'],
    phases: [
      {
        id: 'vc_p1', type: 'clear_sector', label: 'Asaltar la última línea fortificada japonesa', spawn: { count: 7, roles: ['rifleman', 'charger', 'sniper', 'machinegunner', 'mortar', 'charger', 'officer'] }, squad: [[34, 4.5], [32, -4.5]],
        intro: ['ALTO MANDO · CONTRAOFENSIVA 1945', '¡Por cada caído desde el 7 de julio de 1937! ¡Avancen por el paso y rompan sus últimas defensas!']
      },
      {
        id: 'vc_p2', type: 'sabotage', label: 'Demoler el búnker de mando imperial [E]', spawn: { count: 5, roles: ['rifleman', 'officer', 'grenadier', 'sniper', 'charger'] },
        target: { id: 'vic_bunk', type: 'sabotage', x: -16, y: DECK_TOP, z: 5.0, label: 'BÚNKER MANDO' }, squad: [[8, 4.5], [6, -4.5]],
        intro: ['VANGUARDIA DEL EJÉRCITO CHINO', '¡Ese búnker dirige la última guarnición del paso! Ábrete paso y vuela el puesto de mando [E].']
      },
      {
        id: 'vc_p3', type: 'hold_boss', label: 'Destruir el último blindado enemigo en la plaza', spawn: { count: 5, roles: ['rifleman', 'charger', 'grenadier', 'officer', 'sniper'], tankette: true }, squad: [[2, 4.5], [-2, -4.5]],
        intro: ['ESCUADRÓN DE LIBERACIÓN', '¡Su último blindado intenta cubrir la huida! ¡Destruye la tanqueta y limpia la plaza!']
      },
      {
        id: 'vc_p4', type: 'raise_flag', label: 'Izar la Bandera de la Victoria de 1945 [E]', spawn: { count: 0, roles: [] },
        target: { id: 'vic_flag', type: 'flag', x: -38, y: DECK_TOP, z: 0, label: 'BANDERA 1945' }, squad: [[-26, 4], [-26, -4]],
        intro: ['VICTORIA DE 1945 · 抗战胜利', '¡El invasor ha sido derrotado y expulsado de China! Acércate al mástil bajo el Arco Paifang y pulsa [E] para izar la bandera.']
      }
    ]
  }
];

export const WAVE_RADIOS = [
  ['CORONEL JI XINGWEN (吉星文)', 'Los japoneses alegan que falta el soldado Shimura y exigen entrar en Wanping. ¡No cedan el puente!'],
  ['MAYOR JIN ZHENZHONG (金振中)', '¡El coronel Mutaguchi bombardea Wanping! ¡Sube a las almenas por la rampa y destruye su nido de ametralladora!'],
  ['CAPITÁN DEL ESCUADRÓN DADAO (大刀队)', '¡Noche del 9 de julio! Avancen por el puente ferroviario norte, vuelen su depósito [E] y alisten el Dadao [3].'],
  ['GENERAL QIN DECHUN (秦德纯)', '¡28 de julio! Japón rompió la tregua con divisiones de Manchuria. ¡Destruyan la tanqueta y cubran Beiping!'],
  ['115.ª DIVISIÓN · PINGXINGGUAN', '¡Emboscada en Shanxi! Golpeen la columna nipona en el desfiladero y vuelen sus camiones Tipo 94 [E].'],
  ['TTE. CORONEL XIE JINYUAN (谢晋元)', '¡Los 800 Héroes defienden el Almacén Sihang ante Shanghái! Destruyan el nido de ametralladora y el cañón de 75 mm.'],
  ['GENERAL LI ZONGREN (李宗仁)', '¡Batalla de Tai\'erzhuang! Cierren el cerco sobre las callejuelas y vuelen sus depósitos de munición [E].'],
  ['GENERAL PENG DEHUAI (彭德怀)', '¡Ofensiva de los Cien Regimientos! Neutralicen el fortín de Zhengtai y dinamiten las vías férreas [E].'],
  ['GENERAL XUE YUE (薛岳)', '¡Defensa de Changsha! Bajo la lluvia del río Miluo, destruyan su batería de morteros [E] y cierren el cerco Tianlu.'],
  ['MANDO DE LA CONTRAOFENSIVA (1945)', '¡Ofensiva final en Hunan Occidental! Demuelan el último búnker enemigo y alcen la bandera de la liberación.']
];
export const MID_WAVE_RADIOS = [
  ['INTELIGENCIA · 29.º EJÉRCITO', '¡Informe confirmado! El soldado Shimura ya apareció sano y salvo en su unidad, ¡pero el mando japonés ataca igualmente!'],
  ['PUESTO DE MANDO · WANPING', '¡El mayor Jin Zhenzhong ha sido herido en el parapeto norte, pero sigue dirigiendo el fuego! ¡Resistan!'],
  ['ESCUADRÓN DADAO · VANGUARDIA', '¡Combate en el puente ferroviario paralelo! Coordinad el fuego del escuadrón [T] y cuidado con granaderos Tipo 97.'],
  ['RADIO DE CAMPAÑA · NANYUAN', '¡Los generales Tong Linge (佟麟阁) y Zhao Dengyu (赵登禹) han caído heroicamente en Nanyuan! ¡Último esfuerzo por sus compañeros!'],
  ['RADIO · PASO DE PINGXINGGUAN', '¡La 5.ª División imperial ha quedado cortada en la garganta de Shanxi! ¡Completen la destrucción del convoy!'],
  ['RADIO · ORILLA DEL SUZHOU', '¡La ciudad entera observa la resistencia de Sihang! Sigan combatiendo en el bulevar entre las ruinas.'],
  ['RADIO · GRAN CANAL', '¡Las líneas japonesas flaquean! Cada calle recuperada acerca la primera gran victoria de la guerra.'],
  ['RADIO · LÍNEA ZHENGTAI', '¡Puentes y rieles cortados en todo Shanxi! Las guarniciones invasoras quedan aisladas sin relevos.'],
  ['RADIO · 9.ª ZONA DE GUERRA', '¡El enemigo queda atrapado sin suministros en Changsha! Mantengan el fuego hasta completar el cerco.'],
  ['RADIO NACIONAL · BEIPING Y CHONGQING', '¡Las divisiones invasoras se rinden y retroceden en todos los frentes! ¡El fin de los ocho años de guerra está aquí!']
];
export const WAVE_BANNERS = [
  ['第一幕 · 借口失踪', 'CAPÍTULO 1 · 7 JUL 1937 · LUGOUQIAO'],
  ['第二幕 · 炮击宛平', 'CAPÍTULO 2 · 8 JUL 1937 · ALMENAS DE WANPING'],
  ['第三幕 · 铁桥夜袭', 'CAPÍTULO 3 · 9 JUL 1937 · PUENTE FERROVIARIO'],
  ['第四幕 · 南苑血战', 'CAPÍTULO 4 · 28 JUL 1937 · NANYUAN'],
  ['第五幕 · 平型关大捷', 'CAPÍTULO 5 · 25 SEP 1937 · PINGXINGGUAN'],
  ['第六幕 · 四行仓库', 'CAPÍTULO 6 · OCT 1937 · ALMACÉN SIHANG (SHANGHÁI)'],
  ['第七幕 · 台儿庄大捷', 'CAPÍTULO 7 · ABR 1938 · TAI\'ERZHUANG'],
  ['第八幕 · 百团大战', 'CAPÍTULO 8 · AGO 1940 · LÍNEA ZHENGTAI'],
  ['第九幕 · 长沙大捷', 'CAPÍTULO 9 · 1941–42 · CHANGSHA (TIANLU)'],
  ['第十幕 · 抗战胜利', 'CAPÍTULO 10 · 1945 · LIBERACIÓN Y VICTORIA FINAL']
];

export const CINE_SCRIPTS = {
  intro: {
    dur: 13.2,
    shots: [
      {
        t0: 0, t1: 4.4, fromPos: [-38, 12.5, -16], toPos: [-4, 9.8, -7.5], fromLook: [10, 7.8, 0], toLook: [18, 7.8, 0],
        tag: '7 DE JULIO DE 1937 · 22:40 · RÍO YONGDING',
        zh: '1937年7月7日 · 卢沟桥畔',
        sub: 'Noche de verano sobre el puente de Marco Polo. Tropas japonesas alegan que falta el soldado Shimura y exigen registrar la ciudad amurallada de Wanping.'
      },
      {
        t0: 4.4, t1: 8.8, fromPos: [64, 12.2, 4.5], toPos: [42, 8.8, 2.2], fromLook: [32, 7.6, -1.5], toLook: [28, 7.4, -1],
        tag: '219.º REGIMIENTO · 37.ª DIVISIÓN · 29.º EJÉRCITO',
        zh: '吉星文团长命令：寸土不让！',
        sub: 'El coronel Ji Xingwen rechaza el ultimátum. Los defensores chinos aseguran los sacos de arena frente a la puerta de Wanping.'
      },
      {
        t0: 8.8, t1: 13.2, fromPos: [14, 9.5, -1.8], toPos: [34, DECK_TOP + 1.7, 0], fromLook: [-35, DECK_TOP + 1.2, 0], toLook: [-35, DECK_TOP + 1.4, 0],
        tag: '23:40 · PRIMEROS DISPAROS · COMIENZA LA BATALLA',
        zh: '抗日战争全面爆发',
        sub: 'Suenan los primeros morteros en el extremo oeste del puente. ¡Toma posiciones y contén el asalto!',
        events: [{ at: 9.0, fn: (S) => S.hooks.spawnArtilleryBlast(-46, DECK_TOP, 1.2) }]
      }
    ]
  },
  ch1: {
    dur: 5.0,
    shots: [
      {
        t0: 0, t1: 5.0, fromPos: [6, 13.5, -8], toPos: [42, 11.8, -2.5], fromLook: [68, 10, 0], toLook: [72, 11.5, 2],
        tag: '8 DE JULIO DE 1937 · 04:50 · BOMBARDEO DE WANPING',
        zh: '炮击宛平城 · 金振中营长坚守阵地',
        sub: 'El coronel Mutaguchi ordena cañonear Wanping al alba. El mayor Jin Zhenzhong defiende el puente desde las almenas superiores.',
        events: [
          { at: 0.3, fn: (S) => S.hooks.spawnArtilleryBlast(14, DECK_TOP, 2.4) },
          { at: 2.0, fn: (S) => S.hooks.spawnArtilleryBlast(56, DECK_TOP + 2, -3.5) }
        ]
      }
    ]
  },
  ch2: {
    dur: 5.0,
    shots: [
      {
        t0: 0, t1: 5.0, fromPos: [42, 9.8, -14.0], toPos: [18, 9.0, -9.0], fromLook: [-28, 7.5, -13], toLook: [-38, 7.4, -12.5],
        tag: '9 DE JULIO DE 1937 · 01:15 · CONTRAATAQUE EN EL PUENTE FERROVIARIO',
        zh: '大刀队夜袭 · 夺回铁桥',
        sub: 'Bajo la lluvia nocturna, el Escuadrón de Dadao del 29.º Ejército irrumpe por las vías del puente ferroviario norte.',
        events: [{ at: 0.2, fn: (S) => S.hooks.spawnArtilleryBlast(-22, DECK_TOP, -11.5) }]
      }
    ]
  },
  ch3: {
    dur: 5.2,
    shots: [
      {
        t0: 0, t1: 5.2, fromPos: [-8, 14.5, -9], toPos: [22, 10.5, -4], fromLook: [45, 9, 0], toLook: [48, 9, 0],
        tag: '28 DE JULIO DE 1937 · 06:10 · LA RUPTURA DE LA TREGUA Y NANYUAN',
        zh: '佟麟阁、赵登禹将军殉国 · 最终防线',
        sub: 'Tras usar las negociaciones para traer divisiones desde Manchuria, Japón lanza el asalto total. ¡Resiste frente a la tanqueta Tipo 94 y cubre Beiping!',
        events: [
          { at: 0.2, fn: (S) => S.hooks.spawnArtilleryBlast(-10, DECK_TOP, 2.2) },
          { at: 2.2, fn: (S) => S.hooks.spawnArtilleryBlast(22, DECK_TOP, -2.8) }
        ]
      }
    ]
  },
  ch4: {
    dur: 5.0,
    shots: [
      {
        t0: 0, t1: 5.0, fromPos: [-36, 15.5, -9], toPos: [20, 12.5, 7], fromLook: [8, 11, -15], toLook: [0, 8, 0],
        tag: '25 DE SEPTIEMBRE DE 1937 · PASO DE PINGXINGGUAN (SHANXI)',
        zh: '平型关大捷 · 首战告捷',
        sub: 'Bajo la Gran Muralla interior en Shanxi, las tropas chinas tienden una emboscada decisiva a la columna japonesa.',
        events: [{ at: 0.8, fn: (S) => S.hooks.spawnArtilleryBlast(-16, DECK_TOP, -2.0) }]
      }
    ]
  },
  ch5: {
    dur: 5.2,
    shots: [
      {
        t0: 0, t1: 5.2, fromPos: [-32, 14.5, -9], toPos: [34, 12.8, 6], fromLook: [58, 13, 0], toLook: [60, 12, 0],
        tag: '27 DE OCTUBRE DE 1937 · RÍO SUZHOU, SHANGHÁI',
        zh: '四行仓库 · 八百壮士死守上海',
        sub: 'En la orilla del Suzhou, los «800 Héroes» fortifican el Almacén Sihang para proteger la retirada nacional hacia el interior.',
        events: [{ at: 0.6, fn: (S) => S.hooks.spawnArtilleryBlast(8, DECK_TOP, 4.0) }]
      }
    ]
  },
  ch6: {
    dur: 4.8,
    shots: [
      {
        t0: 0, t1: 4.8, fromPos: [-34, 13.5, 10], toPos: [28, 11.5, -5], fromLook: [0, 9, 0], toLook: [12, 8, 0],
        tag: 'MARZO–ABRIL DE 1938 · GRAN CANAL, SHANDONG',
        zh: '台儿庄大捷 · 民族之光',
        sub: 'Combates casa por casa en Tai\'erzhuang rompen por primera vez el mito de la invencibilidad del ejército imperial.',
        events: [{ at: 0.5, fn: (S) => S.hooks.spawnArtilleryBlast(-10, DECK_TOP, -4.0) }]
      }
    ]
  },
  ch7: {
    dur: 5.0,
    shots: [
      {
        t0: 0, t1: 5.0, fromPos: [30, 14.5, 9], toPos: [-10, 13.2, -6], fromLook: [-20, 12, -14], toLook: [-18, 8, 0],
        tag: 'AGOSTO DE 1940 · LÍNEA FERROVIARIA ZHENGTAI, SHANXI',
        zh: '百团大战 · 破袭正太铁路',
        sub: 'Cien regimientos lanzan un golpe masivo contra fortines, túneles y vías férreas japonesas en el norte de China.',
        events: [{ at: 0.7, fn: (S) => S.hooks.spawnArtilleryBlast(-24, DECK_TOP, 0) }]
      }
    ]
  },
  ch8: {
    dur: 5.0,
    shots: [
      {
        t0: 0, t1: 5.0, fromPos: [-30, 13.0, -9], toPos: [24, 11.5, 5], fromLook: [8, 8, 0], toLook: [16, 8, 0],
        tag: '1941–1942 · TRINCHERAS DEL RÍO MILUO, CHANGSHA',
        zh: '第三次长沙会战 · 天炉战法',
        sub: 'Bajo la lluvia monzónica, la estrategia Tianlu del general Xue Yue encierra a los invasores en el «Círculo de la Muerte».',
        events: [{ at: 0.8, fn: (S) => S.hooks.spawnArtilleryBlast(-12, DECK_TOP, 3.0) }]
      }
    ]
  },
  ch9: {
    dur: 5.4,
    shots: [
      {
        t0: 0, t1: 5.4, fromPos: [34, 15.0, -9], toPos: [-16, 13.2, -6], fromLook: [-38, 11, 0], toLook: [-38, 10, 0],
        tag: '1945 · HUNAN OCCIDENTAL · GRAN CONTRAOFENSIVA',
        zh: '1945年大反攻 · 还我河山',
        sub: 'Tras ocho años de sacrificio desde Lugouqiao, las fuerzas chinas rompen las últimas casamatas japonesas rumbo a la victoria.',
        events: [{ at: 0.6, fn: (S) => S.hooks.spawnArtilleryBlast(-6, DECK_TOP, 2.0) }]
      }
    ]
  },
  outro: {
    dur: 12.6,
    shots: [
      {
        t0: 0, t1: 4.2, fromPos: [28, 9.5, 0], toPos: [14, 13.5, -8], fromLook: [30, 9, 0], toLook: [10, 8, 0],
        tag: '1937–1944 · DE LUGOUQIAO A PINGXINGGUAN, SIHANG Y CHANGSHA',
        zh: '卢沟晓月 · 平型关 · 四行 · 台儿庄 · 长沙',
        sub: 'Desde Lugouqiao y Pingxingguan hasta Sihang, Tai\'erzhuang, los Cien Regimientos y Changsha, China sostuvo ocho años de guerra total.',
        events: [{ at: 0.5, fn: (S) => S.hooks.spawnArtilleryBlast(8, DECK_TOP, 3.0) }]
      },
      {
        t0: 4.2, t1: 8.4, fromPos: [14, 13.5, -8], toPos: [-8, 18, -12], fromLook: [-28, 10, 0], toLook: [-38, 11, 0],
        tag: '1945 · GRAN CONTRAOFENSIVA Y EXPULSIÓN DEL INVASOR',
        zh: '1945年大反攻 · 驱逐日寇',
        sub: 'En la primavera y el verano de 1945 las fuerzas chinas rompen las últimas líneas imperiales en Hunan y recuperan el territorio nacional.',
        events: [{ at: 4.6, fn: (S) => S.hooks.spawnArtilleryBlast(-20, DECK_TOP + 1, -2.5) }]
      },
      {
        t0: 8.4, t1: 12.6, fromPos: [-8, 18, -12], toPos: [-24, 22, -16], fromLook: [-38, 11, 0], toLook: [-38, 9, 0],
        tag: '2 DE SEPTIEMBRE – 10 DE OCTUBRE DE 1945 · RENDICIÓN INCONDICIONAL',
        zh: '抗战胜利 · 中华光复',
        sub: 'Japón capituló en 1945 y firmó su rendición oficial en Beiping el 10 de octubre de 1945. La bandera china volvió a ondear sobre toda la nación.',
        events: [{ at: 8.5, fn: (S) => { S.scene.background.setHex(0x2b2430); S.scene.fog.color.setHex(0x2b2430); S.moonLight.color.setHex(0xffe0b2); } }]
      }
    ]
  }
};
