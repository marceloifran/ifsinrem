# Pricing research — IfsinRem

Basado en plan §pricing (línea ~632, ~646): el precio sigue al **valor operativo** (sedes, depósitos, volumen de movimientos, módulos, soporte), no al número de usuarios. No cambiar precios sin medir disposición a pagar. Investigación de mercado: noviembre 2026. Los precios de competidores son los publicados en sus sitios; pueden variar.

## 1. Competidores relevados

### Argentina

| Producto | Enfoque | Precio publicado |
|---|---|---|
| **Inditia Safe** (inditia.com/precios) | Suite SG-SST, 18 módulos, foco consultoras | Gratis hasta 3 empresas/50 trab.; **$29.900 ARS/mes** hasta 10 empresas; **$49.900 ARS/mes** ilimitado; Corporativo desde **$199.000 ARS/mes** |
| **SafetySoft** (safetysoft.com.ar) | Gestión SySO, Res. SRT 905, alertas de vencimientos | No público — venta consultiva |
| **Gestionesyso** (gestionsyso.com) | Suite SySO completa (IPER, protocolos SRT, EPP 299/11) | "Planes a medida", cobro por Mercado Pago |
| **SafetyPanel** (safetypanel.com.ar) | Módulos separados (capacitaciones, IPER, auditorías, EPP) | Por módulo/cliente, a medida, alineado a ISO 45001 |

### Referencia regional (conversión mental, no exacta)

| Producto | País | Precio |
|---|---|---|
| SafeWork | Chile | Starter **CLP 59.000/mes** (≤25 trab.); Business CLP 349.000/mes |
| ChileSST | Chile | Créditos: **CLP 19.900–99.900/mes** según volumen |
| Verifty | Colombia | "Desde **$350.000**/mes" (COP aprox., plan base) |
| SstEdu | Colombia | **COP 53.900–152.900/mes** por nivel de riesgo/tamaño |

## 2. Lectura del mercado

- **El piso pyme argentino está ~$30.000–50.000 ARS/mes** (Inditia Safe). Es el ancla de comparación más directa.
- Los suites SySO completos (SafetySoft, Gestionesyso, SafetyPanel) cobran **a medida** — señal de que el ticket real pyme-industrial es mayor a $50k cuando hay implementación y normativa real.
- IfsinRem es **más angosto** que un suite SG-SST: no hace IPER, protocolos SRT, exámenes ocupacionales ni auditorías. Compite en el wedge "EPP + entregas firmadas + transferencias entre sedes" — eso justifica **precio por debajo del suite completo**, no al mismo nivel.
- Modelo de Inditia (cobrar por empresas gestionadas) aplica a consultoras; IfsinRem vende **directo a la empresa operadora** → precio por empresa/tenant.
- Regla del plan: la suscripción debe crecer con sedes/depósitos/volumen, no solo usuarios. Los planes actuales (`starter`/`professional`/`enterprise` + `max_users`) ya tienen la estructura; falta el **pricing publicado o semi-publicado** y la métrica de valor.

## 3. Hipótesis de estructura (a validar con pilotos)

> Todo lo numérico es **hipótesis de trabajo**, no precio final. Regla: no publicar ni cobrar hasta tener 3–5 pilotos midiendo disposición a pagar.

| Plan | Hipótesis ARS/mes | Incluye | Lógica |
|---|---|---|---|
| **Piloto** | $0 – 30 días | 1 sede, usuarios ilimitados operativos | El plan ya define piloto de 30 días; es la herramienta de venta, no un plan |
| **Base** | ~$49.900–69.900 | 1–2 sedes, hasta ~50 trabajadores, EPP + entregas + 1 depósito | Ancla bajo Inditia Safe ($29.9k es consultora/multi-empresa; IfsinRem es operación real con firma+QR+transferencias) |
| **Pro** | ~$99.900–149.900 | Sedes ilimitadas, depósitos múltiples, transferencias, reportes, soporte prioritario | Captura el valor multi-sede — el diferenciador real vs. una planilla o un Excel |
| **Enterprise** | A medida | SSO, onboarding asistido, SLA, integraciones | Empresas >200 trabajadores o grupos con varias plantas |

**Expansión de ACV (regla del plan):** dentro de un cliente, crecer de EPP → inventario general → transferencias → reportes/auditoría. No abrir tiers por módulo al inicio; sí por **sedes + volumen**.

## 4. Qué medir antes de fijar precio

- [ ] Disposición a pagar declarada en las primeras 10 demos (pregunta directa: "¿qué presupuesto mensual tendría sentido?")
- [ ] Costo real de implementación/onboarding por cliente (horas founder)
- [ ] Uso por tenant: entregas/mes, transferencias/mes, sedes activas (telemetría OPS-01 ya emite los eventos — usar `get_tenant_product_metrics`)
- [ ] Retención a 90 días del piloto → conversión
- [ ] Comparación cualitativa: ¿el cliente compara contra Inditia Safe, contra Excel+WhatsApp, o contra "no hacer nada"?

## 5. Riesgos

- **Precio demasiado bajo** vs. suites a medida → señal de "juguete"; el precio también comunica seriedad. El piso razonable pyme-industrial AR es ~$50k/mes.
- **Cobrar por usuario** limita la adopción en obra (operativos en celular). Cobrar por **sede/tenant** y dejar usuarios operativos sin costo marginal.
- **Tipo de cambio**: precios en ARS con revisión trimestral o cláusula de ajuste; considerar USD para enterprise.
- **No publicar precios aún** si el motion es consultivo (SafetySoft/Gestionesyso tampoco publican) — decisión a tomar con el primer piloto.
