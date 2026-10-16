// KVM/libvirt 虚拟机导出：生成可被 virsh define 的 libvirt domain XML
// 网卡通过 OVS virtualport 接入 br-int，interfaceid 对齐逻辑端口 iface-id，
// ovn-controller 据此把 OVS 端口绑定到本机 chassis 上对应的逻辑端口。

const DEFAULT_BRIDGE = 'br-int'

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

// diskBus -> 目标设备名前缀（virtio 用 vd*，其余用 sd*）
function diskTargetDev(bus) {
  return bus === 'virtio' ? 'vda' : 'sda'
}

// 生成单个 KVM 虚拟机的 domain XML
// info: { port, bridge }；port 为逻辑交换机端口名（= OVS iface-id），未挂端口时省略 virtualport
export function buildKvmDomainXml(vm, info = {}) {
  const d = (vm && vm.data) || {}
  const name = d.name || 'vm'
  const vcpu = Math.max(1, Number(d.vcpu) || 2)
  const memory = Math.max(1, Number(d.memory) || 2048)
  const machine = d.machine || 'q35'
  const firmware = d.firmware || 'bios'
  const diskPath = d.diskPath || `/var/lib/libvirt/images/${name}.qcow2`
  const diskFormat = d.diskFormat || 'qcow2'
  const diskBus = d.diskBus || 'virtio'
  const mac = d.mac || ''
  const bridge = info.bridge || DEFAULT_BRIDGE
  const port = info.port || null

  const lines = []
  const p = (s = '') => lines.push(s)

  p('<!-- 由 OVN Designer 生成：将本文件拷贝到宿主机后执行 virsh define <本文件> 即可创建/更新该虚拟机 -->')
  p("<domain type='kvm'>")
  p(`  <name>${esc(name)}</name>`)
  p(`  <memory unit='MiB'>${memory}</memory>`)
  p(`  <vcpu>${vcpu}</vcpu>`)
  p('  <os>')
  p(`    <type arch='x86_64' machine='${esc(machine)}'>hvm</type>`)
  if (firmware === 'uefi') {
    p("    <loader readonly='yes' type='pflash'>/usr/share/OVMF/OVMF_CODE.fd</loader>")
    p(`    <nvram>/var/lib/libvirt/qemu/nvram/${esc(name)}_VARS.fd</nvram>`)
  }
  p('  </os>')
  p('  <features>')
  p('    <acpi/>')
  p('    <apic/>')
  p('  </features>')
  p("  <cpu mode='host-passthrough'/>")
  p('  <devices>')
  p('    <emulator>/usr/bin/qemu-system-x86_64</emulator>')
  p("    <disk type='file' device='disk'>")
  p(`      <driver name='qemu' type='${esc(diskFormat)}'/>`)
  p(`      <source file='${esc(diskPath)}'/>`)
  p(`      <target dev='${diskTargetDev(diskBus)}' bus='${esc(diskBus)}'/>`)
  p('    </disk>')
  // 网卡：接入 OVS 网桥，interfaceid 即 ovn-controller 匹配的 iface-id
  p("    <interface type='bridge'>")
  if (mac) p(`      <mac address='${esc(mac)}'/>`)
  p(`      <source bridge='${esc(bridge)}'/>`)
  if (port) {
    p("      <virtualport type='openvswitch'>")
    p(`        <parameters interfaceid='${esc(port)}'/>`)
    p('      </virtualport>')
  }
  p("      <model type='virtio'/>")
  p('    </interface>')
  // 串口/控制台：便于 virsh console 登录
  p("    <serial type='pty'>")
  p("      <target port='0'/>")
  p('    </serial>')
  p("    <console type='pty'>")
  p("      <target type='serial' port='0'/>")
  p('    </console>')
  p("    <graphics type='vnc' autoport='yes' listen='0.0.0.0'/>")
  p('    <video>')
  p("      <model type='virtio'/>")
  p('    </video>')
  p('  </devices>')
  p('</domain>')
  return lines.join('\n') + '\n'
}
