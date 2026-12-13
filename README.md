<p align="center">
  <a href="https://agustiniano.github.io/MusicTools/">
    <img src="docs/img/banner.svg" alt="MusicTools: herramientas interactivas para aprender música" width="100%">
  </a>
</p>

<p align="center">
  <a href="https://agustiniano.github.io/MusicTools/"><img alt="Sitio en vivo" src="https://img.shields.io/badge/sitio-en%20vivo-b4532a?style=flat-square"></a>
  <a href="https://github.com/Agustiniano/MusicTools/actions/workflows/pages.yml"><img alt="Publicación en GitHub Pages" src="https://img.shields.io/github/actions/workflow/status/Agustiniano/MusicTools/pages.yml?branch=main&label=GitHub%20Pages&style=flat-square"></a>
  <img alt="Hecho con HTML, CSS y JavaScript" src="https://img.shields.io/badge/HTML%20·%20CSS%20·%20JS-sin%20dependencias-23966a?style=flat-square">
  <img alt="Interfaz en español" src="https://img.shields.io/badge/idioma-español-2f6fdb?style=flat-square">
</p>

<h3 align="center">
  🎵 <a href="https://agustiniano.github.io/MusicTools/">Abrir MusicTools en el navegador</a> 🎵
</h3>

<p align="center">
  Pequeñas herramientas interactivas para entender la armonía, encontrar escalas, practicar el ritmo y conocer el mástil de la guitarra.<br>
  Funcionan en el navegador, en la computadora o en el celular, sin instalar nada ni crear una cuenta.
</p>

---

## Las herramientas

### 🎡 Rueda de acordes

Gira el círculo de quintas y descubre los acordes de cada tonalidad, sus funciones (tónica, subdominante, dominante) y cómo transportar una canción. Toca un acorde para escucharlo y arma tu propia progresión.

Para ir más allá de la tonalidad, la rueda muestra las **dominantes secundarias** (V/x y V7/x, con flechas hacia el acorde al que resuelven, y opcionalmente las sensibles vii°/x) y los **acordes prestados** del modo paralelo (iv, ♭VI, ♭VII, ♭III, ii°… en mayor; V, IV, I de picardía… en menor), que aparecen como una segunda ventana. Todos se pueden escuchar y sumar a tu progresión, que se sigue transportando al girar la rueda. Concepto inspirado en la *Chord Wheel* de Jim Fleser, con diseño propio.

**[Probar la rueda de acordes →](https://agustiniano.github.io/MusicTools/chord-wheel/)**

<a href="https://agustiniano.github.io/MusicTools/chord-wheel/"><img src="docs/img/chord-wheel.png" alt="Rueda de acordes en C mayor con las dominantes secundarias y flechas hacia sus destinos" width="100%"></a>

### ⏱️ Metrónomo

Practica a tempo con acentos por pulso, subdivisiones (corcheas, tresillos, swing…), tap tempo, compases en silencio y un temporizador de práctica. Tiene atajos de teclado para no soltar el instrumento.

**[Probar el metrónomo →](https://agustiniano.github.io/MusicTools/metronome/)**

<a href="https://agustiniano.github.io/MusicTools/metronome/"><img src="docs/img/metronome.png" alt="Metrónomo a 100 BPM en compás de 4/4" width="100%"></a>

### 🥁 Entrenador de ritmo

Lee ritmos en partitura y tócalos a tiempo, con cuatro niveles y una nota por cada golpe. Incluye un secuenciador para armar y escuchar grooves de batería.

**[Probar el entrenador de ritmo →](https://agustiniano.github.io/MusicTools/rhythm-trainer/)**

<a href="https://agustiniano.github.io/MusicTools/rhythm-trainer/"><img src="docs/img/rhythm-trainer.png" alt="Entrenador de ritmo con un compás de 4/4 para leer y tocar" width="100%"></a>

### 🎸 Explorador del mástil

Todas las notas del mástil, escalas y arpegios en cualquier tonalidad, formas CAGED, otras afinaciones, vista para zurdos y un quiz para aprender dónde está cada nota.

**[Probar el explorador del mástil →](https://agustiniano.github.io/MusicTools/fretboard/)**

<a href="https://agustiniano.github.io/MusicTools/fretboard/"><img src="docs/img/fretboard.png" alt="Mástil de guitarra con todas las notas en afinación estándar" width="100%"></a>

### 🎹 Buscador de escalas

Elige notas en el piano o en el mástil, o escribe notas y acordes, y descubre qué escalas y tonalidades las contienen. Cada resultado se puede escuchar y abrir en la rueda de acordes o en el explorador del mástil.

**[Probar el buscador de escalas →](https://agustiniano.github.io/MusicTools/scale-finder/)**

<a href="https://agustiniano.github.io/MusicTools/scale-finder/"><img src="docs/img/scale-finder.png" alt="Buscador de escalas con los acordes Am F C G y las siete escalas que los contienen" width="100%"></a>

### 📏 Calculadora de intervalos

Elige dos notas, o una nota y un intervalo, y descubre su nombre y su calidad, los semitonos, la inversión, los intervalos compuestos y las enarmonías. Escúchalo melódico o armónico y míralo en el piano o en el mástil.

**[Probar la calculadora de intervalos →](https://agustiniano.github.io/MusicTools/interval-calculator/)**

<a href="https://agustiniano.github.io/MusicTools/interval-calculator/"><img src="docs/img/interval-calculator.png" alt="Calculadora de intervalos mostrando una tercera mayor de C4 a E4 en el piano" width="100%"></a>

¿Tienes una idea para una herramienta nueva? [Abre un issue](https://github.com/Agustiniano/MusicTools/issues) y cuéntala.

---

## Para quién es

- Para quien está empezando y quiere **ver** la teoría en lugar de memorizarla.
- Para quien toca y quiere practicar con un metrónomo o con ejercicios de lectura.
- Para docentes que buscan algo visual para mostrar en clase.

Todas las herramientas explican lo que muestran, ofrecen las notaciones C D E y Do Re Mi cuando tiene sentido y se ven bien en modo claro y oscuro.

## Usarlo en tu computadora

El sitio es HTML, CSS y JavaScript plano: no hay nada que instalar ni compilar.

```sh
git clone https://github.com/Agustiniano/MusicTools.git
cd MusicTools
python3 -m http.server 8000
```

Luego abre <http://localhost:8000/>. Las pruebas de la lógica musical se ejecutan con Node:

```sh
node --test tests/*.test.mjs
```

## Contribuir

Las contribuciones son bienvenidas. En [CONTRIBUTING.md](CONTRIBUTING.md) está cómo se organiza el repositorio, cómo agregar una herramienta y qué revisar antes de abrir un pull request. Cada cambio que llega a `main` se publica solo en GitHub Pages.

## Créditos

- La rueda de acordes se inspira en el concepto de la *Chord Wheel* de Jim Fleser; el diseño y los gráficos de MusicTools son originales.

<p align="center"><sub>Hecho con 🎶 para aprender música.</sub></p>
