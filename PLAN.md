# PLAN — Agente de Apply de DAMIELI

> **PIVOTE DE PRODUCTO (Steven, 2026-12-24):** DAMIELI es una app que te ayuda a
> ENCONTRAR LA MEJOR OPCIÓN y a abrir la puerta con un CV a medida — no un bot
> que aplica. El agente (FASES 0-3, construidas y verificadas en Greenhouse)
> queda CONGELADO como posible feature futura. El swipe-derecha ABRE el job
> para aplicar vos mismo. FASES 4-5 no se construyen por ahora.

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

- [x] 0.1 Máquina de estados definida (ver Contratos abajo).
- [x] 0.2 Auth del worker: header `x-worker-secret` comparado timing-safe contra env
      `WORKER_SECRET` (mismo valor en Vercel y en `.env` local del worker — Steven lo
      pone en ambos lados, nunca en el repo).
- [x] 0.3 Recibos: bucket privado de Supabase Storage `receipts`, path
      `{userId}/{itemId}.png`. La web genera URLs firmadas de 60 min al mostrarlos.
- [x] 0.4 Contratos de los 3 endpoints escritos (ver Contratos abajo).
- **Verificación:** contratos escritos abajo (commit en el repo). Releer en frío ANTES
  de empezar FASE 1. Pendiente de Steven: crear bucket `receipts` (privado) y agregar
  `WORKER_SECRET` en Vercel → Settings → Environment Variables.

### Contratos (FASE 0 — decididos, no cambiar sin actualizar aquí primero)

**Máquina de estados de `apply_queue.status` — transiciones LEGALES (todo lo demás → 409):**

| De | A | Quién |
|---|---|---|
| queued | claimed | worker (GET /next, claim atómico) |
| claimed | filling | worker |
| claimed / filling | queued | recovery automático si claimedAt > 15 min (dentro de /next) |
| filling | ready_to_submit | worker (form lleno + recibo subido) |
| filling | failed | worker (error real en note) |
| filling | applied | worker, SOLO auto-submit: form 100% resuelto (0 requeridos sin responder + CV verificado) y el usuario dio consentimiento con el swipe. Recibo post-submit obligatorio |
| ready_to_submit | applied | HUMANO (botón "Ya la envié" o "Enviar" remoto en la web) |
| ready_to_submit | expired | cron (>7 días sin submit) |
| failed | queued | humano (botón "Reintentar", FASE 5) |

**Migración SQL (Steven la pega en Supabase, junto con crear el bucket):**
```sql
alter table apply_queue add column if not exists "claimedAt" timestamptz;
alter table apply_queue add column if not exists "unanswered" jsonb;
```

**1. `GET /api/worker/next`** — reclama el item `queued` más viejo.
- Header: `x-worker-secret: <WORKER_SECRET>` (falta/incorrecto → 401).
- Efecto: primero recovery (claimed/filling con claimedAt >15 min → queued); luego
  claim atómico: `update ... set status='claimed', claimedAt=now() where id=<id> and
  status='queued'` — si el update afecta 0 filas, otro worker ganó; tomar el siguiente.
- 200 sin trabajo: `{ "item": null }`
- 200 con trabajo:
```json
{
  "item": { "id": "...", "url": "...", "title": "...", "company": "...",
            "platform": "greenhouse|lever|ashby", "userId": "..." },
  "profile": { /* app_state.profile completo del DUEÑO del item */ },
  "rules": { "neverSubmit": true, "demographics": "prefer_not_to_answer",
             "neverInvent": true }
}
```

**2. `POST /api/worker/status`** — transición de estado.
- Header: `x-worker-secret`. Body:
```json
{ "id": "...", "status": "filling|ready_to_submit|failed",
  "note": "opcional — error real o comentario",
  "receiptPath": "opcional — path devuelto por /receipt",
  "unanswered": ["opcional — campos que el perfil no pudo responder"] }
```
- Valida contra la tabla de transiciones (estado actual → pedido). Ilegal → 409 con
  `{ "ok": false, "error": "illegal transition X→Y" }`. Id desconocido → 404.
- OK → 200 `{ "ok": true }`. Siempre actualiza `updatedAt`; `applied`/`expired` NO se
  aceptan por este endpoint (son del humano y del cron).

**3. `POST /api/worker/receipt`** — sube el screenshot-recibo.
- Header: `x-worker-secret`. Body: `{ "id": "...", "imageBase64": "<png>" }` (máx 5 MB).
- Sube a bucket `receipts` como `{userId}/{id}.png` (upsert — reintento sobreescribe).
- 200 → `{ "ok": true, "path": "userId/id.png" }`. El worker pasa ese path a /status.
- La web (GET /api/apply) convierte receiptUrl/path en URL firmada de 60 min al listar.

## FASE 1 — Endpoints del worker en la web (sin tocar el navegador aún)
*Por qué así: la cola es la columna vertebral; si el reclamo de items tiene carreras
(dos workers tomando el mismo job), todo lo demás hereda el bug.*

- [x] 1.1 `src/app/api/worker/next/route.ts`: valida `x-worker-secret`; reclama
      atómicamente el item `queued` más viejo (update status→`claimed` + `claimedAt`,
      con condición WHERE status='queued' para evitar carreras); devuelve item + perfil
      completo del dueño + reglas de respuestas.
- [x] 1.2 `src/app/api/worker/status/route.ts`: valida secret; transiciones permitidas
      SOLO según la máquina de estados de 0.1 (rechazar saltos ilegales).
- [x] 1.3 Recuperación: items `claimed`/`filling` por >15 min vuelven a `queued`
      (el worker murió a mitad) — chequeo dentro de /next.
- [x] 1.4 Tests Vitest de la máquina de estados y del reclamo (mock de db).
- **Verificación:** `npm test` verde con los tests nuevos; curl a /next sin secret → 401;
  con secret → item JSON; doble curl simultáneo no entrega el mismo item dos veces
  (probar con 2 curls en paralelo). Build + deploy + probar contra producción.

## FASE 2 — Worker esqueleto (PC de Steven)
*Por qué así: primero el loop confiable (reclamar→reportar), después la inteligencia.
Un worker que pierde items o se cuelga silenciosamente es peor que no tener worker.*

- [x] 2.1 `damieli-apply/agent.mjs`: loop cada 30s → `GET /next`; si no hay items,
      duerme; si hay, abre el navegador persistente (reusar patrón de apply.mjs),
      navega al URL, reporta `filling`.
- [x] 2.2 Manejo de fallos: cualquier excepción → `POST /status failed` con la nota del
      error real (nunca tragar errores); Ctrl+C limpio (cierra navegador, no deja item
      en `claimed`).
- [x] 2.3 Log legible en consola: `[hh:mm] #id Empresa — Título → estado`.
- **Verificación:** encolar 2 jobs de prueba desde la web; correr el agente; verlo
  reclamar los 2 en orden, abrir las páginas, reportar `filling`, y al matarlo a mitad
  de uno, confirmar que ese item vuelve a `queued` en ≤15 min.

## FASE 3 — La inteligencia: Claude lee el formulario
*Por qué así y no selectores fijos: los selectores se rompen con cada rediseño de la
plataforma; el mapeo semántico por IA sobrevive. Lo fijo es el ESQUELETO por plataforma
(dónde está el form), lo inteligente es el CONTENIDO (qué va en cada campo).*

- [x] 3.1 Extractor de formulario: del DOM, lista de campos visibles con
      {id, tipo, label, opciones si es select/radio, requerido}. Reusar la lógica de
      labelText del apply.mjs probado.
- [x] 3.2 Prompt de mapeo (UNA llamada Haiku por job): entrada = lista de campos +
      perfil + reglas; salida = JSON `{campoId: valor}` + `unanswered[]` para lo que no
      se puede responder con el perfil (NUNCA inventar — regla #2).
- [x] 3.3 Ejecutor: aplicar el mapeo con setVal/selectOption/radios del motor probado;
      CV con la técnica verificada (input+change dual + verify loop).
- [x] 3.4 Presupuesto: registrar cada llamada del agente en `usage_daily`
      (identity='AGENT') con techo diario 60.
- **Verificación:** contra 3 puestos REALES (1 Greenhouse, 1 Lever, 1 Ashby), fill-only:
  screenshot de cada formulario lleno, revisión visual de los 3 PNGs (campos correctos,
  demográficos en "Prefer not to answer", CV adjunto, CERO campos inventados), y los
  `unanswered` listados con sentido. SIN ENVIAR ninguno.

## FASE 4 — El cierre del loop: auto-submit donde se pueda, abrir donde no
*Decisión de Steven (2026-12-24): "en los que se pueda [auto-submit], en los que no mejor que abra".
Regla: NUNCA se envía un formulario con requeridos sin responder ni datos inventados.
El swipe-derecha es el consentimiento por-job del usuario.*

- Caso A (auto): 0 campos requeridos sin responder + CV adjunto verificado →
  el worker hace click en Submit, screenshot DESPUÉS del submit → `applied` directo.
- Caso B (revisión): faltan requeridos o algo falló → `ready_to_submit`, pestaña
  abierta + screenshot; en la web, botón "Enviar" (ordena al worker hacer click)
  o "Ya la envié" (lo hizo a mano).
- La encuesta crece con lo que los formularios piden (salario esperado, work
  authorization, disponibilidad) para subir el % de Caso A.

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

**Nota producto (Steven, 2026-12-21):** despues de la pagina 3 casi no hay jobs con boton ⚡ — ampliar empresas no-account y considerar ordenar los one-click primero.

**Notas de diseño de Steven (se acumulan aquí; el rediseño se ejecuta DE ÚLTIMO, dirigido por él):**
- (2026-12-21, estudiando Refactoring UI) El menú lateral en celular se ve muy antiguo. Hay que
  integrarlo al propósito de la app — hacer el CV y buscar trabajo — para que todo apunte a eso
  y la gente lo entienda de entrada.

**Backlog de arquitectura (mismo trato que el diseño: se ejecuta cuando Steven lo dirija):**
1. Partir src/app/page.tsx (~760 lineas, componente dios) en modulos por dominio.
2. Migraciones SQL versionadas (hoy se pegan a mano en Supabase — riesgo de drift).
3. Tests de integracion de rutas API (hoy solo logica pura).
4. Estados de jobs (saved/applied) a Supabase en vez de localStorage (multi-dispositivo).
5. Monitoreo de errores en produccion (Sentry o similar).

## Registro de avance
| Fecha | Fase | Resultado | Evidencia |
|---|---|---|---|
| 2026-12-21 | FASE 3 | Verificado fill-only en 2 jobs REALES de Greenhouse (GitLab BDR 15/36 campos + Sezzle intern 11/28): contacto correcto, CV adjunto visible en ambos, demograficos sin tocar, cero inventos (salario/GPA/cover letter -> unanswered). Revision visual de los 2 PNG. PENDIENTE: 1 job Lever + 1 Ashby antes de FASE 4 | screenshots/8mqd5zjws1.png y 05i8xd7oev.png (damieli-apply) |
| 2026-12-21 | FASE 2 | agent.mjs corrido en vivo: reclamo 2 items en orden (Sezzle, Ebanx), abrio pestanas, reporto filling, durmio con cola vacia. Matado a mitad: items quedaron filling y RECOVERY OK — ambos volvieron a queued y se reclamaron de nuevo (check-recovery.mjs). Log con formato [hh:mm] #id Empresa — Titulo -> estado | salida agent.mjs 07:07 + check-recovery RECOVERY OK |
| 2026-12-21 | FASE 1 | Endpoints /next y /status en produccion. Verificacion 10/10 contra prod: 401 sin/mal secret, doble claim paralelo entrego items DISTINTOS (Ebanx vs Sezzle), perfil+rules en /next, claimed->filling 200, filling->filling 409, applied por worker 403, id desconocido 404. 21 tests Vitest verdes | verify-fase1.mjs (damieli-apply), commit e9ad331 |
| 2026-12-19 | FASE 0 | Contratos escritos: máquina de estados (8 transiciones legales), auth x-worker-secret, bucket receipts, 3 endpoints, migración SQL (claimedAt+unanswered) | Sección "Contratos" arriba, en este commit. Pendiente Steven: bucket + WORKER_SECRET. Releer en frío antes de FASE 1 |

*Claude: al cerrar cada fase, agregá la fila aquí con link/path a la evidencia.*
