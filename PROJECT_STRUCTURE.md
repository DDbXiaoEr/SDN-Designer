# 项目结构

[English](./PROJECT_STRUCTURE.en.md) | 中文

> 本文件描述 OVN-Designer 的目录与模块职责。会话开始时应先阅读本文件，避免重复探索整个项目。

## 技术栈

- Vue 3（`<script setup>` 组合式 API）+ Vite
- Vue Flow（`@vue-flow/core` 及 background/controls/minimap 子包）——拖拽式节点画布
- vue-i18n v9 —— 国际化（zh-CN / en-US）

## 目录结构

```
OVN-Designer/
├── index.html                 # 入口 HTML（含首屏主题预设脚本，避免闪烁）
├── package.json               # 依赖与脚本 (dev / build / preview)
├── vite.config.js             # Vite 配置（@vitejs/plugin-vue）
├── .env.example               # 在线清单环境变量示例（VITE_CATALOG_*）
├── README.md / README.en.md   # 中英文说明
├── PROJECT_STRUCTURE.md / PROJECT_STRUCTURE.en.md # 本文件：目录结构与数据模型（中/英）
├── doc/                       # 使用文档与截图
│   ├── usage.md / usage.en.md # 使用指南（中英文；界面/操作/场景/导出/FAQ）
│   └── cloud-resources(.en).png / ovn-topology(.en).png # 中英文示例截图
├── server/                    # Go + Gin 在线清单服务（云厂商 AK/SK 代理，独立模块）
│   ├── main.go                # 入口：Gin 路由 / CORS / 优雅退出
│   ├── internal/config/       # 配置：YAML 文件（环境变量可覆盖，密钥全部可配置）
│   ├── internal/catalog/      # Item/Provider 抽象、TTL 缓存、HTTP 接口
│   ├── internal/inventory/    # 已有云资源拓扑（VPC/子网/实例等）抽象、TTL 缓存、HTTP 接口
│   ├── internal/provider/     # 腾讯/阿里/AWS/华为实现 + mock + 注册表（含库存拉取）
│   ├── internal/tfversion/    # Terraform provider 已发布版本（Registry 拉取 + 缓存 + mock）
│   ├── config.example.yaml    # 服务配置示例（复制为 config.yaml）
│   ├── config-generator.html  # config.yaml 生成网页（单文件，浏览器本地生成/下载）
│   └── README.md / README.en.md # 接口与运行说明（中英文）
└── src/
    ├── main.js                # 应用入口：createApp(App).use(i18n).mount('#app')
    ├── App.vue                # 主编排：画布、拖拽、连线校验（含可用区库存提示 toast）、示例加载、保存/导入、关联现有实例、导出、创建对话框、保存用户示例、侧边栏布局（折叠/调宽，localStorage 记忆）
    ├── styles/
    │   └── main.css           # 全局 CSS 变量与基础样式（浅色/深色主题令牌）
    ├── data/
    │   ├── nodeDefinitions.js # 节点类型元数据（唯一数据源）
    │   ├── vendors.js         # 云厂商列表 + 资源名/徽标按厂商解析 + provider 默认版本 + 切换厂商的节点配置迁移
    │   ├── regions.js         # 各云厂商地域列表与默认地域
    │   ├── chargeTypes.js     # 各云厂商实例计费方式（包年包月/按量付费/抢占式）
    │   ├── disks.js           # 各云厂商云盘类型（系统盘/数据盘）
    │   ├── outputs.js         # 云资源「创建后可获取」属性（资源 ID/公网 IP）
    │   ├── demo.js            # 内置示例拓扑（基础/负载均衡属云资源分类，OVN 组网属 OVN 分类；带 category 用于菜单分组；首次访问自动加载基础示例，工具栏下拉切换）
    │   ├── inventoryLayout.js # 云上库存图 → 画布节点/边布局
    │   ├── images.js          # 各云厂商本地内置镜像列表（在线清单兜底）
    │   └── instanceTypes.js   # 各云厂商本地内置实例规格列表（在线清单兜底）
    ├── store/
    │   ├── designer.js        # 状态管理（provide/inject 封装 useVueFlow）
    │   ├── catalog.js         # 镜像/实例规格清单：本地内置 + 在线 JSON/厂商 API 合并
    │   ├── inventory.js       # 按地域拉取已有云资源（来自 server /api/inventory）
    │   ├── providerVersions.js # Terraform provider 已发布版本（来自 server /api/providerVersions）
    │   ├── persistence.js     # 设计序列化/反序列化 + localStorage 自动保存 + 旧设计字段迁移（网卡 role、外部网络/NAT 默认值）
    │   ├── userDemos.js       # 用户保存的示例（云资源/OVN 分类，localStorage 持久化；增删改查 + 深拷贝加载）
    │   ├── theme.js           # 主题（light/dark）：<html data-theme> + localStorage，提供 setTheme/toggleTheme
    │   └── vendor.js          # 当前云厂商 + 各厂商 provider 版本（ref，持久化到 localStorage）
    ├── nodes/
    │   ├── BaseNode.vue       # 通用节点外观组件（徽标/名称/摘要/多连接点）
    │   ├── ClusterNode.vue    # 集群分组节点外观（Host 自动归并后的大节点）
    │   └── index.js           # nodeTypes 映射（markRaw(BaseNode) 复用）
    ├── components/
    │   ├── Palette.vue        # 左侧节点库（可拖拽，底部含浅色/深色主题切换；宽度由 App.vue 控制，可折叠）
    │   ├── Toolbar.vue        # 顶部工具栏（厂商/Provider 版本/语言下拉/加载示例分组/存为示例/清空/保存/导入/关联现有实例/导出）
    │   ├── ProviderVersionSelect.vue # Provider 版本输入 + 已发布版本下拉（搜索，选择生成 ~> 主.次）
    │   ├── Inspector.vue      # 右侧属性面板（只读摘要 + 编辑/删除按钮；宽度由 App.vue 控制，可折叠）
    │   ├── SaveDemoDialog.vue # 保存当前画布为示例对话框（名称 + 云资源/OVN 分类单选）
    │   ├── NodeEditorDialog.vue # 节点编辑弹窗（字段编辑 + 网卡/规则/路由/磁盘/输出分区）
│   ├── CreateHostDialog.vue # 创建宿主机对话框（填写网卡信息）
│   ├── ImportInventoryDialog.vue # 关联现有实例：选地域、拉取库存、预览后绘制到画布
│   ├── ExportModal.vue    # 导出结果弹窗（分组查看/复制/下载/打包 ZIP/填写凭证）
│   ├── MessagePanel.vue   # 底部消息区域（连线被拒等提示，可展开/收起/清空）
│   ├── TransferBox.vue    # 穿梭框（负载均衡后端选择，左候选/右已选）
│   └── CanvasScrollbars.vue # 画布滚动条（与 Vue Flow 视口联动的横/纵向滑块）
    ├── export/
    │   ├── utils.js           # 通用工具：CIDR/MAC/图关系/computeZones/download/createZip
    │   ├── ovn.js             # exportOvn(nodes, edges) -> {targets, xmlFiles, all}（按执行节点拆分 + KVM 域 XML）
    │   ├── kvm.js             # buildKvmDomainXml(vm, info)：生成可 virsh define 的 libvirt domain XML
    │   └── terraform/
    │       ├── common.js      # 导出共享上下文与工具（命名/引用/已有资源 data source 与接管 import/VPC解析/下一跳/密钥对/磁盘/tls）
    │       ├── outputs.js     # buildOutputs：生成 output.tf（创建后可获取属性）
    │       ├── index.js       # exportTerraform(nodes, edges, vendor, providerVersion, adoptExisting) 按厂商分发（接管模式追加 import.tf）
    │       ├── aliyun.js      # 阿里云 Terraform 导出
    │       ├── aws.js         # AWS Terraform 导出
    │       ├── tencent.js     # 腾讯云 Terraform 导出
    │       └── huawei.js      # 华为云 Terraform 导出
    └── i18n/
        ├── index.js           # createI18n、setLocale、translate、SUPPORTED_LOCALES
        └── locales/
            ├── zh-CN.js       # 中文文案
            └── en-US.js       # 英文文案
```

## 核心数据模型

### 节点（Node）

节点对象：`{ id, type, position: {x,y}, data: {...} }`

`data` 由 `NODE_TYPES[type].defaults()` 生成。从云上「关联现有实例」导入的节点额外带 `existing: true` 与 `cloudId`（云资源 ID），导出 Terraform 时生成 `data` 而非 `resource`。各类型字段如下：

| type            | 分类    | data 关键字段                                      |
| --------------- | ------- | -------------------------------------------------- |
| LogicalSwitch   | ovn     | `name`, `subnet`, `isExternal`(provider/localnet), `networkName`(localnet network_name), `unknownAddresses`(默认 true) |
| LogicalRouter   | ovn     | `name`, `externalNetwork`, `externalNetworkName`, `externalIp`/`externalMac`(外部口，留空导出时取外部子网网关并自动分配 MAC), `distributed`(分布式网关), `gatewayChassis[{hostId,priority}]`(外部口网关 HA), `nats[{type:snat\|dnat_and_snat, externalIp, logicalIp, logicalPort, externalMac, enabled}]` |
| Host            | ovn     | `name`, `encapType`, `nics[{name,ip,role: tunnel\|external\|mgmt,networkName,bridge}]`（兼容旧 `tunnel` 布尔；外部网卡 `networkName` 默认 `external`、`bridge` 默认 `br-ex`） |
| Cluster         | ovn     | `name`, `hostCount`（自动生成，不进节点库）        |
| VM              | ovn     | `name`, `ip`, `mac`, `vcpu`, `memory`(MiB), `diskPath`(留空按名称推导 `/var/lib/libvirt/images/<name>.qcow2`), `diskFormat`(qcow2/raw), `diskBus`(virtio/scsi/sata), `machine`(q35/pc), `firmware`(bios/uefi)（画布上的 VM 为 KVM/libvirt 域，导出 domain XML） |
| VPC             | cloud   | `name`, `cidr`, `region`                           |
| Subnet          | cloud   | `name`, `cidr`, `zone`                             |
| Gateway         | cloud   | `name`（NAT 网关）                                 |
| Eip             | cloud   | `name`, `count`(数量，>1 表示多个公网 IP，导出为 Terraform `count`), `bandwidth`, `internetChargeType`(payByTraffic/payByBandwidth), `bindings{序号:{id,index}\|null}`（按 EIP 序号记录绑定，兼容旧 `{实例节点id:序号}`） |
| SecurityGroup   | cloud   | `name`, `rules[]`                                  |
| Instance        | cloud   | `name`, `count`(数量，>1 表示多台同规格实例，导出为 Terraform `count`), `gpu`(部署 GPU 实例，规格/镜像切到 GPU 清单), `gpuDriver`(none/nvidia), `gpuDriverVersion`, `imageId`, `instanceType`, `chargeType`(subscription/payAsYouGo/spot), `privateIp`, `loginType`(keyPair/password), `keyPair`, `password`, `systemDisk{type,size}`, `dataDisks[{type,size}]` |
| LoadBalancer    | cloud   | `name`, `internal`, `rules[{protocol, port, backends[], healthCheck{enabled,protocol,method,path,body,port,interval,timeout,healthyThreshold,unhealthyThreshold}}]`（每条规则=监听器+后端实例 id+健康检查）, `lbConfig{type, ipVersion, scheduler, spec, internetChargeType, bandwidth, edition, addressAllocatedMode, stickySession, connectionDrain, crossZone, preserveClientIp, proxyProtocol, serverFailoverMode, geneveProtocol}`（阿里云/腾讯云负载均衡类型与高级配置） |
| RouteTable      | cloud   | `name`, `routes[]`                                 |
| Interconnect    | cloud   | `name`（VPC 对等连接，连接多个 VPC）               |
| KeyPair         | cloud   | `name`, `mode`(create/existing)（登录密钥对，绑定实例） |

### 连线（Edge）

- `NODE_TYPES` 的 `label` / `fields[].label` / `summary` 键 / `CONNECTION_RULES[].label`
  均为 i18n key，组件内用 `t()` 翻译（字面量选项如 `Geneve`/`VXLAN` 原样返回）。
- 连线标签在创建/加载时按当前语言解析；切换语言（`locale`）时 `App.vue` 的 `refreshEdgeLabels`
  会按当前节点重新解析全部已有连线标签，加载示例或导入设计时统一走 `withRuleLabels`。
- 连接规则见 `CONNECTION_RULES`，`canConnect(sourceType, targetType)` 校验。
- 「区域（zone）」= 计算 Host 通过 Host↔Host 隧道连线形成的连通分量（勾选「控制节点」的 Host 不参与），
  由 `computeZones(nodes, edges)` 计算；`LogicalSwitch → Host` 连线表示交换机部署到该区域，
`LogicalSwitch → Cluster` 表示部署到该集群（zone）内全部节点；外部交换机（`isExternal`）另生成 localnet 端口。
- `VM → LogicalSwitch` 表示挂载逻辑端口；`VM → Host` 表示该 KVM 虚拟机部署到该宿主机。
  导出时控制节点对端口设置 `requested-chassis=<hostname>`；每台 VM 另生成一个 libvirt domain XML
  （`virsh define`），其网卡经 OVS `virtualport` 的 `interfaceid` 对齐逻辑端口名（`external_ids:iface-id`），
  由 libvirt 自动把端口接入 `br-int`，无需 veth/netns。宿主机脚本改为输出 `virsh define/start` 提示。
  若 VM 部署在控制节点上，命令写入 central 脚本并给出 chassis 未注册的注释。
- 当多个计算 Host 通过隧道互联时，`designer.js` 的 `recomputeClusters()` 会自动把它们归并为
  一个 `Cluster` 分组节点（Vue Flow parent/child），`VPC → Cluster` 连线表示 VPC 部署到该集群。
  删除 Cluster 节点会解散分组（移除内部隧道连线并还原 Host 绝对位置）。
  `Cluster → Host(控制节点)` 表示集群接入控制面（箭头指向控制节点，等效于集群内全部计算节点接入）；
  单独的计算 Host 也可直连控制节点。导出时只有已接入的计算节点写入 `ovn-remote` 并 `chassis-add`。
  画布小地图 Teleport 到底部消息栏右侧（`#page-minimap`，固定宽 288px），不遮挡画布节点。
- `NODE_TYPES` 中 `handles: { source, target }` 控制节点左右两侧的连接点数量（默认 2/2；
  Host 为 4/8、VM 为 4/2、KeyPair 为 2/4、Interconnect 为 1/8；为支持一对多接入，VPC/Subnet 为 8/2、
  Gateway/LoadBalancer 为 2/8、Instance 为 4/4）；`hidden: true` 的节点类型不会出现在左侧节点库。
- 画布滚动条 `CanvasScrollbars`（作为 `VueFlow` 插槽子节点，与画布共用同一实例）：
  以「所有节点包围盒 + 边距」为内容区域，横向/纵向滑块拖动即调用 `setViewport` 平移视图，
  画布拖拽/缩放时滑块同步更新；内容未超出时滑块占满轨道（`axisGeo` 计算几何）。
- 侧边栏布局（`App.vue`）：节点库/属性栏宽度可拖拽分隔条调整（分隔条位于面板与画布之间，悬停高亮；
  双击复位默认宽 228px/288px，范围分别 200–420 / 240–480），分隔条上的圆形按钮可折叠/展开面板
  （折叠后分隔条保留以便再展开）；宽度与折叠状态持久化到 localStorage（`ovn-designer.layout`），
  拖拽期间给 `body` 加 `sidebar-resizing` 类（统一光标并禁止选中，见 `main.css`）。
- 点击连线即删除：`App.vue` 的 `onEdgeClick` → `removeEdge`（Host↔Host 隧道连线删除后重算集群）；
  连线通过 `interactionWidth` 与 CSS 扩大可点击热区，悬停时高亮为警示色作为反馈。
- 连线校验失败时的反馈：`onConnect` 对不合法（`canConnect` 返回空）/重复的连线，
  通过 `pushMessage` 写入底部消息区域 `MessagePanel`（`App.vue` 的 `messages`），
  并给出针对性建议（方向反了、ECS 需接入子网、通用连接规则说明）；不允许的连线不创建边。

### 云厂商（vendor）

- 工具栏「关联现有实例」打开 `ImportInventoryDialog`：选择当前厂商地域后请求 `GET /api/inventory/:vendor/:region`（前端 `store/inventory.js`，URL 复用 `VITE_CATALOG_API_URL` 的 `{kind}=inventory` 或 `VITE_INVENTORY_API_URL`），将返回的 VPC/子网/实例/安全组/EIP/NAT/密钥对/路由表/负载均衡及关系经 `inventoryLayout.js` 布局到画布。画布非空时先确认覆盖。导入节点带 `data.existing` + `data.cloudId`，节点徽标显示「已有」；默认导出 Terraform 时 `common.js` 的 `existingDataBlocks` 按厂商生成 data source（只读），新建资源循环跳过这些节点，引用走 data。mock 模式返回示例拓扑便于无凭证联调。
  - **接管已有资源（可在 Terraform 中 import 后 destroy）**：`ExportModal` 上的「接管已有资源」开关（仅画布存在 `existing` 节点时显示，默认关闭）会以 `adoptExisting=true` 调用 `exportTerraform`。此时 `createCloudContext` 的 `ref` 让已有资源改走 `resource` 引用，各厂商导出器将这些节点也纳入新建资源循环生成 `resource` 块（已有安全组/路由表/NAT 网关/负载均衡/EIP 不再重建其规则、路由、SNAT、监听器、绑定等子资源），并额外由 `existingImportBlocks` 生成 `import.tf`（`import { to = <资源地址>, id = <cloudId> }`，需 Terraform ≥ 1.5）。流程：`terraform init` → `terraform plan`（如提示缺少必填字段，可移除对应 `resource` 块后改用 `terraform plan -generate-config-out=generated.tf` 生成）→ `terraform apply` 纳入 state → `terraform destroy` 删除。apply 可能按当前配置调整真实资源，需先审阅 plan。库存导入的安全组带有 `data.vpcId`，`createCloudContext.findVpc` 在无连线时按该 ID 回退解析所属 VPC。
- 工具栏选择云厂商：`aliyun` / `tencent` / `aws` / `huawei`，存于 `store/vendor.js`，持久化到 localStorage。
- 工具栏「Provider 版本」输入框对应当前厂商，写入 `provider.tf` 中主 provider 的 `version` 约束
  （如 `~> 5.0` / `>= 1.200.0`）；各厂商版本独立保存于 `store/vendor.js` 的 `providerVersions`，
  留空时回退到 `vendors.js` 的 `DEFAULT_PROVIDER_VERSIONS`。`tls` / `local` 等辅助 provider 版本固定不变。
  输入框右侧箭头打开自定义下拉 `components/ProviderVersionSelect.vue`（不用原生 `datalist`：
  原生候选会按输入文本过滤，约束值如 `~> 1.60` 几乎匹配不到任何版本）。下拉始终列出全部已发布版本
  并支持搜索，选中后生成 `~> 主.次` 约束（如 `1.98.2` → `~> 1.98`），也可手动输入任意约束。
  候选来源为 `store/providerVersions.js`（构建时环境变量 `VITE_PROVIDER_VERSIONS_URL`，
  支持 `{vendor}` 占位符，缺省/失败时仅手输）：server 的 `GET /api/providerVersions[/:vendor]`
  从 Terraform Registry 拉取并按 `cache_ttl` 缓存，`mock: true` 时返回内置示例版本；
  `server.registry_url` 可指向私有 Registry。
- 云资源节点的展示名与徽标按厂商变化（`vendors.js` 的 `nodeLabelKey` / `nodeBadge`）：
  i18n 中 `nodes.vpc` / `nodes.subnet` / `nodes.instance` 等为按厂商分组的对象。
- 切换云厂商时（`Toolbar` 触发 `change-vendor`，`App.vue` 的 `onVendorChange`），除标签/徽标变化外，
  还会用 `vendors.js` 的 `retargetCloudNodeData(type, data, vendor)` 迁移画布上已有云节点的厂商相关配置：
  当前值在新厂商候选中仍有效（如地域/可用区/镜像/规格/计费方式/云盘类型）则保留，否则替换为新厂商默认值
  （`VPC.region`、`Subnet.zone`、`Instance.imageId`/`instanceType`/`chargeType`/`systemDisk`/`dataDisks`；`gpu` 开启时镜像/规格按 GPU 清单迁移）。
- Terraform 导出按厂商分发（`export/terraform/index.js`）；OVN 导出与厂商无关。
- VPC 的「地域」按当前厂商从 `regions.js` 下拉选择；Terraform 导出的 provider 默认地域取自首个 VPC 的 `region`。
- Instance 的「计费方式」按当前厂商从 `chargeTypes.js` 下拉选择（包年包月/按量付费/抢占式）；
  导出时映射为各厂商字段（如阿里云 `instance_charge_type` + `spot_strategy`，腾讯云 `instance_charge_type`，华为云 `charging_mode`，AWS `instance_market_options`）。
- 独立 `Eip` 节点表示公网 IP；`Eip → Instance` 连线表示绑定到该实例，导出为厂商绑定资源
  （`alicloud_eip_association` / `tencentcloud_eip_association` / `huaweicloud_compute_eip_associate` / `aws_eip_association`）。
- `Eip` 的「数量」`data.count` 与 `Instance` 同语义：>1 时导出为该 EIP 资源加 `count`，名称转为前缀
  （`名称-序号`，`eipNameExpr`），引用用 `eipRef` 带索引。`common.js` 的 `eipInstanceCandidates` 展开直连实例
  （多实例按序展开）为「实例名-序号 (内网 IP)」候选，`eipBindings(eip, candidates)` 归一化每个 EIP 的绑定：
  新格式 `Eip.data.bindings = { 序号: {id,index} | null }`：缺省键按同序候选回退（连上即绑定），
  `null` 表示显式不绑定（对象映射可跨 JSON 序列化保留），兼容旧 `{实例节点id:序号}` 与早期数组格式；
  在 `NodeEditorDialog` 的「EIP 绑定实例」分区按 EIP 逐行下拉选择。EIP 数量 >1 时绑定到 NAT 网关的
  出口会全部展开（阿里云逐条 association、腾讯云 `assigned_eip_set`、华为云 SNAT `floating_ip_id` 列表；
  AWS `aws_nat_gateway` 仅取第 0 个）。
- `Instance` 的「数量」`data.count` 表示多台同规格实例：数量 >1 时导出为该实例资源加 `count`，
  节点名称转为「名称前缀」（画布展示为 `名称-*`，编辑器标签变为「名称前缀」），实例名导出为
  `名称-序号`（`instanceNameExpr`，序号自 1 起）；资源引用带索引
  （`common.js` 的 `instanceCount` / `isCountedInstance` / `instanceRef`）；
  私网 IP 由 `instancePrivateIp` 以子网 CIDR 顺序分配（`cidrhost(cidr, 偏移 + count.index)`），
  无法计算时省略交由云平台分配。负载均衡后端、网关按实例 SNAT、实例级 EIP 绑定等引用会按数量展开，
  「创建后可获取」属性用 `[*]` splat 输出全部。
- `Gateway` 节点表示 NAT 网关，用于「多台 ECS 共享一个 EIP 出口」：`Eip → Gateway` 绑定公网出口，
  来源可接 `VPC → Gateway`（整网）、`Subnet → Gateway`（按子网）或 `Instance → Gateway`（按实例），
  再配合 `RouteTable` 的 `0.0.0.0/0 → NatGateway` 路由即可让多个 ECS 经同一 EIP SNAT 出公网。导出时：
  - EIP 绑定网关：阿里云 `alicloud_eip_association`（`instance_type = "Nat"`）、
    腾讯云 `tencentcloud_nat_gateway.assigned_eip_set`、华为云 SNAT 规则的 `floating_ip_id`、AWS `aws_nat_gateway.allocation_id`；
  - SNAT 来源按厂商能力原生支持或降级（`common.js` 的 `GATEWAY_SOURCE_SUPPORT`）：
    子网→阿里云 `alicloud_snat_entry`(source_vswitch_id)、腾讯云 `tencentcloud_nat_gateway_snat`(SUBNET)、
    华为云 `huaweicloud_nat_snat_rule`；VPC→阿里云用 `source_cidr`（原生），腾讯云/华为云降级为 VPC 内各子网；
    实例→腾讯云用 `NETWORKINTERFACE`（原生），阿里云/华为云降级为其实例所属子网，AWS 不支持（NAT 为子网级，仅告警）。
  - `common.js` 的 `gatewayEips` 优先取 `Eip → Gateway` 连线，未连线时回退到未绑定实例的 EIP；
    `gatewaySnatSources` 返回接入网关的 VPC/子网/实例，`vpcSubnets` 返回某 VPC 下的子网；
    `validateGatewaySources` 生成降级告警（导出弹窗的 warning）。
- `LoadBalancer` 节点表示负载均衡：可接 `Instance/Subnet/VPC → LoadBalancer`，`internal` 控制内网/公网。
  `data.rules` 每条规则 = 一个监听器（`protocol` + `port`）+ 后端实例 id 列表；编辑器用 `TransferBox` 穿梭框选择后端，
  候选来自 `common.js` 的 `lbBackendCandidates`（直接连接的 ECS + 接入子网/VPC 内的所有 ECS）。
  每条监听规则还带 `healthCheck`（`common.js` 的 `lbHealthCheck` 归一化并回退默认值，兼容旧设计）：
  `enabled`（启用）、`protocol`（tcp/http/https）、`method`（HTTP(S) 请求方法，GET/HEAD/POST）、
  `path`（HTTP(S) 检查路径）、`body`（HTTP(S) 请求体）、`port`（留空用后端端口）、
  `interval`/`timeout`（秒）、`healthyThreshold`/`unhealthyThreshold`。`method` 仅在检查协议为 http/https 时于编辑器显示，
  导出按厂商能力映射（阿里云 SLB `health_check_method` 仅 head/get、腾讯云 CLB `health_check_http_method` 仅 GET/HEAD、
  华为云 ELB `http_method` 支持 GET/HEAD/POST、AWS 目标组无方法字段）；`body` 各厂商 Terraform 资源均无对应字段，
  导出时由 `validateLoadBalancers` 生成忽略告警（超出厂商支持的 `method` 同样告警）。
  导出按厂商生成：阿里云 `alicloud_slb_load_balancer` + `alicloud_slb_server_group` + `alicloud_slb_listener`（`health_check_*`）+
  `alicloud_slb_server_group_server_attachment`；腾讯云 `tencentcloud_clb_instance` + `tencentcloud_clb_listener`（`health_check_*`）+
  `tencentcloud_clb_attachment`；华为云 `huaweicloud_elb_loadbalancer` + `huaweicloud_elb_listener` +
  `huaweicloud_elb_pool` + `huaweicloud_elb_member` + `huaweicloud_elb_monitor`；AWS `aws_lb`（HTTP/HTTPS 用 application，否则 network）+
  `aws_lb_target_group`（`health_check` 块，AWS 强制启用）+ `aws_lb_listener` + `aws_lb_target_group_attachment`。
  `lbSubnets`/`lbVpc` 确定部署子网与 VPC；`validateLoadBalancers` 生成未接网络/未选后端的告警。
- `LoadBalancer` 的 `data.lbConfig` 支持**按厂商选择负载均衡类型与高级配置**（仅阿里云/腾讯云；其他厂商沿用单一类型）：
  - `type`：阿里云 `clb`/`alb`/`nlb`/`gwlb`，腾讯云 `clb`/`gwlb`/`alb`（`clb` 为默认，兼容旧设计）。
  - 高级项：CLB 规格/计费/带宽（阿里云）、ALB 版本/地址分配模式/会话保持、NLB 跨可用区/保留客户端 IP/Proxy Protocol、
    GWLB 故障转移策略（阿里云）/GENEVE 协议（腾讯云），以及通用 IP 协议版本、调度算法；监听协议与健康检查协议按类型联动。
  - 阿里云导出按类型分发（`aliyun.js`）：`clb` → `alicloud_slb_*`；`alb` → `alicloud_alb_load_balancer`（`zone_mappings`≥2、`load_balancer_billing_config`）+
    `alicloud_alb_server_group`（内联 `servers` + `health_check_config`）+ `alicloud_alb_listener`（`default_actions`）；
    `nlb` → `alicloud_nlb_load_balancer`（`load_balancer_type="Network"`、`zone_mappings`）+ `alicloud_nlb_server_group`（`health_check`）+
    `alicloud_nlb_listener` + `alicloud_nlb_server_group_server_attachment`；`gwlb` → `alicloud_gwlb_load_balancer`（`zone_mappings`≥1）+
    `alicloud_gwlb_server_group`（`protocol="GENEVE"`、内联 `servers`）+ `alicloud_gwlb_listener`。
    可用区映射由接入子网的 `vswitch_id` + `Subnet.data.zone` 推导（`aliyunLbZoneMappings`）。
  - 腾讯云导出按类型分发（`tencent.js`）：`clb` → `tencentcloud_clb_*`；`gwlb` → `tencentcloud_gwlb_instance` +
    `tencentcloud_gwlb_target_group`（`protocol=TENCENT_GENEVE/AWS_GENEVE`、探测端口 6081）+ `tencentcloud_gwlb_target_group_register_instances` +
    `tencentcloud_gwlb_instance_associate_target_group`；`alb` 因腾讯云 Terraform Provider 暂无 ALB 资源，导出时跳过并告警（`lbAlbUnsupported`）。
  - 校验：`validateLoadBalancers` 按厂商类型校验可用区数量（阿里云 ALB/NLB≥2、GWLB≥1）、监听协议是否适用类型、
    阿里云 GWLB 所需 provider 版本（≥1.234）、腾讯云 ALB 不支持导出等；编辑器类型选择器仅对阿里云/腾讯云显示。
- Instance 可勾选「部署 GPU 实例」：规格/镜像下拉切到 GPU 清单（`catalog.js` 的 `instanceTypeCatalog` / `instanceImageOptions`），
  编辑器显示 GPU 型号/卡数/显存（来自规格条目）与驱动安装（`gpuDriver`/`gpuDriverVersion`）；
  选择安装 NVIDIA 驱动时导出写入实例 `user_data`（腾讯云为 `user_data_raw`）。未勾选时排除 GPU 规格/镜像。
- Instance 的「镜像」与「实例规格」为「下拉 + 可手输」控件（`combo` 字段：`select` 列出全部候选 + 「自定义…」项，
  选中后显示文本框手输；当前值不在候选列表时自动进入自定义），清单来自 `store/catalog.js`：
  以 `images.js` / `instanceTypes.js` 的本地内置清单为基底，按 `value` 合并在线清单（同项在线覆盖）。
  在线来源通过构建时环境变量注入：`VITE_CATALOG_URL`（远程 JSON）优先，其次 `VITE_CATALOG_API_URL`
  （厂商 API 代理，支持 `{vendor}` / `{kind}` / `{region}` 占位符），配置见 `.env.example`；拉取失败时自动回退本地。
  代理服务见 `server/`（Go + Gin）：`GET /api/:kind/:vendor[/:region]`（`kind` 为 `images`/`instanceTypes`/`gpuImages`/`gpuInstanceTypes`，
  以显式路径注册，不用通配，避免抢占 `/api/inventory`、`/api/providerVersions`）用厂商 AK/SK 签名调用
  `DescribeImages` / `DescribeInstanceTypes`（腾讯云另有可用区库存 `zones`；阿里云/AWS/华为云会丢掉当前地域无货规格）；
  `kind` 还可为 `gpuImages` / `gpuInstanceTypes`，从全量清单中过滤 GPU 规格与相关镜像
  （项上带 `gpu` / `gpuSpec` / `gpuCount` / `gpuMemoryGiB`），未配置密钥的厂商返回 501；
  密钥等配置在 `server/config.yaml`（YAML，环境变量可覆盖），`server/config.example.yaml` 为示例，
  `server/config-generator.html` 可在浏览器中生成并下载配置，`mock: true` 可无凭证联调。
- 规格条目可带 `zones`（该规格有货的完整可用区 ID 列表，缺省表示不限制），`catalog.js` 归一化时保留，
  并导出 `instanceTypeZones(vendor, type, region)`；`instanceTypeCatalog(vendor, gpu, region)` 会去掉
  当前 VPC 地域不可用/无货的规格（不进编辑器下拉）。URL 含 `{region}` 时按画布 VPC 地域拉取并缓存。
  本地 `instanceTypes.js` 仅对腾讯云 SA3 系列标注 `ap-guangzhou-5/6/7` 作为示例，真实库存由在线清单提供。
- 腾讯云 CVM 必须与子网同可用区，故「库存」约束作用在 `Subnet.zone`（部署可用区）上，
  判定统一由 `common.js` 的 `validateInstanceZones(nodes, edges, vendor, zonesOf)` 提供（返回项含 `subnetId`、`sameRegion`）：
  - 连线 `Subnet → Instance` 时，`App.vue` 的 `onConnect` 立即校验并弹出轻量提示（`toast`），
    带「子网改用某可用区」快捷动作；
  - 编辑 `Subnet` 时，「可用区库存」分区列出该子网下规格无货的实例，并给出一键改可用区按钮；
  - 编辑 `Instance` 时，若其规格不在所属子网可用区有货，给出同类提示；
  - 导出时汇总为 warning（不影响 Terraform 内容）。
- Instance 的「系统盘/数据盘」在编辑弹窗中配置：系统盘类型按厂商从 `disks.js` 下拉选择，容量单位 GiB；
  数据盘为可增删列表。导出时映射为各厂商字段（阿里云 `system_disk_category` + `data_disks`，
  腾讯云/华为云 `system_disk_type` + `data_disks`，AWS `root_block_device` + `ebs_block_device`）。
- `Interconnect` 节点表示 VPC 对等连接：`VPC → Interconnect` 可连多个 VPC；导出时按两两全互联生成对等连接
  （`alicloud_vpc_peer_connection` / `tencentcloud_vpc_peering_connection` / `aws_vpc_peering_connection` /
  `huaweicloud_vpc_peering_connection`），并为每个接入 VPC 已有的 `RouteTable` 自动补一条指向该对等连接的路由条目。
- 云资源节点可勾选「创建后可获取」的属性（资源 ID；Eip/Instance 另有公网 IP）存于 `data.outputs`：
  选项来自 `data/outputs.js`（按厂商映射只读属性名），在 `NodeEditorDialog` 的「导出输出」分区勾选。
  导出时 `export/terraform/outputs.js` 的 `buildOutputs` 生成 `output` 块，多文件导出中追加 `output.tf`；
  无任何勾选则不生成该文件。
- `KeyPair` 节点表示登录密钥对：连线规则为 `KeyPair → Instance`（表示绑定；`common.js` 与编辑器同时兼容
  旧设计的 `Instance → KeyPair` 方向）；`mode='create'` 由 Terraform 新建
  （`*_key_pair` 资源，腾讯云/AWS/华为云附带 `tls_private_key` 与 `.pem` 私钥文件，阿里云用 `key_file`），
  `mode='existing'` 关联云上已有密钥对（阿里云/AWS/华为云按名称引用；腾讯云因实例用 `key_ids`，生成
  `data "tencentcloud_key_pairs"` 按名称查询 ID）。实例已连接 KeyPair 节点时，编辑器强制登录方式为「密钥登录」
  （隐藏密码字段），内联「登录密钥对」字段只读显示该 KeyPair 节点名称（密钥名即节点名），
  导出优先使用节点；未连线时回退到内联 `keyPair`（兼容旧设计），密码登录不受影响。
- 节点属性编辑在 `NodeEditorDialog` 弹窗中完成：双击节点或点击右侧面板的「编辑」打开；
  `Inspector` 仅显示只读摘要与编辑/删除按钮。
- 内置示例拓扑定义于 `data/demo.js`：`DEMOS` 按 key 提供多套示例（`basic` 基础、`loadbalancer` 负载均衡为云资源示例，
  `ovn` OVN 组网示例：控制节点 + 宿主机集群 + KVM 虚拟机 + 内外交换机 + 分布式网关路由器），
  每套带 `category`（'cloud' / 'ovn'）用于「加载示例」菜单分组，`DEMO_LIST` 为工具栏下拉顺序，
  `createDemoDesign(key)` 返回对应示例深拷贝（缺省 `basic`）；首次访问（无本地保存设计）自动加载 `basic`，
  边标签在加载时按当前语言从连接规则解析（`App.vue` 的 `withRuleLabels`，库存导入共用）。示例名称走 i18n 的 `toolbar.demo_<key>`。
- 用户示例（`store/userDemos.js`）：工具栏「存为示例」打开 `SaveDemoDialog`（名称 + 云资源/OVN 分类单选，
  默认分类按画布是否含 OVN 节点推断；弹窗顶部有醒目提示说明示例仅存本机浏览器、清理缓存后丢失），
  内容复用 `serializeDesign` 序列化并剥离边的本地化标签与类型，
  以 `user_` 前缀 id 存入 localStorage（`ovn-designer-demos`，仅本机浏览器生效）；同名同分类保存时确认覆盖，
  画布为空时给出提示。「加载示例」菜单按「云资源示例 / OVN 示例」分组展示内置与用户示例，
  用户示例项带删除按钮（确认后 `removeUserDemo`）；加载用户示例同样走 `withRuleLabels` 解析边标签。

### OVN 导出（按执行节点拆分）

- `exportOvn(nodes, edges)` 返回 `{ targets, xmlFiles, all }`：
  - `targets` = 按执行位置拆分的命令：`central`（控制节点，ovn-nbctl/ovn-sbctl，以及部署在控制节点上的 VM 的 virsh 提示）+
    每个计算 `Host`（ovs-vsctl 封装命令 + 部署在该节点上的 VM 的 `virsh define/start` 提示），各带独立 `content` 与 `filename`；
    另对每个「网关 chassis 宿主机」生成 `gateway-ha` 脚本（物理链路健康探测，见下）。
  - `xmlFiles` = 每台 VM 一个 libvirt domain XML（`kvm.js` 的 `buildKvmDomainXml`，可 `virsh define`），`App.vue` 的 `showOvn`
    追加为导出弹窗分组。
  - `all` = 完整合并脚本 `{ content, filename }`（不含 `gateway-ha` 常驻脚本与 VM XML）。
- 控制节点段覆盖：`ls-add`；外部交换机额外生成 `lsp-add <ls> <ls>-localnet` + `lsp-set-type localnet`
  + `lsp-set-options network_name=<name>` + `lsp-set-addresses unknown`；`lr-add`；`lrp-add`/`lsp-add`
  （外部口用 `externalIp/externalMac`，内部口用子网网关；端口 MAC 全局唯一，`routerPortPlan()` 统一规划）；
  `lr-nat-add`（snat/dnat_and_snat）；`lrp-set-gateway-chassis`（多网关 + 优先级）；`ovn-nbctl set-connection ptcp:6641`
  / `ovn-sbctl set-connection ptcp:6642`。不再输出 `ovn-sbctl chassis-add`（ovn-controller 自动注册）。
- 计算节点段覆盖：ovn-remote/system-id/encap 配置；外部网卡时创建外部网桥（`add-br` / 物理网卡入桥 / 迁移 IP / `link set up`）
  与 `external_ids:ovn-bridge-mappings`。映射按**每块外部网卡自己的 `networkName`** 生成（`<nic.networkName>:<nic.bridge>`，多块以逗号拼接），
  与外部交换机的 `networkName` 按名字相等绑定；br-int、Geneve 保持原行为。支持多个外部网络（不同网卡填不同 `networkName`）。
- 虚拟机（KVM）：不再生成 veth/netns；`kvm.js` 按 VM 规格生成 domain XML（`vcpu`/`memory`/磁盘/`machine`/`firmware`），
  网卡为 `<interface type='bridge'>` + OVS `<virtualport>`（`interfaceid` = 逻辑端口名，对齐 `iface-id`），libvirt 自动接入 `br-int`。
- 外部导出高可用（FR-6）：每个网关 chassis 宿主机额外生成 `ovn-gateway-ha-<host>.sh`，
  轮询外部网卡 link 状态，down 时 `lrp-del-gateway-chassis`、up 时 `lrp-set-gateway-chassis` 恢复
  （chassis 进程失联由 OVN 自动切换；物理链路 down 需此脚本，因 OVN 不感知）。
- `validateOvn(nodes, edges)` 返回 `{ key, params }` 列表，`App.vue` 的 `showOvn` 用 `t()` 翻译后在导出弹窗 warning 区展示：
  外部口未配网关 chassis、仅 1 个网关 chassis（单点）、外部交换机的 `network_name` 在其部署节点上没有同名外部网卡（无法生成 bridge-mappings）、
  NAT 外部 IP 不在外部子网、外部交换机未设 `unknown`、路由器端口 MAC 重复。
- `ExportModal` 接收 `groups`（分组列表），多组时显示下拉选择查看/下载对应节点的命令。

## 关键约定

1. **节点类型新增**：只需在 `nodeDefinitions.js` 加一条 `NODE_TYPES` 记录 + 必要的
   `CONNECTION_RULES` + i18n 文案（zh-CN / en-US 两处）。
2. **状态管理**：`App.vue` 调用 `createDesigner()`（内部 useVueFlow），
   子组件通过 `useDesigner()` inject；节点/边数据以 `nodes.value` / `edges.value` 读取，
   **不要**用 `v-model:nodes`，避免双向绑定导致节点在点击后丢失。
3. **所有 UI 文案必须走 i18n**（`t('key')`），新文案同时在两个 locale 文件补齐。
4. **导出逻辑**：`export/` 下均为纯函数，内部用 `translate('export.xxx')` 生成多语言注释；
   新增云厂商时在 `export/terraform/` 加对应导出器并在 `index.js` 分发。
5. **主题（浅色/深色）**：颜色统一用 `src/styles/main.css` 的 CSS 变量
   （浅色在 `:root`，深色在 `:root[data-theme='dark']`；分类色另有 `--ovn/--cloud/--danger` 及其
   `-soft/-line` 变体，结构色有 `--edge-line/--overlay/--node-shadow`）。主题由 `store/theme.js`
   管理并写入 `<html data-theme>` + localStorage，`index.html` 首屏脚本预置避免闪烁；
   侧边栏 `Palette.vue` 底部提供切换。Vue Flow 画布的网格/小地图颜色经 `App.vue` 计算属性随主题变化，
   连线颜色由 CSS 变量驱动（带 `!important` 覆盖内联样式），勿在模板里硬编码深色值。
