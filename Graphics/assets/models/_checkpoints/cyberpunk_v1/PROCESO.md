# Torre Cyberpunk: proceso y checkpoint v1

Estado: **aceptable, faltan detalles menores** (el usuario los indicará).
Fecha del checkpoint: 2026-11-28.

## Qué hay en esta carpeta

| Carpeta / archivo | Contenido |
|---|---|
| `models/CYBERPUNK_BAKED.obj` | Modelo final: 960 vértices, 1,404 triángulos, 2,808 `vt`, 6 `vn` (una por dirección). Sin MTL. |
| `models/CYBERPUNK_LOWRES.obj/.mtl` | Versión de colores planos: 3,927 vértices, 5,792 triángulos, 15 materiales. |
| `textures/cyberpunk_baked.png` | Textura horneada 2048×2048 (8 px por bloque), ~1 MB. |
| `textures/cyberpunk_atlas.png` | Atlas original del GLB (1024×1024, tiles de 16 px, 64×64 tiles). |
| `shaders/fs_baked.glsl` | Fragment shader: lee la textura tal cual. Va con `vs_color_texture.glsl`. |
| `demos/07_cyberpunk_textured.*` | Demo que carga el modelo horneado, con zoom/órbita/pan. |
| `demos/04_parse_obj.ts`, `06_parse_obj_mtl.ts` | Copias de las demos modificadas (controles de cámara en 04; entrada `CYBERPUNK_LOWRES` en 06). |
| `bake_intermediates.npz` | Datos para retomar sin repetir los cálculos pesados (ver abajo). |
| `tile_to_pack_texture.json` | Qué tile del atlas se sustituyó por qué textura del pack 8x8 (37 tiles). |

Los archivos vivos están en `assets/models`, `assets/textures`, `assets/shaders` y `10_3D`. Esta carpeta es solo una copia.

## Comparación final

| | Original GLB | BAKED |
|---|---|---|
| Triángulos | 457,970 | 1,404 |
| Vértices | 915,940 (≈98,000 soldados) | 960 |
| Peso en disco | 47.4 MB | 131 KB + 1.05 MB (textura) |

## Cómo se llegó aquí (resumen del proceso)

Origen: `C:\Users\artur\Downloads\Cyberpunk-bloxelizer.glb` (63 chunks, 1 atlas 1024×1024). Todo se hizo en Blender con Python.

1. **Primer intento (descartado):** unir chunks, agrupar vértices en una cuadrícula (vertex clustering) y pintar un color plano por cara. Dejó las caras deformadas ("medio texturizado"). La causa NO eran los cuads: el archivo ya era de triángulos.
2. **Culling de lo no visible:** para cada triángulo se lanzan hasta 20 rayos hacia afuera (esfera de 96 direcciones). Si ninguno escapa, la cara es interior y se descarta. De 457,970 triángulos quedan ~85,500 visibles.
   - **Lección:** las caras de tiles transparentes/vidrio NO deben bloquear los rayos (un tile es "opaco" si todos sus píxeles tienen alfa > 0.99). Si bloquean, se pierde todo lo que hay detrás de las ventanas.
3. **Malla simple:** voxelizar lo visible a bloques de 1 unidad, rellenar el exterior con flood-fill, subir a una cuadrícula de 2 unidades (celda ocupada si alguna de sus 8 sub-celdas lo está), y fusionar caras coplanares (greedy meshing) **sin importar el color**. Resultado: 702 rectángulos = 1,404 triángulos.
4. **Textura horneada:** cada rectángulo recibe una región del atlas (8 px por bloque, borde de 1 px, empaquetado en estantes en 2048×2048). Cada píxel se obtiene lanzando un rayo contra el modelo original completo desde el plano del rectángulo hacia adentro; se lee el tile y el píxel exacto de la cara golpeada. Si el texel es casi transparente (alfa ≤ 0.05) el rayo continúa. Sin golpe: gris oscuro (0.12, 0.12, 0.14).
   - **Lección:** el primer horneado por celdas voxel mostraba bloques rojos y azules que no existen en el exterior del original (se les asignaba el tile de una pieza vecina dentro de la misma celda). El rayo por píxel lo corrige.
5. **Pack 8x8 del usuario** (`C:\Users\artur\Downloads\8x8`): el atlas del modelo no tiene nombres de bloques, así que cada tile se emparejó con la textura del pack más parecida (error cuadrático con color premultiplicado, redimensionado a 8×8). Solo se sustituye si el emparejamiento es mutuo y claramente mejor que el segundo; si no, se conserva el tile del modelo. 37 tiles sustituidos (ver JSON). Los pares se revisaron visualmente.
6. **Normales:** `CYBERPUNK_BAKED.obj` se editó con un script que calcula la normal de cada triángulo, la ajusta a uno de 6 ejes y escribe `f v/vt/vn`. El shader actual aún no las usa.

7. **Corrección de zonas negras / sin textura (posterior al checkpoint inicial):** la malla gruesa (celdas de 2 unidades) sobresale del modelo real en algunos bordes, por ejemplo una tira en x = 38.5 cuando el modelo termina en x = 37.6. Los rayos de esos píxeles no golpeaban nada y quedaban en el gris casi negro de fondo: 17 % de los píxeles en total y ~34 % en las caras de arriba y abajo. Ahora, si el rayo no golpea, se busca el punto más cercano de la superficie original (`BVHTree.find_nearest`) y se copia su textura. Quedan sin color 2,019 de 1,521,664 píxeles (0.13 %). Revisado en el navegador desde las 4 esquinas, arriba y abajo. El PNG de esta carpeta ya incluye la corrección.

8. **Nombres exactos con el pack vanilla (reemplaza el emparejamiento por parecido del paso 5):** con las texturas vanilla 16×16 (`Downloads\InventivetalentDev minecraft-assets 26.3 assets-minecraft_textures\block`) cada tile visible del atlas coincide pixel por pixel (error 0 a 0.000004) con un bloque vanilla. El emparejamiento anterior por parecido tenía errores (por ejemplo el tile más usado, `cobbled_deepslate`, se había tomado por `gray_concrete_powder`). Ahora 93 tiles se sustituyen por la textura del mismo nombre del pack 8x8, sin ambigüedades; 19 tiles que no son bloques vanilla (azalea, dripleaf, etc.) conservan la del modelo. Ver `tile_to_pack_texture.json`. Pasos: volcar vanilla y pack a `.npz` con PIL (frames de animación como `nombre#i`, filas de abajo hacia arriba), comparar con distancia sobre color premultiplicado.
9. **Relleno de píxeles sin golpe (reemplaza el relleno del paso 7):** copiar la superficie más cercana producía rayas café (usaba tiles de repisas finas vistas de canto, como `exposed_copper_bulb_lit_powered` o `campfire_log`). Ahora los píxeles sin golpe (17.5 %, bordes donde la malla gruesa sobresale) se rellenan con el patrón del tile más común, `cobbled_deepslate` (tile 2151), del pack 8x8. Revisado desde arriba, abajo y costados.

## Parámetros clave

- Cuadrícula fina: 1 unidad; malla gruesa: 2 unidades; 8 píxeles por bloque; atlas de 2048 de ancho.
- Escalado final del modelo: 10 unidades de alto, base en y = 0, centrado en x/z, eje Y arriba.
- Orientación de los tiles sobre cada cara: "arriba" de la textura = arriba del mundo en las caras laterales; en las tapas, derecha = +X.

## `bake_intermediates.npz`

`quads` (a, s, k, i0, j0, i1, j1: eje, signo, capa y rango de cada rectángulo en la malla gruesa), `atlas_pos` (esquina de cada rectángulo en la textura), `atlas_size`, `px_per_block`, `grid_base` (desplazamiento de la cuadrícula), `opaque_tile`, `visible_faces` (máscara de caras visibles del GLB), `atlas8_model` y `atlas8_with_pack` (atlas a 8 px por tile, sin y con las sustituciones del pack).

Para repetir el horneado hace falta importar de nuevo el GLB en Blender; con `visible_faces` se evita repetir los ~30 s de rayos de visibilidad.

## Pendiente

- Detalles visuales menores señalados por el usuario (por definir).
- Iluminación: el OBJ ya tiene normales, falta un shader con luz (tomar como base `11_Lighting/06_light_textures.ts`).
- Cargar el modelo una sola vez y reutilizar el VAO para muchas torres (`obj_loader.ts` expande a 3 vértices por triángulo).

## Skill para repetir todo esto

El proceso completo quedo como skill de usuario: `C:\Users\artur\.claude\skills\mcstructToOBJ\`
(`SKILL.md` = procedimiento, `reference.md` = documentacion muy detallada, `scripts/` = pipeline ejecutable en Blender,
`web/` = shader y demo). Los scripts se probaron desde cero con el GLB original y producen un OBJ identico al aceptado.
