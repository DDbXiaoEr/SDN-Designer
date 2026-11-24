// 用户示例：把当前画布保存为可复用的示例拓扑，按「云资源 / OVN」两类组织，localStorage 持久化。
// 与内置示例（data/demo.js）约定一致：边不存储本地化标签，加载时按当前语言从 CONNECTION_RULES 解析。

import { ref, watch } from 'vue'
import { serializeDesign } from './persistence.js'

const STORAGE_KEY = 'ovn-designer-demos'

// 从本地存储加载；缺字段或损坏时逐条过滤/回退为空列表
function load() {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((d) => d && d.id && d.category && Array.isArray(d.nodes) && Array.isArray(d.edges))
  } catch {
    return []
  }
}

export const userDemos = ref(load())

watch(
  userDemos,
  (v) => {
    if (typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(v))
    } catch {
      /* localStorage 不可用时忽略 */
    }
  },
  { deep: true }
)

// 用户示例 id 统一 user_ 前缀，「加载示例」据此与内置示例 key 区分
function newId() {
  return `user_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

// 复用画布序列化（裁剪运行时字段、保留 Cluster 的 parentNode 等结构），并剥离边的本地化标签与类型
function toDesign(nodes, edges) {
  const design = JSON.parse(serializeDesign(nodes, edges))
  for (const e of design.edges) {
    delete e.label
    delete e.type
  }
  return design
}

// 新增示例，返回其 id
export function saveUserDemo(name, category, nodes, edges) {
  const design = toDesign(nodes, edges)
  const demo = {
    id: newId(),
    name,
    category,
    savedAt: Date.now(),
    nodes: design.nodes,
    edges: design.edges,
  }
  userDemos.value.push(demo)
  return demo.id
}

// 同名同分类是否已存在（保存前用于覆盖判断）
export function findUserDemoByName(name, category) {
  return userDemos.value.find((d) => d.name === name && d.category === category)
}

export function getUserDemo(id) {
  return userDemos.value.find((d) => d.id === id)
}

// 覆盖更新指定示例的内容（名称与分类不变）
export function updateUserDemo(id, nodes, edges) {
  const demo = getUserDemo(id)
  if (!demo) return
  const design = toDesign(nodes, edges)
  demo.nodes = design.nodes
  demo.edges = design.edges
  demo.savedAt = Date.now()
}

export function removeUserDemo(id) {
  userDemos.value = userDemos.value.filter((d) => d.id !== id)
}

// 返回指定示例的深拷贝，避免加载后被画布编辑污染原始定义（对齐 demo.js 的 createDemoDesign）
export function createUserDemoDesign(id) {
  const demo = getUserDemo(id)
  if (!demo) return null
  return {
    nodes: JSON.parse(JSON.stringify(demo.nodes)),
    edges: JSON.parse(JSON.stringify(demo.edges)),
  }
}
