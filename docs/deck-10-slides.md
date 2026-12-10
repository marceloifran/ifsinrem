# IfsinRem — Pitch Deck (10 slides)

Estructura según plan maestro §8. Tesis: de workflow de EPP a **capa operativa para empresas con equipos y recursos distribuidos**.

Reglas visuales (§8.4): 16:9, una idea por slide, títulos que expresen conclusión, capturas reales del producto, acento de color solo para datos/acciones clave, gráficos con fuente/periodo/unidad, texto mínimo.

> Los campos entre `[CORCHETES]` requieren datos reales — no inventar.

---

## Slide 1 — Visión + categoría

**Título:** IfsinRem conecta trabajadores, inventario y operaciones de campo con registros digitales trazables.

- Subtítulo: *Empezamos por EPP e inventario multisede.*
- Visual: mockup del dashboard (sección "Tareas pendientes") o grid de módulos.
- Una frase de categoría: "El sistema operativo de la operación física."

## Slide 2 — Problema sistémico

**Título:** Los movimientos físicos ocurren en depósitos, obras y plantas; la información llega tarde y dispersa.

- 3–4 dolores concretos (del research): no saber cuánto stock hay por sede, perder visibilidad de transferencias, horas buscando constancias y firmas, coordinación por WhatsApp/Excel.
- Cierre: *"Cada operación deja evidencia en papel, mensajes y planillas. Nadie tiene la película completa."*

## Slide 3 — Wedge inicial

**Título:** EPP es el primer flujo que paga: trabajador + artículo + entrega + conformidad + evidencia.

- Por qué EPP primero: obligación regulatoria (SRT 299/11), alta frecuencia, dolor inmediato, decisión de compra simple.
- Mini-flujo: registrar → entregar → firmar → constancia → verificar.

## Slide 4 — Producto hoy (real, disponible)

**Título:** Un flujo completo, no una demo de menú.

- Capturas reales: dashboard de tareas pendientes, entrega EPP con firma en obra, recepción móvil por QR, remito de transferencia, verificación pública de constancia.
- Chips de módulos disponibles: Trabajadores · EPP · Inventario multisede · Transferencias · Recepción QR · Reportes PDF.
- Nota al pie: "Módulos en evaluación: inspecciones, activos, integraciones."

## Slide 5 — Expansión de plataforma

**Título:** El wedge se apoya en una capa común: eventos, identidades, inventario y evidencia.

- Diagrama: núcleo (empresa, personas, ubicaciones, ítems, eventos de movimiento, evidencia) → módulos que se enchufan.
- Mensaje: cada módulo nuevo reutiliza identidad, permisos, trazabilidad y reportes ya construidos.
- Futuro solo con validación de cliente: activos/equipos, materiales, inspecciones, integraciones.

## Slide 6 — Mercado

**Título:** Empresas con fuerza laboral operativa distribuida.

- TAM/SAM/SOM con metodología explícita (ver §8.3): unidades = empresas elegibles × ACV potencial. Escenarios conservador/base/agresivo.
- SAM inicial: Argentina — minería, construcción, energía, agro, industria.
- `[CORCHETAR: fuentes de tamaño de mercado, ACV asumido, conversión y churn]`

## Slide 7 — Tracción y aprendizaje

**Título:** `[CORCHETAR: adopción real con fecha de corte]`

- Separar: empresas usuarias / pilotos / implementaciones / pipeline — con estado y fecha.
- Métricas honestas: trabajadores registrados, entregas firmadas, transferencias recibidas, retención semanal.
- Aprendizajes: qué módulo se usa semanalmente y por qué renuevan.
- Regla: cada número con definición ("entrega firmada" = status firmado + hash + evidencia).

## Slide 8 — Modelo de negocio

**Título:** SaaS por empresa; el precio sigue al valor operativo, no al puesto.

- Planes vigentes (reconciliar con pricing real de la app — `[CORCHETAR: tabla de planes/limites]`).
- Expansión de ACV: más sedes, usuarios, volumen de operaciones.
- Onboarding e implementación como servicio inicial repetible.

## Slide 9 — Go-to-market y expansión

**Título:** Venta directa al ICP + pilotos medibles de 30 días.

- ICP primario: `[CORCHETAR: sector/tamaño decidido]` (candidatos: responsables de SyH/HSE en minería y construcción).
- Piloto estándar: 1 sede, 1 flujo, duración y métricas antes/después acordadas.
- Canales: venta directa, consultores/estudios de seguridad e higiene como partners, casos con referencia.
- Retención: expansión dentro de la cuenta (más sedes → más módulos).

## Slide 10 — Equipo, visión y ask

**Título:** Equipo fundador + plan 18–24 meses + pedido concreto.

- Fundador: Marcelo Ifrán Singh — contexto IfsinRem (Salta), validación iProUP/InfoPymes.
- Visión: la capa operativa para empresas con recursos distribuidos.
- Ask: `[CORCHETAR: capital/alianzas buscadas y uso de fondos — no inventar ronda ni valuación]`.

---

## Appendix (no presentar salvo preguntas)

- Stack y seguridad: RLS por tenant, roles, hash server-side, verificación pública mínima.
- Cumplimiento: flujo alineado a datos de Res. SRT 299/11 — sin claim de validez absoluta; disclaimer legal.
- Métricas de producto: north star = operaciones críticas completadas con trazabilidad válida por empresa activa y periodo.
- Pendientes conocidos: matriz de roles ya en DB; telemetría por tenant sin PII; roadmap de módulos.
