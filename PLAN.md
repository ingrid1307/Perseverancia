# Plan: Paisaje de Marte con Vite + Three.js

## Contexto
Crear un paisaje marciano cinematográfico (dunas, rocas, cielo caramelo con polvo, sol de tarde con sombras suaves, Fobos y Deimos) que el usuario ve en vivo en el navegador de Cursor. Debe verse algo en menos de 2 minutos tras aprobar, y luego se mejora con un ciclo de verificación automática (`npm run check`).

## Hallazgos del entorno (read-only)
- La carpeta `C:\Users\ingri\OneDrive\Documentos\IA` NO está vacía (tiene `Aprendizaje`, `Camin Wellness`, `Neural`). El proyecto irá en una subcarpeta nueva: `marte/`.
- **Node.js y npm NO están instalados** (ni en PATH ni en rutas típicas). `winget` sí existe.
- Chrome existe en `C:\Program Files\Google\Chrome\Application\chrome.exe` (se usará con Playwright `channel`/`executablePath`, sin descargar navegadores).

## Pasos

### 0. Instalar Node (requiere tu aprobación)
`winget install OpenJS.NodeJS.LTS`, luego reabrir el shell/refrescar PATH. Es el único cambio al sistema fuera de la carpeta del proyecto.

### 1. Esqueleto rápido (objetivo: visible en <2 min)
- Crear `marte/` con `package.json`, `index.html`, `vite.config.js` (`server.host: true`, puerto 5173), `src/main.js`.
- Dependencias: `vite`, `three`; dev: `playwright-core` (sin descarga de navegadores).
- `npm install` y arrancar `npm run dev` en segundo plano de inmediato; darte la URL `http://localhost:5173` para Cursor.
- Primera versión de `main.js`: terreno de dunas (PlaneGeometry con ruido simplex/fbm propio, sin dependencias), cielo con gradiente caramelo, luz direccional cálida baja, niebla de polvo, cámara con leve movimiento.

### 2. Mejoras (tras la primera captura)
- **Dunas**: heightmap con crestas (ruido asimétrico tipo barján), color por pendiente/altura (ocres, óxido) en shader o vertex colors.
- **Rocas**: `InstancedMesh` de icosaedros deformados con ruido, escalas/rotaciones aleatorias, sembradas según pendiente.
- **Cielo**: shader en esfera grande: gradiente caramelo→durazno en horizonte, halo del sol, bandas de polvo.
- **Sol**: `DirectionalLight` cálida (~#ffb066), ángulo bajo, `PCFSoftShadowMap` con `shadow.radius`/mapa 2048 para sombras suaves; disco solar con glow (sprite) más azulado alrededor, como en Marte.
- **Lunas**: Fobos (mayor, irregular) y Deimos (pequeña) como esferas deformadas con textura procedural, visibles en el cielo; posición/tamaño distintos.
- **Polvo**: `Points` con deriva lenta + `FogExp2` cálida.
- **Postproceso** (EffectComposer): bloom suave, viñeta, tone mapping ACES, grano leve.

### 3. `npm run check` (`scripts/check.mjs`)
- Levanta vite (o usa el dev server ya activo en 5173; si no responde, lo arranca y lo cierra al final).
- `playwright-core` `chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--use-angle=swiftshader'/`--enable-unsafe-swiftshader` si no hay GPU] })`.
- Abre la página, espera a que la escena marque `window.__ready = true`, guarda `captures/check.png` (1280×720), y registra `console` (error/warning), `pageerror` y `requestfailed`.
- Imprime la lista de errores y sale con código ≠ 0 si hay errores.

### 4. Ciclo de revisión (máx. 3 rondas)
Tras cada mejora grande: `npm run check` → leer la captura con Read → corregir lo que falte o se vea mal. Listo cuando: 0 errores de consola Y la captura muestra dunas, rocas, cielo caramelo con polvo, sol con luz cálida/sombras suaves y las dos lunas. Si tras 3 rondas algo falta, lo reporto explícitamente.

## Archivos críticos
`marte/package.json`, `marte/index.html`, `marte/vite.config.js`, `marte/src/main.js` (+ módulos `terrain.js`, `sky.js`, `moons.js` si crece), `marte/scripts/check.mjs`, `marte/captures/check.png`.

## Verificación
1. `npm run dev` responde en `http://localhost:5173` (comprobar con una petición HTTP).
2. `npm run check` termina con 0 errores y genera la captura.
3. Revisión visual de la captura contra la lista de elementos pedidos.
4. Tú confirmas en vivo en el navegador de Cursor.

## Riesgos
- Sin GPU en headless: se usa SwiftShader (más lento, pero válido para la captura); las sombras/postproceso pueden verse algo distintos que en tu GPU.
- Si winget falla instalando Node, te pediré instalarlo manualmente desde nodejs.org.
