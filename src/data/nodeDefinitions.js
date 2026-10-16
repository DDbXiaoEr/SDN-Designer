// 节点类型元数据：定义所有可拖拽的网络节点类型、默认属性、展示摘要与连接规则
// label / summary 键为 i18n key，组件中通过 t() 翻译

import { defaultRegion, defaultZone, regionOptions } from './regions.js'
import { chargeTypeOptions, defaultChargeType } from './chargeTypes.js'
import { defaultDiskType } from './disks.js'
import {
  instanceImageOptions,
  instanceTypeCatalog,
  defaultImage,
  defaultInstanceType,
} from '../store/catalog.js'

export const CATEGORIES = {
  ovn: { label: 'categories.ovn', color: 'var(--ovn)' },
  cloud: { label: 'categories.cloud', color: 'var(--cloud)' },
}

export const NODE_TYPES = {
  LogicalSwitch: {
    category: 'ovn',
    label: 'nodes.logicalSwitch',
    badge: 'LS',
    defaults: () => ({
      name: 'ls1',
      subnet: '10.0.0.0/24',
      // 标记为外部网络（provider/localnet）：导出 localnet 端口
      isExternal: false,
      // localnet 的 network_name，与宿主机 ovn-bridge-mappings 对应
      networkName: 'external',
      // 外部网段需设 unknown，未知单播才会泛洪
      unknownAddresses: true,
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'subnet', label: 'fields.subnet', type: 'text' },
      { key: 'isExternal', label: 'fields.isExternal', type: 'checkbox' },
    ],
    summary: (d) => {
      const rows = [['summary.cidr', d.subnet]]
      if (d.isExternal) rows.push(['summary.type', d.networkName || 'external'])
      return rows
    },
  },
  LogicalRouter: {
    category: 'ovn',
    label: 'nodes.logicalRouter',
    badge: 'LR',
    defaults: () => ({
      name: 'lr1',
      externalNetwork: false,
      // localnet 的 network_name，默认 external
      externalNetworkName: 'external',
      // 外部口地址；留空导出时取关联外部子网的网关地址，可手改
      externalIp: '',
      externalMac: '',
      // 是否分布式网关
      distributed: false,
      // 外部口网关 chassis：[{ hostId, priority }]，优先级高者优先
      gatewayChassis: [],
      // NAT 规则：[{ type, externalIp, logicalIp, logicalPort, externalMac, enabled }]
      nats: [],
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'externalNetwork', label: 'fields.externalNetwork', type: 'checkbox' },
      { key: 'externalNetworkName', label: 'fields.externalNetworkName', type: 'text', when: (d) => !!d.externalNetwork },
      { key: 'externalIp', label: 'fields.externalIp', type: 'text', when: (d) => !!d.externalNetwork },
      { key: 'externalMac', label: 'fields.externalMac', type: 'text', when: (d) => !!d.externalNetwork },
      { key: 'distributed', label: 'fields.distributed', type: 'checkbox', when: (d) => !!d.externalNetwork },
    ],
    summary: (d) => {
      const rows = []
      if (d.externalNetwork) {
        rows.push(['summary.type', d.distributed ? 'distributed' : 'centralized'])
        if (d.externalIp) rows.push(['summary.ip', d.externalIp])
        if ((d.nats || []).length) rows.push(['summary.nat', String(d.nats.length)])
      }
      return rows
    },
  },
  Host: {
    category: 'ovn',
    label: 'nodes.host',
    badge: 'HOST',
    // 隧道互联 + 交换机部署 + 多台 KVM 虚拟机接入，target 侧留足
    handles: { source: 4, target: 8 },
    defaults: () => ({
      name: 'host1',
      encapType: 'geneve',
      controller: false,
      // 网卡角色 role: tunnel（隧道封装）/ external（外部网络）/ mgmt（管理）
      nics: [{ name: 'eth0', ip: '192.168.1.10', role: 'tunnel', tunnel: true }],
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      {
        key: 'encapType',
        label: 'fields.encapType',
        type: 'select',
        options: [
          { value: 'geneve', label: 'Geneve' },
          { value: 'vxlan', label: 'VXLAN' },
          { value: 'stt', label: 'STT' },
        ],
      },
      { key: 'controller', label: 'fields.controller', type: 'checkbox' },
    ],
    summary: (d) => {
      const nic = nicByRole(d, 'tunnel') || (d.nics || [])[0]
      return [
        ['summary.encap', d.encapType],
        ['summary.nic', nic ? `${nic.name} ${nic.ip}` : '-'],
      ]
    },
  },
  Cluster: {
    category: 'ovn',
    label: 'nodes.cluster',
    badge: 'CLUSTER',
    hidden: true,
    handles: { source: 2, target: 2 },
    defaults: () => ({
      name: 'cluster1',
      hostCount: 0,
    }),
    fields: [],
    summary: (d) => [['summary.hosts', String(d.hostCount ?? 0)]],
  },
  VM: {
    category: 'ovn',
    label: 'nodes.vm',
    badge: 'VM',
    // 需同时挂逻辑交换机、部署到宿主机
    handles: { source: 4, target: 2 },
    defaults: () => ({
      name: 'vm1',
      ip: '10.0.0.2',
      mac: '02:00:00:00:00:02',
      // KVM 域规格：导出为可 virsh define 的 libvirt domain XML
      vcpu: 2,
      memory: 2048,
      // 留空时导出按名称推导 /var/lib/libvirt/images/<name>.qcow2
      diskPath: '',
      diskFormat: 'qcow2',
      diskBus: 'virtio',
      machine: 'q35',
      firmware: 'bios',
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'ip', label: 'fields.ip', type: 'text' },
      { key: 'mac', label: 'fields.mac', type: 'text' },
      { key: 'vcpu', label: 'fields.vcpu', type: 'number' },
      { key: 'memory', label: 'fields.memory', type: 'number' },
      {
        key: 'diskPath',
        label: 'fields.diskPath',
        type: 'text',
        placeholder: 'inspector.vmDiskPathPlaceholder',
      },
      {
        key: 'diskFormat',
        label: 'fields.diskFormat',
        type: 'select',
        options: [
          { value: 'qcow2', label: 'qcow2' },
          { value: 'raw', label: 'raw' },
        ],
      },
      {
        key: 'diskBus',
        label: 'fields.diskBus',
        type: 'select',
        options: [
          { value: 'virtio', label: 'virtio' },
          { value: 'scsi', label: 'scsi' },
          { value: 'sata', label: 'sata' },
        ],
      },
      {
        key: 'machine',
        label: 'fields.machine',
        type: 'select',
        options: [
          { value: 'q35', label: 'q35' },
          { value: 'pc', label: 'pc (i440fx)' },
        ],
      },
      {
        key: 'firmware',
        label: 'fields.firmware',
        type: 'select',
        options: [
          { value: 'bios', label: 'BIOS' },
          { value: 'uefi', label: 'UEFI' },
        ],
      },
    ],
    summary: (d) => [
      ['summary.ip', d.ip],
      ['summary.mac', d.mac],
      ['summary.vcpu', `${Math.max(1, Number(d.vcpu) || 2)} vCPU`],
      ['summary.memory', `${Math.max(1, Number(d.memory) || 2048)} MiB`],
    ],
  },
  VPC: {
    category: 'cloud',
    label: 'nodes.vpc',
    badge: 'VPC',
    // 一个 VPC 通常挂多个子网/路由表/对等连接，source 侧支持一对多
    handles: { source: 8, target: 2 },
    defaults: (vendor) => ({
      name: 'vpc1',
      cidr: '10.0.0.0/16',
      region: defaultRegion(vendor),
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'cidr', label: 'fields.cidr', type: 'text' },
      {
        key: 'region',
        label: 'fields.region',
        type: 'select',
        options: (vendor) => regionOptions(vendor),
      },
    ],
    summary: (d) => [
      ['summary.cidr', d.cidr],
      ['summary.region', d.region],
    ],
  },
  Subnet: {
    category: 'cloud',
    label: 'nodes.subnet',
    badge: 'VSW',
    // 一个子网可承载多台 ECS，并连接网关/路由表，source 侧支持一对多
    handles: { source: 8, target: 2 },
    defaults: (vendor) => ({
      name: 'vsw1',
      cidr: '10.0.1.0/24',
      zone: defaultZone(vendor),
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'cidr', label: 'fields.cidr', type: 'text' },
      { key: 'zone', label: 'fields.zone', type: 'text' },
    ],
    summary: (d) => [
      ['summary.cidr', d.cidr],
      ['summary.zone', d.zone],
    ],
  },
  Gateway: {
    category: 'cloud',
    label: 'nodes.gateway',
    badge: 'GW',
    // 一个 NAT 网关需接入多个子网并绑定 EIP，target 侧支持一对多
    handles: { source: 2, target: 8 },
    defaults: () => ({
      name: 'nat1',
    }),
    fields: [{ key: 'name', label: 'fields.name', type: 'text' }],
    summary: () => [['summary.type', 'NAT']],
  },
  Eip: {
    category: 'cloud',
    label: 'nodes.eip',
    badge: 'EIP',
    defaults: () => ({
      name: 'eip1',
      // 数量 >1 时代表多个公网 IP，导出为 Terraform count
      count: 1,
      bandwidth: 5,
      internetChargeType: 'payByTraffic',
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'count', label: 'fields.count', type: 'number' },
      { key: 'bandwidth', label: 'fields.bandwidth', type: 'text' },
      {
        key: 'internetChargeType',
        label: 'fields.internetChargeType',
        type: 'select',
        options: [
          { value: 'payByTraffic', label: 'internetChargeTypes.traffic' },
          { value: 'payByBandwidth', label: 'internetChargeTypes.bandwidth' },
        ],
      },
    ],
    summary: (d) => {
      const rows = [
        ['summary.bandwidth', `${d.bandwidth} Mbps`],
        ['summary.charge', d.internetChargeType === 'payByBandwidth' ? 'PayByBandwidth' : 'PayByTraffic'],
      ]
      if (Number(d.count) > 1) rows.push(['summary.count', String(Math.floor(Number(d.count)))])
      return rows
    },
  },
  SecurityGroup: {
    category: 'cloud',
    label: 'nodes.securityGroup',
    badge: 'SG',
    defaults: () => ({
      name: 'sg1',
      rules: [
        { direction: 'ingress', protocol: 'tcp', port: '22/22', cidr: '0.0.0.0/0', description: 'SSH' },
      ],
    }),
    fields: [{ key: 'name', label: 'fields.name', type: 'text' }],
    summary: (d) => [['summary.rules', String(d.rules.length)]],
  },
  Instance: {
    category: 'cloud',
    label: 'nodes.instance',
    badge: 'ECS',
    // 实例可被 Subnet/Eip/KeyPair 接入，并可挂多个安全组
    handles: { source: 4, target: 4 },
    defaults: (vendor) => ({
      name: 'ecs1',
      // 数量 >1 时代表多台同规格实例，导出为 Terraform count
      count: 1,
      imageId: defaultImage(vendor),
      instanceType: defaultInstanceType(vendor),
      chargeType: defaultChargeType(),
      privateIp: '10.0.1.10',
      loginType: 'keyPair',
      keyPair: '',
      password: '',
      // 部署 GPU 实例：规格/镜像切到 GPU 清单，并可配置驱动安装
      gpu: false,
      gpuDriver: 'none',
      gpuDriverVersion: '',
      systemDisk: { type: defaultDiskType(vendor), size: 40 },
      dataDisks: [],
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'count', label: 'fields.count', type: 'number' },
      { key: 'gpu', label: 'fields.gpu', type: 'checkbox' },
      {
        key: 'imageId',
        label: 'fields.imageId',
        type: 'combo',
        options: (vendor, data) => instanceImageOptions(vendor, !!(data && data.gpu)),
      },
      {
        key: 'instanceType',
        label: 'fields.instanceType',
        type: 'combo',
        options: (vendor, data, region) => instanceTypeCatalog(vendor, !!(data && data.gpu), region),
      },
      {
        key: 'chargeType',
        label: 'fields.chargeType',
        type: 'select',
        options: (vendor) => chargeTypeOptions(vendor),
      },
      { key: 'privateIp', label: 'fields.privateIp', type: 'text' },
      {
        key: 'loginType',
        label: 'fields.loginType',
        type: 'select',
        options: [
          { value: 'keyPair', label: 'fields.keyPair' },
          { value: 'password', label: 'fields.password' },
        ],
      },
      { key: 'keyPair', label: 'fields.keyPair', type: 'text', when: (d) => d.loginType !== 'password' },
      { key: 'password', label: 'fields.password', type: 'password', when: (d) => d.loginType === 'password' },
    ],
    summary: (d) => {
      const disk = d.systemDisk || {}
      const sys = Number(disk.size) > 0 ? Number(disk.size) : 40
      const dataCount = (d.dataDisks || []).filter((x) => Number(x.size) > 0).length
      const rows = [
        ['summary.ip', d.privateIp],
        ['summary.spec', d.instanceType],
        ['summary.disk', dataCount ? `${sys} + ${dataCount}` : String(sys)],
      ]
      if (Number(d.count) > 1) rows.push(['summary.count', String(Math.floor(Number(d.count)))])
      if (d.gpu) rows.push(['summary.gpu', 'GPU'])
      return rows
    },
  },
  LoadBalancer: {
    category: 'cloud',
    label: 'nodes.loadBalancer',
    badge: 'LB',
    // 可接入多个 ECS/子网/VPC 作为后端来源，target 侧支持一对多
    handles: { source: 2, target: 8 },
    defaults: () => ({
      name: 'lb1',
      internal: false,
      // 阿里云专属负载均衡类型与高级配置（clb 传统型/alb 应用型/nlb 网络型/gwlb 网关型）；
      // 其他厂商忽略该对象，保持原有单类型行为
      lbConfig: {
        type: 'clb',
        // 通用
        ipVersion: 'ipv4',
        scheduler: 'wrr',
        // CLB（传统型）
        spec: 'slb.s2.small',
        internetChargeType: 'paybytraffic',
        bandwidth: 10,
        // ALB（应用型）
        edition: 'Basic',
        addressAllocatedMode: 'Dynamic',
        stickySession: false,
        // ALB/NLB/GWLB 共用
        connectionDrain: false,
        // NLB（网络型）
        crossZone: true,
        preserveClientIp: false,
        proxyProtocol: false,
        // GWLB（网关型）
        serverFailoverMode: 'NoRebalance',
        // 腾讯云 GWLB 目标组协议：TENCENT_GENEVE | AWS_GENEVE
        geneveProtocol: 'TENCENT_GENEVE',
      },
      // 每条规则 = 一个监听器（协议+端口）+ 后端实例（穿梭框选择，存实例节点 id）+ 健康检查
      rules: [
        {
          protocol: 'tcp',
          port: '80',
          backends: [],
          // 健康检查：protocol 为检查协议（tcp/http/https），port 留空表示用后端端口；
          // method/body 仅 HTTP(S) 检查适用（请求体各厂商 Terraform 资源均不支持，导出时告警）
          healthCheck: {
            enabled: true,
            protocol: 'tcp',
            method: 'GET',
            path: '/',
            body: '',
            port: '',
            interval: 5,
            timeout: 2,
            healthyThreshold: 3,
            unhealthyThreshold: 3,
          },
        },
      ],
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      { key: 'internal', label: 'fields.internal', type: 'checkbox' },
    ],
    summary: (d) => [
      ['summary.listeners', String((d.rules || []).length)],
      ['summary.type', d.internal ? 'intranet' : 'internet'],
    ],
  },
  RouteTable: {
    category: 'cloud',
    label: 'nodes.routeTable',
    badge: 'RT',
    defaults: () => ({
      name: 'rt1',
      routes: [{ destination: '0.0.0.0/0', nextHopType: 'NatGateway', nextHop: '' }],
    }),
    fields: [{ key: 'name', label: 'fields.name', type: 'text' }],
    summary: (d) => [['summary.routes', String(d.routes.length)]],
  },
  Interconnect: {
    category: 'cloud',
    label: 'nodes.interconnect',
    badge: 'PEER',
    handles: { source: 1, target: 8 },
    defaults: () => ({
      name: 'peer1',
    }),
    fields: [{ key: 'name', label: 'fields.name', type: 'text' }],
    summary: () => [['summary.type', 'VPC Peering']],
  },
  KeyPair: {
    category: 'cloud',
    label: 'nodes.keyPair',
    badge: 'KEY',
    // 一个密钥对可绑定多个实例，target 连接点留足
    handles: { source: 2, target: 4 },
    defaults: () => ({
      name: 'key1',
      // create：由 Terraform 新建；existing：关联云上已有密钥对
      mode: 'create',
    }),
    fields: [
      { key: 'name', label: 'fields.name', type: 'text' },
      {
        key: 'mode',
        label: 'fields.keyPairMode',
        type: 'select',
        options: [
          { value: 'create', label: 'keyPairModes.create' },
          { value: 'existing', label: 'keyPairModes.existing' },
        ],
      },
    ],
    summary: (d) => [['summary.keyPairMode', d.mode === 'existing' ? 'existing' : 'create']],
  },
}

// 连接规则：source 类型 -> target 类型，带关系标签（i18n key）
export const CONNECTION_RULES = [
  { source: 'VM', target: 'LogicalSwitch', label: 'connections.vmToSwitch' },
  { source: 'VM', target: 'Host', label: 'connections.vmToHost' },
  { source: 'LogicalSwitch', target: 'LogicalRouter', label: 'connections.switchToRouter' },
  { source: 'LogicalRouter', target: 'LogicalSwitch', label: 'connections.routerToSwitch' },
  { source: 'Host', target: 'Host', label: 'connections.hostToHost' },
  { source: 'LogicalSwitch', target: 'Host', label: 'connections.switchToHost' },
  // 连到集群 = 部署到该 zone 内全部计算节点
  { source: 'LogicalSwitch', target: 'Cluster', label: 'connections.switchToCluster' },
  { source: 'VPC', target: 'Cluster', label: 'connections.vpcToCluster' },
  { source: 'Cluster', target: 'Host', label: 'connections.clusterToController' },
  { source: 'VPC', target: 'Subnet', label: 'connections.vpcToSubnet' },
  { source: 'Subnet', target: 'Instance', label: 'connections.subnetToInstance' },
  { source: 'Instance', target: 'SecurityGroup', label: 'connections.instanceToSg' },
  { source: 'KeyPair', target: 'Instance', label: 'connections.keyPairToInstance' },
  { source: 'Eip', target: 'Instance', label: 'connections.eipToInstance' },
  { source: 'Eip', target: 'Gateway', label: 'connections.eipToGateway' },
  { source: 'Subnet', target: 'Gateway', label: 'connections.subnetToGateway' },
  { source: 'Instance', target: 'Gateway', label: 'connections.instanceToGateway' },
  { source: 'VPC', target: 'Gateway', label: 'connections.vpcToGateway' },
  { source: 'Instance', target: 'LoadBalancer', label: 'connections.instanceToLb' },
  { source: 'Subnet', target: 'LoadBalancer', label: 'connections.subnetToLb' },
  { source: 'VPC', target: 'LoadBalancer', label: 'connections.vpcToLb' },
  { source: 'Subnet', target: 'RouteTable', label: 'connections.subnetToRouteTable' },
  { source: 'VPC', target: 'RouteTable', label: 'connections.subnetToRouteTable' },
  { source: 'VPC', target: 'Interconnect', label: 'connections.vpcToInterconnect' },
]

export function canConnect(sourceType, targetType) {
  return CONNECTION_RULES.find(
    (r) => r.source === sourceType && r.target === targetType
  )
}

export function isControllerHost(node) {
  return !!(node && node.type === 'Host' && node.data && node.data.controller)
}

// 网卡角色：tunnel / external / mgmt；兼容旧设计的 tunnel 布尔字段
export function nicRole(nic) {
  if (!nic) return 'mgmt'
  if (nic.role) return nic.role
  return nic.tunnel ? 'tunnel' : 'mgmt'
}

export function nicByRole(hostOrData, role) {
  const nics = (hostOrData && hostOrData.nics) || []
  return nics.find((n) => nicRole(n) === role) || null
}

// 计算节点之间的隧道互联才会归并为 Cluster；与控制节点的连线不参与
export function isComputeTunnel(source, target) {
  return !!(
    source &&
    target &&
    source.type === 'Host' &&
    target.type === 'Host' &&
    !isControllerHost(source) &&
    !isControllerHost(target)
  )
}

// 控制面：拖线双向都允许，落边统一成「集群/计算节点 → 控制节点」（箭头指向控制节点）
export function resolveConnection(source, target) {
  if (!source || !target) return null
  if (
    (source.type === 'Cluster' && target.type === 'Host' && isControllerHost(target)) ||
    (source.type === 'Host' && isControllerHost(source) && target.type === 'Cluster')
  ) {
    return { source: 'Cluster', target: 'Host', label: 'connections.clusterToController' }
  }
  if (source.type === 'Host' && target.type === 'Host') {
    if (isControllerHost(source) && isControllerHost(target)) return null
    if (isControllerHost(source) || isControllerHost(target)) {
      return { source: 'Host', target: 'Host', label: 'connections.hostToController' }
    }
  }
  return canConnect(source.type, target.type) || null
}

function isJoinerToController(from, to) {
  if (!from || !to || !isControllerHost(to)) return false
  if (from.type === 'Cluster') return true
  return from.type === 'Host' && !isControllerHost(from)
}

// 落边/加载时统一成接入方 → 控制节点，连接点随端点对调
export function orientControlPlaneConnection(source, target, conn) {
  if (isJoinerToController(source, target)) return conn
  if (!isJoinerToController(target, source)) return conn
  return {
    ...conn,
    source: conn.target,
    target: conn.source,
    sourceHandle: conn.targetHandle,
    targetHandle: conn.sourceHandle,
  }
}
