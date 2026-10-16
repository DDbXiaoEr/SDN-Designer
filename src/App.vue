<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { VueFlow, MarkerType, ConnectionMode } from '@vue-flow/core'
import { useI18n } from 'vue-i18n'
import { Background, BackgroundVariant } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import { nodeTypes } from './nodes/index.js'
import { NODE_TYPES, resolveConnection, isComputeTunnel, isControllerHost, orientControlPlaneConnection } from './data/nodeDefinitions.js'
import { nodeLabelKey, retargetCloudNodeData } from './data/vendors.js'
import { createDemoDesign } from './data/demo.js'
import { createDesigner, nextId } from './store/designer.js'
import { exportOvn, validateOvn } from './export/ovn.js'
import { exportTerraform } from './export/terraform/index.js'
import { validateZones, validateInstanceZones, validateGatewaySources, validateLoadBalancers, isExisting } from './export/terraform/common.js'
import { instanceTypeZones, ensureCatalogRegion } from './store/catalog.js'
import { download } from './export/utils.js'
import { serializeDesign, deserializeDesign, loadFromStorage } from './store/persistence.js'
import { vendor, setVendor, providerVersion } from './store/vendor.js'
import { theme } from './store/theme.js'
import Palette from './components/Palette.vue'
import Toolbar from './components/Toolbar.vue'
import Inspector from './components/Inspector.vue'
import ExportModal from './components/ExportModal.vue'
import CreateHostDialog from './components/CreateHostDialog.vue'
import ImportInventoryDialog from './components/ImportInventoryDialog.vue'
import NodeEditorDialog from './components/NodeEditorDialog.vue'
import MessagePanel from './components/MessagePanel.vue'
import CanvasScrollbars from './components/CanvasScrollbars.vue'

import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/minimap/dist/style.css'
import '@vue-flow/controls/dist/style.css'

const designer = createDesigner()
// Teleport 与目标同属 App，需等整棵树挂载后再传送，否则找不到 #page-minimap
const minimapReady = ref(false)
onMounted(() => {
  minimapReady.value = true
})
const { vf, selectedId, nodes, edges, addNode, removeEdge, updateNodeData, clear, recomputeClusters } = designer
const { screenToFlowCoordinate } = vf
const { t } = useI18n()

const exportModal = ref(null)
const hostDialogOpen = ref(false)
const inventoryDialogOpen = ref(false)
const editorOpen = ref(false)
const editorNodeId = ref(null)
const pendingDropPosition = ref(null)
const fileInput = ref(null)

// 画布上用到的 VPC 地域：按地域拉取规格，避免默认地域混入不可用项
watch(
  [vendor, () => nodes.value.filter((n) => n.type === 'VPC').map((n) => n.data && n.data.region).filter(Boolean).join('|')],
  () => {
    const seen = new Set()
    for (const n of nodes.value) {
      if (n.type !== 'VPC') continue
      const region = n.data && n.data.region
      if (!region || seen.has(region)) continue
      seen.add(region)
      ensureCatalogRegion(vendor.value, region)
    }
  },
  { immediate: true }
)

// 实例规格可用区库存判定：连线时与导出/子网编辑校验共用同一逻辑
function stockIssues(edgesArg) {
  return validateInstanceZones(nodes.value, edgesArg || edges.value, vendor.value, (type, region) =>
    instanceTypeZones(vendor.value, type, region)
  )
}

// 轻量提示（连线时的库存告警），支持一个快捷修正动作，8 秒后自动消失
const toast = ref(null)
let toastTimer = null
function showToast(message, action) {
  toast.value = { message, action: action || null }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 8000)
}
function runToastAction() {
  const action = toast.value && toast.value.action
  toast.value = null
  if (action) action.run()
}

// 消息区域：记录连线校验等提示（最新在下），由底部消息面板展示
const messages = ref([])
let messageSeq = 0
function pushMessage(level, text) {
  messages.value.push({
    id: `msg_${++messageSeq}`,
    level,
    text,
    time: new Date().toLocaleTimeString(),
  })
}
function clearMessages() {
  messages.value = []
}

// 节点在消息中的展示：类型名 + 名称
function nodeRef(node) {
  const def = NODE_TYPES[node.type]
  const label = def ? t(nodeLabelKey(def, vendor.value)) : node.type
  const name = (node.data && node.data.name) || ''
  return name ? `${label}「${name}」` : label
}

// 连线不合法时给出针对性提示：优先提示方向反了，其次引导常见场景，最后给通用说明
function connectionHint(source, target) {
  if (resolveConnection(target, source)) {
    return t('messages.reverseHint', { from: nodeRef(target), to: nodeRef(source) })
  }
  if (source.type === 'Instance' && (target.type === 'Gateway' || target.type === 'Eip')) {
    return t('messages.instanceEgressHint')
  }
  if (source.type === 'Cluster' && target.type === 'Host' && !isControllerHost(target)) {
    return t('messages.clusterControllerHint')
  }
  return t('messages.connectionHint')
}

// 载入内置示例拓扑；边标签按当前语言从连接规则解析
function applyDemo(key = 'basic') {
  const { nodes: demoNodes, edges: demoEdges } = createDemoDesign(key)
  const withLabels = demoEdges.map((e) => {
    const source = demoNodes.find((n) => n.id === e.source)
    const target = demoNodes.find((n) => n.id === e.target)
    const oriented = orientControlPlaneConnection(source, target, e)
    const from = demoNodes.find((n) => n.id === oriented.source)
    const to = demoNodes.find((n) => n.id === oriented.target)
    const rule = resolveConnection(from, to)
    return { ...oriented, type: 'default', label: rule ? t(rule.label) : '' }
  })
  vf.setNodes(demoNodes)
  vf.setEdges(withLabels)
  selectedId.value = null
}

// 工具栏按钮：画布非空时先确认，避免覆盖现有设计
function onLoadDemo(key) {
  if (nodes.value.length && !window.confirm(t('toolbar.loadDemoConfirm'))) return
  applyDemo(key)
}

function onImportInventory() {
  inventoryDialogOpen.value = true
}

function applyInventoryDesign(design) {
  const loadedNodes = design.nodes || []
  const loadedEdges = (design.edges || []).map((e) => {
    const source = loadedNodes.find((n) => n.id === e.source)
    const target = loadedNodes.find((n) => n.id === e.target)
    const oriented = orientControlPlaneConnection(source, target, e)
    const from = loadedNodes.find((n) => n.id === oriented.source)
    const to = loadedNodes.find((n) => n.id === oriented.target)
    const rule = resolveConnection(from, to)
    return { ...oriented, type: 'default', label: rule ? t(rule.label) : '' }
  })
  vf.setNodes(loadedNodes)
  vf.setEdges(loadedEdges)
  selectedId.value = null
  inventoryDialogOpen.value = false
  requestAnimationFrame(() => vf.fitView && vf.fitView({ padding: 0.2 }))
}

function onInventoryConfirm(design) {
  if (nodes.value.length && !window.confirm(t('importInventory.confirmReplace'))) return
  applyInventoryDesign(design)
}

// 首次访问（从未保存过设计）时展示示例；用户清空后的空设计不会再次触发
if (!loadFromStorage()) applyDemo()

// 切换云厂商：更新展示元数据，并把已有云节点的厂商相关配置迁移到新厂商
// （当前值在新厂商仍有效则保留，否则回退到新厂商默认值）
function onVendorChange(next) {
  if (next === vendor.value) return
  setVendor(next)
  for (const node of nodes.value) {
    const def = NODE_TYPES[node.type]
    if (!def || def.category !== 'cloud') continue
    const patch = retargetCloudNodeData(node.type, node.data, next)
    if (patch) updateNodeData(node.id, patch)
  }
}

function onDragOver(e) {
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
}

function onDrop(e) {
  const type = e.dataTransfer.getData('application/ovn-designer')
  if (!type) return
  const position = screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
  const pos = { x: position.x - 90, y: position.y - 24 }
  if (type === 'Host') {
    pendingDropPosition.value = pos
    hostDialogOpen.value = true
    return
  }
  addNode(type, pos)
}

function onHostConfirm(data) {
  addNode('Host', pendingDropPosition.value, data)
  hostDialogOpen.value = false
  pendingDropPosition.value = null
}

function onHostCancel() {
  hostDialogOpen.value = false
  pendingDropPosition.value = null
}

function onConnect(conn) {
  const source = nodes.value.find((n) => n.id === conn.source)
  const target = nodes.value.find((n) => n.id === conn.target)
  if (!source || !target) return
  const rule = resolveConnection(source, target)
  if (!rule) {
    // 不允许的连线：写入消息区域并给出原因/建议，避免用户以为没反应
    pushMessage(
      'warn',
      `${t('messages.unsupportedConnection', { source: nodeRef(source), target: nodeRef(target) })}；${connectionHint(source, target)}`
    )
    return
  }
  // 控制面：双向拖线都收下，落边统一成集群/计算节点 → 控制节点
  const oriented = orientControlPlaneConnection(source, target, conn)
  const exists = edges.value.some(
    (e) =>
      (e.source === oriented.source && e.target === oriented.target) ||
      (e.source === oriented.target && e.target === oriented.source)
  )
  if (exists) {
    pushMessage(
      'info',
      t('messages.duplicateConnection', { source: nodeRef(source), target: nodeRef(target) })
    )
    return
  }
  vf.addEdges([
    {
      id: nextId('e'),
      source: oriented.source,
      target: oriented.target,
      sourceHandle: oriented.sourceHandle,
      targetHandle: oriented.targetHandle,
      label: t(rule.label),
      type: 'default',
    },
  ])
  if (isComputeTunnel(source, target)) {
    recomputeClusters()
  }
  // 云主机接入子网即确定了部署可用区，立即校验规格在该可用区是否有货
  if (source.type === 'Subnet' && target.type === 'Instance') {
    const issue = stockIssues([
      ...edges.value,
      { id: '_pending', source: conn.source, target: conn.target },
    ]).find((it) => it.nodeId === target.id)
    if (issue) {
      const zones = issue.sameRegion || []
      if (zones.length) {
        showToast(
          t('export.instanceZoneUnavailable', {
            instance: issue.name,
            type: issue.type,
            zone: issue.zone,
            zones: zones.join(', '),
          }),
          {
            label: t('inspector.changeSubnetZone', { zone: zones[0] }),
            run: () => updateNodeData(source.id, { zone: zones[0] }),
          }
        )
      } else {
        showToast(
          t('export.instanceZoneRegionUnavailable', {
            instance: issue.name,
            type: issue.type,
            region: issue.region,
          })
        )
      }
    }
  }
}

function onNodeClick({ node }) {
  selectedId.value = node.id
}

function onNodeDoubleClick({ node }) {
  selectedId.value = node.id
  editorNodeId.value = node.id
  editorOpen.value = true
}

function onEditSelected() {
  if (!selectedId.value) return
  editorNodeId.value = selectedId.value
  editorOpen.value = true
}

function onEdgeClick({ edge }) {
  const src = nodes.value.find((n) => n.id === edge.source)
  const tgt = nodes.value.find((n) => n.id === edge.target)
  const isTunnel = isComputeTunnel(src, tgt)
  removeEdge(edge.id)
  if (isTunnel) recomputeClusters()
}

function onPaneClick() {
  selectedId.value = null
}

function saveDesign() {
  download('ovn-design.json', serializeDesign(nodes.value, edges.value))
}

function triggerImport() {
  fileInput.value && fileInput.value.click()
}

function importDesign(e) {
  const file = e.target.files && e.target.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const { nodes: loadedNodes, edges: loadedEdges } = deserializeDesign(reader.result)
      vf.setNodes(loadedNodes)
      vf.setEdges(loadedEdges)
      selectedId.value = null
    } catch {
      window.alert(t('toolbar.importError'))
    }
  }
  reader.readAsText(file)
  e.target.value = ''
}

function showOvn() {
  const result = exportOvn(nodes.value, edges.value)
  const groups = [
    { id: 'all', label: t('export.allNodes'), content: result.all.content, filename: result.all.filename },
    ...result.targets.map((tg) => ({
      id: tg.id,
      label:
        tg.kind === 'central'
          ? tg.name
            ? t('export.centralNodeOn', { name: tg.name })
            : t('export.centralNode')
          : tg.kind === 'gateway-ha'
            ? t('export.hostGatewayHa', { name: tg.name })
            : t('export.hostNode', { name: tg.name }),
      content: tg.content,
      filename: tg.filename,
    })),
    // 每台 KVM 虚拟机一个 libvirt domain XML（virsh define 使用）
    ...result.xmlFiles.map((f) => ({
      id: f.id,
      label: t('export.vmXmlTitle', { name: f.name }),
      content: f.content,
      filename: f.filename,
    })),
  ]
  // 外部网络/NAT/网关高可用等检查提示
  const warnings = validateOvn(nodes.value, edges.value).map((w) => t(w.key, w.params))
  exportModal.value = { title: t('export.ovnTitle'), groups, warnings, zipName: 'ovn-commands' }
}

const CREDENTIAL_FIELDS = {
  aliyun: [
    { key: 'access_key', label: 'export.aliyunAccessKey' },
    { key: 'secret_key', label: 'export.aliyunSecretKey' },
  ],
  tencent: [
    { key: 'secret_id', label: 'export.tencentSecretId' },
    { key: 'secret_key', label: 'export.tencentSecretKey' },
  ],
  aws: [
    { key: 'access_key', label: 'export.awsAccessKey' },
    { key: 'secret_key', label: 'export.awsSecretKey' },
  ],
  huawei: [
    { key: 'access_key', label: 'export.huaweiAccessKey' },
    { key: 'secret_key', label: 'export.huaweiSecretKey' },
  ],
}

// 接管模式开关（默认关闭）：开启后已有资源导出为 resource + import，可 import 后 destroy
const terraformAdopt = ref(false)

function showTerraform() {
  buildTerraform(terraformAdopt.value)
}

function buildTerraform(adopt) {
  // 仅当画布上存在「已有」资源时才启用接管模式
  const adoptable = nodes.value.some((n) => isExisting(n))
  const useAdopt = adopt && adoptable
  terraformAdopt.value = useAdopt
  const files = exportTerraform(nodes.value, edges.value, vendor.value, providerVersion.value, useAdopt)
  const warnings = validateZones(nodes.value, edges.value, vendor.value).map((issue) =>
    t('export.zoneMismatch', {
      subnet: issue.name,
      zone: issue.zone,
      region: issue.region,
      expected: issue.expected,
    })
  )
  // 实例规格可用区库存：有货可选在同地域时提示可切换的可用区，否则需更换规格/地域
  validateInstanceZones(
    nodes.value,
    edges.value,
    vendor.value,
    (type, region) => instanceTypeZones(vendor.value, type, region)
  ).forEach((issue) => {
    warnings.push(
      issue.sameRegion.length
        ? t('export.instanceZoneUnavailable', {
            instance: issue.name,
            type: issue.type,
            zone: issue.zone,
            zones: issue.sameRegion.join(', '),
          })
        : t('export.instanceZoneRegionUnavailable', {
            instance: issue.name,
            type: issue.type,
            region: issue.region,
          })
    )
  })
  // 网关 SNAT 来源的厂商降级提示（如阿里云/华为云实例级降级为子网级）
  validateGatewaySources(nodes.value, edges.value, vendor.value).forEach((w) => {
    warnings.push(t(w.key, { ...w.params, vendor: t(`vendors.${vendor.value}`) }))
  })
  // 负载均衡配置提示（未接入网络 / 监听规则未选后端）
  validateLoadBalancers(nodes.value, edges.value, vendor.value).forEach((w) => {
    warnings.push(t(w.key, w.params))
  })
  exportModal.value = {
    title: t('export.terraformTitle', { vendor: t(`vendors.${vendor.value}`) }),
    groups: files.map((f) => ({
      id: f.id,
      label: f.filename,
      content: f.content,
      filename: f.filename,
    })),
    warnings,
    zipName: `terraform-${vendor.value}`,
    credentialFields: CREDENTIAL_FIELDS[vendor.value] || [],
    adopt: useAdopt,
    adoptable,
  }
}

const nodesCount = computed(() => nodes.value.length)

// 画布网格与连线颜色随主题变化（连线颜色主要由 CSS 变量驱动，见下方样式）
const gridColor = computed(() => (theme.value === 'dark' ? '#2b333c' : '#cdd2cf'))
// 小地图遮罩/节点色随主题，避免浅色遮罩压在深色面板上
const miniMaskColor = computed(() =>
  theme.value === 'dark' ? 'rgba(9, 12, 16, 0.72)' : 'rgba(233, 236, 232, 0.72)'
)
const miniNodeColor = computed(() => (theme.value === 'dark' ? '#7d8790' : '#c2c8c6'))

const edgeOptions = computed(() => ({
  animated: false,
  interactionWidth: 26,
  style: { strokeWidth: 1.5 },
  labelStyle: {
    fontSize: 10.5,
    fontWeight: 600,
    fontFamily: `'IBM Plex Mono', ui-monospace, Menlo, monospace`,
  },
  labelBgPadding: [7, 3],
  labelBgBorderRadius: 3,
  markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
}))
</script>

<template>
  <div class="app">
    <Toolbar
      :nodes-count="nodesCount"
      @export-ovn="showOvn"
      @export-terraform="showTerraform"
      @clear="clear"
      @save-design="saveDesign"
      @import-design="triggerImport"
      @import-inventory="onImportInventory"
      @load-demo="onLoadDemo"
      @change-vendor="onVendorChange"
    />
    <!-- 底部先挂载，Teleport 才能找到 #page-minimap；视觉上用 order 仍放在最下 -->
    <div class="bottom">
      <MessagePanel :messages="messages" @clear="clearMessages" />
      <div id="page-minimap" class="page-minimap" />
    </div>
    <div class="main">
      <Palette />
      <!-- 先挂属性栏，视觉顺序用 flex order 保持画布在中、属性栏在右 -->
      <Inspector @edit="onEditSelected" />
      <div class="canvas">
        <VueFlow
          :node-types="nodeTypes"
          :connection-mode="ConnectionMode.Loose"
          :snap-to-grid="true"
          :snap-grid="[16, 16]"
          :default-edge-options="edgeOptions"
          @drop="onDrop"
          @dragover="onDragOver"
          @connect="onConnect"
          @node-click="onNodeClick"
          @node-double-click="onNodeDoubleClick"
          @edge-click="onEdgeClick"
          @pane-click="onPaneClick"
        >
          <Background
            :variant="BackgroundVariant.Lines"
            :gap="24"
            :size="1"
            :pattern-color="gridColor"
          />
          <Controls />
          <!-- MiniMap 必须作为 VueFlow 子节点才能拿到画布上下文；挂载后再 Teleport 到消息栏右侧 -->
          <Teleport v-if="minimapReady" to="#page-minimap">
            <MiniMap :pannable="true" :zoomable="true" :mask-color="miniMaskColor" :node-color="miniNodeColor" />
          </Teleport>
          <CanvasScrollbars />
        </VueFlow>
      </div>
    </div>

    <ExportModal
      v-if="exportModal"
      :title="exportModal.title"
      :groups="exportModal.groups"
      :warnings="exportModal.warnings"
      :zip-name="exportModal.zipName"
      :credential-fields="exportModal.credentialFields || []"
      :adopt="exportModal.adopt || false"
      :adoptable="exportModal.adoptable || false"
      @toggle-adopt="buildTerraform"
      @close="exportModal = null"
    />

    <CreateHostDialog
      v-if="hostDialogOpen"
      @confirm="onHostConfirm"
      @cancel="onHostCancel"
    />

    <ImportInventoryDialog
      v-if="inventoryDialogOpen"
      @confirm="onInventoryConfirm"
      @cancel="inventoryDialogOpen = false"
    />

    <NodeEditorDialog
      v-if="editorOpen"
      :node-id="editorNodeId"
      @close="editorOpen = false"
    />

    <input
      ref="fileInput"
      type="file"
      accept=".json,application/json"
      style="display: none"
      @change="importDesign"
    />

    <div v-if="toast" class="toast">
      <span class="toast-msg">{{ toast.message }}</span>
      <button v-if="toast.action" class="toast-action" @click="runToastAction">
        {{ toast.action.label }}
      </button>
      <button class="toast-close" @click="toast = null">×</button>
    </div>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.main {
  display: flex;
  flex: 1;
  min-height: 0;
  order: 1;
}
.canvas {
  flex: 1;
  min-width: 0;
  order: 1;
  position: relative;
  background: var(--paper);
}
.bottom {
  display: flex;
  flex-shrink: 0;
  align-items: stretch;
  order: 2;
  min-height: 0;
  border-top: 1px solid var(--rule);
  background: var(--surface);
}
.page-minimap {
  flex: 0 0 288px;
  width: 288px;
  min-height: 150px;
  display: flex;
  align-items: stretch;
  padding: 8px;
  border-left: 1px solid var(--rule);
  background: var(--surface);
}

:deep(.vue-flow) {
  background: var(--paper);
}
:deep(.vue-flow__node) {
  cursor: grab;
}
:deep(.vue-flow__node.selected) {
  cursor: move;
}
:deep(.vue-flow__edge) {
  cursor: pointer;
}
:deep(.vue-flow__edge-path) {
  stroke: var(--edge-line) !important;
}
:deep(.vue-flow__arrowhead polyline) {
  stroke: var(--edge-line) !important;
  fill: var(--edge-line) !important;
}
:deep(.vue-flow__edge-interaction) {
  stroke-width: 26px;
}
:deep(.vue-flow__edge:hover .vue-flow__edge-path) {
  stroke: var(--danger) !important;
  stroke-width: 2.5 !important;
}
:deep(.vue-flow__edge:hover .vue-flow__edge-text) {
  fill: var(--danger) !important;
}
:deep(.vue-flow__edge-text) {
  fill: var(--ink) !important;
  font-weight: 600;
  letter-spacing: 0.02em;
}
:deep(.vue-flow__edge-textbg) {
  fill: var(--surface-2) !important;
  stroke: var(--rule) !important;
}
:deep(.vue-flow__minimap) {
  background: var(--surface-2);
}
:deep(.vue-flow__controls) {
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  overflow: hidden;
  box-shadow: var(--shadow-node);
}
:deep(.vue-flow__controls-button) {
  background: var(--surface-2);
  border-bottom: 1px solid var(--rule);
}
:deep(.vue-flow__controls-button:hover) {
  background: var(--surface);
}
:deep(.vue-flow__controls-button svg) {
  fill: var(--ink-2);
}
.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: min(760px, 92vw);
  padding: 10px 12px 10px 14px;
  background: var(--surface-2);
  border: 1px solid var(--rule-strong);
  border-left: 3px solid var(--danger);
  border-radius: var(--radius);
  box-shadow: var(--shadow-modal);
  z-index: 200;
}
.toast-msg {
  font-size: 12px;
  line-height: 1.5;
}
.toast-action {
  flex-shrink: 0;
  border: 1px solid var(--plot);
  color: var(--plot);
  background: transparent;
  border-radius: var(--radius-sm);
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 600;
}
.toast-action:hover {
  background: var(--plot-soft);
}
.toast-close {
  flex-shrink: 0;
  border: none;
  background: transparent;
  color: var(--ink-dim);
  font-size: 16px;
  line-height: 1;
}
</style>
