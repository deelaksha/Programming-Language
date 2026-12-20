/**
 * The Linux device model's discovery → match → probe → bind → remove sequence, as a step trace (Module 14).
 * The function names are the real kernel ones (drivers/base/dd.c, drivers/pci/); the trace is a simplified model.
 */

export interface PciId { vendor: number; device: number }
export interface DriverDef { name: string; module: string; ids: PciId[] }
/** ID-table entries reduced to vendor:device (device -1 = PCI_ANY_ID). virtio_pci really matches every device of vendor 0x1af4 and rejects unsupported ones in probe. */
export const DRIVERS: DriverDef[] = [
  { name: 'virtio-pci', module: 'virtio_pci', ids: [{ vendor: 0x1af4, device: -1 }] },
  { name: 'e1000', module: 'e1000', ids: [{ vendor: 0x8086, device: 0x100e }] },
  { name: 'i801_smbus', module: 'i2c_i801', ids: [{ vendor: 0x8086, device: 0x2930 }] },
];
export interface DeviceDef { bdf: string; id: PciId; what: string }
export const DEVICES: DeviceDef[] = [
  { bdf: '0000:01:00.0', id: { vendor: 0x1af4, device: 0x1041 }, what: 'virtio-net (captured on the course VM)' },
  { bdf: '0000:00:1f.3', id: { vendor: 0x8086, device: 0x2930 }, what: 'ICH9 SMBus controller (captured on the course VM)' },
  { bdf: '0000:07:00.0', id: { vendor: 0x8086, device: 0x100e }, what: 'Intel 82540EM e1000 NIC (example)' },
  { bdf: '0000:08:00.0', id: { vendor: 0x1234, device: 0xabcd }, what: 'unknown device (example: no driver claims it)' },
];
export type ProbeResult = 'ok' | 'enodev' | 'defer';
export interface BindStep { stage: string; where: string; title: string; note: string; code?: string; bound?: string | null; tone?: 'ok' | 'warn' | 'err' }

const h4 = (v: number) => v.toString(16).padStart(4, '0');
export function modalias(id: PciId) { return `pci:v0000${h4(id.vendor).toUpperCase()}d0000${h4(id.device).toUpperCase()}sv*sd*bc*sc*i*`; }
export function matchDriver(id: PciId): DriverDef | undefined {
  return DRIVERS.find(d => d.ids.some(x => x.vendor === id.vendor && (x.device === -1 || x.device === id.device)));
}

export function bindTrace(dev: DeviceDef, result: ProbeResult, withRemove: boolean): BindStep[] {
  const id = `${h4(dev.id.vendor)}:${h4(dev.id.device)}`;
  const s: BindStep[] = [];
  s.push({ stage: 'discover', where: 'PCI core', title: 'Enumeration finds the device', code: 'pci_scan_slot() → pci_scan_device() → pci_setup_device()',
    note: `At boot (or on hot-plug) the PCI core reads config space at ${dev.bdf}: vendor/device ${id}, class, BARs. It creates a struct pci_dev, which embeds the generic struct device every bus uses.` });
  s.push({ stage: 'add', where: 'driver core', title: 'device_add(): the device appears in sysfs', code: `/sys/bus/pci/devices/${dev.bdf}`,
    note: 'pci_device_add() → device_add() registers the device with the driver core: it gets a sysfs directory, and the core sends a uevent "ADD" to user space.' });
  s.push({ stage: 'uevent', where: 'udev (user space)', title: 'uevent with MODALIAS', code: `MODALIAS=${modalias(dev.id)}`,
    note: 'udev receives the uevent. Its MODALIAS string encodes the IDs. "modprobe <alias>" looks it up in modules.alias, which depmod built from every module\'s MODULE_DEVICE_TABLE, and loads the matching module if it is not built in or loaded already.' });
  const drv = matchDriver(dev.id);
  if (!drv) {
    s.push({ stage: 'match', where: 'driver core', title: 'No driver matches', tone: 'warn', bound: null,
      note: `No ID table contains ${id}. That is not an error: the device stays in sysfs with no "driver" link, unbound. lspci still lists it, without "Kernel driver in use". Loading a matching module later, or writing the ID to a driver's new_id file, would trigger matching again.` });
    return s;
  }
  s.push({ stage: 'register', where: `module ${drv.module}`, title: 'module_init → pci_register_driver()', code: `static struct pci_driver ${drv.module}_driver = {\n  .name = "${drv.name}", .id_table = ids,\n  .probe = ..._probe, .remove = ..._remove,\n};\nmodule_pci_driver(${drv.module}_driver);`,
    note: `The module's init function registers its struct pci_driver. driver_register() adds it to the PCI bus's driver list and walks the bus's devices that have no driver yet, trying each one (the other order also happens: a new device is tried against all registered drivers).` });
  s.push({ stage: 'match', where: 'PCI bus', title: `pci_bus_match(): ${id} is in the ID table`, code: (() => { const e = drv.ids.find(x => x.vendor === dev.id.vendor && (x.device === -1 || x.device === dev.id.device))!; return `pci_match_id(${drv.module}_ids, pdev) → { PCI_DEVICE(0x${h4(e.vendor)}, ${e.device === -1 ? 'PCI_ANY_ID' : '0x' + h4(e.device)}) }`; })(),
    note: `For each (device, driver) pair the core calls the bus's match function. PCI compares the device's vendor, device, subsystem IDs and class with each entry of the driver's id_table (PCI_ANY_ID matches anything). The device ${id} matches an entry of ${drv.name}.` });
  s.push({ stage: 'probe', where: 'driver core', title: 'really_probe() → pci_device_probe() → probe()', code: `static int ..._probe(struct pci_dev *pdev, const struct pci_device_id *id)`,
    note: 'The core sets dev->driver tentatively and calls the bus probe, which calls the driver\'s probe() with the matching table entry. Probe usually: pci_enable_device(), request the BARs, map them, set the DMA mask, allocate rings, request IRQs, and register with a subsystem (for a NIC: register_netdev).' });
  if (result === 'enodev') {
    s.push({ stage: 'fail', where: 'driver', title: 'probe() returns -ENODEV', tone: 'err', bound: null, code: 'return -ENODEV;',
      note: 'Probe decides the device is not one it can drive (for example a hardware revision check failed). Before returning, it must undo what it did (or use devm_ managed resources, which the core releases automatically). The core clears dev->driver and the device stays unbound. -ENODEV and -ENXIO mean "not my device" and are only logged at debug level; other errors are logged as a failed probe. Another driver whose table also matches may still get its turn.' });
    return s;
  }
  if (result === 'defer') {
    s.push({ stage: 'defer', where: 'driver', title: 'probe() returns -EPROBE_DEFER', tone: 'warn', bound: null, code: 'clk = devm_clk_get(&pdev->dev, NULL);\nif (IS_ERR(clk)) return PTR_ERR(clk);  /* -EPROBE_DEFER */',
      note: 'A resource the driver needs (a clock, regulator, GPIO, PHY…) is provided by another driver that has not probed yet. Returning -EPROBE_DEFER puts the device on the deferred-probe list instead of failing it.' });
    s.push({ stage: 'retry', where: 'driver core', title: 'Retried after another driver binds', code: 'driver_deferred_probe_trigger()',
      note: 'Every time some other device binds successfully, the core re-tries the deferred list. When the supplier is ready, probe runs again from the start and this time succeeds. (/sys/kernel/debug/devices_deferred lists what is still waiting.)' });
  }
  s.push({ stage: 'bound', where: 'driver core', title: 'probe() returns 0: bound', tone: 'ok', bound: drv.name, code: `/sys/bus/pci/devices/${dev.bdf}/driver -> …/drivers/${drv.name}`,
    note: `driver_bound() records the binding: the device's "driver" symlink now points at ${drv.name}, and lspci -v shows "Kernel driver in use: ${drv.name}". Only one driver can be bound to a device at a time.` });
  if (withRemove) {
    s.push({ stage: 'unbind', where: 'user / driver core', title: 'Unbind requested', code: `echo ${dev.bdf} > /sys/bus/pci/drivers/${drv.name}/unbind   # root only`,
      note: 'Removal starts when the module is unloaded (rmmod), the device is hot-unplugged, or root writes to the unbind file. The core calls device_release_driver().' });
    s.push({ stage: 'remove', where: 'driver', title: 'remove() undoes probe in reverse', code: 'unregister_netdev(); free_irq(); dma_free_coherent();\npci_iounmap(); pci_release_regions(); pci_disable_device();',
      note: 'The driver stops the device and releases everything probe acquired, in the reverse order, so nothing is freed while something else still uses it. Then devres frees the devm_ resources (also in reverse order).' });
    s.push({ stage: 'unbound', where: 'driver core', title: 'Device unbound', tone: 'ok', bound: null,
      note: 'The "driver" symlink disappears. The struct pci_dev still exists (the hardware is still there) until it is removed from the bus, so binding again (bind file, or reloading the module) runs probe again on the same device.' });
  }
  return s;
}
