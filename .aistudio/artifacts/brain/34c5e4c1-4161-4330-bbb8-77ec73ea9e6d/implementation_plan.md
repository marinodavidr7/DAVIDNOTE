# Resolución del Problema de Autorizados en Movimientos (Fiados)

## Diagnóstico del Problema
1. **Falta de titular en Supabase para Kelvin David:** Kelvin David (`CU-27001-161010`) era el único cliente que no tenía una fila de titular en la tabla `autorizados` de Supabase. Al descargar datos remotos (`pullDataFromSupabase`), el bucle local de inicialización le generaba un titular dinámico y lo insertaba con `unshift` al inicio de la lista de autorizados locales.
2. **Falta de snapshot inmutable en el movimiento:** Al registrar un fiado (`registrarFiado`), no se grababan directamente en el registro `nuevoMov` los campos `autorizadoNombre` y `autorizadoParentesco`.
3. **Sobrescritura errónea en `getHistorialAdmin()` y `getGastosDiariosCliente()`:** Al armar el historial en pantalla, la función buscaba `mapaAut.get(m.idAutorizado)` sin validar si `aut.idCliente === m.idCliente`. Si los identificadores numéricos locales se desplazaban o colisionaban, el movimiento mostraba a Kelvin David en la cuenta de Angélica Hernández y sobrescribía el nombre real de Esmerlin.
4. **Ordenación no determinista al consultar Supabase:** La consulta `supabase.from('autorizados').select('*')` no tenía cláusula `order('created_at')`.

## Correcciones Aplicadas
1. **Registro oficial del titular en Supabase:** Se insertó la fila de titular correspondiente a Kelvin David en la tabla `autorizados` de Supabase (`id: 729046c3-4185-4db8-88b2-d66baa501071`).
2. **Snapshot inmutable al registrar fiados:** En `storeService.ts` (`registrarFiado`), se capturan inmediatamente `autorizadoNombre` y `autorizadoParentesco` desde la persona seleccionada (o titular) y se almacenan en `nuevoMov`, quedando guardados permanentemente.
3. **Blindaje de consultas de historial:** En `getHistorialAdmin()` y `getGastosDiariosCliente()`, se respeta siempre el snapshot `m.autorizadoNombre`. Si se requiere resolver por ID, se exige estrictamente que `Number(aut.idCliente) === Number(m.idCliente)`, imposibilitando cualquier cruce con clientes ajenos.
4. **Sincronización determinista y ordenada:** Se agregó `.order('created_at', { ascending: true })` en `supabaseSyncService.ts`, y se validó en `mappedMovimientos` que el autorizado pertenezca al mismo `cliente_id` del movimiento.
5. **Estabilidad de índices locales:** Se reemplazó `unshift` por `push` al registrar titulares locales para evitar alteraciones de orden.
