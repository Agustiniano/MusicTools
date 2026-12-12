# Instrucciones para agentes

Este archivo reúne las instrucciones para cualquier asistente o agente de programación que trabaje en este repositorio. Las reglas generales de contribución están en [CONTRIBUTING.md](CONTRIBUTING.md) y se aplican siempre: léelas antes de hacer cambios.

## Contexto

- MusicTools es un sitio estático de herramientas para aprender música, publicado en GitHub Pages desde `main` (raíz del repositorio) mediante el workflow `.github/workflows/pages.yml`.
- No hay build ni dependencias: no agregues `package.json`, empaquetadores ni frameworks salvo que se pida explícitamente.
- Cada herramienta vive en su propia carpeta y usa `assets/base.css` para el tema compartido.

## Al trabajar en el repositorio

- Escribe la interfaz, los comentarios y los mensajes de commit en español neutro (tú, no vos).
- Mantén la lógica musical pura separada del DOM, en módulos que se puedan importar y probar con Node (`node --input-type=module`).
- Al agregar una herramienta, suma también su tarjeta en el `index.html` de la raíz.
- Usa rutas relativas y variables CSS del tema; no uses colores fijos.
- Verifica los cambios sirviendo el sitio con `python3 -m http.server` y revisando la consola del navegador en modo claro y oscuro.
- No publiques imágenes, textos ni marcas de terceros; los recursos visuales deben ser originales y las fuentes de inspiración llevan crédito.

## Pull requests

- Trabaja en una rama y abre un pull request hacia `main`; no hagas push directo a `main`.
- Describe en el pull request qué cambia y cómo probarlo, en español.
