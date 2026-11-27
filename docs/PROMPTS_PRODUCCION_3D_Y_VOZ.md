# Pack Maestro de Producción 3D, Blender + RigidBody y Voz en Español — *MarcoPolo1937*

Este documento contiene el **Prompt Maestro** y los **prompts modulares** listos para copiar y pegar en **Tripo AI**, **Meshy 3D**, **Blender** (esqueletos, animaciones, escenas y físicas *RigidBody*) y herramientas de **voz en español** (ElevenLabs / Edge-TTS / OpenAI TTS) para mejorar **MarcoPolo1937**.

El motor del juego (`src/anim.js`, `src/physics.js`, `src/voice.js`) ya está preparado para detectar automáticamente cualquier nuevo `.glb` con esqueleto (`Skeleton` + `AnimationMixer`), escenas cinemáticas bakeadas desde Blender y locuciones `.mp3`/`.ogg` registradas en `assets/gflow/manifest.lock.json` — manteniendo respaldo automático si algún archivo aún no se generó.

---

## 1. Prompt Maestro Todo-en-Uno (para asistentes o flujo completo)

```text
Actúa como Director de Arte Técnico 3D, Rigger en Blender y Diseñador Narrativo para "MarcoPolo1937" (FPS histórico en Three.js ambientado en China durante la Guerra de Resistencia 1937–1945, compatible con WebGL sin bundler).

OBJETIVO:
Elevar la calidad visual, anatómica y cinematográfica del proyecto usando:
1) Tripo AI / Meshy 3D para generar mallas base limpias con textura PBR (Albedo, Roughness, Normal).
2) Blender para retopología/limpieza, rigging humanoide compatible con Mixamo, empaquetado de clips de animación NLA, escenas modulares destructibles con física RigidBody bakeada a keyframes y exportación a .glb optimizado.
3) Locución histórica en español (tono documental épico y sobrio) sincronizada con las cinemáticas de los 10 capítulos, Intro y Epílogo.

CONVENCIONES TÉCNICAS OBLIGATORIAS PARA THREE.JS / GLTF:
- Escala real: 1 unidad = 1 metro (soldados ~1.75 m de alto; origen [0,0,0] en la planta de los pies).
- Ejes glTF: +Y arriba, +Z frente (personajes mirando hacia +Z en pose A simétrica), escala aplicada (1,1,1).
- Presupuesto de polígonos: Soldados 6k–12k tris; Armas 1.ª persona 3k–7k tris; Tanqueta/Cañón 10k–18k tris; Props 500–2k tris.
- Texturas PBR: máximo 1024x1024 para armas en 1.ª persona y 512x512 para enemigos/props.
- Nombres estándar de clips de animación en el GLB:
  Personajes: Idle, Walk, Run, Aim, Fire, Reload, Hit, Death
  Armas FPS: Idle, Fire, Reload, Equip
- Formato de salida: .glb binario con texturas embebidas (opcionalmente comprimido con gltf-transform meshopt).

ENTREGABLES ESPERADOS:
Para cada activo solicitado, entrégame: (a) prompt exacto para Tripo/Meshy sin base ni poses asimétricas, (b) jerarquía de huesos/objetos y clips en Blender, (c) configuración RigidBody si aplica y (d) ruta final en assets/gflow/manifest.lock.json.
```

---

## 2. Prompts para Tripo AI / Meshy 3D

> **Regla de oro para personajes en Tripo/Meshy:** pedir siempre **A-pose simétrica**, **sin peana/base**, **sin arma pegada a las manos** (las armas van en `.glb` aparte para poder animarlas y soltarlas con física *RigidBody* al morir).

### 2.1 Soldados y Enemigos (para auto-rigging)

- **Soldado Chino del 29.º Ejército (`soldado_chino_rig`):**
  > `Full-body 3D character model of a 1937 Chinese Nationalist 29th Army infantry soldier in symmetrical A-pose, arms angled 45 degrees downward, hands open empty, standing straight on flat ground with no pedestal or base. Wearing weathered olive-khaki cotton tunic, puttees wrapped around calves, cloth peaked cap with Nationalist sun badge, leather waist belt with Mauser ammo pouches, and empty canvas scabbard strapped diagonally across back. Clean game-ready quad-friendly topology, matte PBR fabric and leather textures, realistic proportions 1.75m tall, neutral studio lighting.`

- **Defensor de Sihang con Casco M35 (`soldado_sihang_m35`):**
  > `Full-body 3D character model of a 1937 Chinese 88th Division defender from Sihang Warehouse in symmetrical A-pose, empty open hands, no base or stand. Wearing German-style M35 steel helmet with subtle battle scratches, khaki Nationalist field uniform, leather Y-straps, ammo pouches, puttees and ankle boots. Clean PBR materials, realistic proportions, game-ready character asset.`

- **Soldado de Infantería Japonés (`soldado_japones_rig`):**
  > `Full-body 3D character model of a 1937 Imperial Japanese Army rifleman in symmetrical A-pose, empty open hands, no base. Wearing mustard-khaki wool field uniform, Type 90 steel helmet with star emblem and fabric cover, leather belt with Type 38 ammo boxes, canvas backpack with rolled blanket, and leg puttees. Game-ready PBR textures, neutral lighting.`

- **Oficial Japonés con Quepis (`oficial_japones_rig`):**
  > `Full-body 3D character model of a 1937 Imperial Japanese Army officer in symmetrical A-pose, empty open hands, no weapon attached, no pedestal. Wearing tailored olive-brown officer tunic, peaked military cap with chinstrap, Sam Browne leather cross-belt, tall polished leather riding boots, and empty scabbard ring at left hip. Game-ready PBR materials.`

- **Morterista / Especialista Japonés (`morterista_rig`):**
  > `Full-body 3D character model of a 1937 Imperial Japanese mortar specialist in symmetrical A-pose, empty hands, no base. Wearing khaki field uniform, Type 90 helmet, heavy canvas radio/ammunition backpack with folded whip antenna and mortar shell pouches on chest. Game-ready PBR textures.`

### 2.2 Armas en 1.ª Persona y Drops (objetos rígidos y partes móviles)

> **Consejo en Meshy/Tripo:** genera las armas de lado o en 3/4 limpio sobre fondo neutro. Luego en Blender separa el **cargador**, el **cerrojo** y la **culata** en nodos hijos para animar `Fire` y `Reload`.

- **Fusil Chiang Kai-shek / Zhongzheng (`fusil_chiang_fps`):**
  > `Highly detailed 3D weapon model of a 1937 Chinese Chiang Kai-shek (Zhongzheng) 7.92mm bolt-action rifle (Mauser Standardmodell), dark oiled walnut wood stock, blued gunmetal barrel, straight bolt handle, iron tangent rear sight, bayonet lug, clean hard-surface topology, realistic PBR wood grain and worn steel textures, isolated without stand.`

- **Pistola Mauser C96 (`mauser_c96_fps`):**
  > `Highly detailed 3D weapon model of a classic Mauser C96 Broomhandle semi-automatic pistol with grooved walnut grip, fixed 10-round box magazine in front of trigger guard, blued steel receiver and barrel, ring hammer, clean game-ready PBR textures.`

- **Subfusil Bergmann MP-18 (`mp18_fps`):**
  > `Highly detailed 3D weapon model of a 1937 Chinese-contract Bergmann MP-18 submachine gun, full walnut rifle stock, cylindrical perforated barrel cooling jacket, side-mounted Trommelmagazin snail drum magazine on the left side, clean hard-surface PBR metal and wood textures.`

- **Espada Dadao del 29.º Ejército (`dadao_fps`):**
  > `Highly detailed 3D weapon model of a traditional Chinese 29th Army Dadao broadsword, heavy wide curved single-edged forged steel blade with clipped tip, S-shaped iron handguard, cord-wrapped two-handed grip with ring pommel and tattered red silk ribbon tied to the pommel ring, authentic battle-worn PBR steel texture.`

### 2.3 Vehículos y Artillería

- **Tanqueta Tipo 94 TK (`tanqueta_tipo94`):**
  > `Game-ready 3D military vehicle model of a 1937 Imperial Japanese Type 94 TK light tankette, riveted olive-drab steel hull, small cylindrical machine-gun turret on top, bogie road wheels and continuous track assemblies, driver visor slit, weathered mud and scratched paint PBR textures, no ground plane.`

- **Cañón de Infantería Tipo 92 de 70 mm (`canon_tipo92`):**
  > `Game-ready 3D artillery piece model of a 1937 Japanese Type 92 70mm battalion howitzer, short stubby barrel, angled riveted gun shield, split trail legs, spoked steel-rimmed wheels, weathered olive-drab gunmetal PBR texture, no ground plane.`

---

## 3. Pipeline en Blender (Esqueletos, Animaciones y RigidBody)

### 3.1 Flujo para Soldados con Esqueleto (`Skeleton` + `AnimationMixer`)
1. Importar el `.glb` de Tripo/Meshy en Blender (`File -> Import -> glTF 2.0`).
2. Centrar pies en `(0, 0, 0)`, mirar hacia **`-Y` en Blender** (que al exportar glTF con `+Y Up` queda mirando hacia `+Z` en Three.js) y aplicar transformaciones (`Ctrl + A -> All Transforms`).
3. **Auto-Rigging:**
   - Opción A (rápida): Exportar FBX a **Mixamo** (`mixamo.com`), aplicar auto-rigger y descargar los clips `Idle`, `Walking`, `Running`, `Rifle Aiming Idle`, `Firing Rifle`, `Reloading`, `Hit Reaction`, `Dying` (`Without Skin` salvo el primero).
   - Opción B (Blender): Usar **Rigify** o **AccuRIG** y asignar pesos automáticos (`Ctrl + P -> With Automatic Weights`).
4. Renombrar cada *Action* exactamente como:
   `Idle`, `Walk`, `Run`, `Aim`, `Fire`, `Reload`, `Hit`, `Death` y enviarlas al **NLA Editor** (*Push Down*) para que el exportador glTF incluya los 8 clips en un único `.glb`.
5. Exportar como `models/soldado_japones_rig.glb` o ejecutar el script incluido:
   ```bash
   blender --background escena.blend --python tools/blender/rig_and_bake.py -- --output models/soldado_japones_rig.glb --pack-nla
   ```

### 3.2 Escenas Cinemáticas y Destrucción RigidBody en Blender
Para las cinemáticas de derrumbe de la **Puerta de Wanping (Cap. 2/4)**, explosión del **Almacén Sihang (Cap. 6)** o voladura del **Puente Ferroviario (Cap. 8)**:
1. Modelar o fragmentar las piezas (ladrillos, vigas, sacos de arena, traviesas) usando el modificador *Cell Fracture* en Blender.
2. Asignar **Rigid Body** (`Active` a los escombros, `Passive` al suelo/muros).
3. Colocar un *Force Field* (explosión) en el frame clave (ej. frame `45`) y simular.
4. Ejecutar **Bake to Keyframes** (`Object -> Rigid Body -> Bake To Keyframes`) o usar `tools/blender/rig_and_bake.py --bake-rigidbody --frame-end 180` para convertir la física en curvas de animación ligeras.
5. Exportar la escena a `assets/gflow/scenes/wanping_collapse.glb` y registrarla en `assets/gflow/manifest.lock.json` bajo `"scenes": { "ch2": "./assets/gflow/scenes/wanping_collapse.glb" }`.

---

## 4. Guion y Prompts de Voz en Español (Cinemáticas 1937–1945)

> **Configuración recomendada en ElevenLabs / Edge-TTS / OpenAI TTS:**
> - **Voz recomendada (ElevenLabs):** Voz masculina madura, grave y serena en español neutro/castellano (*Narrador documental histórico*). *Stability: 0.55*, *Similarity: 0.78*, *Style: 0.30*.
> - **Edge-TTS gratuito (CLI):** `edge-tts --voice es-ES-AlvaroNeural --rate=-4% --text "..." --write-media assets/audio/voice/intro.mp3`
> - **Registro:** guardar en `assets/audio/voice/<clave>.mp3` y añadirlo en `assets/gflow/manifest.lock.json` bajo `"voices"`. Si algún archivo no existe aún, el juego usa automáticamente `window.speechSynthesis` en español como respaldo.

| Clave (`manifest.voices`) | Momento | Texto exacto en español para locución |
| --- | --- | --- |
| `intro` | Apertura (7 jul 1937) | «Noche del 7 de julio de 1937. Sobre las aguas del río Yongding, el antiguo puente de piedra de Lugouqiao guarda el acceso sur hacia Beiping. Con la excusa de un soldado desaparecido, las tropas japonesas exigen entrar en Wanping. El 219.º Regimiento del 29.º Ejército recibe una sola orden: ni un palmo de tierra será cedido.» |
| `ch1` | Cap. 1 · Lugouqiao | «Los primeros disparos rompen el silencio de la medianoche. Entre los leones de piedra del puente de Marco Polo, comienza la defensa que encenderá ocho años de resistencia nacional.» |
| `ch2` | Cap. 2 · Almenas de Wanping | «Amanece el 8 de julio. El bombardeo de artillería sacude las murallas de Wanping. Sube a las almenas con el mayor Jin Zhenzhong y mantén la línea bajo el fuego enemigo.» |
| `ch3` | Cap. 3 · Puente Ferroviario | «Madrugada del 9 de julio. Bajo la lluvia y la niebla, el Escuadrón de Dadao avanza por el puente ferroviario paralelo. El acero frío decide la noche.» |
| `ch4` | Cap. 4 · Defensa de Nanyuan | «28 de julio de 1937. Rotos los acuerdos, la columna blindada japonesa avanza hacia Beiping. Los generales Tong Linge y Zhao Dengyu resisten hasta el último aliento en Nanyuan.» |
| `ch5` | Cap. 5 · Pingxingguan | «25 de septiembre de 1937, garganta de Pingxingguan en Shanxi. El 115.º Regimiento del Octavo Ejército de Ruta espera en las crestas neblinosas para asestar la primera gran emboscada al invasor.» |
| `ch6` | Cap. 6 · Almacén Sihang | «27 de octubre de 1937, Shanghái. A orillas del río Suzhou, el coronel Xie Jinyuan y los Cuatrocientos Héroes defienden el Almacén Sihang ante los ojos del mundo entero.» |
| `ch7` | Cap. 7 · Tai'erzhuang | «Primavera de 1938 en Tai'erzhuang. Casa por casa y canal tras canal, el Quinto Teatro de Operaciones cierra el cerco para conquistar la primera gran victoria china de la guerra.» |
| `ch8` | Cap. 8 · Cien Regimientos | «Agosto de 1940. En la oscuridad de Shanxi, los zapadores sabotean los fortines y la vía férrea de Zhengtai durante la Ofensiva de los Cien Regimientos.» |
| `ch9` | Cap. 9 · Changsha | «1941 a 1942, trincheras anegadas de Changsha. Bajo lluvia incesante, el general Xue Yue rompe tres ofensivas consecutivas y detiene el avance japonés hacia el corazón de China.» |
| `ch10` | Cap. 10 · Victoria 1945 | «Verano de 1945 en Hunan Occidental. Tras ocho años de sacrificio inquebrantable, los búnkeres enemigos caen uno a uno. Iza la bandera de la victoria.» |
| `epilogue` | Epílogo Histórico | «Ocho años después del primer disparo en el puente de Marco Polo, la resistencia de toda la nación china alcanzó la victoria el 10 de octubre de 1945. Gloria eterna a quienes defendieron cada palmo de su tierra.» |

---

## 5. Especificación Técnica de Jerarquía, Nodos y Regeneración de Voz

### 5.1 Nombres de Huesos y Nodos Esperados por `src/anim.js` y `src/physics.js`
- **Personajes (compatible Mixamo / Rigify):** `Hips`, `Spine`, `Spine1`, `Head`, `LeftArm`, `LeftForeArm`, `RightArm`, `RightForeArm`, `LeftUpLeg`, `LeftLeg`, `RightUpLeg`, `RightLeg`. (`triggerBoneRagdoll` busca subcadenas `spine`, `head`, `arm`, `leg`, `thigh`).
- **Armas FPS con partes móviles separadas:** nodo raíz del arma + hijos `Bolt` (cerrojo), `Magazine` (cargador), `Trigger` (gatillo) y `Muzzle` (boca de cañón para alinear fogonazo y humo).
- **Tanqueta Tipo 94:** `Hull`, `Turret` (pivote centrado para rotación en Y), `Track_L`, `Track_R`.

### 5.2 Regeneración Automática del Doblaje Neural (`tools/voice/generate_voices.py`)
El repositorio incluye el generador automático con **Edge-TTS + FFmpeg**:
```bash
python tools/voice/generate_voices.py
```
- Extrae los textos reales de `CINE_SCRIPTS`, `WAVE_RADIOS` y `MID_WAVE_RADIOS` desde `src/config.js` más las 4 respuestas del escuadrón.
- Masteriza **15 pistas de narrador limpio** (`es-ES-AlvaroNeural`, 48 kbps mono) y **24 pistas con filtro de radio militar de campaña 1937** (`highpass=360Hz`, `lowpass=3100Hz`, compresor, 32 kbps mono).
- Actualiza automáticamente `assets/gflow/manifest.lock.json` bajo `"voices"`.

---

## 6. Mejoras de Iluminación PBR, Siluetas 1937 y Materiales (`src/textures.js`, `src/world.js`, `src/enemies.js`, `src/squad.js`)

Basado en buenas prácticas modernas de Three.js (IBL + PBR + lectura de siluetas históricas):
- **Image-Based Lighting (`PMREMGenerator` en `createBattlefieldEnvMap`):** el motor genera un *envMap* equirectangular procedural con contraste lunar frío en el cenit y resplandor cálido en el horizonte para dar reflejos reales sobre cascos, bayonetas, blindajes y armas sin depender de HDRIs externos.
- **Shader Fresnel Rim en `makeLiving`:** resalta el contorno de los personajes frente a la niebla nocturna (azul frío `0x8ec8ff` en defensores chinos, ámbar cálido `0xffb388` en tropas invasoras) más destello rojo al recibir impacto y micro-mapa normal de tejido (`clothNormal`) en uniformes.
- **Lectura histórica de siluetas (1937):**
  - **29.º Ejército (defensores):** bandoleras cruzadas en X sobre el pecho, cartucheras Mauser frontales, cantimplora, vaina dorsal de Dadao con cinta roja animada al viento (`红绸`) y casco M35 activado automáticamente en Shanghái / contraofensiva.
  - **Ejército Imperial Japonés:** casco Tipo 90 con ala y cubrenuca (*bōchōkin*), mochila rectangular con manta enrollada, arnés H + cartucheras Tipo 38, fusil Arisaka con bayoneta Tipo 30, granadas Tipo 97, antena flexible en morteristas, katana *Shin-Guntō* en oficiales y **Tanqueta Tipo 94** con blindaje remachado PBR, faros y ruedas giratorias.


