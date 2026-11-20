import { recargarSaldosClientes } from '../src/services/recargarSaldosClientes';

async function main() {
  const resultado = await recargarSaldosClientes({
    onLog: (line) => console.log(line)
  });

  console.log('\n=== RESUMEN DE EJECUCIÓN ===');
  console.log(`Fecha: ${resultado.ejecutadoEn}`);
  console.log(`Total clientes revisados: ${resultado.totalClientes}`);
  console.log(`Total movimientos revisados: ${resultado.totalMovimientos}`);
  console.log(`Clientes con campo saldo actualizado: ${resultado.clientesConSaldoCorregido}`);
  console.log(`Clientes con estados FIFO reparados: ${resultado.clientesConFifoCorregido}`);
}

main().catch((err) => {
  console.error('Error ejecutando recargarSaldosClientes:', err);
  process.exit(1);
});
