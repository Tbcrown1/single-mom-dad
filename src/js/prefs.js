// Per-device choices. Nothing sensitive.
export function dataSaver() {
  try {
    const v = localStorage.getItem('smd_data_saver');
    if (v === '1') return true;
    if (v === '0') return false;
  } catch { /* private mode */ }
  return navigator.connection?.saveData === true;
}
export function setDataSaver(on) {
  try { localStorage.setItem('smd_data_saver', on ? '1' : '0'); } catch { /* private mode */ }
}
