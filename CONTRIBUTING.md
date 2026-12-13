# Cómo contribuir a MusicTools

MusicTools es una colección de herramientas interactivas para aprender música, publicada como sitio estático en GitHub Pages. Esta guía explica cómo está organizado el repositorio y qué se espera de cada cambio.

## Principios

- **Sitio estático, sin build.** Todo es HTML, CSS y JavaScript plano. No hay empaquetadores, transpiladores ni dependencias de npm en tiempo de ejecución. Lo que está en `main` es exactamente lo que se publica.
- **Una herramienta, una carpeta.** Cada herramienta vive en su propia carpeta en la raíz (por ejemplo `chord-wheel/`) y funciona por sí sola.
- **Pensado para aprender.** Cada herramienta debe explicar lo que muestra, no solo mostrarlo.

## Estructura del repositorio

```
index.html          Página de inicio: una tarjeta por herramienta
assets/base.css     Tema compartido (variables de color, modo oscuro, .btn, .segmented, .card)
assets/rhythm/      Módulos de ritmo compartidos: compases, acentos, programador de audio, clics y batería
<herramienta>/      Una carpeta por herramienta
  index.html
  style.css         Estilos propios de la herramienta
  *.js              Módulos ES (lógica pura separada de la interfaz)
tests/              Pruebas de la lógica pura (node --test tests/*.test.mjs)
.nojekyll           Evita que GitHub Pages procese el sitio con Jekyll
.github/workflows/pages.yml  Publica el sitio en GitHub Pages en cada push a main
```

## Agregar una herramienta nueva

1. Crea una carpeta en la raíz con un nombre corto en inglés y en kebab-case (por ejemplo `interval-trainer/`).
2. En su `index.html`, enlaza el tema compartido con `../assets/base.css` y reutiliza el encabezado `.site-header` con el enlace de vuelta a `../`.
3. Separa la lógica musical pura (teoría, cálculos) en su propio módulo, sin acceso al DOM, para poder probarla con Node.
4. Agrega una tarjeta para la herramienta en el `index.html` de la raíz, junto a las demás.
5. Usa solo rutas relativas: el sitio se sirve desde una subruta de GitHub Pages.

## Estilo

- **Idioma de la interfaz:** español neutro, tratando al usuario de "tú". Los comentarios del código también van en español.
- **Notación:** cuando una herramienta muestre nombres de notas, ofrece ambas notaciones (C D E y Do Re Mi) si tiene sentido.
- **Colores:** usa las variables de `assets/base.css` en lugar de colores fijos, para que el modo oscuro funcione.
- **Accesibilidad:** botones con `type="button"`, etiquetas `aria-*` en controles personalizados y contraste suficiente en ambos temas.
- **JavaScript:** módulos ES (`type="module"`), sin librerías externas salvo que haya una razón clara.
- **Audio:** si una herramienta suena, usa Web Audio y empieza a sonar solo después de una acción del usuario.

## Probar los cambios

Como hay módulos ES, abre el sitio con un servidor local en lugar de abrir el archivo directamente:

```sh
python3 -m http.server 8000
```

Luego entra a <http://localhost:8000/>. Antes de proponer un cambio, revisa:

- La herramienta funciona en un navegador de escritorio y en uno móvil.
- Se ve bien en modo claro y en modo oscuro.
- La consola del navegador no muestra errores.
- La tarjeta de la página de inicio enlaza correctamente.

Las pruebas de la lógica pura se ejecutan con Node, sin instalar nada:

```sh
node --test tests/*.test.mjs
```

## Proponer cambios

1. Crea una rama a partir de `main`.
2. Haz commits pequeños con mensajes en español que digan qué cambia (por ejemplo "Agregar entrenador de intervalos").
3. Abre un pull request hacia `main` explicando qué hace el cambio y cómo probarlo. Incluye una captura si cambia algo visual.
4. Los mensajes de commit, las descripciones de los pull requests, sus comentarios y sus revisiones no incluyen firmas, trailers (como `Co-Authored-By`), enlaces a sesiones ni líneas de atribución de herramientas automatizadas.
5. Al fusionar en `main`, el workflow "Publicar en GitHub Pages" publica el cambio en unos minutos (se puede seguir en la pestaña Actions).

## Créditos

Si una herramienta se inspira en un método, libro o recurso existente, dale crédito en la propia herramienta. Los recursos visuales deben ser originales.
