# PLAN — Agente de Apply de DAMIELI

> **Regla de oro de este plan:** antes de empezar CADA fase, Claude relee este archivo
> completo y el checklist de la fase. Ninguna fase se da por terminada sin pasar su
> **Verificación** con evidencia (output real, screenshot, o curl). Máximo UNA fase por
> sesión — este plan se hace de la mejor manera, no de la más rápida.
> Si una verificación falla, se arregla ahí mismo; nunca se avanza con deuda.

**Objetivo:** cuando el usuario toca "⚡ Prep apply", un worker local toma el puesto de la
cola, abre el formulario (Greenhouse/Lever/Ashby — plataformas sin cuenta), Claude lee el
HTML y mapea cada campo contra el perfil, lo llena todo incluido el CV, y **se detiene en
`ready_to_submit`** para que el humano revise y envíe. Nunca auto-submit.

**Principios no negociables:**
1. El Submit siempre es humano. El agente prepara; la persona decide.
2. Datos verídicos siempre — las respuestas salen del perfil, nunca inventadas.
3. Las pruebas JAMÁS envían una aplicación real (fill-only, screenshot, cerrar).
4. Cada llamada a Claude del agente cuenta contra el presupuesto global existente.
5. Verificar > avanzar. Un paso probado vale más que tres escritos.

---

## FASE 0 — Contratos y decisiones (sin código de agente)
*Por qué primero: cambiar un contrato después de construir el worker = reescribir todo.*

- [ ] 0.1 Definir la máquina de estados en `apply_queue.status` y documentarla aquí:
      `queued → claimed → filling → ready_to_submit → applied | failed | expired`
      (`applied` lo marca el humano desde la UI tras enviar; `expired` si lleva >7 días).
- [ ] 0.2 Decidir autenticación del worker: header `x-worker-secret` contra env
      `WORKER_SECRET` (mismo valor en Vercel y en un `.env` local del worker — Steven lo
      pone en ambos lados, nunca en el repo).
- [ ] 0.3 Decidir dónde viven los screenshots-recibo: bucket de Supabase Storage
      `receipts` (privado) — el endpoint de status devuelve URLs firmadas de corta vida.
- [ ] 0.4 Escribir los contratos de los 3 endpoints del worker (request/response JSON):
      `GET /api/worker/next` (reclama 1 item), `POST /api/worker/status` (actualiza
      estado + nota), `POST /api/worker/receipt` (sube screenshot).
- **Verificación:** este archivo actualizado con los contratos escritos y revisados en
  frío una vez (releer al día siguiente antes de codear). Steven creó el bucket
  `receipts` y agregó `WORKER_SECRET` en Vercel.

## FASE 1 — Endpoints del worker en la web (sin tocar el navegador aún)
*Por qué así: la cola es la columna vertebral; si el reclamo de items tiene carreras
(dos workers tomando el mismo job), todo lo demás hereda el bug.*

- [ ] 1.1 `src/app/api/worker/next/route.ts`: valida `x-worker-secret`; reclama
      atómicamente el item `queued` más viejo (update status→`claimed` + `claimedAt`,
      con condición WHERE status='queued' para evitar carreras); devuelve item + perfil
      completo del dueño + reglas de respuestas.
- [ ] 1.2 `src/app/api/worker/status/route.ts`: valida secret; transiciones permitidas
      SOLO según la máquina de estados de 0.1 (rechazar saltos ilegales).
- [ ] 1.3 Recuperación: items `claimed`/`filling` por >15 min vuelven a `queued`
      (el worker murió a mitad) — chequeo dentro de /next.
- [ ] 1.4 Tests Vitest de la máquina de estados y del reclamo (mock de db).
- **Verificación:** `npm test` verde con los tests nuevos; curl a /next sin secret → 401;
  con secret → item JSON; doble curl simultáneo no entrega el mismo item dos veces
  (probar con 2 curls en paralelo). Build + deploy + probar contra producción.

## FASE 2 — Worker esqueleto (PC de Steven)
*Por qué así: primero el loop confiable (reclamar→reportar), después la inteligencia.
Un worker que pierde items o se cuelga silenciosamente es peor que no tener worker.*

- [ ] 2.1 `damieli-apply/agent.mjs`: loop cada 30s → `GET /next`; si no hay items,
      duerme; si hay, abre el navegador persistente (reusar patrón de apply.mjs),
      navega al URL, reporta `filling`.
- [ ] 2.2 Manejo de fallos: cualquier excepción → `POST /status failed` con la nota del
      error real (nunca tragar errores); Ctrl+C limpio (cierra navegador, no deja item
      en `claimed`).
- [ ] 2.3 Log legible en consola: `[hh:mm] #id Empresa — Título → estado`.
- **Verificación:** encolar 2 jobs de prueba desde la web; correr el agente; verlo
  reclamar los 2 en orden, abrir las páginas, reportar `filling`, y al matarlo a mitad
  de uno, confirmar que ese item vuelve a `queued` en ≤15 min.

## FASE 3 — La inteligencia: Claude lee el formulario
*Por qué así y no selectores fijos: los selectores se rompen con cada rediseño de la
plataforma; el mapeo semántico por IA sobrevive. Lo fijo es el ESQUELETO por plataforma
(dónde está el form), lo inteligente es el CONTENIDO (qué va en cada campo).*

- [ ] 3.1 Extractor de formulario: del DOM, lista de campos visibles con
      {id, tipo, label, opciones si es select/radio, requerido}. Reusar la lógica de
      labelText del apply.mjs probado.
- [ ] 3.2 Prompt de mapeo (UNA llamada Haiku por job): entrada = lista de campos +
      perfil + reglas; salida = JSON `{campoId: valor}` + `unanswered[]` para lo que no
      se puede responder con el perfil (NUNCA inventar — regla #2).
- [ ] 3.3 Ejecutor: aplicar el mapeo con setVal/selectOption/radios del motor probado;
      CV con la técnica verificada (input+change dual + verify loop).
- [ ] 3.4 Presupuesto: registrar cada llamada del agente en `usage_daily`
      (identity='AGENT') con techo diario 60.
- **Verificación:** contra 3 puestos REALES (1 Greenhouse, 1 Lever, 1 Ashby), fill-only:
  screenshot de cada formulario lleno, revisión visual de los 3 PNGs (campos correctos,
  demográficos en "Prefer not to answer", CV adjunto, CERO campos inventados), y los
  `unanswered` listados con sentido. SIN ENVIAR ninguno.

## FASE 4 — El cierre del loop: ready_to_submit y recibos
- [ ] 4.1 Al terminar el fill: screenshot full-page → subir a bucket `receipts` →
      `POST /status ready_to_submit` con la URL y los `unanswered`.
- [ ] 4.2 El navegador del worker DEJA LA PESTAÑA ABIERTA (persistente) para que Steven
      revise y envíe ahí mismo; el agente sigue con el siguiente item en otra pestaña.
- [ ] 4.3 UI web: sección "Mis aplicaciones" (en Jobs o nueva pestaña) mostrando la cola
      con estados, el screenshot, los unanswered, y el botón "Ya la envié" → `applied`.
- **Verificación:** flujo completo de UNA aplicación real de prueba elegida por Steven:
  ⚡ en la web → agente la llena → screenshot visible en la UI → Steven revisa en el
  navegador del worker, completa unanswered, ENVÍA él mismo → marca "Ya la envié" →
  estado `applied` con recibo. Esa es la demo de producto completa.

## FASE 5 — Endurecimiento (antes de que la usen los hermanos)
- [ ] 5.1 Reintentos: un fallo de red/timeout reintenta 1 vez antes de `failed`.
- [ ] 5.2 Idempotencia: si el worker reabre un job ya lleno (filename visible), no
      re-llena ni re-adjunta.
- [ ] 5.3 Expiración: cron diario marca `expired` lo que lleve >7 días sin submit.
- [ ] 5.4 Multi-usuario: el perfil usado es SIEMPRE el del dueño del item (ya viene de
      /next) — test explícito de que no se cruzan perfiles entre hermanos.
- [ ] 5.5 Actualizar README + diagrama de arquitectura con el agente.
- **Verificación:** matriz de 6 casos corrida y documentada aquí (ok, red caída,
  formulario raro, item ajeno, re-apertura, expiración).

---

## Backlog UI (después de FASE 4, no antes)
**Modo swipe (tipo Tinder):** una tarjeta por job (título, empresa, score, badges,
extracto) — swipe hacia un lado = descartar (no volver a mostrar ese job), hacia el
otro = "⚡ Prep apply" (encola al agente). Nota: en Tinder la convención es
derecha = me gusta; Steven definirá la dirección final. Los descartes se guardan
(localStorage o tabla `dismissed`) para que el deck solo muestre jobs nuevos.
Encaja perfecto con el agente: swipe-right alimenta la cola de FASE 1-4.

## Registro de avance
| Fecha | Fase | Resultado | Evidencia |
|---|---|---|---|
| — | — | — | — |

*Claude: al cerrar cada fase, agregá la fila aquí con link/path a la evidencia.*
