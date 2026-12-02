<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

// 保存当前画布为示例：填写名称并选择分类（云资源 / OVN）
const props = defineProps({
  // 默认分类由 App.vue 按画布内容推断
  defaultCategory: { type: String, default: 'cloud' },
})
const emit = defineEmits(['confirm', 'cancel'])
const { t } = useI18n()

const name = ref('')
const category = ref(props.defaultCategory)
const error = ref('')

function confirm() {
  const trimmed = name.value.trim()
  if (!trimmed) {
    error.value = t('savedDemo.nameRequired')
    return
  }
  emit('confirm', { name: trimmed, category: category.value })
}
</script>

<template>
  <div class="overlay" @click.self="emit('cancel')">
    <div class="modal">
      <div class="modal-header">
        <span class="modal-title">{{ t('savedDemo.title') }}</span>
        <button class="close" @click="emit('cancel')">{{ t('common.cancel') }}</button>
      </div>

      <div class="modal-body">
        <!-- 本地存储提示：示例仅存在当前浏览器，清理缓存/站点数据后不可恢复 -->
        <div class="notice">
          <span class="notice-title">{{ t('savedDemo.localOnlyTitle') }}</span>
          <p class="notice-text">{{ t('savedDemo.localOnlyNotice') }}</p>
        </div>

        <div class="field">
          <label>{{ t('savedDemo.name') }}</label>
          <input v-model="name" type="text" :placeholder="t('savedDemo.namePlaceholder')" @keyup.enter="confirm" />
        </div>

        <div class="field">
          <label>{{ t('savedDemo.category') }}</label>
          <div class="category-options">
            <label class="category-option" :class="{ active: category === 'cloud' }">
              <input v-model="category" type="radio" value="cloud" />
              <span>{{ t('savedDemo.categoryCloud') }}</span>
            </label>
            <label class="category-option" :class="{ active: category === 'ovn' }">
              <input v-model="category" type="radio" value="ovn" />
              <span>{{ t('savedDemo.categoryOvn') }}</span>
            </label>
          </div>
          <p class="hint">{{ t('savedDemo.categoryHint') }}</p>
        </div>

        <p v-if="error" class="error">{{ error }}</p>
      </div>

      <div class="modal-footer">
        <button class="ghost" @click="emit('cancel')">{{ t('common.cancel') }}</button>
        <button class="primary" @click="confirm">{{ t('common.confirm') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: var(--overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  backdrop-filter: blur(2px);
}
.modal {
  width: min(420px, 92vw);
  background: var(--surface);
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: var(--shadow-modal);
}
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 16px;
  border-bottom: 1px solid var(--rule);
  background: var(--surface-2);
}
.modal-title {
  font-weight: 700;
  font-size: 14px;
}
.modal-body {
  padding: 16px;
  overflow-y: auto;
}
.notice {
  margin-bottom: 14px;
  padding: 10px 12px;
  border: 1px solid var(--warn);
  border-left-width: 3px;
  border-radius: var(--radius-sm);
  background: var(--warn-soft);
  color: var(--ink-2);
}
.notice-title {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: var(--warn);
  margin-bottom: 4px;
}
.notice-text {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.6;
}
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 13px 16px;
  border-top: 1px solid var(--rule);
  background: var(--surface-2);
}
.field {
  margin-bottom: 14px;
}
.field > label {
  display: block;
  font-size: 11px;
  color: var(--ink-dim);
  margin-bottom: 6px;
  font-weight: 600;
}
input[type='text'] {
  width: 100%;
  padding: 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule-strong);
  background: var(--surface-2);
  color: var(--ink);
  font-size: 12.5px;
}
input::placeholder {
  color: var(--ink-dim);
}
.category-options {
  display: flex;
  gap: 8px;
}
.category-option {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 10px;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  background: var(--surface-2);
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}
.category-option input {
  margin: 0;
}
.category-option:hover {
  border-color: var(--ink-2);
}
.category-option.active {
  border-color: var(--plot);
  background: var(--plot-soft);
}
.hint {
  margin: 8px 0 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--ink-dim);
}
button {
  border: 1px solid var(--rule-strong);
  background: var(--surface-2);
  color: var(--ink);
  border-radius: var(--radius-sm);
  padding: 7px 14px;
  font-size: 12.5px;
  font-weight: 600;
  transition: border-color 0.12s ease, background 0.12s ease, color 0.12s ease;
}
button:hover {
  border-color: var(--ink-2);
}
button.close {
  color: var(--ink-dim);
  border-color: transparent;
  background: transparent;
  padding: 5px 8px;
}
button.ghost {
  color: var(--ink-dim);
  background: transparent;
}
button.primary {
  background: var(--plot);
  border-color: var(--plot);
  color: #fff;
  font-weight: 600;
}
button.primary:hover {
  background: #17489f;
  border-color: #17489f;
}
.error {
  color: var(--danger);
  font-size: 12px;
  margin: 0;
}
</style>
