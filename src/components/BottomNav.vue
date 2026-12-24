<script setup lang="ts">
import { useRoute } from 'vue-router';

interface NavItem {
  name: string;
  path: string;
  label: string;
  icon: string;
  /** 该入口下还包含哪些「学习」子页面（用于高亮） */
  match?: string[];
}

const items: NavItem[] = [
  { name: 'home', path: '/', label: '首页', icon: '🏠' },
  { name: 'library', path: '/library', label: '句库', icon: '📚' },
  { name: 'songs', path: '/songs', label: '音乐', icon: '🎵' },
  {
    name: 'learn',
    path: '/learn',
    label: '学习',
    icon: '📖',
    match: ['/review', '/training', '/topics', '/topic-review', '/expression', '/expressions', '/doubao'],
  },
  { name: 'profile', path: '/profile', label: '我的', icon: '👤' },
];

const route = useRoute();

function isActive(it: NavItem): boolean {
  if (route.path === it.path) return true;
  return (it.match ?? []).includes(route.path);
}
</script>

<template>
  <nav class="bottom-nav">
    <router-link
      v-for="it in items"
      :key="it.name"
      :to="it.path"
      class="nav-item"
      :class="{ active: isActive(it) }"
    >
      <span class="nav-icon">{{ it.icon }}</span>
      <span class="nav-label">{{ it.label }}</span>
    </router-link>
  </nav>
</template>
