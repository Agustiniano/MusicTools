// Programador de eventos con "lookahead": en lugar de disparar cada clic con
// un temporizador (impreciso), revisa cada ~25 ms qué eventos caen en los
// próximos ~100 ms y los agenda con la hora exacta del reloj de audio.
// No usa el DOM: el reloj y los callbacks se inyectan, así que se puede probar con Node.

export class Scheduler {
  /**
   * @param {object} o
   * @param {() => number} o.now  Reloj en segundos (p. ej. () => ctx.currentTime).
   * @param {(bar: number) => number} o.getBpm  Tempo vigente para un compás.
   * @param {(bar: number) => {events: Array<{offset: number}>, length: number}} o.getMeasure
   *        Eventos del compás y su duración en pulsos. Se consulta al empezar cada compás.
   * @param {(event: object, time: number, bar: number) => void} o.onEvent  Agenda un evento.
   * @param {number} [o.lookahead=0.1]  Segundos que se agendan por adelantado.
   */
  constructor({ now, getBpm, getMeasure, onEvent, lookahead = 0.1 }) {
    Object.assign(this, { now, getBpm, getMeasure, onEvent, lookahead });
    this.running = false;
  }

  /** Empieza a contar desde el compás 0, `delay` segundos en el futuro. */
  start(delay = 0.06) {
    this.running = true;
    this.bar = 0;
    this.index = 0;
    this.measure = this.getMeasure(0);
    this.nextTime = this.now() + delay;
    this.tick();
  }

  stop() {
    this.running = false;
  }

  /** Agenda todos los eventos que caen dentro de la ventana de lookahead. */
  tick() {
    if (!this.running) return;
    const now = this.now();
    // Si el reloj se adelantó mucho (pestaña suspendida), retoma sin ráfaga de clics.
    if (this.nextTime < now - 0.2) this.nextTime = now + 0.05;
    while (this.nextTime < now + this.lookahead) {
      const { events, length } = this.measure;
      if (!events.length) {
        this.advanceBar(length);
        continue;
      }
      const ev = events[this.index];
      this.onEvent(ev, this.nextTime, this.bar);
      const nextOffset = this.index + 1 < events.length ? events[this.index + 1].offset : length;
      const beats = nextOffset - ev.offset;
      this.nextTime += beats * (60 / this.getBpm(this.bar));
      this.index++;
      if (this.index >= events.length) this.advanceBar(0);
    }
  }

  advanceBar(emptyBeats) {
    if (emptyBeats) this.nextTime += emptyBeats * (60 / this.getBpm(this.bar));
    this.bar++;
    this.index = 0;
    this.measure = this.getMeasure(this.bar);
  }
}

// Código del worker: un temporizador en un hilo aparte sigue funcionando
// cuando la pestaña queda en segundo plano (setInterval se ralentiza ahí).
const WORKER_SRC = `let id=null;onmessage=(e)=>{clearInterval(id);if(e.data>0)id=setInterval(()=>postMessage(0),e.data);};`;

/**
 * Crea un temporizador que llama a `fn` cada `ms` milisegundos.
 * Usa un Web Worker si está disponible; si no, setInterval.
 * Devuelve { start(), stop() }.
 */
export function createTicker(fn, ms = 25) {
  let worker = null;
  try {
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    worker = new Worker(url);
    worker.onmessage = fn;
  } catch {
    worker = null;
  }
  let id = null;
  return {
    start() {
      if (worker) worker.postMessage(ms);
      else {
        clearInterval(id);
        id = setInterval(fn, ms);
      }
    },
    stop() {
      if (worker) worker.postMessage(0);
      else clearInterval(id);
    },
  };
}
