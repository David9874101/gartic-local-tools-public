// GLT · Política de grosores: única regla para el grosor que se dibuja y se envía. Se carga en los dos mundos (pintor en el
// aislado, codificador en el principal); cada uno guarda la referencia al arrancar.
// Gartic descarta en silencio los trazos con grosor no entero (partida real 2026-11-05: 1,5 y 2,5 px perdidos, enteros
// 1–200 guardados). Por eso el grosor efectivo en unidades del juego es siempre un entero entre 1 y 200; un valor intermedio
// se redondea al entero más próximo (x,5 hacia arriba: 1,5 → 2, 2,5 → 3) y un valor no finito no es un grosor.
(()=>{'use strict';if(window.GLTSizePolicy)return;
 const MIN=1,MAX=200;
 // Grosor en unidades del juego (lo que lleva la trama): entero en [MIN,MAX], o null si no es un número finito.
 const wire=v=>{v=Number(v);return Number.isFinite(v)?Math.max(MIN,Math.min(MAX,Math.round(v))):null;};
 // Grosor efectivo en el lienzo local, que el juego ve multiplicado por s (unidades del juego por píxel local; 1 en el lienzo
 // integrado): el valor cuya conversión da exactamente wire(v·s). Así lo que se pinta y lo que se envía coinciden.
 const effective=(v,s=1)=>{s=Number(s);if(!Number.isFinite(s)||s<=0)s=1;const w=wire(Number(v)*s);return w===null?null:w/s;};
 Object.defineProperty(window,'GLTSizePolicy',{value:Object.freeze({MIN,MAX,wire,effective}),configurable:false,writable:false,enumerable:false});
})();
