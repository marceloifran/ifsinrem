# INT-01 — Paquete de localización

## Decisión de país

El plan (§10) exige elegir país por **señal comercial**, no por tamaño teórico de mercado. Argentina queda como jurisdicción base (default `AR` en `companies.country`). La expansión a Chile, Perú, Colombia, Brasil o México requiere un cliente/partner concreto que dispare el paquete — no se abren países "por las dudas".

## Arquitectura implementada

- `companies.country` (ISO 3166-1 alpha-2, default `'AR'`) — migración `20261214000000_company_country.sql`
- `src/lib/jurisdiction.ts` — `getJurisdiction(country)` resuelve locale, moneda, referencia regulatoria y etiqueta de ID fiscal por país. Países no soportados caen al default AR sin romper.
- `UserSettings` — selector de país en datos corporativos (hoy solo AR disponible; el campo queda listo para sumar opciones).
- `AuthContext` expone `profile.company_country` para que cualquier vista resuelva su jurisdicción.

Regla: el núcleo del producto (entregas, transferencias, stock, firma, verificación) es agnóstico de país. Todo lo específico vive en `jurisdiction.ts` y en catálogos por país (tipos de documento, campos requeridos, retención, reglas de firma) que se agregan como entradas nuevas — nunca hardcodear referencias regulatorias en componentes.

## Paquete Argentina (jurisdicción base)

### Regulación y documentos

| Aspecto | Estado | Referencia |
|---|---|---|
| Constancia de entrega EPP (Formulario 299) | Implementado | Res. SRT N° 299/2011 — cabecera con logo/datos empresa, datos operario, detalle de EPP, firma |
| Trazabilidad de transferencias | Implementado | tracking code + QR token + movimientos |
| Firma en constancia | Implementada | firma manuscrita capturada + hash SHA-256 + IP/geo/device |
| Verificación pública | Implementada | `/verificar-constancia/:id` sin login |

### Marco legal a validar con asesor (no es opinión legal)

- **Ley 25.506 (firma electrónica)**: la firma manuscrita digitalizada + evidencia (hash, IP, timestamp) aporta valor probatorio, pero no equivale a firma digital certificada. El disclaimer en la landing y la FAQ ya lo aclara.
- **Ley 25.326 (protección de datos personales)**: `product_events` no guarda PII por diseño; `ip_address`/`geolocation` en entregas sí son datos personales — revisar retención y aviso de privacidad.
- **Res. SRT 299/11**: verificar que el PDF generado cubra todos los campos exigidos y la conservación exigida (revisar con el responsable SyH del primer cliente).
- **Obra social / ART / convenio**: el Formulario 299 referencia datos del trabajador; validar obligatoriedad de campos extra (código de obra social, ART) según cliente.

### Requisitos por validar antes de claims comerciales

- [ ] Revisión legal del disclaimer de firma (FAQ + documentos)
- [ ] Política de retención de `ip_address`/`geolocation`/`device_info` en `epp_deliveries`
- [ ] Campos adicionales del Form 299 requeridos por clientes reales (obra social, ART, convenio)
- [ ] Confirmar que `sign-delivery` cubre el flujo "firma del trabajador" vs "firma del responsable" según corresponda

## Checklist para abrir un nuevo país

Antes de habilitar `country != 'AR'` para un tenant:

1. **Señal comercial**: cliente o partner que lo exige (decisión del plan).
2. **Catálogo jurídico**: normativa de EPP/entrega equivalente (Chile: DT; Perú: SUNAFIL; Colombia: MinTrabajo; Brasil: NR-6/NR-1; México: NOMs/STPS) — con cita exacta y fecha de consulta.
3. **Documento local**: ¿equivale al Form 299? ¿nombre, campos, firma requerida, conservación?
4. **`jurisdiction.ts`**: nueva entrada con locale, moneda, `ppeRegulationLabel`, `taxIdLabel`, `supportsForm299` (o su equivalente).
5. **Formatos**: documento de identidad (RUN, DNI, CPF, RFC), teléfono, dirección.
6. **Legal review**: firma electrónica local, protección de datos (LGPD en Brasil, Ley 19.628 Chile, etc.).
7. **i18n**: revisar que todo el copy del flujo de entregas/transferencias esté en `LanguageContext` (es/en hoy).
8. **No prometer compliance** hasta completar 2–6.

## Pendientes

- Selector de país en `UserSettings` hoy muestra solo AR — agregar opciones cuando se abra el primer país nuevo.
- `getJurisdiction` aún no se consume en reportes/PDF — integrar al generar PDFs para que la referencia regulatoria salga del config y no del copy.
- Timezone: las fechas usan ISO del servidor; si se abre Brasil/Chile, definir si `signed_at` se muestra en TZ local del tenant.
