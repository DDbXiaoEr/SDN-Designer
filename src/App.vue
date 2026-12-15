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
import {
  saveUserDemo,
  findUserDemoByName,
  getUserDemo,
  updateUserDemo,
  removeUserDemo,
  createUserDemoDesign,
} from './store/userDemos.js'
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
import SaveDemoDialog from './components/SaveDemoDialog.vue'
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
const { t, locale } = useI18n()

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

// ---- 保存当前画布为示例（分云资源 / OVN 两类，localStorage 持久化） ----
const saveDemoOpen = ref(false)
const saveDemoDefaultCategory = ref('cloud')

function onSaveDemo() {
  if (!nodes.value.length) {
    window.alert(t('savedDemo.emptyCanvas'))
    return
  }
  // 默认分类按画布内容推断：含 OVN 节点归 OVN 示例，否则云资源示例
  saveDemoDefaultCategory.value = nodes.value.some((n) => NODE_TYPES[n.type] && NODE_TYPES[n.type].category === 'ovn')
    ? 'ovn'
    : 'cloud'
  saveDemoOpen.value = true
}

function onSaveDemoConfirm({ name, category }) {
  const existing = findUserDemoByName(name, category)
  if (existing && !window.confirm(t('savedDemo.overwriteConfirm', { name }))) return
  if (existing) updateUserDemo(existing.id, nodes.value, edges.value)
  else saveUserDemo(name, category, nodes.value, edges.value)
  saveDemoOpen.value = false
  pushMessage('info', t('savedDemo.savedTip', { name }))
}

function onRemoveUserDemo(id) {
  const demo = getUserDemo(id)
  if (!demo) return
  if (!window.confirm(t('toolbar.deleteDemoConfirm', { name: demo.name }))) return
  removeUserDemo(id)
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

// 按当前语言解析两个节点之间连线的规则文案
function ruleLabelFor(source, target) {
  const rule = resolveConnection(source, target)
  return rule ? t(rule.label) : ''
}

// 边标签按当前语言从连接规则解析（内置示例 / 用户保存示例 / 库存导入共用）
function withRuleLabels(listNodes, listEdges) {
  return listEdges.map((e) => {
    const source = listNodes.find((n) => n.id === e.source)
    const target = listNodes.find((n) => n.id === e.target)
    const oriented = orientControlPlaneConnection(source, target, e)
    const from = listNodes.find((n) => n.id === oriented.source)
    const to = listNodes.find((n) => n.id === oriented.target)
    return { ...oriented, type: 'default', label: ruleLabelFor(from, to) }
  })
}

// 切换语言时重算画布上已有连线的标签（保留端点方向与其他边属性）；
// 同时覆盖首次加载 localStorage 中按旧语言保存的标签
function refreshEdgeLabels() {
  if (!edges.value.length) return
  const byId = new Map(nodes.value.map((n) => [n.id, n]))
  vf.setEdges(
    edges.value.map((e) => ({
      ...e,
      label: ruleLabelFor(byId.get(e.source), byId.get(e.target)),
    }))
  )
}
watch(locale, refreshEdgeLabels, { immediate: true })

// 载入内置示例拓扑
function applyDemo(key = 'basic') {
  const { nodes: demoNodes, edges: demoEdges } = createDemoDesign(key)
  vf.setNodes(demoNodes)
  vf.setEdges(withRuleLabels(demoNodes, demoEdges))
  selectedId.value = null
}

// 工具栏按钮：画布非空时先确认，避免覆盖现有设计；user_ 前缀为用户保存的示例
function onLoadDemo(key) {
  if (nodes.value.length && !window.confirm(t('toolbar.loadDemoConfirm'))) return
  if (key.startsWith('user_')) {
    const demo = createUserDemoDesign(key)
    if (!demo) return
    vf.setNodes(demo.nodes)
    vf.setEdges(withRuleLabels(demo.nodes, demo.edges))
    selectedId.value = null
    return
  }
  applyDemo(key)
}

function onImportInventory() {
  inventoryDialogOpen.value = true
}

function applyInventoryDesign(design) {
  const loadedNodes = design.nodes || []
  vf.setNodes(loadedNodes)
  vf.setEdges(withRuleLabels(loadedNodes, design.edges || []))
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
      vf.setEdges(withRuleLabels(loadedNodes, loadedEdges))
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

// ---- 侧边栏布局：宽度可拖拽调整、可折叠，状态持久化到 localStorage ----
const LAYOUT_KEY = 'ovn-designer.layout'
const PALETTE_DEFAULT_WIDTH = 228
const INSPECTOR_DEFAULT_WIDTH = 288
const WIDTH_LIMITS = {
  palette: { min: 200, max: 420 },
  inspector: { min: 240, max: 480 },
}

// 宽度夹取到允许范围，避免保存了越界的历史值
function clampWidth(side, width) {
  const { min, max } = WIDTH_LIMITS[side]
  return Math.min(max, Math.max(min, Math.round(width)))
}

function loadLayout() {
  const fallback = {
    paletteWidth: PALETTE_DEFAULT_WIDTH,
    inspectorWidth: INSPECTOR_DEFAULT_WIDTH,
    paletteCollapsed: false,
    inspectorCollapsed: false,
  }
  if (typeof localStorage === 'undefined') return fallback
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null')
    if (!saved) return fallback
    return {
      paletteWidth: clampWidth('palette', saved.paletteWidth || fallback.paletteWidth),
      inspectorWidth: clampWidth('inspector', saved.inspectorWidth || fallback.inspectorWidth),
      paletteCollapsed: !!saved.paletteCollapsed,
      inspectorCollapsed: !!saved.inspectorCollapsed,
    }
  } catch {
    return fallback
  }
}

const layout = ref(loadLayout())
watch(
  layout,
  (v) => {
    if (typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(v))
    } catch {
      /* localStorage 不可用时忽略 */
    }
  },
  { deep: true }
)

// 分隔条拖拽：pointermove 挂在 window 上，拖出分隔条也能继续调整
const resizing = ref(null) // { side, startX, startWidth }
function onResizeStart(side, e) {
  e.preventDefault()
  resizing.value = {
    side,
    startX: e.clientX,
    startWidth: side === 'palette' ? layout.value.paletteWidth : layout.value.inspectorWidth,
  }
  // 拖拽期间禁用文本选择并统一光标（全局类见 main.css）
  document.body.classList.add('sidebar-resizing')
  window.addEventListener('pointermove', onResizeMove)
  window.addEventListener('pointerup', onResizeEnd)
}
function onResizeMove(e) {
  const r = resizing.value
  if (!r) return
  // 左侧面板向右拖为加宽，右侧面板向左拖为加宽
  const delta = r.side === 'palette' ? e.clientX - r.startX : r.startX - e.clientX
  const width = clampWidth(r.side, r.startWidth + delta)
  if (r.side === 'palette') layout.value.paletteWidth = width
  else layout.value.inspectorWidth = width
}
function onResizeEnd() {
  resizing.value = null
  document.body.classList.remove('sidebar-resizing')
  window.removeEventListener('pointermove', onResizeMove)
  window.removeEventListener('pointerup', onResizeEnd)
}
// 双击分隔条恢复默认宽度
function resetSidebarWidth(side) {
  if (side === 'palette') layout.value.paletteWidth = PALETTE_DEFAULT_WIDTH
  else layout.value.inspectorWidth = INSPECTOR_DEFAULT_WIDTH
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
      @save-demo="onSaveDemo"
      @remove-user-demo="onRemoveUserDemo"
      @change-vendor="onVendorChange"
    />
    <!-- 底部先挂载，Teleport 才能找到 #page-minimap；视觉上用 order 仍放在最下 -->
    <div class="bottom">
      <MessagePanel :messages="messages" @clear="clearMessages" />
      <div id="page-minimap" class="page-minimap" />
    </div>
    <div class="main">
      <Palette v-show="!layout.paletteCollapsed" :style="{ width: layout.paletteWidth + 'px' }" />
      <!-- 左侧分隔条：拖拽调宽 / 双击复位 / 按钮折叠（折叠后保留以便展开） -->
      <div
        class="resizer"
        :class="{ active: resizing && resizing.side === 'palette' }"
        :title="t('layout.resizeHint')"
        @pointerdown="onResizeStart('palette', $event)"
        @dblclick="resetSidebarWidth('palette')"
      >
        <button
          type="button"
          class="collapse-btn"
          :title="layout.paletteCollapsed ? t('layout.expandPalette') : t('layout.collapsePalette')"
          :aria-label="layout.paletteCollapsed ? t('layout.expandPalette') : t('layout.collapsePalette')"
          @pointerdown.stop
          @dblclick.stop
          @click.stop="layout.paletteCollapsed = !layout.paletteCollapsed"
        >
          <svg viewBox="0 0 10 10" fill="none" aria-hidden="true" :class="{ flip: layout.paletteCollapsed }">
            <path d="M6.5 2 3.5 5l3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
      <!-- 右侧分隔条与属性栏同为 order:2，DOM 在属性栏之前 → 视觉在画布与属性栏之间 -->
      <div
        class="resizer order-right"
        :class="{ active: resizing && resizing.side === 'inspector' }"
        :title="t('layout.resizeHint')"
        @pointerdown="onResizeStart('inspector', $event)"
        @dblclick="resetSidebarWidth('inspector')"
      >
        <button
          type="button"
          class="collapse-btn"
          :title="layout.inspectorCollapsed ? t('layout.expandInspector') : t('layout.collapseInspector')"
          :aria-label="layout.inspectorCollapsed ? t('layout.expandInspector') : t('layout.collapseInspector')"
          @pointerdown.stop
          @dblclick.stop
          @click.stop="layout.inspectorCollapsed = !layout.inspectorCollapsed"
        >
          <svg viewBox="0 0 10 10" fill="none" aria-hidden="true" :class="{ flip: !layout.inspectorCollapsed }">
            <path d="M6.5 2 3.5 5l3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
      <!-- 先挂属性栏，视觉顺序用 flex order 保持画布在中、属性栏在右 -->
      <Inspector v-show="!layout.inspectorCollapsed" :style="{ width: layout.inspectorWidth + 'px' }" @edit="onEditSelected" />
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

    <SaveDemoDialog
      v-if="saveDemoOpen"
      :default-category="saveDemoDefaultCategory"
      @confirm="onSaveDemoConfirm"
      @cancel="saveDemoOpen = false"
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
/* 侧边栏分隔条：拖拽调整宽度，悬停显示高亮线 */
.resizer {
  position: relative;
  flex: 0 0 6px;
  order: 0;
  z-index: 5;
  cursor: col-resize;
  touch-action: none;
}
.resizer.order-right {
  order: 2;
}
.resizer::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 2px;
  width: 2px;
  background: transparent;
  transition: background 0.12s ease;
}
.resizer:hover::after,
.resizer.active::after {
  background: var(--plot);
}
/* 折叠/展开按钮：骑在分隔条上的圆形小按钮 */
.collapse-btn {
  position: absolute;
  top: 50%;
  left: -5px;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 1px solid var(--rule-strong);
  border-radius: 50%;
  background: var(--surface);
  color: var(--ink-dim);
  cursor: pointer;
  z-index: 6;
  transition: color 0.12s ease, border-color 0.12s ease, background 0.12s ease;
}
.collapse-btn:hover {
  color: var(--plot);
  border-color: var(--plot);
  background: var(--plot-soft);
}
.collapse-btn svg {
  width: 10px;
  height: 10px;
}
/* 箭头默认朝左；flip 用于朝右（左栏展开/右栏收起方向） */
.collapse-btn svg.flip {
  transform: scaleX(-1);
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
